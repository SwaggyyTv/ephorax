// T-24 Edge Function push (07 push; 11; D-29). TC-366
// Servizi Expo e Web Push finti sull'host. Token: uno Android, uno web, uno Android non valido.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { callFn, exec, FN_ENV, fakePushServer, sql, uid } from './_helpers.ts';

Deno.test('TC-366 [T-24] push: senza header segreto 401; con header manda a Expo e Web Push, pushed_at, token non validi cancellati', async () => {
  const luca = uid('Luca Testa'); // prima del server: se fallisce non resta una porta aperta
  const fake = fakePushServer();
  try {
    exec(`delete from push_tokens where profile_id = '${luca}'`);
    exec(`insert into push_tokens (profile_id, token, platform) values
      ('${luca}', 'ExponentPushToken[ok-t24]', 'android'),
      ('${luca}', 'ExponentPushToken[INVALID-t24]', 'android')`);
    // sottoscrizione web: chiavi del client di prova (p256dh e auth casuali validi per la cifratura)
    const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const keys = { p256dh: b64u(raw), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) };
    exec(`insert into push_tokens (profile_id, token, platform, web_keys) values ('${luca}', '${fake.url('/web/luca')}', 'web', '${JSON.stringify(keys)}')`);
    const n = sql<{ id: string }>(`insert into notifications (profile_id, kind, payload)
      values ('${luca}', 'shift_assigned', '{"shift_id":"11111111-1111-1111-1111-111111111111","project":"VIP-A","day":"Ven 27/11","start":"07:30"}') returning id`)[0]!.id;
    const record = sql(`select * from notifications where id = '${n}'`)[0];
    fake.received.length = 0; // il trigger può aver già chiamato la funzione: conta solo la chiamata del test

    const no = await callFn('push', { type: 'INSERT', table: 'notifications', record }, { secret: null });
    assertEquals(no.status, 401, 'senza header segreto');
    await no.body?.cancel();
    const bad = await callFn('push', { type: 'INSERT', table: 'notifications', record }, { secret: 'sbagliato' });
    assertEquals(bad.status, 401, 'header sbagliato');
    await bad.body?.cancel();

    const ok = await callFn('push', { type: 'INSERT', table: 'notifications', record }, { secret: FN_ENV.PUSH_WEBHOOK_SECRET });
    assertEquals(ok.status, 200, await ok.clone().text());
    await ok.body?.cancel();

    const expo = fake.received.filter((r) => r.path === '/expo');
    assert(expo.length >= 1, 'chiamata a Expo Push');
    const msgs = expo.flatMap((r) => JSON.parse(new TextDecoder().decode(r.body)) as { to: string; title: string; body: string; priority?: string; data?: { url?: string } }[]);
    const good = msgs.find((m) => m.to === 'ExponentPushToken[ok-t24]');
    assertEquals(good?.title, 'Nuovo turno');
    assertEquals(good?.body, 'VIP-A, Ven 27/11 07:30');
    assert(good?.priority !== 'high', 'priorità normale per shift_assigned');
    assertEquals(good?.data?.url, 'ephorax://turni/11111111-1111-1111-1111-111111111111');

    const web = fake.received.filter((r) => r.path === '/web/luca');
    assertEquals(web.length, 1, 'una Web Push');
    assertEquals(web[0]!.headers.get('content-encoding'), 'aes128gcm');
    assert((web[0]!.headers.get('authorization') ?? '').startsWith('vapid t='), 'firma VAPID');
    assertEquals(web[0]!.headers.get('urgency'), 'normal');

    assert(sql<{ pushed_at: string | null }>(`select pushed_at from notifications where id = '${n}'`)[0]!.pushed_at !== null, 'pushed_at impostato');
    assertEquals(sql(`select 1 from push_tokens where token = 'ExponentPushToken[INVALID-t24]'`).length, 0, 'token non valido cancellato');
    assertEquals(sql(`select 1 from push_tokens where token = 'ExponentPushToken[ok-t24]'`).length, 1, 'token valido resta');
  } finally {
    exec(`delete from push_tokens where profile_id = '${luca}'`);
    await fake.close();
  }
});

Deno.test('TC-366 [T-24] push: priorità alta per out_of_zone (11)', async () => {
  const giulia = uid('Giulia Bianchi');
  const fake = fakePushServer();
  try {
    exec(`delete from push_tokens where profile_id = '${giulia}'`);
    exec(`insert into push_tokens (profile_id, token, platform) values ('${giulia}', 'ExponentPushToken[giulia-t24]', 'android')`);
    const n = sql<{ id: string }>(`insert into notifications (profile_id, kind, payload)
      values ('${giulia}', 'out_of_zone', '{"name":"Luca Testa","distance":480,"project":"VIP-A"}') returning id`)[0]!.id;
    const record = sql(`select * from notifications where id = '${n}'`)[0];
    fake.received.length = 0;
    const ok = await callFn('push', { type: 'INSERT', table: 'notifications', record }, { secret: FN_ENV.PUSH_WEBHOOK_SECRET });
    assertEquals(ok.status, 200);
    await ok.body?.cancel();
    const m = fake.received.filter((r) => r.path === '/expo').flatMap((r) => JSON.parse(new TextDecoder().decode(r.body)) as { to: string; priority?: string; body: string }[])
      .find((x) => x.to === 'ExponentPushToken[giulia-t24]');
    assertEquals(m?.priority, 'high');
    assertEquals(m?.body, 'Luca Testa ha timbrato a 480 m su VIP-A');
  } finally {
    exec(`delete from push_tokens where profile_id = '${giulia}'`);
    await fake.close();
  }
});

Deno.test('D-79 [S-2b] push: sos sull APK solo dati con ring; sos_resolved con il messaggio che ferma lo squillo', async () => {
  const giulia = uid('Giulia Bianchi');
  const fake = fakePushServer();
  const sosId = '22222222-2222-2222-2222-222222222222';
  type Msg = { to: string; title?: string; body?: string; priority?: string; data?: Record<string, unknown> };
  const send = async (kind: string, payload: Record<string, unknown>): Promise<Msg[]> => {
    const n = sql<{ id: string }>(`insert into notifications (profile_id, kind, payload) values ('${giulia}', '${kind}', '${JSON.stringify(payload)}') returning id`)[0]!.id;
    const record = sql(`select * from notifications where id = '${n}'`)[0];
    fake.received.length = 0;
    const ok = await callFn('push', { type: 'INSERT', table: 'notifications', record }, { secret: FN_ENV.PUSH_WEBHOOK_SECRET });
    assertEquals(ok.status, 200);
    await ok.body?.cancel();
    return fake.received.filter((r) => r.path === '/expo').flatMap((r) => JSON.parse(new TextDecoder().decode(r.body)) as Msg[])
      .filter((x) => x.to === 'ExponentPushToken[giulia-s2b]');
  };
  try {
    exec(`delete from push_tokens where profile_id = '${giulia}'`);
    exec(`insert into push_tokens (profile_id, token, platform) values ('${giulia}', 'ExponentPushToken[giulia-s2b]', 'android')`);
    const sos = await send('sos', { name: 'Luca Testa', sos_id: sosId });
    assertEquals(sos.length, 1);
    assertEquals(sos[0]!.title, undefined, 'solo dati: niente titolo, la notifica la mostra il telefono');
    assertEquals(sos[0]!.priority, 'high');
    assertEquals(sos[0]!.data?.ring, true);
    assertEquals(sos[0]!.data?.sos_id, sosId);
    assertEquals(sos[0]!.data?.title, 'SOS');
    assertEquals(sos[0]!.data?.body, 'Luca Testa ha chiesto aiuto. Tocca per la posizione');
    assertEquals(sos[0]!.data?.url, `ephorax://sos/${sosId}`);

    const low = await send('sos_low', { name: 'Luca Testa', sos_id: sosId });
    assertEquals(low.length, 1);
    assertEquals(low[0]!.title, 'SOS', 'sos_low resta una notifica normale');
    assertEquals(low[0]!.data?.ring, undefined);

    const done = await send('sos_resolved', { name: 'Luca Testa', actor: 'Marco Polo', sos_id: sosId });
    assertEquals(done.length, 2);
    assertEquals(done[0]!.title, 'SOS chiuso');
    assertEquals(done[1]!.data, { kind: 'sos_stop', sos_id: sosId });
  } finally {
    exec(`delete from push_tokens where profile_id = '${giulia}'`);
    await fake.close();
  }
});
