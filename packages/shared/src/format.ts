// R-01, R-04 formattatori (Europe/Rome, 02 Convenzioni).
import { it } from 'date-fns/locale';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

export const TZ = 'Europe/Rome';
const pad = (n: number) => String(n).padStart(2, '0');

/** 703 → "11 h 43" (liste, R-04). */
export function formatDuration(min: number): string {
  const m = Math.max(0, Math.round(min));
  return `${Math.floor(m / 60)} h ${pad(m % 60)}`;
}
/** 703 → "11:43" (timer grande, R-04). */
export function formatTimer(min: number): string {
  const m = Math.max(0, Math.round(min));
  return `${Math.floor(m / 60)}:${pad(m % 60)}`;
}
/** 3850 → "38,50 €" (importi in centesimi interi, R-04). */
export function formatMoney(cents: number): string {
  const neg = cents < 0;
  const a = Math.abs(Math.round(cents));
  const euros = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}${euros},${pad(a % 100)} €`;
}
/** Formato date-fns nel fuso di Roma, in italiano. */
export function formatRome(at: Date, pattern: string): string {
  return formatInTimeZone(at, TZ, pattern, { locale: it });
}
/** istante UTC → "ven 27 nov" in Europe/Rome. */
export function formatDay(at: Date): string {
  return formatRome(at, 'EEE d MMM');
}
/** istante UTC → "HH:mm" in Europe/Rome. */
export function formatTime(at: Date): string {
  return formatRome(at, 'HH:mm');
}
/** R-01 giorno locale (yyyy-MM-dd) di un turno: quello di inizio. */
export function shiftDay(startsAt: Date): string {
  return formatRome(startsAt, 'yyyy-MM-dd');
}
const cap = (s: string) => s.charAt(0).toLocaleUpperCase('it') + s.slice(1);
/** "Lun 23" (testi degli avvisi R-11). */
export function formatWeekdayNum(at: Date): string {
  return cap(formatRome(at, 'EEE d'));
}
/** "Ven 27/11" da un istante (testi degli avvisi R-11). */
export function formatWeekdayDate(at: Date): string {
  return cap(formatRome(at, 'EEE dd/MM'));
}
/** "Ven 27/11" da una data locale yyyy-MM-dd. */
export function formatLocalDate(day: string): string {
  // mezzogiorno UTC: lo stesso giorno a Roma in ogni stagione
  return formatWeekdayDate(new Date(`${day}T12:00:00Z`));
}

/** Giorno e ora locali di Roma ("2026-11-27", "10:00") → istante UTC (R-01: orari salvati in UTC). */
export function romeToUtc(day: string, time: string): Date {
  return fromZonedTime(`${day}T${time}:00`, TZ);
}
/** Giorno locale di Roma + n giorni ("2026-11-27", 1 → "2026-11-28"). */
export function addLocalDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Lunedì della settimana del giorno locale (R-01: settimane da lunedì). */
export function mondayOf(day: string): string {
  const wd = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addLocalDays(day, -wd);
}

/**
 * R-40 correzione: "HH:MM" di entrata e uscita → istanti UTC. L'entrata è nel giorno locale della timbratura,
 * l'uscita il primo "HH:MM" dopo l'entrata (passa la mezzanotte se serve). Uscita vuota → null. null se il formato è sbagliato.
 */
export function correctionTimes(clockInAt: Date, inHM: string, outHM: string): { in: Date; out: Date | null } | null {
  const ok = (s: string) => /^\d{1,2}:\d{2}$/.test(s.trim());
  if (!ok(inHM) || (outHM.trim() !== '' && !ok(outHM))) return null;
  const day = shiftDay(clockInAt);
  const at = romeToUtc(day, inHM.trim().padStart(5, '0'));
  if (outHM.trim() === '') return { in: at, out: null };
  let out = romeToUtc(day, outHM.trim().padStart(5, '0'));
  if (out.getTime() <= at.getTime()) out = romeToUtc(addLocalDays(day, 1), outHM.trim().padStart(5, '0'));
  return { in: at, out };
}
