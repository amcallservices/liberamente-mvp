import { createHmac, timingSafeEqual } from 'node:crypto';

// Anti-bot checks for the sign-up form. No captcha: real users see nothing new.
// - honeypot: a hidden "website" field people never fill in
// - timing: a signed timestamp from when the form was rendered; bots post too fast
// - name: no links, HTML or markup in the public name
// - email: no disposable/temporary mailbox domains

export const MIN_FILL_MS = 2500;
const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;

const secret = () => process.env.SIGNUP_FORM_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'liberamente-dev';
const sign = (value: string) => createHmac('sha256', secret()).update(`signup:${value}`).digest('hex').slice(0, 32);

/** Token placed in the form when the page is rendered. */
export function formToken(now = Date.now()) {
  return `${now}.${sign(String(now))}`;
}

export function tokenAge(token: string | null | undefined, now = Date.now()): number | null {
  const [time, mac] = String(token ?? '').split('.');
  if (!time || !mac || !/^\d+$/.test(time)) return null;
  const expected = Buffer.from(sign(time)), given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return now - Number(time);
}

const LINK_OR_MARKUP = /(https?:|www\.|<|>|\[url|\{|\}|\.(cc|com|net|org|ru|xyz|top|site|info|io|biz|link|click)\b)/i;
export function suspiciousName(name: string) {
  const clean = name.trim();
  return !clean || clean.length > 80 || LINK_OR_MARKUP.test(clean) || /(.)\1{5,}/.test(clean) || /[*=~]{3,}|\*\s\*\s\*/.test(clean);
}

// Common temporary-mail providers (exact domain or any subdomain).
const DISPOSABLE = [
  'fextemp.com', 'temp-mail.org', 'tempmail.com', 'tempmail.net', 'temp-mail.io', 'tempmailo.com', 'tempail.com',
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'sharklasers.com', 'grr.la',
  '10minutemail.com', '10minutemail.net', 'yopmail.com', 'yopmail.fr', 'yopmail.net', 'trashmail.com', 'trashmail.de',
  'getnada.com', 'nada.email', 'dispostable.com', 'maildrop.cc', 'mailnesia.com', 'mintemail.com', 'mohmal.com',
  'throwawaymail.com', 'fakeinbox.com', 'emailondeck.com', 'mailcatch.com', 'spamgourmet.com', 'tempinbox.com',
  'moakt.com', 'tmail.ws', 'tmpmail.org', 'tmpmail.net', 'emltmp.com', 'dropmail.me', 'minuteinbox.com',
  'burnermail.io', 'mail.tm', 'mail.gw', 'inboxkitten.com', 'mailpoof.com', 'discard.email', 'spambox.us',
  'byom.de', 'cpmail.life', 'wireconnected.com', 'tempr.email', 'luxusmail.org', 'mytemp.email', 'harakirimail.com',
];
export function disposableEmail(email: string) {
  const domain = email.trim().toLowerCase().split('@')[1] ?? '';
  return DISPOSABLE.some(item => domain === item || domain.endsWith(`.${item}`));
}
/** Local parts like "bgg~671lbkbz0p7mt7ywd": random-looking tokens with a tilde. */
export function suspiciousEmail(email: string) {
  const local = email.trim().toLowerCase().split('@')[0] ?? '';
  return local.includes('~') || /[a-z0-9]{18,}/.test(local) && /\d/.test(local) && !/[aeiou]{2}/.test(local);
}

export type GuardResult =
  | { ok: true }
  | { ok: false; reason: 'honeypot' | 'too_fast' | 'bad_token' | 'name' | 'disposable' | 'email'; silent: boolean };

/** silent: pretend success so bots learn nothing; otherwise show a clear error to the person. */
export function checkSignup(input: { name: string; email: string; honeypot: string; token: string | null; now?: number }): GuardResult {
  if (input.honeypot.trim()) return { ok: false, reason: 'honeypot', silent: true };
  const age = tokenAge(input.token, input.now);
  if (age === null || age > MAX_FORM_AGE_MS) return { ok: false, reason: 'bad_token', silent: false };
  if (age < MIN_FILL_MS) return { ok: false, reason: 'too_fast', silent: true };
  if (suspiciousName(input.name)) return { ok: false, reason: 'name', silent: false };
  if (disposableEmail(input.email)) return { ok: false, reason: 'disposable', silent: false };
  if (suspiciousEmail(input.email)) return { ok: false, reason: 'email', silent: true };
  return { ok: true };
}
