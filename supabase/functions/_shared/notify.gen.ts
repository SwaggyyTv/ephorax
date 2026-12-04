// GENERATO da scripts/gen-push-content.mjs: non modificare a mano (fonte: packages/shared/src/domain/notify.ts, it.json).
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

export const TEXTS: NotificationTexts = {
  "kind": {
    "title": "Titolo (it)",
    "body": "Testo (it)"
  },
  "shift_assigned": {
    "title": "Nuovo turno",
    "body": "{{project}}, {{day}} {{start}}"
  },
  "shift_changed": {
    "title": "Turno modificato",
    "body": "{{project}}, {{day}}: {{change}}"
  },
  "shift_deleted": {
    "title": "Turno rimosso",
    "body": "{{project}}, {{day}} {{start}}"
  },
  "service_opened": {
    "title": "Servizio aperto",
    "body": "{{tl}} ha aperto {{project}}. Puoi timbrare"
  },
  "out_of_zone": {
    "title": "Timbratura fuori zona",
    "body": "{{name}} ha timbrato a {{distance}} m su {{project}}"
  },
  "end_requested": {
    "title": "Richiesta di fine turno",
    "body": "{{name}} chiede di terminare su {{project}}"
  },
  "end_confirmed": {
    "title": "Fine turno confermata",
    "body": "Il report del turno è pronto"
  },
  "end_denied": {
    "title": "Resta in servizio",
    "body": "Il team leader ti chiede di restare in servizio"
  },
  "tl_transferred": {
    "title": "Sei il team leader",
    "body": "{{from}} ti ha passato {{project}}"
  },
  "overtime_reminder": {
    "title": "Hai finito?",
    "body": "{{project}} doveva finire alle {{end}}"
  },
  "clock_skew": {
    "title": "Orario del telefono anomalo",
    "body": "{{name}}: scarto di {{minutes}} minuti"
  },
  "swap_requested": {
    "title": "Richiesta di cambio turno",
    "body": "{{from}} ti chiede di prendere {{project}}, {{day}}"
  },
  "swap_applied": {
    "title": "Cambio applicato",
    "body": "{{project}} {{day}}: {{from}} → {{to}}"
  },
  "swap_cancelled": {
    "title": "Cambio annullato",
    "body": "{{project}} {{day}}: il turno è cambiato o è iniziato"
  },
  "punch_rejected": {
    "title": "Timbratura non accettata",
    "body": "{{name}}: {{reason}}"
  },
  "expense_late": {
    "title": "Spesa dopo l'invio",
    "body": "{{name}} ha una spesa di {{month}} arrivata dopo l'invio della nota"
  },
  "leave_requested": {
    "title": "Richiesta di ferie",
    "body": "{{name}}: {{from}} - {{to}}"
  },
  "leave_decided": {
    "title": "Ferie approvate / rifiutate",
    "body": "{{from}} - {{to}}",
    "title_approved": "Ferie approvate",
    "title_rejected": "Ferie rifiutate"
  },
  "leave_revoked": {
    "title": "Ferie annullate",
    "body": "{{from}} - {{to}}, annullate da {{admin}}: {{reason}}"
  },
  "expense_report_sent": {
    "title": "Nota spese inviata",
    "body": "{{name}}: {{total}}"
  },
  "expense_report_decided": {
    "title": "Nota spese approvata / rifiutata",
    "body": "{{approved}} di {{total}} / Motivo: {{reason}}",
    "title_approved": "Nota spese approvata",
    "title_rejected": "Nota spese rifiutata",
    "body_approved": "{{approved}} di {{total}}",
    "body_rejected": "Motivo: {{reason}}"
  },
  "expense_nudge": {
    "title": "Invia la nota spese",
    "body": "{{admin}} ti chiede di inviare la nota di {{month}}"
  },
  "expense_reminder": {
    "title": "Nota spese di {{month}}",
    "body": "Hai {{count}} spese da inviare"
  },
  "cert_expiring": {
    "title": "Certificazione in scadenza",
    "body": "{{cert}} di {{name}} scade il {{date}}"
  },
  "cert_expiring_summary": {
    "title": "Certificazioni in scadenza",
    "body": "{{count}} scadenze nei prossimi {{days}} giorni"
  },
  "sos_low": {
    "title": "SOS",
    "body": "{{name}} ha chiesto aiuto. Tocca per la posizione"
  },
  "sos": {
    "title": "SOS",
    "body": "{{name}} ha chiesto aiuto. Tocca per la posizione (in ritardo: \"inviato alle {{time}}\")",
    "body_now": "{{name}} ha chiesto aiuto. Tocca per la posizione",
    "body_late": "{{name}} ha chiesto aiuto, inviato alle {{time}}. Tocca per la posizione"
  },
  "sos_resolved": {
    "title": "SOS gestito",
    "body": "{{actor}} si sta occupando dell'SOS di {{name}} (a chi l'ha mandato: \"{{actor}} si sta occupando del tuo SOS\")",
    "body_other": "{{actor}} si sta occupando dell'SOS di {{name}}",
    "body_self": "{{actor}} si sta occupando del tuo SOS"
  },
  "storage_low": {
    "title": "Spazio quasi finito",
    "body": "Restano circa {{days}} giorni: scarica gli archivi e libera lo spazio"
  },
  "retention_blocked": {
    "title": "Ore da esportare",
    "body": "Le ore di {{month}} non sono state esportate: esportale prima della cancellazione automatica (R-95)"
  },
  "backup_missing": {
    "title": "Backup non riuscito",
    "body": "Nessun backup riuscito da {{hours}} ore. Controlla il job di backup su GitHub"
  },
  "chat_message": {
    "title": "{{channel}}",
    "body": "{{author}}: {{text}} (max 100 caratteri)",
    "body_text": "{{author}}: {{text}}"
  },
  "swap_declined": {
    "title": "Cambio rifiutato",
    "body": "{{to}} ha rifiutato"
  },
  "swap_blocked": {
    "title": "Cambio non possibile",
    "body": "{{reasons}}"
  }
};
