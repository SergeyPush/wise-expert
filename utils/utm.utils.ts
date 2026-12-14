/**
 * UTM-метки и click id рекламы: ловим из URL при заходе, храним в
 * localStorage и добавляем в каждую заявку (/api/submit → CRM и Telegram).
 * Хранение нужно, потому что человек приходит на /fop?utm_..., а форму
 * отправляет позже, с другой страницы или после перезагрузки.
 */

// Ключи в URL; в заявку уходят с теми же именами (стандарт utm_*)
export const UTM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
  // замена gclid для кликов с iOS (gbraid — из приложений, wbraid — из веба)
  'gbraid',
  'wbraid',
  'fbclid',
] as const;

const STORAGE_KEY = 'wx_utm';
// метки старше 30 дней не считаем источником заявки
export const UTM_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_LENGTH = 500;

export type UtmData = Partial<Record<(typeof UTM_KEYS)[number], string>>;

/** Метки из query-строки; пустой объект, если меток нет */
export function parseUtm(search: string): UtmData {
  const params = new URLSearchParams(search);
  const data: UtmData = {};
  for (const key of UTM_KEYS) {
    const value = params.get(key)?.trim();
    if (value) data[key] = value.slice(0, MAX_LENGTH);
  }
  return data;
}

/**
 * Сохраняет метки из URL. Last-touch: новый заход с метками целиком
 * заменяет старые (не смешиваем source одной кампании с campaign другой).
 * Заход без меток старые не трогает.
 */
export function captureUtm(search: string, now = Date.now()): void {
  const data = parseUtm(search);
  if (!Object.keys(data).length) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ data, ts: now }));
  } catch {
    // приватный режим / запрет storage — просто без меток
  }
}

/** Сохранённые метки для заявки; {} если нет или протухли */
export function getStoredUtm(now = Date.now()): UtmData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const { data, ts } = JSON.parse(raw) as { data: UtmData; ts: number };
    if (typeof ts !== 'number' || now - ts > UTM_TTL_MS) return {};
    // берём только известные ключи-строки: storage мог быть изменён руками
    const clean: UtmData = {};
    for (const key of UTM_KEYS) {
      if (typeof data?.[key] === 'string') clean[key] = data[key];
    }
    return clean;
  } catch {
    return {};
  }
}
