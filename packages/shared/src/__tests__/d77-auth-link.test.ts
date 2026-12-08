// D-77: link delle email di invito e di reset → "Scegli la password" o avviso di link scaduto.
import { describe, expect, test } from 'vitest';
import { authRedirect, parseAuthLink, passwordProblem } from '../domain/authLink';

describe('D-77 link di invito e di reset', () => {
  test('invito riuscito: tipo dal frammento', () => {
    expect(parseAuthLink('#access_token=a&refresh_token=b&type=invite', '?link=invite')).toEqual({ kind: 'invite', expired: false });
  });
  test('reinvio a chi ha già confermato: vale il tipo del frammento (recovery)', () => {
    expect(parseAuthLink('#access_token=a&type=recovery', '?link=invite')).toEqual({ kind: 'recovery', expired: false });
  });
  test('link scaduto: il tipo arriva da ?link=', () => {
    const hash = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
    expect(parseAuthLink(hash, '?link=invite')).toEqual({ kind: 'invite', expired: true });
    expect(parseAuthLink(hash, '?link=recovery')).toEqual({ kind: 'recovery', expired: true });
  });
  test('pagina aperta normalmente, anche con ?link= rimasto: niente', () => {
    expect(parseAuthLink('', '')).toEqual({ kind: null, expired: false });
    expect(parseAuthLink('', '?link=invite')).toEqual({ kind: null, expired: false });
  });
  test('indirizzo di ritorno con ?link=', () => {
    expect(authRedirect('https://app.example/', 'recovery')).toBe('https://app.example/?link=recovery');
  });
  test('password: almeno 10 caratteri (docs/15) e ripetuta uguale', () => {
    expect(passwordProblem('123456789', '123456789')).toBe('short');
    expect(passwordProblem('1234567890', '1234567891')).toBe('mismatch');
    expect(passwordProblem('1234567890', '1234567890')).toBeNull();
  });
});
