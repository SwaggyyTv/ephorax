'use client';
// A-05 Operatori (09): tabella Nome (+ Non attivo), Ruolo, K9, Cane, Certificazioni; riga cliccabile → A-06.
// La stessa tabella, con email e azioni, serve ad A-13 Utenti (`extra`). T-10.
import { t } from '@ephorax/shared';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { CertChip, certLabel } from './CertChip';
import type { CertType, Dog, Operator } from './data';

export function dogText(op: Operator, dogs: Dog[]): string {
  const own = dogs.find((d) => d.ownership === 'personal' && d.owner_id === op.id);
  if (own) return t('admin.operatori.personal', { name: own.name });
  return op.is_k9 ? t('admin.operatori.poolDogs') : '-';
}

export function OperatorsTable({
  ops,
  dogs,
  types,
  today,
  showEmail,
  extra,
}: {
  ops: Operator[];
  dogs: Dog[];
  types: CertType[];
  today: string;
  showEmail?: boolean;
  extra?: (op: Operator) => ReactNode;
}) {
  const router = useRouter();
  const labels = Object.fromEntries(types.map((c) => [c.code, c.label_it]));
  const open = (id: string) => router.push(`/operatori/scheda/?id=${id}`);
  return (
    <table className="table">
      <thead>
        <tr>
          <th>{t('admin.operatori.name')}</th>
          {showEmail ? <th>{t('admin.operatori.email')}</th> : null}
          <th>{t('admin.operatori.roleCol')}</th>
          <th>{t('admin.operatori.k9')}</th>
          <th>{t('admin.operatori.dog')}</th>
          <th>{t('admin.operatori.certs')}</th>
          {extra ? <th /> : null}
        </tr>
      </thead>
      <tbody>
        {ops.map((op) => (
          <tr key={op.id} className="row-link" onClick={() => open(op.id)}>
            <td>
              <a
                href={`/operatori/scheda/?id=${op.id}`}
                onClick={(e) => {
                  e.preventDefault();
                }}
              >
                {op.legal_name}
              </a>
              {!op.active ? <span className="chip chip-muted">{t('admin.operatori.inactive')}</span> : null}
            </td>
            {showEmail ? <td className="muted">{op.email}</td> : null}
            <td>{t(`roles.${op.system_role}`)}</td>
            <td>{op.is_k9 ? t('admin.operatori.k9') : '-'}</td>
            <td>{dogText(op, dogs)}</td>
            <td>
              <div className="chips">
                {[...op.certs]
                  .sort((a, b) => a.cert_code.localeCompare(b.cert_code))
                  .map((c) => (
                    <CertChip key={c.cert_code} cert={c} label={certLabel(c.cert_code, labels)} today={today} />
                  ))}
              </div>
            </td>
            {extra ? (
              <td className="row-actions" onClick={(e) => e.stopPropagation()}>
                {extra(op)}
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
