// Chiavi della memoria del browser usate dall'app e lette dai test (contratto condiviso, come testids.ts).
export const STORAGE_KEYS = {
  /** PWA: ultima apertura (ISO UTC), per l'uscita dopo pwa_inactivity_days (15 Accesso; 08 Avvio, TC-261). */
  lastOpenAt: 'ephorax.lastOpenAt',
  /** Banner di R-79 chiuso per questa sessione (sessionStorage). */
  storageBannerClosed: 'ephorax.storageBannerClosed',
  /** PWA: navigator.storage.persist() già chiesto (12, una volta sola). */
  persistAsked: 'ephorax.persistAsked',
} as const;
