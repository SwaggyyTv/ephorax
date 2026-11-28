// R-11 avvisi. Copia identica di fn_conflicts (T-13): il server è quello che conta.
import { formatLocalDate, formatTime, formatWeekdayNum, shiftDay } from '../format';
import { t } from '../i18n';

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

const MIN = 60_000;
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export function conflicts(draft: ShiftDraft, ctx: ConflictContext): Conflict[] {
  const out: Conflict[] = [];
  const s = draft.startsAt.getTime();
  const e = draft.endsAt.getTime();
  const rest = ctx.settings.restMinMinutes * MIN;
  // R-11: altri turni non rimossi, escluso il turno stesso
  const others = ctx.shifts.filter((o) => !o.deletedAt && o.id !== draft.id);
  const overlaps = (o: ShiftLite) => s < o.endsAt.getTime() && e > o.startsAt.getTime();
  const projectName = (id: string) => ctx.projects[id]?.name ?? '';
  // R-01: giorni locali toccati dal turno [s, e)
  const firstDay = shiftDay(draft.startsAt);
  const lastDay = shiftDay(new Date(Math.max(s, e - 1)));
  const day = firstDay;
  const typeCode = ctx.projects[draft.projectId]?.typeCode ?? '';
  const required = ctx.requirements[typeCode] ?? [];

  for (const a of draft.assignments) {
    const op = a.profileId;
    const prof = ctx.profiles[op];
    const warn = (code: ConflictCode, vars: Record<string, string> = {}) =>
      out.push({ code, level: 'warning', profileId: op, text: t(`conflicts.${code}`, vars) });

    for (const o of others) {
      if (!o.assignments.some((x) => x.profileId === op)) continue;
      const vars = {
        project: projectName(o.projectId),
        day: formatWeekdayNum(o.startsAt),
        start: formatTime(o.startsAt),
        end: formatTime(o.endsAt),
      };
      if (overlaps(o)) warn('overlap', vars);
      else if (s < o.endsAt.getTime() + rest && e > o.startsAt.getTime() - rest) warn('rest', vars);
    }

    for (const l of ctx.leaves) {
      if (l.profileId !== op || l.status !== 'approved') continue;
      if (l.startDate > lastDay || l.endDate < firstDay) continue;
      const from = formatLocalDate(l.startDate);
      const to = formatLocalDate(l.endDate);
      out.push({
        code: 'leave', level: 'warning', profileId: op,
        text: l.startDate === l.endDate ? t('conflicts.leave_one_day', { from }) : t('conflicts.leave', { from, to }),
      });
    }

    for (const code of required) {
      const cert = ctx.certLabels[code] ?? code;
      const have = prof?.certs.find((c) => c.code === code);
      if (!have) warn('cert_missing', { cert });
      else if (have.expiresOn && have.expiresOn < day) warn('cert_expired', { cert, date: formatLocalDate(have.expiresOn) });
      else if (have.expiresOn && have.expiresOn <= addDays(day, ctx.settings.certWarnDays))
        out.push({
          code: 'cert_expiring', level: 'info', profileId: op,
          text: t('conflicts.cert_expiring', { cert, date: formatLocalDate(have.expiresOn) }),
        });
    }

    if (!a.dogId) continue;
    const dog = ctx.dogs[a.dogId];
    if (prof && !prof.isK9) warn('not_k9');
    if (!dog) continue;
    if (dog.status !== 'operational') warn('dog_unavailable', { dog: dog.name, status: t(`dogStatus.${dog.status}`).toLocaleLowerCase('it') });
    if (dog.ownerId && dog.ownerId !== op) warn('dog_owned_by_other', { dog: dog.name, owner: ctx.profiles[dog.ownerId]?.name ?? '' });
    for (const o of others) {
      if (!overlaps(o) || !o.assignments.some((x) => x.dogId === a.dogId)) continue;
      warn('dog_overlap', { dog: dog.name, project: projectName(o.projectId), day: formatWeekdayNum(o.startsAt), start: formatTime(o.startsAt) });
    }
  }

  if (draft.requiresK9 && !draft.assignments.some((a) => a.dogId))
    out.push({ code: 'k9_without_dog', level: 'warning', profileId: null, text: t('conflicts.k9_without_dog') });
  return out;
}

/** Numero di avvisi: le informazioni (cert_expiring) non contano (R-11). */
export function countConflicts(list: Conflict[]): number {
  return list.filter((c) => c.level === 'warning').length;
}
