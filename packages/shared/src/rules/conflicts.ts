// R-11 avvisi. Copia identica di fn_conflicts (T-13): il server è quello che conta.
import { notImplemented } from './notimpl';

export type ConflictCode =
  | 'overlap' | 'rest' | 'leave' | 'cert_missing' | 'cert_expired' | 'cert_expiring'
  | 'not_k9' | 'dog_unavailable' | 'dog_owned_by_other' | 'dog_overlap' | 'k9_without_dog';

export interface Conflict { code: ConflictCode; level: 'warning' | 'info'; profileId: string | null; text: string }

export interface ShiftLite {
  id: string; projectId: string; startsAt: Date; endsAt: Date; requiresK9: boolean; deletedAt?: Date | null;
  assignments: { profileId: string; dogId: string | null }[];
}
export interface ConflictContext {
  shifts: ShiftLite[];
  profiles: Record<string, { name: string; isK9: boolean; certs: { code: string; expiresOn: string | null }[] }>;
  dogs: Record<string, { name: string; status: 'operational' | 'training' | 'resting' | 'injured'; ownerId: string | null }>;
  leaves: { profileId: string; startDate: string; endDate: string; status: 'pending' | 'approved' | 'rejected' | 'cancelled' }[];
  projects: Record<string, { name: string; typeCode: string }>;
  requirements: Record<string, string[]>;
  certLabels: Record<string, string>;
  settings: { restMinMinutes: number; certWarnDays: number };
}
export type ShiftDraft = Omit<ShiftLite, 'id' | 'deletedAt'> & { id?: string };

export function conflicts(_draft: ShiftDraft, _ctx: ConflictContext): Conflict[] {
  return notImplemented('conflicts (T-05)');
}
/** Numero di avvisi: le informazioni (cert_expiring) non contano. */
export function countConflicts(_list: Conflict[]): number {
  return notImplemented('countConflicts (T-05)');
}
