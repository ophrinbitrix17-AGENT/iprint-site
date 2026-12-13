/**
 * Контакт в форме заявки: «Телефон» и «Telegram» (план 22, п. 11).
 * Общие правила для браузера (LeadForm.astro) и обработчика (worker/index.ts) — чтобы проверка не расходилась.
 */

/** Имя пользователя Telegram: 5–32 символа, первый — латинская буква, дальше латиница, цифры, «_» (правило Telegram; решение 13.12). */
export const TELEGRAM_RE = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;

/** Минимум цифр в телефоне (как раньше в общем поле контакта: короче — явно не номер). */
export const MIN_PHONE_DIGITS = 4;

/** Привести ввод к имени пользователя: без пробелов, «@» в начале и ссылки t.me/. */
export const normalizeTelegram = (raw: string) =>
  raw.replace(/\s+/g, '').replace(/^(?:https?:\/\/)?(?:www\.)?(?:t|telegram)\.me\//i, '').replace(/^@+/, '');

export const isTelegram = (username: string) => TELEGRAM_RE.test(username);

export const phoneDigits = (raw: string) => raw.replace(/\D/g, '').length;

/** Номер для ссылки tel:. Украинские 0XXXXXXXXX и 380XXXXXXXXX → +380…; иначе — цифры как есть (с «+», если был). */
export function telHref(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+')) return `+${d}`;
  if (d.length === 10 && d.startsWith('0')) return `+38${d}`;
  if (d.length === 12 && d.startsWith('380')) return `+${d}`;
  return d;
}
