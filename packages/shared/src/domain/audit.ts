// R-90 / R-91: testi del registro e della cronologia del turno. Funzione pura: i testi arrivano da it.json (audit.text).
// La stessa tabella è copiata in SQL da scripts/gen-audit-sql.mjs (audit_template), così shift_history dà lo stesso testo.
// Un'azione con più testi (es. shift.updated, leave.decided) ha un oggetto: `params.variant` sceglie, altrimenti il primo.
export type AuditTexts = { [k: string]: string | AuditTexts };

export function auditTemplate(texts: AuditTexts, action: string, variant?: string): string {
  let node: string | AuditTexts | undefined = texts;
  for (const part of action.split('.')) node = typeof node === 'object' ? node[part] : undefined;
  if (typeof node === 'string') return node;
  if (node && typeof node === 'object') {
    const pick = (variant && node[variant]) || Object.values(node)[0];
    return typeof pick === 'string' ? pick : '';
  }
  return action;
}

/** {{chiave}} → valore; i segnaposto senza valore spariscono (mai graffe nel testo). */
export const fillAudit = (tpl: string, params: Record<string, unknown>) =>
  tpl
    .replace(/\{\{(\w+)\}\}/g, (_m, k: string) => {
      const v = params[k];
      return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();

export function auditTextWith(
  texts: AuditTexts,
  row: { action: string; params: Record<string, unknown>; selfDecision?: boolean },
): { text: string; selfDecision: boolean } {
  const variant = typeof row.params.variant === 'string' ? row.params.variant : undefined;
  return {
    text: fillAudit(auditTemplate(texts, row.action, variant), row.params),
    selfDecision: row.selfDecision === true || row.params.self_decision === true,
  };
}
