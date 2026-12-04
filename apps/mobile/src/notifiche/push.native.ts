// Push sull'APK Android (02: expo-notifications + Expo Push Service via FCM; 11; 07 register_push_token). T-24.
// Il token Expo resta in memoria del modulo per toglierlo al logout. Canali Android: default, high e sos (critica, 11).
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from '../supabase';

export type PushState = 'granted' | 'default' | 'denied' | 'unsupported';
let token: string | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function channels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Notifiche',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  // D-59: notifiche senza suono (riepilogo settimanale delle scadenze agli admin)
  await Notifications.setNotificationChannelAsync('quiet', {
    name: 'Riepiloghi',
    importance: Notifications.AndroidImportance.LOW,
    sound: null,
  });
  await Notifications.setNotificationChannelAsync('high', {
    name: 'Servizio',
    importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync('sos', {
    name: 'SOS',
    importance: Notifications.AndroidImportance.MAX,
    bypassDnd: true,
    sound: 'default',
    vibrationPattern: [0, 500, 250, 500, 250, 500],
  });
}

export function pushPermission(): PushState {
  return 'granted'; // sull'APK il permesso si chiede al login; il riquadro "Notifiche spente" è solo della PWA (11)
}
export function currentPushToken(): string | null {
  return token;
}

export async function syncPushToken(): Promise<void> {
  if (!Device.isDevice) return;
  await channels();
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  const t = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
  const { error } = await supabase.rpc('register_push_token', { p_token: t, p_platform: 'android', p_web_keys: null });
  if (!error) token = t;
}

export async function enablePush(): Promise<PushState> {
  await syncPushToken().catch(() => undefined);
  return token ? 'granted' : 'denied';
}

export async function unregisterPush(): Promise<void> {
  if (!token) return;
  await supabase.rpc('unregister_push_token', { p_token: token });
  token = null;
}

/** Tocco sulla notifica: data.url = ephorax://{percorso} (11) → la schermata nell'app. */
export function listenPushTaps(open: (path: string) => void): () => void {
  const go = (r: Notifications.NotificationResponse | null) => {
    const url = (r?.notification.request.content.data as { url?: string } | undefined)?.url;
    if (url) open(`/${url.replace(/^ephorax:\/\//, '')}`);
  };
  void Notifications.getLastNotificationResponseAsync().then(go);
  const sub = Notifications.addNotificationResponseReceivedListener(go);
  return () => sub.remove();
}
