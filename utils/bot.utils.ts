/**
 * Чистая логика Telegram-бота @wisexpert_bot (перенос воркфлоу «WE chatbot»
 * из n8n). Диалог: /start → вопрос → имя → способ связи → телефон → лид в
 * рабочий чат и CRM. Роут /api/telegram только вызывает эти функции и ходит
 * в Telegram API; здесь всё без сети, покрыто utils/bot.utils.test.ts.
 */
import { escapeHtml } from '@/utils/submit.utils';

// ---------- Тексты (как были в n8n) ----------
export const BOT_TEXTS = {
  greet:
    'Вітаємо. Ми компанія WiseExpert. Напишіть, будь ласка, коротко ваше питання та формат бізнесу: ФОП, ТОВ чи тільки плануєте відкриття',
  askName: 'Як до Вас звертатися?',
  askContact: 'Оберіть як зручніше з вами звʼязатись',
  askPhone: 'Введіть номер телефону',
  thanks: 'Дякуємо за терпіння, незабаром ми звʼяжемось з Вами',
} as const;

/** Кнопки шага «способ связи»: callback_data = текст кнопки, как в n8n */
export const CONTACT_METHODS = ['Телефон', 'Телеграм'] as const;

// ---------- Сессии ----------
export type BotState =
  | 'awaiting_message'
  | 'awaiting_name'
  | 'awaiting_contact'
  | 'awaiting_phone'
  | 'done';

export interface BotSession {
  state: BotState;
  message: string;
  name: string;
  method: string;
  phone: string;
  username: string;
  updatedAt: number;
}

export type BotAction =
  | 'greet'
  | 'ask_name'
  | 'ask_contact'
  | 'ask_phone'
  | 'finish'
  | 'ignore';

// Брошенный диалог держим сутки: n8n хранил сессии вечно, нам незачем
export const SESSION_TTL_MS = 24 * 60 * 60_000;

// ---------- Разбор апдейта ----------
export interface ParsedUpdate {
  chatId: number;
  text: string;
  username: string;
  /** id нажатия inline-кнопки — на него надо ответить, иначе кнопка «крутится» */
  callbackId?: string;
}

// Минимум полей апдейта Telegram, которые читает бот (всё опционально —
// приходит внешний JSON, доверять форме нельзя)
interface TgChat {
  id?: number;
  type?: string;
}
interface TgUpdate {
  message?: { chat?: TgChat; from?: { username?: string }; text?: string };
  callback_query?: {
    id?: string;
    data?: string;
    from?: { username?: string };
    message?: { chat?: TgChat };
  };
}

/** Достаёт из апдейта Telegram то, что нужно диалогу; null — апдейт не наш */
export function parseUpdate(update: unknown): ParsedUpdate | null {
  if (!update || typeof update !== 'object') return null;
  const u = update as TgUpdate;

  if (u.message?.chat?.id !== undefined) {
    // боту пишут только в личке; сообщения из групп (в т.ч. рабочего чата) игнорируем
    if (u.message.chat.type && u.message.chat.type !== 'private') return null;
    return {
      chatId: u.message.chat.id,
      text: String(u.message.text ?? '').trim(),
      username: u.message.from?.username ?? '',
    };
  }
  if (u.callback_query?.message?.chat?.id !== undefined) {
    return {
      chatId: u.callback_query.message.chat.id,
      text: String(u.callback_query.data ?? '').trim(),
      username: u.callback_query.from?.username ?? '',
      callbackId: u.callback_query.id,
    };
  }
  return null;
}

// ---------- Шаг диалога ----------
/**
 * Двигает сессию чата по тексту пользователя. Мутирует sessions (как
 * staticData в n8n) и возвращает действие + сессию для ответа.
 */
export function step(
  sessions: Map<number, BotSession>,
  input: ParsedUpdate,
  now: number = Date.now(),
): { action: BotAction; session?: BotSession } {
  const { chatId, text, username } = input;

  // /start и deep-link /start <payload> всегда начинают диалог заново
  if (text === '/start' || text.startsWith('/start ')) {
    const session: BotSession = {
      state: 'awaiting_message',
      message: '',
      name: '',
      method: '',
      phone: '',
      username,
      updatedAt: now,
    };
    sessions.set(chatId, session);
    return { action: 'greet', session };
  }

  const s = sessions.get(chatId);
  // нет диалога, он завершён/протух, или прислали не текст (фото, стикер) —
  // молчим, как n8n (там fallbackOutput: none)
  if (!s || s.state === 'done' || now - s.updatedAt > SESSION_TTL_MS || !text) {
    return { action: 'ignore' };
  }

  s.updatedAt = now;
  // username мог появиться/смениться по ходу диалога — берём свежий
  if (username) s.username = username;

  switch (s.state) {
    case 'awaiting_message':
      s.message = text;
      s.state = 'awaiting_name';
      return { action: 'ask_name', session: s };
    case 'awaiting_name':
      s.name = text;
      s.state = 'awaiting_contact';
      return { action: 'ask_contact', session: s };
    case 'awaiting_contact':
      // как в n8n: принимаем и нажатие кнопки, и введённый руками текст
      s.method = text;
      s.state = 'awaiting_phone';
      return { action: 'ask_phone', session: s };
    case 'awaiting_phone':
      s.phone = text;
      s.state = 'done';
      return { action: 'finish', session: s };
  }
  return { action: 'ignore' };
}

/** Чистит протухшие сессии, чтобы Map не росла бесконечно */
export function pruneSessions(
  sessions: Map<number, BotSession>,
  now: number = Date.now(),
): void {
  for (const [chatId, s] of sessions) {
    if (s.state === 'done' || now - s.updatedAt > SESSION_TTL_MS) {
      sessions.delete(chatId);
    }
  }
}

// ---------- Лид ----------
/** Сообщение в рабочий чат (parse_mode HTML) — тот же формат, что слал n8n */
export function formatLeadMessage(s: BotSession): string {
  const lines = [
    '<b>Нове звернення з Telegram-бота WiseExpert</b>',
    `Імʼя: ${escapeHtml(s.name)}`,
    `Повідомлення: ${escapeHtml(s.message)}`,
    `Зручний спосіб звʼязку: ${escapeHtml(s.method)}`,
    `Телефон: ${escapeHtml(s.phone)}`,
  ];
  if (s.username) lines.push(`Telegram: @${escapeHtml(s.username)}`);
  return lines.join('\n');
}

/** Тело лида для CRM: name/phone/question как у формы сайта + доп. поля */
export function leadToCrm(s: BotSession): Record<string, string> {
  const data: Record<string, string> = {
    name: s.name,
    phone: s.phone,
    question: s.message,
    'Спосіб звʼязку': s.method,
    Джерело: 'Telegram-бот',
  };
  if (s.username) data.Telegram = `@${s.username}`;
  return data;
}
