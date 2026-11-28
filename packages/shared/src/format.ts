// R-01, R-04 formattatori (Europe/Rome, 02 Convenzioni).
import { it } from 'date-fns/locale';
import { formatInTimeZone } from 'date-fns-tz';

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
