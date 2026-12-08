// M-22b SOS ricevuto (08; R-85): si apre dalla notifica sos / sos_resolved (deep link sos/{id}). Titolo "SOS di {nome}",
// "Inviato alle {ora}" (+ "arrivato in ritardo"), turno e progetto (nome in codice) con il team leader, "Precisione {n} m"
// o "Posizione non disponibile", Apri in Mappe (D-25), Chiama {nome}, Chiama 112. Realtime su sos_events.
// D-69 S-6: chiude chi l'ha mandato; admin e TL del turno al suo posto con motivo e seconda conferma (resolve_sos);
// chiuso: card grigia "Chiuso da {nome} alle {ora}". Il report lo scrive chi ha accettato per primo, un admin lo
// completa (report_sos).
// T-33, TC-71. D-69 S-2: chi l'ha ricevuto (sos_alerts) risponde Accetta / Rifiuta (respond_sos); chi l'ha mandato e gli
// admin vedono "Accettato da: …". D-69 S-8, D-72: "Ultima posizione aggiornata {n} secondi fa"; Apri in Mappe
// usa l'ultima. D-69 S-9 (D-75): se chi l'ha mandato manda la diretta (live_at), chi vede l'SOS la guarda e l'ascolta
// con Guarda e ascolta (anche dalla PWA, D-71); a SOS chiuso il riquadro sparisce e la diretta si chiude.
import { TID, errorText, formatTime } from '@ephorax/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, View } from 'react-native';
import { useAuth } from '../../src/auth';
import { loadNames, namesKey } from '../../src/chat/data';
import { mapsUrl } from '../../src/maps';
import { LiveView } from '../../src/sos/LiveView';
import { supabase } from '../../src/supabase';
import { stopRing } from '../../src/sos/ring';
import { useTheme } from '../../src/theme';
import { Button, Card, Field, Screen, Sheet, T } from '../../src/ui';

interface Sos {
  id: string;
  profile_id: string;
  shift_id: string | null;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  position_at: string | null;
  live_at: string | null;
  device_at: string;
  delayed: boolean;
  resolved_by: string | null;
  resolved_at: string | null;
  closed_reason: string | null;
  report: string | null;
  report_by: string | null;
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
      'id, profile_id, shift_id, lat, lng, accuracy_m, position_at, live_at, device_at, delayed, resolved_by, resolved_at, closed_reason, report, report_by, shift:shifts(project:projects(code_name))',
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

/** D-72: "Ultima posizione aggiornata {n} secondi fa", che avanza ogni secondo; oltre un minuto in minuti. */
function PositionAgo({ at }: { at: string }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const sec = Math.max(0, Math.floor((now - Date.parse(at)) / 1000));
  return (
    <T muted>{sec < 60 ? t('sos.positionAgo', { count: sec }) : t('sos.positionAgoMin', { count: Math.floor(sec / 60) })}</T>
  );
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
  const [step, setStep] = useState<'self' | 'reason' | 'again' | null>(null);
  const [reason, setReason] = useState('');
  const [report, setReport] = useState<string | null>(null);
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
  const isAdmin = profile?.system_role === 'admin';
  const own = s.profile_id === me;
  const canResolve = !s.resolved_at && (own || isAdmin || d.tl === me);

  const mine = d.alerts.find((a) => a.profile_id === me) ?? null;
  const acceptedBy = d.alerts
    .filter((a) => a.response === 'accepted')
    .sort((a, b) => (a.responded_at ?? '').localeCompare(b.responded_at ?? ''))
    .map((a) => a.profile_id);
  const acceptedNames = acceptedBy.map((p) => names.data?.[p] ?? '').filter(Boolean);
  const canReport = !!s.resolved_at && (isAdmin || acceptedBy[0] === me);
  const reportText = report ?? s.report ?? '';

  async function respond(response: 'accepted' | 'declined') {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('respond_sos', { p_sos_id: s.id, p_response: response });
    setBusy(false);
    if (!error) void stopRing(s.id); // D-79: risposto dalla schermata, lo squillo smette
    if (error) setErr(errorText(error.message));
    await qc.invalidateQueries({ queryKey: key });
  }

  async function resolve() {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('resolve_sos', { p_sos_id: s.id, p_reason: own ? null : reason.trim() });
    setBusy(false);
    setStep(null);
    if (error) setErr(errorText(error.message));
    await qc.invalidateQueries({ queryKey: key });
  }

  async function saveReport() {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('report_sos', { p_sos_id: s.id, p_text: reportText.trim() });
    setBusy(false);
    if (error) setErr(errorText(error.message));
    else setReport(null);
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
        {/* D-69 S-8: posizione aggiornata dal vivo da chi l'ha mandato (Realtime su sos_events) */}
        {hasPos && s.position_at && !s.resolved_at ? <PositionAgo at={s.position_at} /> : null}
      </Card>
      {/* D-69 S-9: diretta di chi l'ha mandato, solo a SOS aperto e mai per chi l'ha mandato */}
      {s.live_at && !s.resolved_at && !own ? <LiveView sosId={s.id} liveAt={s.live_at} /> : null}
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
      {acceptedNames.length ? <T>{t('sos.acceptedBy', { nomi: acceptedNames.join(', ') })}</T> : null}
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
          {s.closed_reason ? <T muted>{s.closed_reason}</T> : null}
        </Card>
      ) : null}
      {s.report && s.report_by ? (
        <Card>
          <T v="headline">{t('sos.reportBy', { nome: names.data?.[s.report_by] ?? '' })}</T>
          <T>{s.report}</T>
        </Card>
      ) : null}
      {canReport ? (
        <View style={{ gap: 8 }}>
          <Field
            label={t('sos.reportHint')}
            multiline
            maxLength={2000}
            value={reportText}
            onChangeText={setReport}
            style={{ height: 120, paddingTop: 12, textAlignVertical: 'top' }}
          />
          <Button
            label={t('sos.reportSave')}
            disabled={busy || report === null || reportText.trim().length < 5}
            onPress={() => void saveReport()}
          />
        </View>
      ) : null}
      {canResolve ? (
        <Button
          testID={TID.sosClose}
          kind="secondary"
          label={t('sos.resolve')}
          disabled={busy}
          onPress={() => setStep(own ? 'self' : 'reason')}
        />
      ) : null}
      {err ? <T color={c.bad}>{err}</T> : null}
      <Sheet visible={step !== null} title={t('sos.button')} cancelLabel={t('common.cancel')} onClose={() => setStep(null)}>
        {step === 'self' ? <T>{t('sos.confirmSelf')}</T> : null}
        {step === 'reason' ? (
          <>
            <T>{t('sos.confirm', { nome: name })}</T>
            <Field label={t('sos.reason')} value={reason} onChangeText={setReason} maxLength={500} />
            <Button
              testID={TID.sosReasonNext}
              label={t('sos.resolve')}
              disabled={reason.trim().length < 5}
              onPress={() => setStep('again')}
            />
          </>
        ) : null}
        {step === 'again' ? <T>{t('sos.confirmAgain')}</T> : null}
        {step === 'self' || step === 'again' ? (
          <Button
            testID={TID.sosResolveConfirm}
            kind="danger"
            label={t('sos.resolve')}
            disabled={busy}
            onPress={() => void resolve()}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}
