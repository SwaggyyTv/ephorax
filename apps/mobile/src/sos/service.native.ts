// S-7 (D-69, Andrea 04/12/2026): durante il turno un servizio in primo piano con la notifica fissa "Ephorax: SOS pronto",
// così Android non chiude l'app e l'SOS resta pronto (base per i tasti del volume, S-8). Fuori turno il servizio si ferma.
// notifee: la notifica col servizio sta nel canale "sos-service" (silenzioso); il canale "sos" degli allarmi è in
// src/notifiche/push.native.ts.
import notifee, { AndroidImportance } from '@notifee/react-native';
import i18n from 'i18next';

const ID = 'sos-service';
let running = false;
let registered = false;

function register() {
  if (registered) return;
  registered = true;
  // il servizio vive finché c'è la notifica: la promessa si chiude solo con stopForegroundService
  notifee.registerForegroundService(() => new Promise<void>(() => undefined));
}

export async function syncSosService(onDuty: boolean): Promise<void> {
  try {
    if (onDuty === running) return;
    if (!onDuty) {
      running = false;
      await notifee.stopForegroundService();
      await notifee.cancelNotification(ID);
      return;
    }
    register();
    await notifee.createChannel({ id: ID, name: i18n.t('sos.service.channel'), importance: AndroidImportance.LOW });
    await notifee.displayNotification({
      id: ID,
      title: i18n.t('sos.service.title'),
      android: { channelId: ID, asForegroundService: true, ongoing: true, pressAction: { id: 'default' } },
    });
    running = true;
  } catch {
    // senza permesso di notifica o su un Android che rifiuta il servizio l'app funziona come prima
    running = false;
  }
}
