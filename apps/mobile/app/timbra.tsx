// Scheda Timbra (08 M-05) e foglio fuori zona (M-06). Turno corrente secondo R-20; il TL apre il servizio con la sua
// entrata, gli altri aspettano (R-21, si sblocca con Realtime); chip di zona calcolato sul telefono, il server decide
// (R-22, R-23); timer di R-02/R-04; Pausa e Riprendi (R-25). Ogni azione passa dalla coda (12 regola 1, T-17): lo stato
// mostrato è cache del server + azioni in coda (regola 2), con il badge "In coda" e il riquadro rosso dei rifiuti.
// Fine turno (R-30, M-07): l'operatore chiede dalla coda e aspetta il TL; il TL rimasto solo chiude il servizio
// (R-31, solo online). Spese con T-30, SOS con T-33. T-16, TC-60, TC-61a, TC-63, TC-321; T-17, TC-62, TC-62b, TC-330;
// T-18, TC-61, TC-335, TC-336.
import { errorText, formatDuration, formatRome, formatTimer, inZone, TID } from '@ephorax/shared';
import { avatarSize, punchButton, radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Text, View } from 'react-native';
import { useAuth } from '../src/auth';
import { newOpId } from '../src/ids';
import { timbraState } from '../src/offline/optimistic';
import { useOffline } from '../src/offline/OfflineProvider';
import { supabase } from '../src/supabase';
import { timbraKey, timbraQuery, type TimbraData } from '../src/timbra/data';
import { useFix } from '../src/timbra/geo';
import { useTheme } from '../src/theme';
import { PushOffBox } from '../src/notifiche/PushOff';
import { useServiceEnd } from '../src/servizio/ServiceEnd';
import { SosCard } from '../src/sos/SosCard';
import { isOvertime, useOvertimeSettings, useOvertimeSnooze } from '../src/timbra/overtime';
import { Button, Card, Screen, Sheet, T, Toast, typeStyle } from '../src/ui';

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
  const off = useOffline();
  const online = off.online;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // M-05: il timer si aggiorna ogni 30 s
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const key = timbraKey(me);
  const q = useQuery({ queryKey: key, enabled: !!me, queryFn: () => timbraQuery(me) });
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
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'time_entries', filter: `profile_id=eq.${me}` },
        refresh,
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'shifts',
          filter: `id=eq.${shift?.id ?? '00000000-0000-0000-0000-000000000000'}`,
        },
        refresh,
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [me, shift?.id]);

  useEffect(() => {
    if (shift) off.setShiftWindow(shift.id, shift.starts_at, shift.ends_at);
  }, [shift, off]);
  const mineQueued = off.queued.filter((r) => !shift || r.shift_id === shift.id || r.shift_id === null);
  const st = timbraState(
    entry && shift
      ? {
          shiftId: shift.id,
          clockInAt: entry.clock_in_at,
          clockOutAt: entry.clock_out_at,
          endRequestedAt: entry.end_requested_at,
          breaks: entry.breaks.map((b) => ({ startedAt: b.started_at, endedAt: b.ended_at })),
        }
      : null,
    mineQueued,
    now.getTime(),
  );
  const before = !!shift && st.status === 'idle';
  const geo = useFix(before);
  const zone = shift ? inZone(geo.fix, shift.place, shift.place.radius) : null;
  const iAmTl = !!shift && shift.tl?.id === me;
  // T-19: M-10/M-11 (TL con altri in servizio), M-08 report
  const [toast, setToast] = useState<string | null>(null);
  const svcEnd = useServiceEnd(shift?.id ?? null, me ?? '', setToast);
  const blocked = before && shift!.service_status === 'not_open' && !iAmTl && online;

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [oz, setOz] = useState<{ at: Date; d: number | null } | null>(null);
  const [endSheet, setEndSheet] = useState(false);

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
      const r = await off.enqueue(
        'punch_in',
        shift.id,
        {
          p_lat: fix?.lat ?? null,
          p_lng: fix?.lng ?? null,
          p_accuracy_m: fix?.accuracy ?? null,
          p_confirm_out_of_zone: confirm,
          p_mocked: fix?.mocked ?? false,
        },
        at,
      );
      setOz(null);
      if (r?.kind === 'business' && r.code === 'VALIDATION' && r.detail?.out_of_zone) {
        // il server ha deciso fuori zona (R-22): stesso foglio, poi si richiama con la conferma
        setOz({ at, d: typeof r.detail.distance_m === 'number' ? r.detail.distance_m : null });
      }
      refresh();
    } catch {
      setErr(errorText('INTERNAL'));
    } finally {
      setBusy(false);
    }
  }
  async function doBreak(rpc: 'start_break' | 'end_break') {
    if (!shift) return;
    setBusy(true);
    setErr(null);
    try {
      await off.enqueue(rpc, shift.id, {});
      refresh();
    } catch {
      setErr(errorText('INTERNAL'));
    } finally {
      setBusy(false);
    }
  }

  // M-07: Conferma fine turno. Operatore: request_end dalla coda (R-30). TL rimasto solo: online, chiude il servizio (R-31)
  async function doEnd() {
    if (!shift) return;
    setBusy(true);
    setErr(null);
    try {
      const at = new Date();
      if (iAmTl) {
        const { error } = await supabase.rpc('request_end', {
          p_client_op_id: newOpId(),
          p_shift_id: shift.id,
          p_device_at: at.toISOString(),
          p_device_now: new Date().toISOString(),
          p_offline: false,
        });
        if (error) setErr(errorText(error.message));
        // R-31 TL solo: il servizio è chiuso, subito il report del servizio (M-08)
        else svcEnd.report();
      } else {
        await off.enqueue('request_end', shift.id, {}, at);
      }
      setEndSheet(false);
      refresh();
    } catch {
      setErr(errorText('INTERNAL'));
    } finally {
      setBusy(false);
    }
  }
  // R-30 punto 3: Annulla richiesta, solo online
  async function doCancelEnd() {
    if (!shift) return;
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('cancel_end_request', { p_shift_id: shift.id });
    if (error) setErr(errorText(error.message));
    setBusy(false);
    refresh();
  }

  const onBreak = st.status === 'on_break';
  const requested = st.status === 'end_requested';
  const status = st.status === 'idle' ? 'idle' : onBreak ? 'on_break' : requested ? 'end_requested' : 'in_service';
  const dot =
    status === 'in_service' ? c.ok : status === 'on_break' ? c.warn : status === 'end_requested' ? c.ink : c.muted;
  const worked = st.workedMs / 60_000;
  const paused = st.pausedMs / 60_000;
  const working = st.status === 'in_service' || st.status === 'on_break' || st.status === 'end_requested';
  // 12: sulla PWA il sincronizzatore gira solo con l'app aperta, quindi il testo ricorda di aprirla
  const queuedText =
    Platform.OS === 'web'
      ? t('timbra.queuedPwa', { n: off.queued.length })
      : t('timbra.queued', { n: off.queued.length });
  const endRequestedText = shift?.tl
    ? t('timbra.endRequested', { ora: st.endRequestedAt ? hm(new Date(st.endRequestedAt)) : '', nome: shift.tl.name })
    : t('timbra.endRequestedAdmin');
  const failedCode = off.failed[0]?.error_code;
  const failedText = failedCode ? t('timbra.failed', { testo: errorText(failedCode).replace(/[.]$/, '') }) : null;

  // R-33 (M-05): oltre la fine presunta, finché è in servizio; "Sto ancora lavorando" rinvia solo su questo telefono (T-25)
  const ot = useOvertimeSettings();
  const otSnooze = useOvertimeSnooze(shift?.id ?? null, now, ot.snooze);
  const showOvertime =
    !!shift &&
    (st.status === 'in_service' || st.status === 'on_break') &&
    isOvertime(shift.ends_at, now, ot.after) &&
    !otSnooze.snoozed;
  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}>
        <T v="section" muted>
          {formatRome(now, 'EEEE d MMMM')}
        </T>
      </View>
      {profile ? (
        // area di tocco 44×44 (10 Tocco minimo) con l'avatar al centro; il nome contiene le iniziali visibili (TC-413)
        <Pressable
          role="link"
          aria-label={`${initials(profile.full_name)} ${t('tabs.altro')}`}
          onPress={() => router.push('/altro')}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <View
            style={{
              width: avatarSize,
              height: avatarSize,
              borderRadius: avatarSize / 2,
              backgroundColor: c.fill,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T v="footnote">{initials(profile.full_name)}</T>
          </View>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <Screen title={t('tabs.timbra')}>
      <PushOffBox />
      {header}
      {showOvertime ? (
        <View
          testID={TID.overtimeBox}
          style={{ backgroundColor: c['warn-soft'], borderRadius: radius.card, padding: 16, gap: 10 }}
        >
          <T>{t('timbra.overtime.text', { ora: hm(shift!.ends_at) })}</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button label={t('timbra.overtime.end')} onPress={() => setEndSheet(true)} />
            <Button kind="secondary" label={t('timbra.overtime.snooze')} onPress={otSnooze.snooze} />
          </View>
        </View>
      ) : null}
      {data && !shift ? (
        <Card>
          <T>
            {data.next
              ? t('timbra.noShift', {
                  project: data.next.project,
                  day: formatRome(new Date(data.next.starts_at), 'EEE d'),
                  time: hm(data.next.starts_at),
                })
              : t('timbra.nothing')}
          </T>
        </Card>
      ) : null}

      {shift ? (
        <Pressable
          role="button"
          onPress={() => router.push(`/turni/${shift.id}`)}
          style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 6 }}
        >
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
            style={{
              backgroundColor: !geo.fix ? c.fill : zone.inZone ? c['ok-soft'] : c['warn-soft'],
              borderRadius: radius.chip,
              paddingHorizontal: 12,
              paddingVertical: 6,
            }}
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
        <View
          testID={TID.serviceNotOpenCard}
          style={{ backgroundColor: c['warn-soft'], borderRadius: radius.card, padding: 16, gap: 6 }}
        >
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
            style={{
              width: punchButton,
              height: punchButton,
              borderRadius: punchButton / 2,
              backgroundColor: c.ink,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              opacity: busy ? 0.6 : 1,
            }}
          >
            <Text style={[typeStyle('headline'), { color: c['on-ink'] }]}>
              {iAmTl && shift.service_status === 'not_open' ? t('timbra.open') : t('timbra.start')}
            </Text>
            <Text style={[typeStyle('footnote'), { color: c['on-ink'] }]}>{hm(now)}</Text>
          </Pressable>
        </View>
      ) : null}
      {before && !online ? (
        <T v="footnote" muted>
          {t('timbra.offline')}
        </T>
      ) : null}

      {off.queued.length ? (
        <View
          testID={TID.queueBadge}
          // Android: un elemento solo con il testo, così TalkBack (e Maestro, TC-62) leggono id e testo insieme
          accessible={Platform.OS !== 'web'}
          accessibilityLabel={Platform.OS === 'web' ? undefined : queuedText}
          style={{ backgroundColor: c['warn-soft'], borderRadius: radius.card, padding: 14 }}
        >
          <T v="footnote" color={c.warn}>
            {queuedText}
          </T>
        </View>
      ) : null}
      {failedText ? (
        <View
          testID={TID.failedOpsBox}
          style={{ backgroundColor: c['bad-soft'], borderRadius: radius.card, padding: 14, gap: 8 }}
        >
          <T v="footnote" color={c.bad}>
            {failedText}
          </T>
          <Button kind="secondary" label={t('timbra.ack')} onPress={() => void off.ack()} />
        </View>
      ) : null}

      {working ? (
        <View style={{ gap: 12 }}>
          {entry?.out_of_zone ? (
            // accessible: un solo elemento con il testo (TalkBack lo legge intero; Maestro trova testo e id insieme)
            <View
              testID={TID.outOfZoneBox}
              accessible
              accessibilityLabel={t('timbra.ozBox')}
              style={{ backgroundColor: c['warn-soft'], borderRadius: radius.card, padding: 14 }}
            >
              <T v="footnote" color={c.warn}>
                {t('timbra.ozBox')}
              </T>
            </View>
          ) : null}
          {requested ? (
            // R-30 punto 3; senza TL sul turno la conferma la dà un admin. Elemento unico per TalkBack e Maestro
            <View
              testID={TID.endRequestedBox}
              accessible
              accessibilityLabel={endRequestedText}
              style={{ backgroundColor: c['warn-soft'], borderRadius: radius.card, padding: 14 }}
            >
              <T v="footnote" color={c.warn}>
                {endRequestedText}
              </T>
            </View>
          ) : null}
          {data?.denied && st.status === 'in_service' ? (
            <View
              accessible
              accessibilityLabel={t('timbra.denied')}
              style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 14 }}
            >
              <T v="footnote">{t('timbra.denied')}</T>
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
                label={onBreak ? t('timbra.resume') : t('timbra.pause')}
                disabled={busy || requested}
                onPress={() => void doBreak(onBreak ? 'end_break' : 'start_break')}
              />
            </View>
            <View style={{ flex: 1 }}>
              {requested ? (
                <Button
                  kind="secondary"
                  label={t('timbra.cancelEnd')}
                  disabled={busy || !online}
                  onPress={() => void doCancelEnd()}
                />
              ) : (
                // il TL con altri in servizio passa da M-10 (trasferimento o Chiudi per tutti, T-19)
                <Button
                  label={t('timbra.end')}
                  disabled={busy || (iAmTl && !online)}
                  onPress={() =>
                    iAmTl && (data?.othersInService ?? 0) > 0
                      ? svcEnd.start(data?.othersInService ?? 0)
                      : setEndSheet(true)
                  }
                />
              )}
            </View>
          </View>
        </View>
      ) : null}

      {entry?.clock_out_at && st.status === 'done' ? (
        <View testID={TID.shiftDoneCard}>
          <Card tone="ok">
            <T>
              {t('timbra.done', {
                in: hm(entry.clock_in_at),
                out: hm(entry.clock_out_at),
                dur: formatDuration(worked),
              })}
            </T>
            {iAmTl && entry.closed_by === 'self' ? null : (
              <T v="footnote" muted>
                {entry.closed_by === 'self' ? t('timbra.doneSelf') : t('timbra.doneTl')}
              </T>
            )}
            {/* M-08 Report del turno (T-19) */}
            <Button kind="secondary" label={t('timbra.report')} onPress={svcEnd.report} />
          </Card>
        </View>
      ) : null}

      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}

      <Sheet
        visible={endSheet}
        title={iAmTl ? t('timbra.endSheet.tlTitle') : t('timbra.endSheet.title')}
        cancelLabel={t('common.cancel')}
        onClose={() => setEndSheet(false)}
      >
        <T>
          {iAmTl
            ? t('timbra.endSheet.tlText')
            : t('timbra.endSheet.text', {
                project: shift?.project ?? '',
                h: formatDuration(worked),
                p: formatDuration(paused),
              })}
        </T>
        <Button
          label={iAmTl ? t('timbra.endSheet.tlConfirm') : t('timbra.endSheet.confirm')}
          disabled={busy}
          onPress={() => void doEnd()}
        />
      </Sheet>

      <Sheet visible={!!oz} title={t('timbra.oz.title')} cancelLabel={t('common.cancel')} onClose={() => setOz(null)}>
        <T>{oz?.d != null ? t('timbra.oz.text', { d: oz.d }) : t('location.denied')}</T>
        <Button label={t('timbra.oz.confirm')} disabled={busy} onPress={() => oz && void doPunch(oz.at, true)} />
      </Sheet>
      {/* R-85: SOS su Timbra (T-33) */}
      <SosCard />
      {svcEnd.ui}
      <Toast text={toast} onHide={() => setToast(null)} />
    </Screen>
  );
}
