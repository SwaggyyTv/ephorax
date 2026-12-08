// Funzioni di dominio usate dai test di T-10, T-13, T-24, T-26, T-30 (contratto in sviluppo/DECISIONI.md).
// Tutte scritte dal loro ticket.
import it from '../../i18n/it.json';
import { auditTextWith, type AuditTexts } from './audit';
import { notificationContentWith, type NotificationTexts } from './notify';
export { auditTemplate, fillAudit, type AuditTexts } from './audit';

export type CertStatus = 'none' | 'valid' | 'expiring' | 'expired';
/** A-05, M-20: stato del chip. `expiresOn` e `today` sono date locali 'YYYY-MM-DD'. */
export function certStatus(expiresOn: string | null, today: string): CertStatus {
  // T-10, TC-288. Senza scadenza: nessuno stato. Scade oggi: vale ancora (expiring). Entro 30 giorni (R-82): expiring.
  if (!expiresOn) return 'none';
  const days = (Date.parse(`${expiresOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000;
  if (days < 0) return 'expired';
  return days <= CERT_EXPIRING_DAYS ? 'expiring' : 'valid';
}
/** R-82: una certificazione "sta per scadere" nei 30 giorni prima della scadenza. */
export const CERT_EXPIRING_DAYS = 30;

/** R-12: cane preselezionato quando si aggiunge una persona al turno. */
export function defaultDogFor(
  person: { id: string; personalDogId: string | null },
  shift: { requiresK9: boolean },
): string | null {
  // il suo cane personale, solo se il turno richiede il K9; si può togliere
  return shift.requiresK9 ? person.personalDogId : null;
}

export type PushPlatform = 'android' | 'web';

/** 11: titolo, testo e link di una notifica. `appUrl` è l'indirizzo della PWA (solo web). T-24, TC-365. */
export function notificationContent(
  kind: string,
  payload: Record<string, unknown>,
  platform: PushPlatform,
  appUrl?: string,
): { title: string; body: string; url: string | null } {
  return notificationContentWith(it.notifications as NotificationTexts, kind, payload, platform, appUrl);
}

/** R-90: testo di una riga del registro. `params` sono i segnaposto della tabella. */
export function auditText(row: { action: string; params: Record<string, string | number>; selfDecision?: boolean }): {
  text: string;
  selfDecision: boolean;
} {
  return auditTextWith(it.audit.text as AuditTexts, row);
}

/** R-76: totali di una nota spese, in centesimi. */
export function totals(
  rows: { amountCents: number; status: 'draft' | 'sent' | 'approved' | 'rejected'; vipAdvance: boolean }[],
): { reimburseCents: number; invoiceCents: number } {
  // T-30, TC-387: solo le righe approvate; con l'anticipo VIP vanno fatturate al VIP, le altre rimborsate (R-76)
  let reimburseCents = 0;
  let invoiceCents = 0;
  for (const r of rows) {
    if (r.status !== 'approved') continue;
    if (r.vipAdvance) invoiceCents += r.amountCents;
    else reimburseCents += r.amountCents;
  }
  return { reimburseCents, invoiceCents };
}

/** 02 Foto scontrino: lato lungo massimo e qualità JPEG. */
export const RECEIPT_MAX_SIDE = 1600;
export const RECEIPT_QUALITY = 0.7;

/** 02 Foto scontrino: dimensioni e qualità del JPEG da caricare. */
export function compressReceipt(size: { width: number; height: number }): {
  width: number;
  height: number;
  quality: number;
  format: 'jpeg';
} {
  // T-30, TC-387: lato lungo 1600 px, mai ingrandire
  const k = Math.min(1, RECEIPT_MAX_SIDE / Math.max(size.width, size.height));
  return { width: Math.round(size.width * k), height: Math.round(size.height * k), quality: RECEIPT_QUALITY, format: 'jpeg' };
}
export * from './authLink';
