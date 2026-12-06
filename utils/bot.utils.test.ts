import { describe, expect, it } from 'vitest';
import {
  BotSession,
  formatLeadMessage,
  leadToCrm,
  parseUpdate,
  pruneSessions,
  SESSION_TTL_MS,
  step,
} from '@/utils/bot.utils';

// Хелперы: апдейты Telegram в минимальном виде
const msg = (text: string, chatId = 1, username = 'ivan') => ({
  message: { chat: { id: chatId, type: 'private' }, from: { username }, text },
});
const tap = (data: string, chatId = 1) => ({
  callback_query: { id: 'cb1', data, from: { username: 'ivan' }, message: { chat: { id: chatId } } },
});

/** Прогоняет последовательность апдейтов, возвращает действия */
function run(sessions: Map<number, BotSession>, updates: unknown[], now = 0) {
  return updates.map((u) => step(sessions, parseUpdate(u)!, now).action);
}

describe('parseUpdate', () => {
  it('сообщение и нажатие кнопки', () => {
    expect(parseUpdate(msg(' привіт '))).toEqual({ chatId: 1, text: 'привіт', username: 'ivan' });
    expect(parseUpdate(tap('Телефон'))).toMatchObject({ chatId: 1, text: 'Телефон', callbackId: 'cb1' });
  });

  it('игнорирует группы и мусор', () => {
    expect(parseUpdate({ message: { chat: { id: -5, type: 'group' }, text: 'x' } })).toBeNull();
    expect(parseUpdate({ edited_message: {} })).toBeNull();
    expect(parseUpdate(null)).toBeNull();
  });
});

describe('step — диалог', () => {
  it('полный путь /start → лид', () => {
    const sessions = new Map<number, BotSession>();
    const actions = run(sessions, [
      msg('/start'),
      msg('Потрібна звітність ФОП'),
      msg('Іван'),
      tap('Телеграм'),
      msg('+380991112233'),
    ]);
    expect(actions).toEqual(['greet', 'ask_name', 'ask_contact', 'ask_phone', 'finish']);
    expect(sessions.get(1)).toMatchObject({
      message: 'Потрібна звітність ФОП',
      name: 'Іван',
      method: 'Телеграм',
      phone: '+380991112233',
      state: 'done',
    });
  });

  it('без /start и после завершения — молчит', () => {
    const sessions = new Map<number, BotSession>();
    expect(run(sessions, [msg('привіт')])).toEqual(['ignore']);
    run(sessions, [msg('/start'), msg('a'), msg('b'), msg('c'), msg('d')]);
    expect(run(sessions, [msg('ще')])).toEqual(['ignore']);
  });

  it('/start посреди диалога начинает заново; deep-link тоже', () => {
    const sessions = new Map<number, BotSession>();
    expect(run(sessions, [msg('/start'), msg('a'), msg('/start promo')])).toEqual([
      'greet',
      'ask_name',
      'greet',
    ]);
    expect(sessions.get(1)?.message).toBe('');
  });

  it('пустой текст (фото, стикер) не двигает диалог', () => {
    const sessions = new Map<number, BotSession>();
    expect(run(sessions, [msg('/start'), msg(''), msg('питання')])).toEqual([
      'greet',
      'ignore',
      'ask_name',
    ]);
  });

  it('чаты не мешают друг другу', () => {
    const sessions = new Map<number, BotSession>();
    run(sessions, [msg('/start', 1), msg('/start', 2), msg('питання', 1)]);
    expect(sessions.get(1)?.state).toBe('awaiting_name');
    expect(sessions.get(2)?.state).toBe('awaiting_message');
  });

  it('протухшая сессия игнорируется и чистится', () => {
    const sessions = new Map<number, BotSession>();
    run(sessions, [msg('/start')], 0);
    expect(step(sessions, parseUpdate(msg('a'))!, SESSION_TTL_MS + 1).action).toBe('ignore');
    pruneSessions(sessions, SESSION_TTL_MS + 1);
    expect(sessions.size).toBe(0);
  });
});

describe('лид', () => {
  const session: BotSession = {
    state: 'done',
    message: 'a<b & c',
    name: 'Іван',
    method: 'Телефон',
    phone: '+380991112233',
    username: 'ivan_x',
    updatedAt: 0,
  };

  it('экранирует HTML и добавляет @username', () => {
    const text = formatLeadMessage(session);
    expect(text).toContain('Повідомлення: a&lt;b &amp; c');
    expect(text).toContain('Telegram: @ivan_x');
  });

  it('без username строки Telegram нет', () => {
    expect(formatLeadMessage({ ...session, username: '' })).not.toContain('Telegram:');
  });

  it('CRM получает name/phone/question', () => {
    expect(leadToCrm(session)).toMatchObject({
      name: 'Іван',
      phone: '+380991112233',
      question: 'a<b & c',
      Telegram: '@ivan_x',
    });
  });
});
