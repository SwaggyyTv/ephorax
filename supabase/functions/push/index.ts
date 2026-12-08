// push (07; 11; D-02, D-29). T-24, TC-366.
// Chiamata dal trigger notifications_push (pg_net) con l'header x-webhook-secret = PUSH_WEBHOOK_SECRET.
// Legge i token del destinatario e manda: Expo Push per Android (APK), Web Push con VAPID per la PWA (`data.url`).
// Titolo, testo e link da notify.gen.ts (copia di packages/shared/src/domain/notify.ts e dei testi di it.json).
// Imposta pushed_at; cancella i token che i servizi dicono non più validi.
// T-32 (11 chat_message): il trigger chat_messages_push manda `{ type: 'CHAT', chat: { recipients, payload } }` senza
// righe in notifications; stessa consegna a tutti i destinatari, nessun pushed_at.
import { notificationContentWith, TEXTS } from '../_shared/notify.gen.ts';
import { sendWebPush } from '../_shared/webpush.ts';
import { serviceClient } from '../_shared/admin.ts';

interface Notification {
  id: string;
  profile_id: string;
  kind: string;
  payload: Record<string, unknown>;
}
interface Token {
  token: string;
  platform: 'android' | 'ios' | 'web';
  web_keys: { p256dh: string; auth: string } | null;
}

// 11, colonna Priorità: alta (e critica per sos) → priorità high su Expo, urgency high su Web Push
const HIGH = new Set([
  'service_opened',
  'out_of_zone',
  'end_requested',
  'end_denied',
  'tl_transferred',
  'overtime_reminder',
  'leave_revoked',
  'sos',
  'sos_resolved',
  'backup_missing',
]);
// kind senza suono (D-59)
const QUIET = new Set(['cert_expiring_summary']);
// kind con una schermata diversa per gli admin (11: "admin `ore`", "admin `operatori/{id}`")
const ADMIN_LINK = new Set(['out_of_zone', 'cert_expiring']);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Confronto a tempo costante dell'header segreto. */
function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function deliver(tokens: Token[], kind: string, payload: Record<string, unknown>, notificationId: string | null) {
  const high = HIGH.has(kind);
  const dead: string[] = [];
  let sent = 0;

  // ---------- Android: Expo Push (D-02) ----------
  const expo = tokens.filter((t) => t.platform !== 'web');
  if (expo.length) {
    const c = notificationContentWith(TEXTS, kind, payload, 'android');
    const data = { url: c.url, kind: kind, notification_id: notificationId };
    const sosId = payload.sos_id ? String(payload.sos_id) : null;
    // D-79 (S-2b): l'SOS a piena intensità arriva come messaggio di soli dati; sul telefono un task in background
    // (anche ad app chiusa) mostra la notifica a schermo intero che squilla 60 s con Accetta/Rifiuta.
    // sos_resolved: oltre alla notifica, un messaggio di soli dati che ferma lo squillo.
    const items = expo.flatMap((t) => {
      if (kind === 'sos')
        return [{ token: t.token, msg: { to: t.token, priority: 'high', data: { ...data, ring: true, sos_id: sosId, title: c.title, body: c.body } } }];
      const msg = {
        to: t.token,
        title: c.title,
        body: c.body,
        priority: high ? 'high' : 'default',
        // D-59: il riepilogo delle scadenze non è invasivo, senza suono (canale "quiet")
        sound: QUIET.has(kind) ? null : 'default',
        channelId: high ? 'high' : QUIET.has(kind) ? 'quiet' : 'default',
        data,
      };
      const out = [{ token: t.token, msg: msg as Record<string, unknown> }];
      if (kind === 'sos_resolved' && sosId)
        out.push({ token: t.token, msg: { to: t.token, priority: 'high', data: { kind: 'sos_stop', sos_id: sosId } } });
      return out;
    });
    const messages = items.map((x) => x.msg);
    const auth = Deno.env.get('EXPO_ACCESS_TOKEN');
    const res = await fetch(Deno.env.get('EXPO_PUSH_URL') ?? 'https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        ...(auth ? { authorization: `Bearer ${auth}` } : {}),
      },
      body: JSON.stringify(messages),
    });
    const r = (await res.json().catch(() => ({}))) as { data?: { status: string; details?: { error?: string } }[] };
    (r.data ?? []).forEach((x, i) => {
      if (x.status === 'ok') sent++;
      else if (x.details?.error === 'DeviceNotRegistered' && !dead.includes(items[i]!.token)) dead.push(items[i]!.token);
    });
  }

  // ---------- PWA: Web Push con VAPID; ogni push mostra una notifica (11: niente push silenziose) ----------
  const web = tokens.filter((t) => t.platform === 'web' && t.web_keys);
  if (web.length) {
    const appUrl = Deno.env.get('APP_URL') ?? Deno.env.get('NEXT_PUBLIC_APP_URL') ?? '';
    const c = notificationContentWith(TEXTS, kind, payload, 'web', appUrl);
    const vapid = {
      publicKey: Deno.env.get('VAPID_PUBLIC_KEY') ?? '',
      privateKey: Deno.env.get('VAPID_PRIVATE_KEY') ?? '',
      subject: Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.invalid',
    };
    const msg = JSON.stringify({
      title: c.title,
      body: c.body,
      url: c.url,
      ...(QUIET.has(kind) ? { silent: true } : {}),
      data: { url: c.url, kind: kind, notification_id: notificationId },
    });
    for (const t of web) {
      const res = await sendWebPush({ endpoint: t.token, keys: t.web_keys! }, msg, vapid, {
        urgency: high ? 'high' : 'normal',
      }).catch(() => null);
      if (!res) continue;
      if (res.ok) sent++;
      else if (res.status === 404 || res.status === 410) dead.push(t.token);
    }
  }

  return { sent, dead };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false, error: { code: 'VALIDATION' } }, 405);
  if (!sameSecret(req.headers.get('x-webhook-secret') ?? '', Deno.env.get('PUSH_WEBHOOK_SECRET') ?? ''))
    return json({ ok: false, error: { code: 'NOT_AUTHENTICATED' } }, 401);
  const body = (await req.json().catch(() => ({}))) as {
    record?: Notification;
    chat?: { message_id: string; recipients: string[]; payload: Record<string, unknown> };
  };
  if (body.chat) {
    const c = body.chat;
    if (!Array.isArray(c.recipients) || !c.payload) return json({ ok: false, error: { code: 'VALIDATION' } }, 400);
    const db = serviceClient();
    const { data: tokens } = c.recipients.length
      ? await db.from('push_tokens').select('token, platform, web_keys').in('profile_id', c.recipients)
      : { data: [] };
    const r = await deliver((tokens ?? []) as Token[], 'chat_message', c.payload, null);
    if (r.dead.length) await db.from('push_tokens').delete().in('token', r.dead);
    return json({ ok: true, data: { sent: r.sent, removed: r.dead.length } });
  }
  const n = body.record;
  if (!n?.id || !n.profile_id || !n.kind) return json({ ok: false, error: { code: 'VALIDATION' } }, 400);

  const db = serviceClient();
  const [{ data: tokens }, { data: prof }] = await Promise.all([
    db.from('push_tokens').select('token, platform, web_keys').eq('profile_id', n.profile_id),
    db.from('profiles').select('system_role').eq('id', n.profile_id).maybeSingle(),
  ]);
  const payload: Record<string, unknown> = { ...(n.payload ?? {}) };
  if (ADMIN_LINK.has(n.kind) && prof?.system_role === 'admin') payload.to_admin = true;
  if (n.kind === 'overtime_reminder' && payload.shift_id) {
    const { data: a } = await db
      .from('shift_assignments')
      .select('is_team_leader')
      .eq('shift_id', String(payload.shift_id))
      .eq('profile_id', n.profile_id)
      .maybeSingle();
    payload.is_tl = a?.is_team_leader === true;
  }
  const { sent, dead } = await deliver((tokens ?? []) as Token[], n.kind, payload, n.id);
  if (dead.length) await db.from('push_tokens').delete().in('token', dead);
  await db.from('notifications').update({ pushed_at: new Date().toISOString() }).eq('id', n.id);
  return json({ ok: true, data: { sent, removed: dead.length } });
});
