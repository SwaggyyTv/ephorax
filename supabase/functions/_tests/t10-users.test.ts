// T-10 Edge Functions degli utenti (07 invite-user, set-user-active, reset-mfa; 15 Accesso). TC-115 TC-282 TC-283 TC-284
// Il database locale non torna indietro tra un test e l'altro: ogni test rimette a posto quello che cambia.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { audits, callFn, errorCode, exec, jwtFor, mailpit, nowIso, sql, uid } from './_helpers.ts';

const EMAIL = `nuovo.operatore+${Date.now()}@example.invalid`;

Deno.test('TC-282 [T-10] invite-user: aal1, operatore e senza JWT rifiutati', async () => {
  const body = { full_name: 'Nuovo Operatore', email: EMAIL, system_role: 'operator', is_k9: true };
  const anon = await callFn('invite-user', body);
  await anon.body?.cancel(); // corpo letto: Deno segnala come perdita una risposta non consumata
  assertEquals(anon.status, 401, 'senza JWT → 401');
  assertEquals(await errorCode(await callFn('invite-user', body, { jwt: await jwtFor('Massimiliano', 'aal1') })), 'FORBIDDEN', 'admin aal1');
  assertEquals(await errorCode(await callFn('invite-user', body, { jwt: await jwtFor('Luca Testa') })), 'FORBIDDEN', 'operatore');
  assertEquals(sql(`select 1 from auth.users where email = '${EMAIL}'`).length, 0);
});

Deno.test('TC-282 [T-10] invite-user da admin aal2: utente Auth, profilo, certificazione k9, registro, email; resend', async () => {
  const since = nowIso();
  const jwt = await jwtFor('Massimiliano', 'aal2');
  const res = await callFn('invite-user', { first_name: 'Nuovo', last_name: 'Operatore', email: EMAIL, system_role: 'operator', is_k9: true }, { jwt });
  assertEquals(res.status, 200, await res.clone().text());
  await res.body?.cancel();
  const u = sql<{ id: string }>(`select id from auth.users where email = '${EMAIL}'`);
  assertEquals(u.length, 1, 'utente Auth creato');
  const p = sql<{ email: string; legal_name: string; full_name: string }>(`select email, legal_name, full_name from profiles where id = '${u[0]!.id}'`);
  assertEquals(p[0], { email: EMAIL, legal_name: 'Nuovo Operatore', full_name: 'Operatore N.' }, 'profilo con email; nome mostrato "Cognome N." (D-64.2)');
  assertEquals(sql(`select 1 from operator_certifications where profile_id = '${u[0]!.id}' and cert_code = 'k9'`).length, 1, 'certificazione k9');
  assertEquals(audits('user.created', since).length, 1, 'user.created');
  const box = (await (await fetch(`${mailpit()}/api/v1/search?query=${encodeURIComponent('to:' + EMAIL)}`)).json()) as { messages: unknown[] };
  assertEquals(box.messages.length, 1, 'email nella casella di prova locale');
  const again = await callFn('invite-user', { email: EMAIL, resend: true }, { jwt });
  assertEquals(again.status, 200, 'resend');
  await again.body?.cancel();
  const box2 = (await (await fetch(`${mailpit()}/api/v1/search?query=${encodeURIComponent('to:' + EMAIL)}`)).json()) as { messages: unknown[] };
  assertEquals(box2.messages.length, 2, 'invito reinviato');
});

Deno.test('TC-282 [T-10] invite-user: se il profilo fallisce l\'utente Auth viene cancellato', async () => {
  const bad = `doppio+${Date.now()}@example.invalid`;
  // il profilo fallisce: full_name vuoto viola il vincolo di profiles
  const res = await callFn('invite-user', { full_name: '', email: bad, system_role: 'operator', is_k9: false }, { jwt: await jwtFor('Massimiliano', 'aal2') });
  assert(res.status >= 400);
  await res.body?.cancel();
  assertEquals(sql(`select 1 from auth.users where email = '${bad}'`).length, 0, 'nessun utente Auth orfano');
});

Deno.test('TC-283 [T-10] set-user-active: disattiva e riattiva Luca', async () => {
  const luca = uid('Luca Testa');
  exec(`insert into push_tokens (profile_id, token, platform) values ('${luca}', 'ExponentPushToken[luca-t10]', 'android') on conflict (token) do update set profile_id = excluded.profile_id`);
  const since = nowIso();
  const jwt = await jwtFor('Massimiliano', 'aal2');
  try {
    const off = await callFn('set-user-active', { profile_id: luca, active: false }, { jwt });
    assertEquals(off.status, 200, await off.clone().text());
    assertEquals(sql<{ active: boolean }>(`select active from profiles where id = '${luca}'`)[0]!.active, false);
    assertEquals(sql(`select 1 from push_tokens where profile_id = '${luca}'`).length, 0, 'token push cancellati');
    assertEquals(sql(`select 1 from auth.sessions where user_id = '${luca}'`).length, 0, 'sessioni revocate');
    assertEquals(audits('user.deactivated', since).length, 1);
    const on = await callFn('set-user-active', { profile_id: luca, active: true }, { jwt });
    assertEquals(on.status, 200);
    await on.body?.cancel();
    assertEquals(audits('user.reactivated', since).length, 1);
  } finally {
    exec(`update profiles set active = true where id = '${luca}'`);
  }
});

Deno.test('TC-283 [T-10] set-user-active: su sé stessi LAST_ADMIN; operatore FORBIDDEN', async () => {
  const mx = uid('Massimiliano');
  assertEquals(await errorCode(await callFn('set-user-active', { profile_id: mx, active: false }, { jwt: await jwtFor('Massimiliano', 'aal2') })), 'LAST_ADMIN');
  assertEquals(await errorCode(await callFn('set-user-active', { profile_id: uid('Luca Testa'), active: false }, { jwt: await jwtFor('Marco Polo') })), 'FORBIDDEN');
  assertEquals(sql<{ active: boolean }>(`select active from profiles where id = '${mx}'`)[0]!.active, true);
});

Deno.test('TC-115 [T-10] Sara unica admin attiva: set-user-active su di sé → LAST_ADMIN', async () => {
  const mx = uid('Massimiliano');
  exec(`update profiles set active = false where id = '${mx}'`);
  try {
    assertEquals(await errorCode(await callFn('set-user-active', { profile_id: uid('Sara Marini'), active: false }, { jwt: await jwtFor('Sara Marini', 'aal2') })), 'LAST_ADMIN');
  } finally {
    exec(`update profiles set active = true where id = '${mx}'`);
  }
});

Deno.test('TC-284 [T-10] reset-mfa: Massimiliano azzera Sara; su sé e da operatore FORBIDDEN', async () => {
  const sara = uid('Sara Marini');
  exec(`insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
        values (gen_random_uuid(), '${sara}', 'test-t10', 'totp', 'verified', now(), now(), 'JBSWY3DPEHPK3PXP')`);
  const since = nowIso();
  assertEquals(await errorCode(await callFn('reset-mfa', { profile_id: uid('Massimiliano') }, { jwt: await jwtFor('Massimiliano', 'aal2') })), 'FORBIDDEN', 'su sé');
  assertEquals(await errorCode(await callFn('reset-mfa', { profile_id: sara }, { jwt: await jwtFor('Luca Testa') })), 'FORBIDDEN', 'operatore');
  const res = await callFn('reset-mfa', { profile_id: sara }, { jwt: await jwtFor('Massimiliano', 'aal2') });
  assertEquals(res.status, 200, await res.clone().text());
  assertEquals(sql(`select 1 from auth.mfa_factors where user_id = '${sara}'`).length, 0, 'fattori cancellati');
  assertEquals(sql(`select 1 from auth.sessions where user_id = '${sara}'`).length, 0, 'sessioni revocate');
  assertEquals(audits('user.mfa_reset', since).length, 1);
});
