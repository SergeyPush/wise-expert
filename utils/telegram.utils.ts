import { getStoredUtm } from '@/utils/utm.utils';

type TelegramFormData = Record<string, string>;

export const sendTelegramMessage = async (formData: TelegramFormData) => {
  const res = await fetch('/api/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // UTM-метки идут в каждую заявку (CRM и Telegram); поля формы приоритетнее
    body: JSON.stringify({ ...getStoredUtm(), ...formData }),
  });

  if (!res.ok) {
    throw new Error('Failed to submit form');
  }
};
