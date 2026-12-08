// testID comuni: un solo elenco per app (testID di React Native, che sul web diventa data-testid),
// pannello (data-testid), test Playwright (getByTestId) e flussi Maestro (id:). Si usano solo dove
// ruolo e testo non bastano (timer, badge, card senza titolo proprio). Prima il ruolo e il testo di it.json.
export const TID = {
  // app: navigazione (08 Navigazione)
  tabBar: 'tab-bar',
  tab: (name: 'turni' | 'timbra' | 'servizio' | 'spese' | 'chat' | 'altro' | 'pianifica' | 'approva' | 'ore') => `tab-${name}`,
  bell: 'bell',
  bellDot: 'bell-dot',
  // Timbra (M-05)
  zoneChip: 'zone-chip',
  timer: 'timer',
  netBadge: 'net-badge',
  queueBadge: 'queue-badge',
  failedOpsBox: 'failed-ops-box',
  serviceNotOpenCard: 'service-not-open-card',
  outOfZoneBox: 'out-of-zone-box',
  endRequestedBox: 'end-requested-box',
  shiftDoneCard: 'shift-done-card',
  overtimeBox: 'overtime-box',
  notificationsOffBox: 'notifications-off-box',
  sosButton: 'sos-button',
  sosRing: 'sos-ring',
  sosResolveConfirm: 'sos-resolve-confirm', // M-22b conferma finale della chiusura (D-69 S-6)
  sosDndOpen: 'sos-dnd-open',
  sosClose: 'sos-close', // M-22b Chiudi l'SOS
  sosReasonNext: 'sos-reason-next', // M-22b motivo scritto → seconda conferma
  sosLiveWatch: 'sos-live-watch', // M-22b Guarda e ascolta (D-69 S-9)
  sosLiveStop: 'sos-live-stop', // M-22b Chiudi la diretta (D-69 S-9)
  sosVolumeConfirm: 'sos-volume-confirm', // "Stai attivando SOS" dopo 4 pressioni del volume a schermo acceso (D-74)
  // Servizio (M-09…M-12)
  serviceCount: 'service-count',
  toHandleBadge: 'to-handle-badge',
  teamRow: (name: string) => `team-row-${name}`,
  endRequestCard: (name: string) => `end-request-card-${name}`,
  outOfZoneCard: (name: string) => `oz-card-${name}`,
  tlSelect: 'tl-select', // M-10 select del nuovo team leader
  swapCandidate: (name: string) => `swap-candidate-${name}`, // M-04 riga del candidato
  swapChoose: (name: string) => `swap-choose-${name}`, // M-04 pulsante Scegli del candidato
  // Turni (M-02, M-03)
  shiftCard: (shiftId: string) => `shift-card-${shiftId}`,
  swapBox: 'swap-box',
  radiusSchema: 'radius-schema',
  // Spese (M-13…M-15)
  reportTotal: 'report-total',
  expenseRow: (id: string) => `expense-row-${id}`,
  expensePending: 'expense-pending',
  receiptInput: 'receipt-input',
  // banner dello spazio (R-79)
  storageBanner: 'storage-banner',
  // pannello
  sidebar: 'sidebar',
  menuButton: 'menu-button',
  calendarEvent: (shiftId: string) => `cal-event-${shiftId}`,
  calendarDay: (isoDay: string) => `cal-day-${isoDay}`,
  calendarCell: (profileId: string, isoDay: string) => `cal-cell-${profileId}-${isoDay}`,
  nowLine: 'now-line',
  shiftPanel: 'shift-panel',
  certChip: (code: string) => `cert-chip-${code}`,
  statTile: (name: string) => `stat-${name}`,
  projectMap: 'project-map',
} as const;
