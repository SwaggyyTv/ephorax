// 08 Navigazione: schede per ruolo e scheda di apertura (R-20, R-27).
export type Tab = 'turni' | 'timbra' | 'servizio' | 'spese' | 'chat' | 'altro' | 'pianifica' | 'approva' | 'ore';
export type Section = 'admin' | 'operator';

export interface NavState {
  section: Section;
  /** TL del turno corrente (R-20) con servizio non closed. */
  isTeamLeader: boolean;
  /** Ha una timbratura aperta (R-27). */
  hasOpenEntry: boolean;
}

export function tabsFor(s: NavState): Tab[] {
  if (s.section === 'admin') return ['pianifica', 'approva', 'ore', 'chat', 'altro'];
  if (s.isTeamLeader) return ['turni', 'servizio', 'timbra', 'chat', 'altro'];
  return ['turni', 'timbra', 'spese', 'chat', 'altro'];
}

/** Scheda di apertura: Timbra se c'è una timbratura aperta (R-27), altrimenti la prima. */
export function startTab(s: NavState): Tab {
  const tabs = tabsFor(s);
  if (s.section === 'operator' && s.hasOpenEntry) return 'timbra';
  return tabs[0]!;
}

export interface AssignmentLite {
  isTeamLeader: boolean;
  shift: {
    id: string;
    startsAt: Date;
    endsAt: Date;
    deletedAt: Date | null;
    serviceStatus: 'not_open' | 'open' | 'closed';
  };
}

/** R-20: turno corrente = quello della timbratura aperta, altrimenti il più vicino nella finestra −120/+360 min. */
export function currentAssignment(
  list: AssignmentLite[],
  openShiftId: string | null,
  now: Date,
): AssignmentLite | null {
  if (openShiftId) return list.find((a) => a.shift.id === openShiftId) ?? null;
  const t = now.getTime();
  const inWindow = list.filter(
    (a) =>
      !a.shift.deletedAt &&
      a.shift.startsAt.getTime() - 120 * 60_000 <= t &&
      t <= a.shift.endsAt.getTime() + 360 * 60_000,
  );
  inWindow.sort((x, y) => Math.abs(x.shift.startsAt.getTime() - t) - Math.abs(y.shift.startsAt.getTime() - t));
  return inWindow[0] ?? null;
}
