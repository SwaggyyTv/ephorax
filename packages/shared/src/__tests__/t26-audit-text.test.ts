// T-26: testi del registro (docs/13 TC-380; R-90). Chip "Su sé stesso" con self_decision (D-17).
import { describe, expect, test } from 'vitest';
import { auditText } from '../index';

const ACTIONS = [
  'shift.created', 'shift.tl_changed', 'shift.updated', 'shift.forced', 'shift.deleted', 'service.opened', 'service.closed_for',
  'service.closed', 'service.report_saved', 'tl.transferred', 'end.requested', 'end.confirmed', 'end.denied', 'end.cancelled',
  'punch.in', 'punch.rejected', 'oz.confirmed', 'oz.arrival_corrected', 'time_entry.corrected', 'swap.requested', 'swap.declined',
  'swap.blocked', 'swap.cancelled', 'swap.applied', 'month.closed', 'month.reopened', 'leave.requested', 'leave.cancelled',
  'leave.decided', 'leave.revoked', 'expense_report.decided', 'expense_report.sent', 'expense_report.reopened', 'expense.nudge',
  'expense.archive_purged', 'hours.exported', 'retention.purged', 'dog.status', 'sos.sent', 'sos.resolved', 'user.created',
  'user.deactivated', 'user.reactivated', 'user.mfa_reset', 'master.updated', 'settings.updated',
];

const P = {
  attore: 'Massimiliano', nome: 'Luca Testa', a: 'Giulia Bianchi', b: 'Sara Marini', n: 2, m: 5, k: 1, prima: '07:30-19:30',
  dopo: '08:00-20:00', ora: '07:31', motivo: 'Uscita dimenticata', progetto: 'VIP-A', mese: 'novembre 2026', dal: '03/12', al: '04/12',
  formato: 'Excel', cane: 'Zeus', tabella: 'Profilo', campi: 'telefono', chiave: 'retention_months', motivi: 'Non ha la certificazione K9',
};

describe('T-26 auditText', () => {
  for (const action of ACTIONS) {
    test(`TC-380 [T-26] ${action}: testo di R-90 con tutti i segnaposto sostituiti`, () => {
      const r = auditText({ action, params: P });
      expect(r.text.length).toBeGreaterThan(0);
      expect(r.text).not.toMatch(/[{}]/);
    });
  }

  const EXACT: [string, string][] = [
    ['shift.created', 'Turno creato da Massimiliano'],
    ['shift.tl_changed', 'Team leader cambiato da Giulia Bianchi a Sara Marini (Massimiliano)'],
    ['shift.forced', 'Salvato forzando 2 avvisi (Massimiliano)'],
    ['service.closed_for', 'Turno chiuso per 2 operatori da Massimiliano'],
    ['tl.transferred', 'Ruolo di team leader trasferito da Giulia Bianchi a Sara Marini'],
    ['end.requested', 'Luca Testa ha chiesto di terminare il turno'],
    ['end.confirmed', 'Massimiliano ha confermato la fine turno di Luca Testa'],
    ['end.denied', 'Massimiliano ha chiesto a Luca Testa di restare in servizio'],
    ['oz.confirmed', 'Fuori zona confermato per Luca Testa: era sul punto'],
    ['oz.arrival_corrected', 'Arrivo di Luca Testa corretto alle 07:31 da Massimiliano'],
    ['time_entry.corrected', 'Correzione di Luca Testa (VIP-A): Uscita dimenticata. Fatta da Massimiliano'],
    ['swap.applied', 'Cambio concordato: Giulia Bianchi → Sara Marini'],
    ['leave.revoked', 'Ferie 03/12 - 04/12 di Luca Testa annullate da Massimiliano: Uscita dimenticata'],
    ['hours.exported', 'Ore di novembre 2026 esportate da Massimiliano (Excel)'],
    ['retention.purged', 'Dati di novembre 2026 cancellati dopo 18 mesi: 2 timbrature, 5 messaggi, 1 SOS'],
    ['user.mfa_reset', 'Autenticazione a due fattori di Luca Testa azzerata da Massimiliano'],
    ['settings.updated', 'Parametro retention_months: 07:30-19:30 → 08:00-20:00 (Massimiliano)'],
  ];
  for (const [action, text] of EXACT) {
    test(`TC-380 [T-26] ${action} → "${text}"`, () => {
      expect(auditText({ action, params: P }).text).toBe(text);
    });
  }

  test('TC-380 [T-26] self_decision → chip "Su sé stesso" (D-17)', () => {
    expect(auditText({ action: 'leave.decided', params: { ...P, esito: 'approvate' }, selfDecision: true }).selfDecision).toBe(true);
    expect(auditText({ action: 'leave.decided', params: { ...P, esito: 'approvate' } }).selfDecision).toBe(false);
  });
});
