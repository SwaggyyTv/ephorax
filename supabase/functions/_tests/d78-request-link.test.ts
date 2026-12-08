// D-78 request-link: link nuovo chiesto da soli dalla pagina del link scaduto. Risposta sempre uguale; email solo a
// utenti attivi (invito se mai entrati, reset se già entrati).
import { assertEquals } from 'jsr:@std/assert@1';
import { anonKey, api, callFn, exec, mailpit, serviceKey, sql } from './_helpers.ts';

async function inbox(email: string): Promise<number> {
  const r = await fetch(`${mailpit()}/api/v1/search?query=${encodeURIComponent('to:' + email)}`);
  return ((await r.json()) as { messages: unknown[] }).messages.length;
}
async function ask(email: string): Promise<unknown> {
  const res = await callFn('request-link', { email }, { jwt: anonKey() });
  assertEquals(res.status, 200);
  return await res.json();
}

Deno.test('D-78 request-link: sconosciuto, disattivato, mai entrato, già entrato', async () => {
  const stamp = Date.now();
  // sconosciuto: stessa risposta, nessuna email
  const ghost = `nessuno+${stamp}@example.invalid`;
  assertEquals(await ask(ghost), { ok: true, data: { sent: true } });
  assertEquals(await inbox(ghost), 0);

  // invitato e mai entrato → nuovo invito
  const fresh = `invitato+${stamp}@example.invalid`;
  // utente invitato senza mandare email (generate_link non spedisce)
  const gl = await fetch(`${api()}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: { apikey: serviceKey(), authorization: `Bearer ${serviceKey()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'invite', email: fresh }),
  });
  const j = (await gl.json()) as { id?: string; user?: { id: string } };
  const id = j.id ?? j.user!.id;
  exec(`insert into profiles (id, full_name, email, system_role, works_shifts) values ('${id}', 'Invitato Prova', '${fresh}', 'operator', true)`);
  try {
    assertEquals(await ask(fresh.toUpperCase()), { ok: true, data: { sent: true } });
    assertEquals(await inbox(fresh), 1, 'nuovo invito');
    // disattivato: niente email
    exec(`update profiles set active = false where id = '${id}'`);
    await ask(fresh);
    assertEquals(await inbox(fresh), 1, 'disattivato: nessuna email in più');
    // già entrato (email confermata) → link di reset
    exec(`update profiles set active = true where id = '${id}'`);
    exec(`update auth.users set email_confirmed_at = now(), recovery_sent_at = null where id = '${id}'`);
    await ask(fresh);
    assertEquals(await inbox(fresh), 2, 'reset per chi è già entrato');
  } finally {
    exec(`delete from auth.users where id = '${id}'`);
  }
  assertEquals(sql(`select 1 from auth.users where email = '${fresh}'`).length, 0);
});
