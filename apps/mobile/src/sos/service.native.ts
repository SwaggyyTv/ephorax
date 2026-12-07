// S-7 (D-69, Andrea 04/12/2026): durante il turno un servizio in primo piano con la notifica fissa "Ephorax: SOS pronto",
// così Android non chiude l'app e l'SOS resta pronto (base per i tasti del volume). Fuori turno il servizio si ferma.
// S-8 (D-72): finché il proprio SOS è aperto il servizio resta acceso (anche fuori turno), la notifica dice "Il tuo SOS è
// attivo." / "Chi ti aiuta vede dove sei.": con l'app in secondo piano Android continua a dare la posizione e il JS gira
// (il servizio è un task headless di notifee), quindi la posizione dal vivo dello Shell (sos/live.ts) va avanti.
// Tipo del servizio (D-74, da confermare): specialUse + location già da inizio turno, perché un SOS dai tasti del volume
// parte a schermo spento e Android 14 non lascia aggiungere il tipo location con l'app in secondo piano. Avere il tipo
// non vuol dire leggere: la posizione si legge solo a SOS aperto (sos/live.ts) e al momento della timbratura.
// Senza permesso di posizione Android rifiuta il tipo location: si resta su specialUse.
// notifee: la notifica col servizio sta nel canale "sos-service" (silenzioso); il canale "sos" degli allarmi è in
// src/notifiche/push.native.ts.
import notifee, { AndroidForegroundServiceType, AndroidImportance } from '@notifee/react-native';
import i18n from 'i18next';
import { serviceMode, type ServiceMode, type ServiceState } from './serviceMode';

const ID = 'sos-service';
const { FOREGROUND_SERVICE_TYPE_SPECIAL_USE: SPECIAL, FOREGROUND_SERVICE_TYPE_LOCATION: LOCATION } =
  AndroidForegroundServiceType;
let mode: ServiceMode = 'off';
let registered = false;

function register() {
  if (registered) return;
  registered = true;
  // il servizio vive finché c'è la notifica: la promessa si chiude solo con stopForegroundService
  notifee.registerForegroundService(() => new Promise<void>(() => undefined));
}

async function show(m: 'ready' | 'sos', withLocation: boolean) {
  register();
  await notifee.createChannel({ id: ID, name: i18n.t('sos.service.channel'), importance: AndroidImportance.LOW });
  await notifee.displayNotification({
    id: ID,
    title: i18n.t(m === 'sos' ? 'sos.active' : 'sos.service.title'),
    body: m === 'sos' ? i18n.t('sos.live') : undefined,
    android: {
      channelId: ID,
      asForegroundService: true,
      // Android 14+: il tipo location si può prendere solo con il permesso di posizione e con l'app in primo piano
      // (inizio turno o SOS dal pulsante); se Android lo rifiuta si resta su specialUse (sotto)
      foregroundServiceTypes: withLocation ? [SPECIAL, LOCATION] : [SPECIAL],
      ongoing: true,
      pressAction: { id: 'default' },
    },
  });
}

export async function syncSosService(s: ServiceState): Promise<void> {
  const want = serviceMode(s);
  if (want === mode) return;
  try {
    if (want === 'off') {
      mode = 'off';
      await notifee.stopForegroundService();
      await notifee.cancelNotification(ID);
      return;
    }
    try {
      await show(want, true);
    } catch {
      // servizio già acceso (per esempio SOS dai tasti a schermo spento): si tiene com'è, con il tipo che ha già;
      // ripartire senza location toglierebbe la posizione proprio adesso
      if (mode !== 'off') {
        mode = want;
        return;
      }
      // senza permesso di posizione: il servizio resta, ma solo con l'app aperta la posizione dal vivo continua
      await show(want, false);
    }
    mode = want;
  } catch {
    // senza permesso di notifica o su un Android che rifiuta il servizio l'app funziona come prima
    mode = 'off';
  }
}
