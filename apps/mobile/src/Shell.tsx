// Contenitore delle schede (08 Navigazione): schede per ruolo, scheda di apertura (R-27).
import { useQuery } from '@tanstack/react-query';
import { Slot, usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useAuth } from './auth';
import { useCurrent } from './current';
import { useLiveSosPosition } from './sos/live';
import { useSosLivePublish } from './sos/publish';
import { loadMine, mineKey, mineRefetch } from './sos/mine';
import { syncSosService } from './sos/service';
import { useVolumeSos } from './sos/volume';
import { VolumeConfirm } from './sos/VolumeConfirm';
import { startTab, tabsFor, type Tab } from './nav';
import { listenPushTaps, syncPushToken } from './notifiche/push';
import { listenRing } from './sos/ring';
import { useOffline } from './offline/OfflineProvider';
import { hasQueuedPunchIn } from './offline/optimistic';
import { loadService, serviceKey } from './servizio/data';
import { StorageBanner } from './StorageBanner';
import { useTheme } from './theme';
import { TabBar } from './ui/TabBar';

export function Shell() {
  const { profile, section } = useAuth();
  const { c } = useTheme();
  const router = useRouter();
  const path = usePathname();
  const cur = useCurrent(section === 'operator' ? profile?.id : undefined);
  const offline = useOffline();
  // pronto una volta, pronto per sempre: se il navigatore (Slot) si smonta mentre i dati si ricaricano, al rimontaggio
  // expo-router riparte da "/" (pagina vuota) e si perde la scheda aperta (TC-330, ritorno della rete sulla PWA)
  const wasReady = useRef(false);
  // T-17: si aspetta anche la lettura della coda, perché un inizio turno in coda apre Timbra (anche senza rete)
  if (section === 'admin' || ((cur.isSuccess || cur.isError) && offline.loaded)) wasReady.current = true;
  const ready = wasReady.current;
  const openEntry = !!cur.data?.hasOpenEntry || hasQueuedPunchIn(offline.queued);
  const nav = { section, isTeamLeader: cur.data?.isTeamLeader ?? false, hasOpenEntry: openEntry };
  const tabs = tabsFor(nav);
  // S-7 (D-69): servizio "Ephorax: SOS pronto" durante il turno (timbratura aperta o turno in corso); si ferma all'uscita
  const onDuty = !!(openEntry || cur.data?.currentShiftId);
  // D-69 S-8 (D-72): finché il proprio SOS è aperto lo Shell (sempre montato) manda la posizione dal vivo; sull'APK il
  // servizio di S-7 resta acceso anche fuori turno e prende anche il tipo "posizione", così continua in secondo piano
  const mine = useQuery({
    queryKey: mineKey,
    enabled: !!profile?.id,
    queryFn: () => loadMine(profile!.id),
    refetchInterval: (query) => mineRefetch(query.state.data),
  });
  const liveSos = mine.data && !mine.data.resolved_at ? mine.data.id : null;
  useLiveSosPosition(liveSos);
  // D-69 S-9 (D-75): diretta audio/video dall'APK finché l'SOS è aperto e l'app è davanti (PWA: niente, D-71)
  useSosLivePublish(liveSos);
  useEffect(() => {
    void syncSosService({ onDuty, sosOpen: !!liveSos });
  }, [onDuty, !!liveSos]);
  useEffect(() => () => void syncSosService({ onDuty: false, sosOpen: false }), []);
  // D-69: 4 pressioni dei tasti del volume mandano l'SOS durante il turno (solo APK; con un SOS aperto non servono);
  // a schermo acceso prima "Stai attivando SOS" (D-74)
  const volumeSos = useVolumeSos(onDuty && !liveSos && section === 'operator');
  // badge della scheda Servizio: "da gestire" (08 M-09; T-19), stessi dati della scheda
  const svcShift = nav.isTeamLeader ? (cur.data?.currentShiftId ?? null) : null;
  const svc = useQuery({
    queryKey: serviceKey(svcShift),
    enabled: !!svcShift && !!profile,
    queryFn: () => loadService(svcShift!, profile!.id),
  });
  const active = (path.split('/')[1] ?? '') as Tab;
  // scheda di apertura all'avvio e a ogni cambio di sezione
  const opened = useRef<string | null>(null);
  // un link diretto (per esempio /turni/<id>, M-03) resta dov'è al primo avvio (T-15)
  useEffect(() => {
    if (!ready || opened.current === section) return;
    const first = opened.current === null;
    opened.current = section;
    if (first && path !== '/' && path !== '') return;
    router.replace(`/${startTab(nav)}`);
  }, [ready, section]);
  // "/" non ha una pagina: se ci si arriva dopo l'apertura, si va alla scheda di apertura
  useEffect(() => {
    if (ready && opened.current !== null && (path === '/' || path === '')) router.replace(`/${startTab(nav)}`);
  }, [ready, path]);
  // T-24 (11): token push del profilo all'accesso; il tocco su una notifica apre il suo percorso
  useEffect(() => {
    if (!profile?.id) return;
    void syncPushToken().catch(() => undefined);
    const offPush = listenPushTaps((p) => router.push(p as never));
    // D-79: squillo dell'SOS (notifee): Accetta, tocco o schermo intero aprono M-22b
    const offRing = listenRing((p) => router.push(p as never));
    return () => {
      offPush();
      offRing();
    };
  }, [profile?.id]);
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* R-79: banner dello spazio solo nella sezione admin (T-31b) */}
      {section === 'admin' ? <StorageBanner /> : null}
      <View style={{ flex: 1 }}>
        <Slot />
      </View>
      <TabBar
        tabs={tabs}
        badges={{ servizio: svc.data?.toHandle ?? 0 }}
        active={tabs.includes(active) ? active : tabs[0]!}
        onSelect={(t) => router.replace(`/${t}`)}
      />
      <VolumeConfirm v={volumeSos} />
    </View>
  );
}
