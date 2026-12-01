// R-79 banner ambra in cima alla sezione admin dell'app (08 Schermate admin sul telefono): "Spazio scontrini: circa {n}
// giorni rimasti…" con Vai agli archivi (apre A-10 Archivio nel pannello, EXPO_PUBLIC_ADMIN_URL) e la X, oppure
// "Database quasi pieno…". La chiusura vale finché l'app resta aperta (in memoria, mai sul server). T-31b, TC-400.
import { TID } from '@ephorax/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from './supabase';
import { useTheme } from './theme';
import { Button, T } from './ui';

let closedThisRun = false;

export function StorageBanner() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [closed, setClosed] = useState(closedThisRun);
  const q = useQuery({
    queryKey: ['storage-status'],
    enabled: !closed,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('storage_status');
      if (error) throw error;
      return (data as { data: { warn?: boolean; database?: boolean; days_left?: number | null } }).data;
    },
  });
  const d = q.data;
  if (closed || !d?.warn) return null;
  const admin = process.env.EXPO_PUBLIC_ADMIN_URL;
  return (
    <View
      testID={TID.storageBanner}
      style={{
        backgroundColor: c['warn-soft'],
        paddingTop: insets.top + 8,
        paddingBottom: 8,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <T v="footnote" color={c.warn}>
          {d.database ? t('storage.bannerDb') : t('storage.banner', { n: Math.max(0, d.days_left ?? 0) })}
        </T>
        {d.database ? null : (
          <View style={{ alignSelf: 'flex-start' }}>
            <Button
              kind="link"
              label={t('storage.goArchive')}
              onPress={() => admin && void Linking.openURL(`${admin.replace(/\/$/, '')}/spese/?tab=archivio`)}
            />
          </View>
        )}
      </View>
      <Pressable
        role="button"
        aria-label={t('common.close')}
        hitSlop={8}
        onPress={() => {
          closedThisRun = true;
          setClosed(true);
        }}
      >
        <Text style={{ color: c.warn, fontSize: 18 }}>✕</Text>
      </Pressable>
    </View>
  );
}
