// M-22b SOS ricevuto (08; R-85): si apre dalla notifica sos / sos_resolved (deep link sos/{id}). Titolo "SOS di {nome}",
// "Inviato alle {ora}" (+ "arrivato in ritardo"), turno e progetto (nome in codice) con il team leader, "Precisione {n} m"
// o "Posizione non disponibile", Apri in Mappe (D-25), Chiama {nome}, Chiama 112, Gestito (admin e TL del turno, non sul
// proprio) con la conferma → resolve_sos. Gestito: card grigia "Gestito da {nome} alle {ora}". Realtime su sos_events.
// T-33, TC-71. D-69 S-2: chi l'ha ricevuto (sos_alerts) risponde Accetta / Rifiuta (respond_sos); chi l'ha mandato e gli
// admin vedono "Accettato da: …".
import { TID, errorText, formatTime } from '@ephorax/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, View } from 'react-native';
import { useAuth } from '../../src/auth';
import { loadNames, namesKey } from '../../src/chat/data';
import { mapsUrl } from '../../src/maps';
import { supabase } from '../../src/supabase';
import { useTheme } from '../../src/theme';
import { Button, Card, Screen, Sheet, T } from '../../src/ui';

interface Sos {
  id: string;
  profile_id: string;
  shift_id: string | null;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  device_at: string;
  delayed: boolean;
  resolved_by: string | null;
  resolved_at: string | null;
  shift: { project: { code_name: string } | null } | null;
}

interface Alert {
  profile_id: string;
  response: 'accepted' | 'declined' | null;
  responded_at: string | null;
}

async function loadSos(id: string) {
  const { data, error } = await supabase
    .from('sos_events')
    .select(
      'id, profile_id, shift_id, lat, lng, accuracy_m, device_at, delayed, resolved_by, resolved_at, shift:shifts(project:projects(code_name))',
    )
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  const s = data as unknown as Sos | null;
  if (!s) return null;
  const [tl, ph, al] = await Promise.all([
    s.shift_id
      ? supabase
          .from('shift_assignments')
          .select('profile_id')
          .eq('shift_id', s.shift_id)
          .eq('is_team_leader', true)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from('profiles').select('phone').eq('id', s.profile_id).maybeSingle(),
    supabase.from('sos_alerts').select('profile_id, response, responded_at').eq('sos_id', s.id),
  ]);
  return {
    sos: s,
    tl: ((tl.data as { profile_id: string } | null)?.profile_id ?? null) as string | null,
    phone: ((ph.data as { phone: string | null } | null)?.phone ?? null) as string | null,
    alerts: (al.data ?? []) as Alert[],
  };
}

export default function SosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const me = profile?.id ?? '';
  const key = ['sos', 'detail', id];
  const q = useQuery({ queryKey: key, enabled: !!id && !!me, queryFn: () => loadSos(id) });
  const names = useQuery({ queryKey: namesKey, enabled: !!me, queryFn: loadNames, staleTime: 5 * 60_000 });
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !me) return;
    const ch = supabase
      .channel(`sos-${id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sos_events', filter: `id=eq.${id}` },
        () => void qc.invalidateQueries({ queryKey: key }),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sos_alerts', filter: `sos_id=eq.${id}` },
        () => void qc.invalidateQueries({ queryKey: key }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [id, me]);

  const d = q.data;
  if (q.isSuccess && !d) {
    return (
      <Screen>
        <T muted>{t('sos.notFound')}</T>
      </Screen>
    );
  }
  if (!d) return <Screen />;
  const s = d.sos;
  const name = names.data?.[s.profile_id] ?? '';
  const canResolve = !s.resolved_at && s.profile_id !== me && (profile?.system_role === 'admin' || d.tl === me);

  const mine = d.alerts.find((a) => a.profile_id === me) ?? null;
  const acceptedBy = d.alerts
    .filter((a) => a.response === 'accepted')
    .sort((a, b) => (a.responded_at ?? '').localeCompare(b.responded_at ?? ''))
    .map((a) => names.data?.[a.profile_id] ?? '')
    .filter(Boolean);

  async function respond(response: 'accepted' | 'declined') {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('respond_sos', { p_sos_id: s.id, p_response: response });
    setBusy(false);
    if (error) setErr(errorText(error.message));
    await qc.invalidateQueries({ queryKey: key });
  }

  async function resolve() {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('resolve_sos', { p_sos_id: s.id });
    setBusy(false);
    setAsking(false);
    if (error) setErr(errorText(error.message));
    await qc.invalidateQueries({ queryKey: key });
  }

  const hasPos = s.lat !== null && s.lng !== null;
  return (
    <Screen title={t('sos.title', { nome: name })}>
      <Card tone="bad">
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <T>{t('sos.sentAt', { ora: formatTime(new Date(s.device_at)) })}</T>
          {s.delayed ? <T color={c.warn}>{t('sos.late')}</T> : null}
        </View>
        {s.shift?.project ? <T>{s.shift.project.code_name}</T> : null}
        {d.tl ? <T muted>{t('sos.tl', { nome: names.data?.[d.tl] ?? '' })}</T> : null}
        <T>
          {hasPos && s.accuracy_m !== null
            ? t('sos.accuracy', { n: Math.round(s.accuracy_m) })
            : hasPos
              ? ''
              : t('sos.noPosition')}
        </T>
      </Card>
      {mine && !s.resolved_at ? (
        <View style={{ gap: 8 }}>
          {mine.response ? (
            <T color={mine.response === 'accepted' ? c.ok : c.muted}>
              {t(mine.response === 'accepted' ? 'sos.accepted' : 'sos.declined')}
            </T>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button
                label={t('sos.accept')}
                disabled={busy || mine.response === 'accepted'}
                onPress={() => void respond('accepted')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                kind="secondary"
                label={t('sos.decline')}
                disabled={busy || mine.response === 'declined'}
                onPress={() => void respond('declined')}
              />
            </View>
          </View>
        </View>
      ) : null}
      {acceptedBy.length ? <T>{t('sos.acceptedBy', { nomi: acceptedBy.join(', ') })}</T> : null}
      {hasPos ? (
        <Button
          label={t('sos.maps')}
          onPress={() =>
            void Linking.openURL(
              mapsUrl(
                { lat: s.lat!, lng: s.lng! },
                Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web',
              ),
            )
          }
        />
      ) : null}
      {d.phone ? (
        <Button
          kind="secondary"
          label={t('sos.call', { nome: name })}
          onPress={() => void Linking.openURL(`tel:${d.phone}`)}
        />
      ) : null}
      <Button kind="danger" label={t('sos.call112')} onPress={() => void Linking.openURL('tel:112')} />
      {s.resolved_by && s.resolved_at ? (
        <Card>
          <T muted>
            {t('sos.resolvedBy', { nome: names.data?.[s.resolved_by] ?? '', ora: formatTime(new Date(s.resolved_at)) })}
          </T>
        </Card>
      ) : null}
      {canResolve ? (
        <Button kind="secondary" label={t('sos.resolve')} disabled={busy} onPress={() => setAsking(true)} />
      ) : null}
      {err ? <T color={c.bad}>{err}</T> : null}
      <Sheet visible={asking} title={t('sos.button')} cancelLabel={t('common.cancel')} onClose={() => setAsking(false)}>
        <T>{t('sos.confirm')}</T>
        <Button testID={TID.sosResolveConfirm} label={t('sos.resolve')} disabled={busy} onPress={() => void resolve()} />
      </Sheet>
    </Screen>
  );
}
