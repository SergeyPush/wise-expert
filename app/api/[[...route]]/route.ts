import { Hono } from 'hono';
import { handle } from 'hono/vercel';
import {
  createRateLimiter,
  FormData,
  isHoneypotFilled,
  prepareTelegramMessage,
  validateBody,
} from '@/utils/submit.utils';
import {
  BOT_TEXTS,
  BotSession,
  CONTACT_METHODS,
  formatLeadMessage,
  leadToCrm,
  parseUpdate,
  pruneSessions,
  step,
} from '@/utils/bot.utils';

const app = new Hono().basePath('/api');

const isRateLimited = createRateLimiter();

// ---------- Telegram ----------
/** Вызов метода Bot API. false — не настроено или Telegram ответил ошибкой */
async function callTelegram(
  method: string,
  payload: Record<string, unknown>,
): Promise<boolean> {
  const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
  if (!BOT_TOKEN) {
    console.error('Telegram env is not configured');
    return false;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    // fetch не бросает на 4xx/5xx — проверяем статус сами, иначе отказ
    // Telegram проходит незамеченным и заявка теряется
    if (!res.ok) {
      console.error(`Telegram ${method} failed`, res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Telegram ${method} failed`, err);
    return false;
  }
}

/** Сообщение в рабочий чат заявок (TELEGRAM_CHAT_ID) */
async function sendToWorkChat(text: string): Promise<boolean> {
  const CHAT_ID = process.env.TELEGRAM_CHAT_ID;
  if (!CHAT_ID) {
    console.error('Telegram env is not configured');
    return false;
  }
  return callTelegram('sendMessage', { chat_id: CHAT_ID, text, parse_mode: 'HTML' });
}

async function sendToTelegram(formData: FormData): Promise<boolean> {
  return sendToWorkChat(prepareTelegramMessage(formData));
}

// ---------- CRM ----------
// Дублируем заявку в CRM. /public/leads всегда отвечает 200, но таймаут и
// catch нужны на нашей стороне на случай сетевой задержки.
let crmNotConfiguredLogged = false;

/** null — CRM не настроена (канала нет), false — настроена, но не дошло */
async function sendToCrm(formData: FormData): Promise<boolean | null> {
  const CRM_URL = process.env.CRM_WEB_FORM_URL;
  const CRM_TOKEN = process.env.CRM_WEB_FORM_TOKEN;
  if (!CRM_URL || !CRM_TOKEN) {
    // один раз за жизнь процесса, чтобы не путать с падением CRM в логах
    if (!crmNotConfiguredLogged) {
      console.warn('CRM env is not configured, leads go to Telegram only');
      crmNotConfiguredLogged = true;
    }
    return null;
  }
  try {
    const res = await fetch(CRM_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-web-form-token': CRM_TOKEN },
      body: JSON.stringify(formData),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.error('CRM lead submit failed', res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error('CRM lead submit failed', err);
    return false;
  }
}

// ---------- Роут ----------
app.post('/submit', async (c) => {
  // nginx проставляет X-Real-IP; без прокси (dev) заголовка нет — все в одной
  // корзине. Порт 3000 в docker-compose привязан к 127.0.0.1, так что
  // подделать заголовок напрямую с интернета нельзя
  const ip =
    c.req.header('x-real-ip') ??
    c.req.header('x-forwarded-for')?.split(',')[0].trim() ??
    'unknown';
  if (isRateLimited(ip)) {
    return c.json({ success: false, error: 'Too many requests' }, 429);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ success: false, error: 'Invalid JSON' }, 400);
  }

  const validated = validateBody(body);
  if (typeof validated === 'string') {
    return c.json({ success: false, error: validated }, 400);
  }

  // Бот заполнил ловушку — отвечаем «успех», чтобы не подсказывать, что
  // он пойман, но никуда ничего не отправляем
  if (isHoneypotFilled(validated)) {
    return c.json({ success: true });
  }

  // Каналы независимы — шлём параллельно
  const [telegramOk, crmOk] = await Promise.all([
    sendToTelegram(validated),
    sendToCrm(validated),
  ]);

  // Заявка дошла хотя бы в один канал — для пользователя это успех.
  // Ни одного — честный 502, форма покажет ошибку и сохранит введённое
  if (!telegramOk && crmOk !== true) {
    return c.json({ success: false, error: 'Delivery failed' }, 502);
  }
  return c.json({ success: true });
});

// ---------- Telegram-бот ----------
// Сессии диалогов в памяти процесса (один контейнер). Редеплой обрывает
// незаконченные диалоги — пользователь начнёт заново с /start
const botSessions = new Map<number, BotSession>();

/** Ответ пользователю в личку бота */
function reply(chatId: number, text: string, extra: Record<string, unknown> = {}) {
  return callTelegram('sendMessage', { chat_id: chatId, text, ...extra });
}

app.post('/telegram', async (c) => {
  // Telegram шлёт секрет из setWebhook(secret_token) в этом заголовке —
  // без проверки кто угодно мог бы слать в /api/telegram фейковые лиды
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || c.req.header('x-telegram-bot-api-secret-token') !== secret) {
    return c.json({ ok: false }, 401);
  }

  let update: unknown;
  try {
    update = await c.req.json();
  } catch {
    return c.json({ ok: false }, 400);
  }

  const input = parseUpdate(update);
  // на необработанное всё равно 200: иначе Telegram повторяет апдейт
  // и пользователь получает дубли ответов
  if (!input) return c.json({ ok: true });

  // кнопку подтверждаем сразу, чтобы у пользователя не висел «спиннер»
  if (input.callbackId) {
    await callTelegram('answerCallbackQuery', { callback_query_id: input.callbackId });
  }

  pruneSessions(botSessions);
  const { action, session } = step(botSessions, input);

  switch (action) {
    case 'greet':
      await reply(input.chatId, BOT_TEXTS.greet);
      break;
    case 'ask_name':
      await reply(input.chatId, BOT_TEXTS.askName);
      break;
    case 'ask_contact':
      await reply(input.chatId, BOT_TEXTS.askContact, {
        reply_markup: {
          inline_keyboard: [CONTACT_METHODS.map((m) => ({ text: m, callback_data: m }))],
        },
      });
      break;
    case 'ask_phone':
      await reply(input.chatId, BOT_TEXTS.askPhone);
      break;
    case 'finish':
      if (session) {
        await reply(input.chatId, BOT_TEXTS.thanks);
        // лид — в рабочий чат и в CRM, как заявки с сайта
        await Promise.all([
          sendToWorkChat(formatLeadMessage(session)),
          sendToCrm(leadToCrm(session)),
        ]);
      }
      break;
  }
  return c.json({ ok: true });
});

export const GET = handle(app);
export const POST = handle(app);
