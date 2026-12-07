// 12 Posizione: in primo piano su Timbra la posizione si segue (per il chip di zona); alla pressione di Inizia turno vale
// positionForPunch (ultima lettura se recente, altrimenti una nuova). Sul telefono expo-location; sulla PWA direttamente
// navigator.geolocation (stessa API che expo-location usa sul web, senza il passaggio dalla Permissions API che WebKit
// non ha per la posizione). T-16, TC-322.
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { positionForPunch, type Fix } from '../location';

type Watch = { stop(): void };
interface Geo {
  permission(): Promise<'granted' | 'denied'>;
  watch(on: (f: Fix) => void): Promise<Watch>;
  current(timeoutMs: number): Promise<Fix>;
}

const native: Geo = {
  async permission() {
    try {
      return (await Location.requestForegroundPermissionsAsync()).status === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  },
  async watch(on) {
    const toFix = (l: Location.LocationObject): Fix => ({
      lat: l.coords.latitude,
      lng: l.coords.longitude,
      accuracy: l.coords.accuracy ?? 0,
      timestamp: l.timestamp,
      mocked: l.mocked ?? false,
    });
    // mayShowUserSettingsDialog false: senza il provider di rete expo-location chiederebbe "precisione migliorata" e,
    // se non si può, rifiuta la lettura; per sapere se si è in zona (R-22) basta il GPS (D-51)
    // Android non manda subito una prima posizione a watchPositionAsync: prima l'ultima nota e una lettura, poi i cambi
    void Location.getLastKnownPositionAsync()
      .then((l) => l && on(toFix(l)))
      .catch(() => undefined);
    void Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false })
      .then((l) => on(toFix(l)))
      .catch((e: unknown) => console.warn('[geo] getCurrentPosition', String(e)));
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false, distanceInterval: 5 },
      (l) => on(toFix(l)),
    );
    return { stop: () => sub.remove() };
  },
  current: (timeoutMs) =>
    Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false }).then(
        (l) => ({
          lat: l.coords.latitude,
          lng: l.coords.longitude,
          accuracy: l.coords.accuracy ?? 0,
          timestamp: l.timestamp,
          mocked: l.mocked ?? false,
        }),
      ),
      new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), timeoutMs)),
    ]),
};

type WebPos = { coords: { latitude: number; longitude: number; accuracy: number }; timestamp: number };
type WebGeo = {
  getCurrentPosition(ok: (p: WebPos) => void, ko: (e: { code: number }) => void, o?: object): void;
  watchPosition(ok: (p: WebPos) => void, ko: (e: { code: number }) => void, o?: object): number;
  clearWatch(id: number): void;
};
const webGeo = () => (globalThis as { navigator?: { geolocation?: WebGeo } }).navigator?.geolocation;
// l'ora della lettura è quella del telefono quando arriva (Date.now), così "recente" usa lo stesso orologio
const webFix = (p: WebPos): Fix => ({
  lat: p.coords.latitude,
  lng: p.coords.longitude,
  accuracy: p.coords.accuracy ?? 0,
  timestamp: Date.now(),
});
// timeout con un timer nostro: l'opzione `timeout` della Geolocation API scade subito con l'orologio fermo dei test
const withTimeout = <T>(pr: Promise<T>, ms: number, onTimeout: () => T | Promise<T>) =>
  Promise.race([pr, new Promise<T>((done) => setTimeout(() => done(onTimeout()), ms))]);
const once = (o: object) =>
  new Promise<Fix>((ok, ko) => {
    const g = webGeo();
    if (!g) return ko(new Error('no geolocation'));
    g.getCurrentPosition(
      (p) => ok(webFix(p)),
      (e) => ko(Object.assign(new Error('geo'), { code: e.code })),
      o,
    );
  });
const web: Geo = {
  permission: () =>
    withTimeout(
      // 1 = PERMISSION_DENIED; un'altra risposta (o nessuna) non è un permesso negato
      once({ maximumAge: 60_000 }).then(
        () => 'granted' as const,
        (e: { code?: number }) => (e.code === 1 ? ('denied' as const) : ('granted' as const)),
      ),
      8000,
      () => 'granted' as const,
    ),
  async watch(on) {
    const g = webGeo();
    if (!g) return { stop() {} };
    // WebKit non ripete con watchPosition una posizione appena letta: prima una lettura, poi i cambi
    void once({ enableHighAccuracy: true, maximumAge: 15_000 }).then(on, () => {});
    const id = g.watchPosition(
      (p) => on(webFix(p)),
      () => {},
      { enableHighAccuracy: true },
    );
    return { stop: () => g.clearWatch(id) };
  },
  current: (timeoutMs) =>
    withTimeout(once({ enableHighAccuracy: true, maximumAge: 0 }), timeoutMs, () => {
      throw new Error('timeout');
    }),
};
const geo: Geo = Platform.OS === 'web' ? web : native;

export function useFix(enabled: boolean) {
  const [fix, setFix] = useState<Fix | null>(null);
  const [denied, setDenied] = useState(false);
  const last = useRef<Fix | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let w: Watch | null = null;
    let gone = false;
    void (async () => {
      if ((await geo.permission()) !== 'granted') {
        if (!gone) setDenied(true);
        return;
      }
      if (!gone) setDenied(false);
      try {
        w = await geo.watch((f) => {
          last.current = f;
          if (!gone) setFix(f);
        });
        if (gone) w.stop();
      } catch {
        // niente posizione: il chip resta "Posizione non disponibile" e si timbra lo stesso (R-22)
      }
    })();
    return () => {
      gone = true;
      w?.stop();
    };
  }, [enabled]);

  const forPunch = () =>
    positionForPunch({
      permission: geo.permission,
      last: () => last.current,
      now: () => Date.now(),
      getCurrent: ({ timeoutMs }) => geo.current(timeoutMs),
    });
  return { fix, denied, forPunch };
}

/** R-85: posizione per l'SOS, la più precisa entro 5 s in tutto (va bene una lettura di meno di 15 s fa); permesso
 * negato o nessuna lettura → null (si manda lo stesso). Sulla PWA una sola richiesta, senza il giro del permesso. T-33. */
export function sosPosition(): Promise<Fix | null> {
  const read =
    Platform.OS === 'web'
      ? once({ enableHighAccuracy: true, maximumAge: 15_000 }).catch(() => null)
      : (async () => {
          try {
            if ((await geo.permission()) !== 'granted') return null;
            return await geo.current(5000);
          } catch {
            return null;
          }
        })();
  return Promise.race([read, new Promise<null>((done) => setTimeout(() => done(null), 5000))]);
}

/** D-69 S-8 (D-72): una lettura singola senza chiedere il permesso, per la posizione dal vivo con l'app in secondo piano
 * sull'APK: expo-location sospende i watch quando l'app va in secondo piano, getCurrentPositionAsync no (e con il
 * servizio SOS di tipo location Android la concede). Errore o niente permesso → null. */
export async function readFixOnce(timeoutMs: number): Promise<Fix | null> {
  try {
    return await geo.current(timeoutMs);
  } catch {
    return null;
  }
}
