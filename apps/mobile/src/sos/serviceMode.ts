// S-7 e S-8 (D-69, D-72): in che modo deve stare il servizio in primo piano dell'APK.
// - off: fuori turno e nessun SOS aperto;
// - ready: durante il turno, "Ephorax: SOS pronto", tipo specialUse (niente posizione);
// - sos: il proprio SOS è aperto (anche fuori turno), "Il tuo SOS è attivo." / "Chi ti aiuta vede dove sei.", tipo
//   specialUse + location, così Android dà la posizione anche con l'app in secondo piano e la posizione dal vivo continua.
export type ServiceMode = 'off' | 'ready' | 'sos';

export interface ServiceState {
  onDuty: boolean;
  sosOpen: boolean;
}

export function serviceMode(s: ServiceState): ServiceMode {
  if (s.sosOpen) return 'sos';
  return s.onDuty ? 'ready' : 'off';
}
