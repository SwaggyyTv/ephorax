// R-01, R-04 formattatori (Europe/Rome).
import { notImplemented } from './rules/notimpl';

/** 703 → "11 h 43" (liste). */
export function formatDuration(_min: number): string { return notImplemented('formatDuration (T-05)'); }
/** 703 → "11:43" (timer grande). */
export function formatTimer(_min: number): string { return notImplemented('formatTimer (T-05)'); }
/** 3850 → "38,50 €". */
export function formatMoney(_cents: number): string { return notImplemented('formatMoney (T-05)'); }
/** istante UTC → "ven 27 nov" in Europe/Rome. */
export function formatDay(_at: Date): string { return notImplemented('formatDay (T-05)'); }
/** istante UTC → "HH:mm" in Europe/Rome. */
export function formatTime(_at: Date): string { return notImplemented('formatTime (T-05)'); }
/** R-01 giorno locale (yyyy-MM-dd) di un turno: quello di inizio. */
export function shiftDay(_startsAt: Date): string { return notImplemented('shiftDay (T-05)'); }
