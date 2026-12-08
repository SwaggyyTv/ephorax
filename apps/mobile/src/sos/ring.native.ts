// D-79 (S-2b, D-69): squillo dell'SOS anche ad app chiusa. La funzione push manda un messaggio di soli dati; il task
// in background di expo-notifications (registrato qui, all'avvio del bundle: index.ts) mostra con notifee una notifica
// a schermo intero tipo chiamata che squilla in loop per 60 s; poi resta una notifica senza suono con gli stessi tasti.
// Accetta: ferma lo squillo, respond_sos e apre M-22b. Rifiuta: ferma lo squillo e respond_sos senza aprire l'app.
// sos_stop (SOS chiuso): ferma lo squillo e toglie le notifiche.
import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidVisibility,
  EventType,
  TriggerType,
  type Event,
  type Notification,
} from '@notifee/react-native';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import i18n from '../i18n';
import { supabase } from '../supabase';
import { RING_MS, ringIds, ringMessage, ringPath, type RingMessage } from './ringData';

const TASK = 'ephorax-sos-ring';
const RING_CHANNEL = 'sos-ring';
const AFTER_CHANNEL = 'sos-after';

async function channels() {
  await notifee.createChannel({
    id: RING_CHANNEL,
    name: i18n.t('sos.ring.channel'),
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    bypassDnd: true, // con l'accesso a Non disturbare (S-4, M-22c)
    sound: 'default',
    vibration: true,
    vibrationPattern: [300, 700, 300, 700],
  });
  await notifee.createChannel({
    id: AFTER_CHANNEL,
    name: i18n.t('sos.ring.afterChannel'),
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    vibration: false,
  });
}

function content(m: Extract<RingMessage, { kind: 'ring' }>): Notification {
  return {
    title: m.title,
    body: m.body,
    data: { sos_id: m.sosId, path: ringPath(m) },
    android: {
      category: AndroidCategory.CALL,
      visibility: AndroidVisibility.PUBLIC,
      autoCancel: false,
      pressAction: { id: 'default', launchActivity: 'default' },
      actions: [
        { title: i18n.t('sos.accept'), pressAction: { id: 'accept', launchActivity: 'default' } },
        { title: i18n.t('sos.decline'), pressAction: { id: 'decline' } },
      ],
    },
  };
}

export async function ring(m: Extract<RingMessage, { kind: 'ring' }>): Promise<void> {
  await channels();
  const ids = ringIds(m.sosId);
  const base = content(m);
  await notifee.displayNotification({
    ...base,
    id: ids.ring,
    android: {
      ...base.android,
      channelId: RING_CHANNEL,
      loopSound: true,
      ongoing: true,
      timeoutAfter: RING_MS,
      // a schermo bloccato si apre M-22b mentre squilla: 'ring' apre senza fermare lo squillo
      fullScreenAction: { id: 'ring', launchActivity: 'default' },
    },
  });
  // dopo i 60 s lo squillo sparisce (timeoutAfter) e compare questa, senza suono
  await notifee.createTriggerNotification(
    { ...base, id: ids.after, android: { ...base.android, channelId: AFTER_CHANNEL } },
    { type: TriggerType.TIMESTAMP, timestamp: Date.now() + RING_MS },
  );
}

export async function stopRing(sosId: string): Promise<void> {
  const ids = ringIds(sosId);
  await notifee.cancelNotification(ids.ring).catch(() => undefined);
  await notifee.cancelNotification(ids.after).catch(() => undefined);
  await notifee.cancelTriggerNotification(ids.after).catch(() => undefined);
}

async function handleMessage(raw: unknown) {
  const m = ringMessage(raw);
  if (!m) return;
  if (m.kind === 'stop') return stopRing(m.sosId);
  return ring(m);
}

/** Tocco su Accetta / Rifiuta / notifica: risposta e fine dello squillo. Ritorna il percorso da aprire, se c'è. */
export async function handleRingEvent({ type, detail }: Event): Promise<string | null> {
  const sosId = detail.notification?.data?.sos_id;
  if (typeof sosId !== 'string') return null;
  const path = String(detail.notification?.data?.path ?? `/sos/${sosId}`);
  if (type === EventType.ACTION_PRESS && (detail.pressAction?.id === 'accept' || detail.pressAction?.id === 'decline')) {
    const response = detail.pressAction.id === 'accept' ? 'accepted' : 'declined';
    await stopRing(sosId);
    await supabase.rpc('respond_sos', { p_sos_id: sosId, p_response: response }).then(
      () => undefined,
      () => undefined,
    );
    return response === 'accepted' ? path : null;
  }
  if (type === EventType.PRESS && detail.pressAction?.id === 'ring') return path;
  if (type === EventType.PRESS) {
    await stopRing(sosId); // si apre M-22b, dove ci sono Accetta e Rifiuta
    return path;
  }
  return null;
}

/** Shell: apertura dell'app da una notifica dell'SOS (anche a freddo) e tocchi con l'app aperta → M-22b. */
export function listenRing(open: (path: string) => void): () => void {
  void notifee.getInitialNotification().then(async (init) => {
    if (!init) return;
    const id = init.pressAction.id;
    const type = id === 'accept' || id === 'decline' ? EventType.ACTION_PRESS : EventType.PRESS;
    const p = await handleRingEvent({ type, detail: { notification: init.notification, pressAction: init.pressAction } });
    if (p) open(p);
  });
  return notifee.onForegroundEvent((e) => {
    void handleRingEvent(e).then((p) => p && open(p));
  });
}

// ---- registrazioni globali: valgono anche nel JS senza interfaccia (app chiusa) ----
TaskManager.defineTask(TASK, async ({ data, error }) => {
  if (!error) await handleMessage(data);
});
void Notifications.registerTaskAsync(TASK).catch(() => undefined);
// app aperta: il messaggio di soli dati arriva qui
Notifications.addNotificationReceivedListener((n) => void handleMessage(n.request.content.data));
notifee.onBackgroundEvent(async (e) => {
  await handleRingEvent(e);
});
