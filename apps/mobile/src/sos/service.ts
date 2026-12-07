// S-7 (D-69): servizio in primo piano durante il turno. Sulla PWA non esiste (D-71): niente da fare.
import type { ServiceState } from './serviceMode';

export async function syncSosService(_s: ServiceState): Promise<void> {}
