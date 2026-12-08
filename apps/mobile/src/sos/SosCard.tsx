// SOS (05 R-85; 08 M-18 card SOS, M-22): card rossa chiara "Avvisa team leader e admin con la tua posizione." con il
// pulsante SOS. Si tiene premuto 2 s (anello che si riempie, vibrazione a inizio e fine; niente vibrazione sulla PWA);
// rilasciato prima non manda niente. Completato: foglio rosso "SOS inviato…" (offline: "SOS in coda…") con Chiama 112
// e Chiudi, posizione la più precisa entro 5 s (o senza), send_sos dalla coda (12; idempotente). Quando qualcuno lo
// gestisce: "{nome} si sta occupando del tuo SOS." (Realtime su sos_events). Su Timbra e in Altro. T-33, TC-69, TC-412.
// D-69 S-6: finché il suo SOS è aperto chi l'ha mandato vede "Il tuo SOS è attivo." e **Chiudi l'SOS** (apre M-22b,
// dove lo chiude con una conferma); chiuso da altri: "Chiuso da {nome} alle {ora}" per 24 ore.
// D-69: per chi lo manda l'SOS è silenzioso; sull'APK una vibrazione breve ogni 10 s finché è aperto (sa che è attivo).
// D-69 S-8: finché è aperto la posizione dal vivo la manda lo Shell ("Chi ti aiuta vede dove sei.", sos/live.ts), così
// continua su ogni scheda e, sull'APK, con l'app in secondo piano grazie al servizio di S-7.
// D-69 S-9 (D-75): sull'APK, con l'app davanti, anche microfono e telecamera in diretta ("Chi ti aiuta ti vede e ti
// sente."), senza registrazione; la manda lo Shell (sos/publish.native.ts).
import { TID, formatTime } from '@ephorax/shared';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, Text, Vibration, View } from 'react-native';
import { useAuth } from '../auth';
import { loadNames, namesKey } from '../chat/data';
import { useOffline } from '../offline/OfflineProvider';
import { supabase } from '../supabase';
import { useTheme } from '../theme';
import type { Fix } from '../location';
import { sosPosition } from '../timbra/geo';
import { loadMine, mineKey, mineRefetch } from './mine';
import { Button, Card, Sheet, T, typeStyle } from '../ui';

const HOLD_MS = 2000;
const SOS_PULSE_MS = 10_000; // D-69: vibrazione ogni 10 s a SOS aperto
const SIZE = 64;

const vibrate = (ms: number) => {
  if (Platform.OS !== 'web') Vibration.vibrate(ms);
};

/** Ultimo SOS di chi l'ha mandato: aperto → "Il tuo SOS è attivo.", chi l'ha accettato per primo (D-69 S-2) e
 *  Chiudi l'SOS (S-6); chiuso da altri → "Chiuso da {nome} alle {ora}" nelle 24 ore dopo. */
function Handling() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const me = profile?.id ?? '';
  const q = useQuery({
    queryKey: mineKey,
    enabled: !!me,
    queryFn: () => loadMine(me),
    refetchInterval: (query) => mineRefetch(query.state.data),
  });
  const names = useQuery({
    queryKey: namesKey,
    enabled: !!q.data,
    queryFn: loadNames,
    staleTime: 5 * 60_000,
  });
  useEffect(() => {
    if (!me) return;
    const ch = supabase
      .channel(`sos-mine-${me}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sos_events', filter: `profile_id=eq.${me}` },
        () => void qc.invalidateQueries({ queryKey: mineKey }),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sos_alerts' },
        () => void qc.invalidateQueries({ queryKey: mineKey }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [me, qc]);
  const s = q.data;
  const open = !!s && !s.resolved_at;
  useEffect(() => {
    if (!open || Platform.OS === 'web') return;
    const id = setInterval(() => Vibration.vibrate(150), SOS_PULSE_MS);
    return () => clearInterval(id);
  }, [open]);
  if (!s) return null;
  if (s.resolved_at && Date.now() - Date.parse(s.resolved_at) > 24 * 3600_000) return null;
  const first = (s.alerts ?? [])
    .filter((a) => a.response === 'accepted')
    .sort((a, b) => (a.responded_at ?? '').localeCompare(b.responded_at ?? ''))[0];
  if (s.resolved_at) {
    if (!s.resolved_by || s.resolved_by === me) return null;
    return (
      <T muted>
        {t('sos.resolvedBy', { nome: names.data?.[s.resolved_by] ?? '', ora: formatTime(new Date(s.resolved_at)) })}
      </T>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <T color={c.bad}>{t('sos.active')}</T>
      <T>{t('sos.live')}</T>
      {Platform.OS === 'android' ? <T>{t('sos.liveMedia')}</T> : null}
      {first ? <T color={c.bad}>{t('sos.handling', { nome: names.data?.[first.profile_id] ?? '' })}</T> : null}
      <Button kind="secondary" label={t('sos.resolve')} onPress={() => router.push(`/sos/${s.id}`)} />
    </View>
  );
}

// PWA su iPhone: tenendo premuto Safari seleziona il testo e apre il menu, il tocco viene annullato e l'SOS non parte.
// Sul pulsante e sulla card niente selezione, niente menu e niente gesti del browser.
const NO_SELECT = (
  Platform.OS === 'web'
    ? { userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none' }
    : {}
) as object;

export function SosCard() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const { online, enqueue } = useOffline();
  const [progress, setProgress] = useState(0);
  const [sheet, setSheet] = useState<'sent' | 'queued' | null>(null);
  const start = useRef<number | null>(null);
  // la posizione si cerca già durante i 2 s della pressione (R-85: entro 5 s)
  const pos = useRef<Promise<Fix | null> | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    start.current = null;
    setProgress(0);
  };
  useEffect(() => stop, []);
  const button = useRef<ComponentRef<typeof Pressable>>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = button.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    const block = (e: Event) => e.preventDefault();
    el.addEventListener('contextmenu', block);
    el.addEventListener('selectstart', block);
    return () => {
      el.removeEventListener('contextmenu', block);
      el.removeEventListener('selectstart', block);
    };
  }, []);

  async function send(pressedAt: Date) {
    vibrate(400);
    const offline = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.onLine === false : !online;
    setSheet(offline ? 'queued' : 'sent');
    const fix = await (pos.current ?? sosPosition());
    pos.current = null;
    await enqueue(
      'send_sos',
      null,
      { p_lat: fix?.lat ?? null, p_lng: fix?.lng ?? null, p_accuracy_m: fix ? Math.round(fix.accuracy) : null },
      pressedAt,
    );
    void qc.invalidateQueries({ queryKey: mineKey });
  }

  function pressIn() {
    stop();
    const at = Date.now();
    start.current = at;
    pos.current = sosPosition();
    vibrate(30);
    timer.current = setInterval(() => {
      const p = Math.min(1, (Date.now() - at) / HOLD_MS);
      setProgress(p);
      if (p >= 1) {
        stop();
        void send(new Date(at));
      }
    }, 50);
  }

  return (
    <Card tone="bad">
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12 }, NO_SELECT]}>
        <View style={{ flex: 1, gap: 4 }}>
          <T v="headline" color={c.bad}>
            {t('more.sosTitle')}
          </T>
          <T v="footnote">{t('more.sosText')}</T>
          {/* sul fondo rosso chiaro il grigio non ha contrasto sufficiente (axe, TC-413): testo pieno */}
          <T v="footnote">{t('sos.hold')}</T>
        </View>
        <Pressable
          ref={button}
          testID={TID.sosButton}
          role="button"
          aria-label={t('sos.button')}
          onPressIn={pressIn}
          onPressOut={() => {
            if (start.current !== null) stop(); // rilasciato prima dei 2 s: niente
          }}
          style={[
            {
              width: SIZE,
              height: SIZE,
              borderRadius: SIZE / 2,
              backgroundColor: c.bad,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            },
            NO_SELECT,
          ]}
        >
          {/* anello che si riempie: un riempimento dal basso dentro il cerchio */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: SIZE * progress,
              backgroundColor: c['bad-soft'],
              opacity: 0.45,
            }}
          />
          <Text selectable={false} style={[typeStyle('headline'), { color: c['on-ink'] }]}>
            {t('sos.button')}
          </Text>
        </Pressable>
      </View>
      <Handling />
      {/* D-69 S-5: senza rete si passa subito al 112, senza tenere premuto */}
      {!online ? (
        <Button kind="danger" label={t('sos.call112')} onPress={() => void Linking.openURL('tel:112')} />
      ) : null}
      <Sheet visible={sheet !== null} title={t('sos.button')} onClose={() => setSheet(null)}>
        <T color={c.bad}>{sheet === 'queued' ? t('sos.queued') : t('sos.sent')}</T>
        <View style={{ gap: 8 }}>
          <Button kind="danger" label={t('sos.call112')} onPress={() => void Linking.openURL('tel:112')} />
          <Button kind="secondary" label={t('common.close')} onPress={() => setSheet(null)} />
        </View>
      </Sheet>
    </Card>
  );
}
