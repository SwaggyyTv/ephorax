// 11 Notifiche: titolo, testo e link di ogni kind (T-24, TC-365). Nessun import: la funzione `push` ne usa una copia
// generata da `node scripts/gen-push-content.mjs` (supabase/functions/_shared/notify.gen.ts), così i testi restano gli stessi.

// 11: percorso del deep link per kind. `admin` = la notifica va a un admin (colonna "admin …" della tabella di 11).
function notificationPath(kind: string, p: Record<string, unknown>): string | null {
  const shift = p.shift_id ? `turni/${String(p.shift_id)}` : 'turni';
  const admin = p.to_admin === true;
  switch (kind) {
    case 'shift_assigned':
    case 'shift_changed':
    case 'swap_requested':
    case 'swap_applied':
    case 'swap_declined':
    case 'swap_blocked':
      return shift;
    case 'shift_deleted':
    case 'swap_cancelled':
    case 'leave_decided':
    case 'leave_revoked':
      return 'turni';
    case 'service_opened':
    case 'end_confirmed':
    case 'end_denied':
      return 'timbra';
    case 'out_of_zone':
      return admin ? 'ore' : 'servizio';
    case 'end_requested':
    case 'tl_transferred':
      return 'servizio';
    case 'overtime_reminder':
      return p.is_tl === true ? 'servizio' : 'timbra';
    case 'clock_skew':
    case 'punch_rejected':
    case 'retention_blocked':
      return 'ore';
    case 'expense_late':
    case 'storage_low':
    case 'expense_report_decided':
    case 'expense_nudge':
    case 'expense_reminder':
      return 'spese';
    case 'leave_requested':
    case 'expense_report_sent':
      return 'approva';
    case 'cert_expiring_summary': // D-59: riepilogo settimanale, solo agli admin
      return 'operatori';
    case 'cert_expiring':
      return admin && p.profile_id ? `operatori/${String(p.profile_id)}` : 'altro/certificazioni';
    case 'sos':
    case 'sos_low':
    case 'sos_resolved':
      return p.sos_id ? `sos/${String(p.sos_id)}` : null;
    case 'chat_message':
      return p.channel_id ? `chat/${String(p.channel_id)}` : 'chat';
    default:
      return null;
  }
}

const CHAT_MAX = 100;

export type NotificationTexts = Record<string, Record<string, string>>;

const fill = (s: string | undefined, v: Record<string, string | number>) =>
  (s ?? '').replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in v ? String(v[k]) : m));

/** 11: titolo, testo e link di una notifica con i testi dati (it.json → notifications). */
export function notificationContentWith(
  texts: NotificationTexts,
  kind: string,
  payload: Record<string, unknown>,
  platform: 'android' | 'web',
  appUrl?: string,
): { title: string; body: string; url: string | null } {
  const v: Record<string, string | number> = {};
  for (const [k, x] of Object.entries(payload)) if (typeof x === 'string' || typeof x === 'number') v[k] = x;
  const tx = texts[kind] ?? {};
  const t = (k: string, vars: Record<string, string | number>) => fill(tx[k], vars);
  let title = t('title', v);
  let body = t('body', v);
  if (kind === 'leave_decided') title = t(payload.approved === false ? 'title_rejected' : 'title_approved', v);
  if (kind === 'expense_report_decided') {
    const rejected = payload.status === 'rejected';
    title = t(rejected ? 'title_rejected' : 'title_approved', v);
    body = t(rejected ? 'body_rejected' : 'body_approved', v);
  }
  // SOS e chat: solo nomi e nome in codice, mai luoghi o coordinate (11 Regole)
  // 11: il testo di sos ha le due varianti in una riga; nella push va solo quella giusta
  // sos_low (D-69): SOS di chi è fuori turno a chi è fuori servizio, stessi testi come notifica normale
  if (kind === 'sos' || kind === 'sos_low') {
    const sos = texts.sos ?? {};
    title = fill(sos.title, v);
    body = fill(sos[payload.delayed === true && payload.time ? 'body_late' : 'body_now'], v);
  }
  if (kind === 'sos_resolved') body = t(payload.self === true ? 'body_self' : 'body_other', v);
  if (kind === 'chat_message') {
    const text = String(payload.text ?? '');
    body = t('body_text', { ...v, text: text.length > CHAT_MAX ? `${text.slice(0, CHAT_MAX)}…` : text });
  }
  const path = notificationPath(kind, payload);
  const url =
    path === null ? null : platform === 'web' ? `${(appUrl ?? '').replace(/\/$/, '')}/${path}` : `ephorax://${path}`;
  return { title, body, url };
}
