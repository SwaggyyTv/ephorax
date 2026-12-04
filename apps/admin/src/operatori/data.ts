// Dati di A-05, A-06 e A-13 Utenti (09). Letture con la sessione dell'admin (RLS); modifiche dirette alle anagrafiche
// (salvataggio al cambio campo, registro `master.updated` dal trigger audit_master_data); utenti e accesso solo dalle
// Edge Functions invite-user, set-user-active, reset-mfa (07). T-10.
import { certStatus, formatRome, type CertStatus } from '@ephorax/shared';
import { supabase } from '../supabase';

export interface CertType {
  code: string;
  label_it: string;
  has_expiry: boolean;
}
export interface Cert {
  cert_code: string;
  expires_on: string | null;
}
export interface Dog {
  id: string;
  name: string;
  ownership: 'personal' | 'pool';
  owner_id: string | null;
  active: boolean;
}
export interface Operator {
  id: string;
  full_name: string; // nome mostrato nell'app (D-64.2): nome in codice o "Cognome N."
  first_name: string;
  last_name: string;
  alias: string | null;
  legal_name: string; // nome completo: solo qui (A-05/A-06) e nei documenti esterni (D-64.2 N2)
  email: string;
  phone: string | null;
  system_role: 'admin' | 'operator';
  works_shifts: boolean;
  is_k9: boolean;
  active: boolean;
  certs: Cert[];
}

/** Oggi nel fuso di Roma ('YYYY-MM-DD'), per lo stato dei chip (A-05, R-82). */
export const todayRome = () => formatRome(new Date(), 'yyyy-MM-dd');

export async function loadCertTypes(): Promise<CertType[]> {
  const { data, error } = await supabase().from('certification_types').select('code, label_it, has_expiry').order('code');
  if (error) throw error;
  return data as CertType[];
}

export async function loadOperators(): Promise<Operator[]> {
  const { data, error } = await supabase()
    .from('profiles')
    .select('id, full_name, first_name, last_name, alias, legal_name, email, phone, system_role, works_shifts, is_k9, active, certs:operator_certifications(cert_code, expires_on)')
    .order('last_name')
    .order('first_name');
  if (error) throw error;
  return data as Operator[];
}

export async function loadOperator(id: string): Promise<Operator | null> {
  const { data, error } = await supabase()
    .from('profiles')
    .select('id, full_name, first_name, last_name, alias, legal_name, email, phone, system_role, works_shifts, is_k9, active, certs:operator_certifications(cert_code, expires_on)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data as Operator | null;
}

export async function loadDogs(): Promise<Dog[]> {
  const { data, error } = await supabase().from('dogs').select('id, name, ownership, owner_id, active').order('name');
  if (error) throw error;
  return data as Dog[];
}

/** Turni futuri della persona (A-06: avviso prima di disattivare). */
export async function countFutureShifts(profileId: string): Promise<number> {
  const { count, error } = await supabase()
    .from('shift_assignments')
    .select('shift_id, shifts!inner(starts_at, deleted_at)', { count: 'exact', head: true })
    .eq('profile_id', profileId)
    .gt('shifts.starts_at', new Date().toISOString())
    .is('shifts.deleted_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function updateProfile(id: string, patch: Partial<Pick<Operator, 'first_name' | 'last_name' | 'alias' | 'phone' | 'system_role' | 'works_shifts'>>) {
  const { error } = await supabase().from('profiles').update(patch).eq('id', id);
  if (error) throw error;
}

/** Certificazione posseduta o no; con scadenza se il tipo la prevede (check_cert_expiry). */
export async function setCert(profileId: string, code: string, held: boolean, expiresOn: string | null) {
  const db = supabase().from('operator_certifications');
  if (!held) {
    const { error } = await db.delete().eq('profile_id', profileId).eq('cert_code', code);
    if (error) throw error;
    return;
  }
  const { error } = await db.upsert({ profile_id: profileId, cert_code: code, expires_on: expiresOn }, { onConflict: 'profile_id,cert_code' });
  if (error) throw error;
}

/** Cane personale (A-06): il cane scelto diventa personale della persona, quello di prima torna al pool. */
export async function setPersonalDog(profileId: string, dogId: string | null, current: string | null) {
  if (current === dogId) return;
  if (current) {
    const { error } = await supabase().from('dogs').update({ ownership: 'pool', owner_id: null }).eq('id', current);
    if (error) throw error;
  }
  if (dogId) {
    const { error } = await supabase().from('dogs').update({ ownership: 'personal', owner_id: profileId }).eq('id', dogId);
    if (error) throw error;
  }
}

/** Errore di una Edge Function { ok: false, error: { code } } → codice di 07. */
async function fnError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response }).context;
  if (ctx && typeof ctx.json === 'function') {
    const j = (await ctx.json().catch(() => null)) as { error?: { code?: string } } | null;
    if (j?.error?.code) return j.error.code;
  }
  return 'INTERNAL';
}

export async function callFn<T = unknown>(name: 'invite-user' | 'set-user-active' | 'reset-mfa' | 'archive-expense-report' | 'purge-receipts', body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().functions.invoke(name, { body });
  if (error) throw new Error(await fnError(error));
  return (data as { data: T }).data;
}

export const chipOf = (c: Cert, today: string): CertStatus => certStatus(c.expires_on, today);
