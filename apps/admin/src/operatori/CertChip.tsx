// Chip di una certificazione (09 A-05): verde senza scadenza, grigio valida, ambra "scade 30/11", rosso "scaduto".
// data-status = esito di certStatus (TC-287, TC-288); il colore lo dà il CSS da data-status.
import { t, TID } from '@ephorax/shared';
import { chipOf, type Cert } from './data';

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function certLabel(code: string, labels: Record<string, string>): string {
  return labels[code] ?? t(`admin.operatori.certDefaults.${code}`);
}

export function CertChip({ cert, label, today }: { cert: Cert; label: string; today: string }) {
  const status = chipOf(cert, today);
  const extra =
    status === 'expiring'
      ? t('admin.operatori.certExpires', { date: ddmm(cert.expires_on!) })
      : status === 'expired'
        ? t('admin.operatori.certExpired')
        : null;
  return (
    <span className="chip cert-chip" data-status={status} data-testid={TID.certChip(cert.cert_code)}>
      {label}
      {extra ? <span className="chip-extra"> · {extra}</span> : null}
    </span>
  );
}
