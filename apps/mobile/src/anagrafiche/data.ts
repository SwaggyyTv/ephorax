// Dati di M-20 e M-28 (08). Letture con la sessione (RLS); modifiche dirette alle anagrafiche (salvataggio al cambio
// campo, registro master.updated dal trigger audit_master_data); Attivo solo da set-user-active (07). T-10.
import { formatRome } from '@ephorax/shared';
import { supabase } from '../supabase';

export interface Cert {
  cert_code: string;
  expires_on: string | null;
  type: { label_it: string } | null;
}
export interface Dog {
  id: string;
  name: string;
  olfactory: 'antidroga' | 'edd' | 'none';
  patrol: boolean;
  protection: boolean;
  status: 'operational' | 'training' | 'resting' | 'injured';
  owner_id: string | null;
  ownership: 'personal' | 'pool';
}
export interface Person {
  id: string;
  full_name: string; // nome mostrato (D-64.2)
  first_name: string;
  last_name: string;
  alias: string | null;
  legal_name: string; // nome completo: solo nella scheda della sezione admin (D-64.2 N2)
  phone: string | null;
  system_role: 'admin' | 'operator';
  is_k9: boolean;
  active: boolean;
  certs: Cert[];
}

export const todayRome = () => formatRome(new Date(), 'yyyy-MM-dd');

const PERSON =
  'id, full_name, first_name, last_name, alias, legal_name, phone, system_role, is_k9, active, certs:operator_certifications(cert_code, expires_on, type:certification_types(label_it))';

export async function loadPeople(): Promise<Person[]> {
  const { data, error } = await supabase.from('profiles').select(PERSON).order('full_name');
  if (error) throw error;
  return data as unknown as Person[];
}

export async function loadPerson(id: string): Promise<Person | null> {
  const { data, error } = await supabase.from('profiles').select(PERSON).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as unknown as Person | null;
}

export async function loadPersonalDogs(): Promise<Dog[]> {
  const { data, error } = await supabase
    .from('dogs')
    .select('id, name, olfactory, patrol, protection, status, owner_id, ownership')
    .eq('ownership', 'personal');
  if (error) throw error;
  return data as Dog[];
}

export async function savePerson(id: string, patch: Partial<Pick<Person, 'first_name' | 'last_name' | 'alias' | 'phone'>>) {
  const { error } = await supabase.from('profiles').update(patch).eq('id', id);
  if (error) throw error;
}

export async function saveCertExpiry(profileId: string, code: string, expiresOn: string) {
  const { error } = await supabase
    .from('operator_certifications')
    .update({ expires_on: expiresOn })
    .eq('profile_id', profileId)
    .eq('cert_code', code);
  if (error) throw error;
}

export async function setActive(profileId: string, active: boolean) {
  const { error } = await supabase.functions.invoke('set-user-active', { body: { profile_id: profileId, active } });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const j = ctx ? ((await ctx.json().catch(() => null)) as { error?: { code?: string } } | null) : null;
    throw new Error(j?.error?.code ?? 'INTERNAL');
  }
}
