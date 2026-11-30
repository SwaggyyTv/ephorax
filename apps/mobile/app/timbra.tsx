// Scheda Timbra (08 M-05) e foglio fuori zona (M-06). Turno corrente secondo R-20; il TL apre il servizio con la sua
// entrata, gli altri aspettano (R-21, si sblocca con Realtime); chip di zona calcolato sul telefono, il server decide
// (R-22, R-23); timer di R-02/R-04; Pausa e Riprendi (R-25). Coda offline con T-17, fine turno con T-18, spese con
// T-20, SOS con T-24. T-16, TC-60, TC-61, TC-63, TC-321.
import { breakMinutes, errorText, formatDuration, formatRome, formatTimer, inZone, TID, workMinutes } from '@ephorax/shared';
import { avatarSize, punchButton, radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../src/auth';
import { useOnline } from '../src/online';
import { supabase } from '../src/supabase';
import { breakAction, loadTimbra, punchIn, RpcError, type TimbraData } from '../src/timbra/data';
import { useFix } from '../src/timbra/geo';
import { useTheme } from '../src/theme';
import { Button, Card, Screen, Sheet, T, typeStyle } from '../src/ui';

const hm = (iso: string | Date) => formatRome(new Date(iso), 'HH:mm');
const initials = (name: string) =>
  name
    .split(' ')
    .map((x) => x[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

export default function Timbra() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const me = profile?.id ?? '';
  const online = useOnline();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // M-05: il timer si aggiorna ogni 30 s
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const key = ['timbra', me];
  const q = useQuery({ queryKey: key, queryFn: () => loadTimbra(me), enabled: !!me });
  const data: TimbraData | undefined = q.data;
  const shift = data?.shift ?? null;
  const entry = data?.entry ?? null;
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: key });
    void qc.invalidateQueries({ queryKey: ['current', me] });
    void qc.invalidateQueries({ queryKey: ['open-entry', me] });
  };

  // 07 Realtime: la mia timbratura (conferme del TL) e lo stato del servizio del turno corrente
  useEffect(() => {
    if (!me) return;
    const ch = supabase
      .channel(`timbra-${me}-${shift?.id ?? 'none'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'time_entries', filter: `profile_id=eq.${me}` }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'shifts', filter: `id=eq.${shift?.id ?? '00000000-0000-0000-0000-000000000000'}` }, refresh)
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [me, shift?.id]);

  const before = !!shift && !entry;
  const geo = useFix(before);
  const zone = shift ? inZone(geo.fix, shift.place, shift.place.radius) : null;
  const iAmTl = !!shift && shift.tl?.id === me;
  const blocked = before && shift!.service_status === 'not_open' && !iAmTl && online;

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [oz, setOz] = useState<{ at: Date; d: number | null } | null>(null);

  async function doPunch(at: Date, confirm: boolean) {
    if (!shift) return;
    setBusy(true);
    setErr(null);
    try {
      const { fix } = await geo.forPunch();
      // M-06: fuori zona secondo il telefono → prima il foglio
      const local = inZone(fix, shift.place, shift.place.radius);
      if (!local.inZone && !confirm) {
        setOz({ at, d: local.distance });
        return;
      }
      await punchIn(shift.id, at, fix, confirm);
      setOz(null);
      refresh();
    } catch (x) {
      if (x instanceof RpcError && x.code === 'VALIDATION' && x.detail?.out_of_zone) {
        // il server ha deciso fuori zona (R-22): stesso foglio, poi si richiama con la conferma
        setOz({ at, d: typeof x.detail.distance_m === 'number' ? x.detail.distance_m : null });
      } else {
        setErr(errorText(x instanceof RpcError ? x.code : 'INTERNAL'));
        if (x instanceof RpcError) refresh();
      }
    } finally {
      setBusy(false);
    }
  }
  async function doBreak(rpc: 'start_break' | 'end_break') {
    if (!shift) return;
    setBusy(true);
    setErr(null);
    try {
      await breakAction(rpc, shift.id, new Date());
      refresh();
    } catch (x) {
      setErr(errorText(x instanceof RpcError ? x.code : 'INTERNAL'));
    } finally {
      setBusy(false);
    }
  }

  const openBreak = entry?.breaks.find((b) => !b.ended_at);
  const status = !entry ? 'idle' : openBreak ? 'on_break' : 'in_service';
  const dot = status === 'in_service' ? c.ok : status === 'on_break' ? c.warn : c.muted;
  const breaks = (entry?.breaks ?? []).map((b) => ({ startedAt: new Date(b.started_at), endedAt: b.ended_at ? new Date(b.ended_at) : null }));
  const end = entry?.clock_out_at ? new Date(entry.clock_out_at) : now;
  const worked = entry ? workMinutes({ clockInAt: new Date(entry.clock_in_at), clockOutAt: entry.clock_out_at ? new Date(entry.clock_out_at) : null }, breaks, end) : 0;
  const paused = entry ? breakMinutes(breaks, end) : 0;

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}>
        <T v="section" muted>
          {formatRome(now, 'EEEE d MMMM')}
        </T>
      </View>
      {profile ? (
        <Pressable
          role="link"
          aria-label={t('tabs.altro')}
          onPress={() => router.push('/altro')}
          style={{ width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}
        >
          <T v="footnote">{initials(profile.full_name)}</T>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <Screen title={t('tabs.timbra')}>
      {header}
      {data && !shift ? (
        <Card>
          <T>
            {data.next
              ? t('timbra.noShift', { project: data.next.project, day: formatRome(new Date(data.next.starts_at), 'EEE d'), time: hm(data.next.starts_at) })
              : t('timbra.nothing')}
          </T>
        </Card>
      ) : null}

      {shift ? (
        <Pressable role="button" onPress={() => router.push(`/turni/${shift.id}`)} style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T v="headline" style={{ flex: 1 }}>
              {shift.project}
            </T>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />
            <T v="footnote" muted>
              {t(`timbra.status.${status}`)}
            </T>
          </View>
          <T v="footnote" muted>
            {t('timbra.place')}: {shift.place.name}
          </T>
          <T v="footnote" muted>
            {t('timbra.time')}: {hm(shift.starts_at)} - {hm(shift.ends_at)}
          </T>
          {shift.tl ? (
            <T v="footnote" muted>
              {t('timbra.tl')}: {shift.tl.name}
            </T>
          ) : null}
        </Pressable>
      ) : null}

      {before && shift && zone ? (
        <View style={{ gap: 4, alignItems: 'center' }}>
          <View
            testID={TID.zoneChip}
            style={{ backgroundColor: !geo.fix ? c.fill : zone.inZone ? c['ok-soft'] : c['warn-soft'], borderRadius: radius.chip, paddingHorizontal: 12, paddingVertical: 6 }}
          >
            <T v="footnote" color={!geo.fix ? c.muted : zone.inZone ? c.ok : c.warn}>
              {!geo.fix || zone.distance == null
                ? t('location.unavailable')
                : zone.inZone
                  ? t('location.inZone', { d: zone.distance })
                  : t('location.outZone', { d: zone.distance })}
            </T>
          </View>
          <T v="footnote" muted>
            {t('timbra.placeRadius', { luogo: shift.place.name, r: shift.place.radius })}
          </T>
          {geo.denied ? (
            <T v="footnote" color={c.warn}>
              {t('location.denied')}
            </T>
          ) : null}
        </View>
      ) : null}

      {blocked && shift ? (
        <View testID={TID.serviceNotOpenCard} style={{ backgroundColor: c['warn-soft'], borderRadius: radius.card, padding: 16, gap: 6 }}>
          <T color={c.warn}>{t('timbra.notOpen', { nome: shift.tl?.name ?? '' })}</T>
          <T v="footnote" muted>
            {t('timbra.notOpenHint')}
          </T>
        </View>
      ) : null}

      {before && shift && !blocked && shift.service_status !== 'closed' ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
          <Pressable
            role="button"
            aria-disabled={busy}
            disabled={busy}
            onPress={() => void doPunch(new Date(), false)}
            style={{ width: punchButton, height: punchButton, borderRadius: punchButton / 2, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', gap: 4, opacity: busy ? 0.6 : 1 }}
          >
            <Text style={[typeStyle('headline'), { color: c['on-ink'] }]}>{iAmTl && shift.service_status === 'not_open' ? t('timbra.open') : t('timbra.start')}</Text>
            <Text style={[typeStyle('footnote'), { color: c['on-ink'] }]}>{hm(now)}</Text>
          </Pressable>
        </View>
      ) : null}
      {before && !online ? (
        <T v="footnote" muted>
          {t('timbra.offline')}
        </T>
      ) : null}

      {entry && !entry.clock_out_at ? (
        <View style={{ gap: 12 }}>
          {entry.out_of_zone ? (
            // accessible: un solo elemento con il testo (TalkBack lo legge intero; Maestro trova testo e id insieme)
            <View testID={TID.outOfZoneBox} accessible accessibilityLabel={t('timbra.ozBox')} style={{ backgroundColor: c['warn-soft'], borderRadius: radius.card, padding: 14 }}>
              <T v="footnote" color={c.warn}>
                {t('timbra.ozBox')}
              </T>
            </View>
          ) : null}
          <View style={{ alignItems: 'center', gap: 4 }}>
            <Text testID={TID.timer} style={[typeStyle('timer'), { color: c.ink, fontVariant: ['tabular-nums'] }]}>
              {formatTimer(worked)}
            </Text>
            <T v="footnote" muted>
              {t('timbra.worked', { pausa: formatTimer(paused) })}
            </T>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button
                kind="secondary"
                label={openBreak ? t('timbra.resume') : t('timbra.pause')}
                disabled={busy || !!entry.end_requested_at}
                onPress={() => void doBreak(openBreak ? 'end_break' : 'start_break')}
              />
            </View>
            <View style={{ flex: 1 }}>
              {/* Fine turno, richiesta e conferma del TL: T-18 (R-30, M-07) */}
              <Button label={t('timbra.end')} disabled />
            </View>
          </View>
        </View>
      ) : null}

      {entry?.clock_out_at ? (
        <Card tone="ok">
          <T>
            {t('timbra.done', {
              in: hm(entry.clock_in_at),
              out: hm(entry.clock_out_at),
              dur: formatDuration(worked),
            })}
          </T>
          <T v="footnote" muted>
            {entry.closed_by === 'self' ? t('timbra.doneSelf') : t('timbra.doneTl')}
          </T>
        </Card>
      ) : null}

      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}

      <Sheet
        visible={!!oz}
        title={t('timbra.oz.title')}
        cancelLabel={t('common.cancel')}
        onClose={() => setOz(null)}
      >
        <T>{oz?.d != null ? t('timbra.oz.text', { d: oz.d }) : t('location.denied')}</T>
        <Button label={t('timbra.oz.confirm')} disabled={busy} onPress={() => oz && void doPunch(oz.at, true)} />
      </Sheet>
    </Screen>
  );
}
