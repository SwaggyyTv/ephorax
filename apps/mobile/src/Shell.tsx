// Contenitore delle schede (08 Navigazione): schede per ruolo, scheda di apertura (R-27).
import { useQuery } from '@tanstack/react-query';
import { Slot, usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useAuth } from './auth';
import { useCurrent } from './current';
import { startTab, tabsFor, type Tab } from './nav';
import { listenPushTaps, syncPushToken } from './notifiche/push';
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
  const ready = section === 'admin' || cur.isSuccess || cur.isError;
  const nav = { section, isTeamLeader: cur.data?.isTeamLeader ?? false, hasOpenEntry: cur.data?.hasOpenEntry ?? false };
  const tabs = tabsFor(nav);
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
  // T-24 (11): token push del profilo all'accesso; il tocco su una notifica apre il suo percorso
  useEffect(() => {
    if (!profile?.id) return;
    void syncPushToken().catch(() => undefined);
    return listenPushTaps((p) => router.push(p as never));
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
    </View>
  );
}
