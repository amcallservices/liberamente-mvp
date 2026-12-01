import { describe, expect, it } from 'vitest';
import { checkSignup, disposableEmail, formToken, suspiciousEmail, suspiciousName, tokenAge } from '@/lib/signup-guard';

const t0 = 1_800_000_000_000;
const ok = { name: 'Maria Rossi', email: 'maria.rossi@gmail.com', honeypot: '', token: formToken(t0), now: t0 + 8000 };

describe('signup guard', () => {
  it('lets a normal person through', () => {
    expect(checkSignup(ok)).toEqual({ ok: true });
  });

  it('blocks the spam bot seen on 1 December', () => {
    const bot = { ...ok, name: '* * * <a href="https://myxa.cc/">SCAM SERVICE 24/7</a> * * * hs=b46af73a xxx*', email: 'bgg~671lbkbz0p7mt7ywd@fextemp.com' };
    expect(checkSignup(bot)).toMatchObject({ ok: false, reason: 'name' });
  });

  it('silently ignores the honeypot and forms sent too fast', () => {
    expect(checkSignup({ ...ok, honeypot: 'http://spam' })).toMatchObject({ reason: 'honeypot', silent: true });
    expect(checkSignup({ ...ok, now: t0 + 600 })).toMatchObject({ reason: 'too_fast', silent: true });
  });

  it('rejects missing, forged or very old tokens', () => {
    expect(checkSignup({ ...ok, token: null })).toMatchObject({ reason: 'bad_token' });
    expect(checkSignup({ ...ok, token: `${t0}.deadbeef` })).toMatchObject({ reason: 'bad_token' });
    expect(checkSignup({ ...ok, now: t0 + 2 * 24 * 3600 * 1000 })).toMatchObject({ reason: 'bad_token' });
    expect(tokenAge(formToken(t0), t0 + 5000)).toBe(5000);
  });

  it('flags links and markup in names, keeps real names', () => {
    for (const bad of ['Visit www.spam.com', 'best <b>deal</b>', 'cheap site.ru', 'aaaaaaaaa', '* * * promo']) expect(suspiciousName(bad)).toBe(true);
    for (const good of ["Vincenza Scileppi", "Gianluca D'Amico", 'Casa Editrice Amcall', 'Anna-Maria Ü.', 'J. R. R. Tolkien']) expect(suspiciousName(good)).toBe(false);
  });

  it('recognises disposable and random-looking emails', () => {
    expect(disposableEmail('x@fextemp.com')).toBe(true);
    expect(disposableEmail('x@sub.mailinator.com')).toBe(true);
    expect(disposableEmail('x@gmail.com')).toBe(false);
    expect(checkSignup({ ...ok, email: 'test@yopmail.com' })).toMatchObject({ reason: 'disposable', silent: false });
    expect(suspiciousEmail('bgg~671lbkbz0p7mt7ywd@example.com')).toBe(true);
    expect(suspiciousEmail('mario.rossi1985@gmail.com')).toBe(false);
    expect(suspiciousEmail('amcall.services@gmail.com')).toBe(false);
  });
});
