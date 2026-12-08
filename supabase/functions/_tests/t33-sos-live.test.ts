// TC-449 [T-33] D-69 S-9 (D-75): Edge Function sos-live con un Cloudflare Realtime SFU finto (nessuna chiamata vera,
// nessuna credenziale vera). Si prova che il token resta nella funzione, che l'SFU si chiama solo dopo il sì delle RPC,
// e le chiamate giuste per pubblicare, guardare, rispondere, uscire e chiudere tutto alla chiusura dell'SOS.
// Gira senza lo stack locale: le RPC sono finte (le regole vere sono in supabase/tests/t33-sos-live.test.sql, TC-448).
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { AppError } from '../_shared/admin.ts';
import { Sfu, sfuFromEnv } from '../_shared/sfu.ts';
import { sosLive, type Rpc } from '../sos-live/handler.ts';

const SOS = '11111111-2222-3333-4444-555555555555';
const TOKEN = 'token-di-prova';

interface Call {
  method: string;
  path: string;
  auth: string | null;
  body: Record<string, unknown> | null;
}

function fakeSfu(opts: { trackError?: boolean } = {}) {
  const calls: Call[] = [];
  let n = 0;
  const f: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    calls.push({
      method: init?.method ?? 'GET',
      path: url.pathname,
      auth: new Headers(init?.headers).get('authorization'),
      body,
    });
    const json = (o: unknown) =>
      new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.pathname.endsWith('/sessions/new'))
      return new Response(JSON.stringify({ sessionId: `s${++n}` }), { status: 201 });
    if (url.pathname.endsWith('/tracks/new')) {
      const tracks = (body?.tracks ?? []) as { location: string; trackName: string }[];
      if (tracks[0]?.location === 'remote')
        return json({
          requiresImmediateRenegotiation: true,
          sessionDescription: { type: 'offer', sdp: 'v=0 offerta-sfu' },
          tracks: tracks.map((t, i) => ({ ...t, mid: String(i) })),
        });
      return json({
        sessionDescription: { type: 'answer', sdp: 'v=0 risposta-sfu' },
        tracks: tracks.map((t) => (opts.trackError ? { ...t, errorCode: 'bad' } : t)),
      });
    }
    return json({});
  };
  return { sfu: new Sfu({ appId: 'app-di-prova', token: TOKEN, base: 'https://sfu.invalid/v1', fetch: f }), calls };
}

function fakeRpc(answers: Record<string, Record<string, unknown> | null | AppError>) {
  const calls: string[] = [];
  const rpc: Rpc = async (fn) => {
    calls.push(fn);
    const a = answers[fn];
    if (a instanceof AppError) throw a;
    return a ?? null;
  };
  return { rpc, calls };
}

const json = async (r: Response) => (await r.json()) as { ok: boolean; data: Record<string, unknown> };
const offer = { type: 'offer', sdp: 'v=0 offerta-telefono' };

Deno.test(
  'TC-449 [T-33] S-9 publish: controllo, sessione SFU, tracce locali audio e video, token solo come Bearer',
  async () => {
    const { sfu, calls } = fakeSfu();
    const { rpc, calls: rpcs } = fakeRpc({
      sos_live_started: {
        live_at: 'x',
        close: [{ session_id: 'vecchia', tracks: [{ mid: '0', trackName: 'audio' }] }],
      },
    });
    const r = await json(
      await sosLive(
        { action: 'publish', sos_id: SOS, offer, mids: { audio: '0', video: '1' } },
        { rpc, sfu, fromDatabase: false },
      ),
    );
    assertEquals(r.data, { session_id: 's1', answer: { type: 'answer', sdp: 'v=0 risposta-sfu' } });
    assertEquals(rpcs, ['sos_live_publish_check', 'sos_live_started']);
    assertEquals(
      calls.map((c) => `${c.method} ${c.path}`),
      [
        'POST /v1/apps/app-di-prova/sessions/new',
        'POST /v1/apps/app-di-prova/sessions/s1/tracks/new',
        'PUT /v1/apps/app-di-prova/sessions/vecchia/tracks/close', // la diretta precedente si chiude
      ],
    );
    assert(calls.every((c) => c.auth === `Bearer ${TOKEN}`));
    assertEquals(calls[1]!.body, {
      sessionDescription: offer,
      tracks: [
        { location: 'local', mid: '0', trackName: 'audio' },
        { location: 'local', mid: '1', trackName: 'video' },
      ],
    });
    assertEquals(calls[2]!.body, { tracks: [{ mid: '0' }], force: true });
    // la risposta al telefono non contiene il token
    assert(!JSON.stringify(r).includes(TOKEN));
  },
);

Deno.test(
  "TC-449 [T-33] S-9 publish negato (non è chi l'ha mandato, SOS chiuso): nessuna chiamata all'SFU",
  async () => {
    for (const code of ['FORBIDDEN', 'INVALID_STATE'] as const) {
      const { sfu, calls } = fakeSfu();
      const { rpc } = fakeRpc({ sos_live_publish_check: new AppError(code) });
      const e = await assertRejects(
        () =>
          sosLive({ action: 'publish', sos_id: SOS, offer, mids: { audio: '0' } }, { rpc, sfu, fromDatabase: false }),
        AppError,
      );
      assertEquals(e.code, code);
      assertEquals(calls.length, 0);
    }
  },
);

Deno.test(
  'TC-449 [T-33] S-9 publish: SDP mancante o tracce mancanti → VALIDATION; SFU non configurato → INVALID_STATE',
  async () => {
    const { sfu } = fakeSfu();
    const { rpc } = fakeRpc({});
    for (const body of [
      { action: 'publish', sos_id: SOS, offer: { type: 'answer', sdp: 'x' }, mids: { audio: '0' } },
      { action: 'publish', sos_id: SOS, offer, mids: {} },
      { action: 'publish', sos_id: 'non-uuid', offer, mids: { audio: '0' } },
      { action: 'boh' },
    ]) {
      const e = await assertRejects(() => sosLive(body, { rpc, sfu, fromDatabase: false }), AppError);
      assertEquals(e.code, 'VALIDATION');
    }
    const e = await assertRejects(
      () =>
        sosLive(
          { action: 'publish', sos_id: SOS, offer, mids: { audio: '0' } },
          { rpc, sfu: null, fromDatabase: false },
        ),
      AppError,
    );
    assertEquals(e.code, 'INVALID_STATE');
  },
);

Deno.test(
  "TC-449 [T-33] S-9 publish con tracce rifiutate dall'SFU: sessione chiusa, niente diretta registrata",
  async () => {
    const { sfu, calls } = fakeSfu({ trackError: true });
    const { rpc, calls: rpcs } = fakeRpc({});
    await assertRejects(
      () => sosLive({ action: 'publish', sos_id: SOS, offer, mids: { audio: '0' } }, { rpc, sfu, fromDatabase: false }),
      AppError,
    );
    assertEquals(rpcs, ['sos_live_publish_check']);
    assert(calls.at(-1)!.path.endsWith('/sessions/s1/tracks/close'));
  },
);

Deno.test(
  "TC-449 [T-33] S-9 view: controllo, tracce remote della sessione di chi l'ha mandato, offerta al telefono",
  async () => {
    const { sfu, calls } = fakeSfu();
    const { rpc, calls: rpcs } = fakeRpc({
      sos_live_view_check: {
        session_id: 'pub',
        tracks: [
          { mid: '0', trackName: 'audio' },
          { mid: '1', trackName: 'video' },
        ],
      },
    });
    const r = await json(await sosLive({ action: 'view', sos_id: SOS }, { rpc, sfu, fromDatabase: false }));
    assertEquals(r.data, { session_id: 's1', offer: { type: 'offer', sdp: 'v=0 offerta-sfu' } });
    assertEquals(rpcs, ['sos_live_view_check', 'sos_live_viewer_started']);
    assertEquals(calls[1]!.body, {
      tracks: [
        { location: 'remote', sessionId: 'pub', trackName: 'audio' },
        { location: 'remote', sessionId: 'pub', trackName: 'video' },
      ],
    });
  },
);

Deno.test("TC-449 [T-33] S-9 view negato (non vede l'SOS, nessuna diretta): nessuna sessione SFU", async () => {
  for (const code of ['FORBIDDEN', 'INVALID_STATE'] as const) {
    const { sfu, calls } = fakeSfu();
    const { rpc } = fakeRpc({ sos_live_view_check: new AppError(code) });
    const e = await assertRejects(
      () => sosLive({ action: 'view', sos_id: SOS }, { rpc, sfu, fromDatabase: false }),
      AppError,
    );
    assertEquals(e.code, code);
    assertEquals(calls.length, 0);
  }
});

Deno.test('TC-449 [T-33] S-9 answer: renegotiate solo sulla propria sessione di chi guarda', async () => {
  const { sfu, calls } = fakeSfu();
  const ans = { type: 'answer', sdp: 'v=0 risposta-telefono' };
  const { rpc } = fakeRpc({ sos_live_session: { sos_id: SOS, role: 'viewer', tracks: [] } });
  await sosLive({ action: 'answer', session_id: 's9', answer: ans }, { rpc, sfu, fromDatabase: false });
  assertEquals(
    calls.map((c) => `${c.method} ${c.path}`),
    ['PUT /v1/apps/app-di-prova/sessions/s9/renegotiate'],
  );
  assertEquals(calls[0]!.body, { sessionDescription: ans });
  const other = fakeRpc({ sos_live_session: new AppError('FORBIDDEN') });
  const e = await assertRejects(
    () => sosLive({ action: 'answer', session_id: 's9', answer: ans }, { rpc: other.rpc, sfu, fromDatabase: false }),
    AppError,
  );
  assertEquals(e.code, 'FORBIDDEN');
  assertEquals(calls.length, 1);
});

Deno.test("TC-449 [T-33] S-9 leave e stop chiudono le tracce sull'SFU (force)", async () => {
  const { sfu, calls } = fakeSfu();
  const { rpc } = fakeRpc({
    sos_live_viewer_ended: { tracks: [{ mid: '0', trackName: 'audio' }] },
    sos_live_stop: {
      close: [
        {
          session_id: 'pub',
          tracks: [
            { mid: '0', trackName: 'audio' },
            { mid: '1', trackName: 'video' },
          ],
        },
      ],
    },
  });
  await sosLive({ action: 'leave', session_id: 's9' }, { rpc, sfu, fromDatabase: false });
  await sosLive({ action: 'stop', sos_id: SOS }, { rpc, sfu, fromDatabase: false });
  assertEquals(
    calls.map((c) => `${c.path} ${JSON.stringify(c.body)}`),
    [
      '/v1/apps/app-di-prova/sessions/s9/tracks/close {"tracks":[{"mid":"0"}],"force":true}',
      '/v1/apps/app-di-prova/sessions/pub/tracks/close {"tracks":[{"mid":"0"},{"mid":"1"}],"force":true}',
    ],
  );
});

Deno.test(
  "TC-449 [T-33] S-9 close solo dal database (header segreto): chiude tutte le sessioni dell'SOS chiuso",
  async () => {
    const { sfu, calls } = fakeSfu();
    const { rpc } = fakeRpc({});
    const sessions = [
      { session_id: 'pub', tracks: [{ mid: '0', trackName: 'audio' }] },
      { session_id: 'v1', tracks: [{ mid: '0', trackName: 'audio' }] },
    ];
    const e = await assertRejects(
      () => sosLive({ action: 'close', sessions }, { rpc, sfu, fromDatabase: false }),
      AppError,
    );
    assertEquals(e.code, 'FORBIDDEN');
    assertEquals(calls.length, 0);
    const r = await json(await sosLive({ action: 'close', sessions }, { rpc, sfu, fromDatabase: true }));
    assertEquals(r.data, { closed: 2 });
  },
);

Deno.test('TC-449 [T-33] S-9 sfuFromEnv: senza CF_REALTIME_APP_ID o CF_REALTIME_TOKEN niente SFU', () => {
  assertEquals(
    sfuFromEnv(() => undefined),
    null,
  );
  assertEquals(
    sfuFromEnv((k) => (k === 'CF_REALTIME_APP_ID' ? 'a' : undefined)),
    null,
  );
  assert(sfuFromEnv((k) => ({ CF_REALTIME_APP_ID: 'a', CF_REALTIME_TOKEN: 't' })[k]) instanceof Sfu);
});
