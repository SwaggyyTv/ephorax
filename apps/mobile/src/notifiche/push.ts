// Iscrizione alle push sulla PWA (11; 02 Notifiche push; 07 register_push_token). T-24, TC-372, TC-373.
// Web Push con la chiave VAPID pubblica (EXPO_PUBLIC_VAPID_PUBLIC_KEY) e il service worker /sw.js. Sull'APK si usa
// push.native.ts (expo-notifications). Il token registrato resta in localStorage per toglierlo al logout.
import { supabase } from '../supabase';

export type PushState = 'granted' | 'default' | 'denied' | 'unsupported';
const KEY = 'ephorax.pushToken';

const b64uToBytes = (s: string): Uint8Array<ArrayBuffer> => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (ch) => ch.charCodeAt(0));
};
const bytesToB64u = (buf: ArrayBuffer | null): string =>
  buf
    ? btoa(String.fromCharCode(...new Uint8Array(buf)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
    : '';

export function pushPermission(): PushState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return (window.Notification.permission as PushState) ?? 'default';
}

export function currentPushToken(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Con il permesso dato: iscrizione al servizio push del browser e token registrato sul profilo. */
export async function syncPushToken(): Promise<void> {
  if (pushPermission() !== 'granted' || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
  const key = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '';
  if (!key) return;
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) }));
  const { error } = await supabase.rpc('register_push_token', {
    p_token: sub.endpoint,
    p_platform: 'web',
    p_web_keys: { p256dh: bytesToB64u(sub.getKey('p256dh')), auth: bytesToB64u(sub.getKey('auth')) },
  });
  if (!error)
    try {
      localStorage.setItem(KEY, sub.endpoint);
    } catch {
      /* senza storage il token resta solo sul server */
    }
}

/** Attiva (riquadro di Timbra): chiede il permesso e, se dato, iscrive. */
export async function enablePush(): Promise<PushState> {
  if (pushPermission() === 'unsupported') return 'unsupported';
  const p = (await window.Notification.requestPermission()) as PushState;
  if (p === 'granted') await syncPushToken().catch(() => undefined);
  return p;
}

/** Al logout (12 regola 7): toglie il token dal profilo. */
export async function unregisterPush(): Promise<void> {
  const token = currentPushToken();
  if (!token) return;
  await supabase.rpc('unregister_push_token', { p_token: token });
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* niente */
  }
}

/** Sul web il tocco sulla notifica lo gestisce il service worker (sw.js, notificationclick). */
export function listenPushTaps(_open: (path: string) => void): () => void {
  return () => undefined;
}
