// M-03 Scheda turno (08): barra "‹ Turni" e chip di stato; blocchi Turno, Cosa succede, Dove (schema del raggio in SVG,
// Apri in Mappe, D-25), Il team, Requisiti (avvisi R-11 per me), La tua timbratura, Note, Report, Cronologia (R-90),
// Chiedi cambio turno (solo assegnato e non iniziato), Gestione per admin / TL / altri. T-15, TC-309, TC-310.
import { errorText, formatDuration, formatRome, formatWeekdayNum, shiftDay, TID } from '@ephorax/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useAuth } from '../auth';
import { mapsUrl } from '../maps';
import { deleteShift, loadShiftDetail, RpcError } from './data';
import { conflictsOf, draftOf, ShiftEditor } from './Editor';
import { useTheme } from '../theme';
import { SwapSheet } from './Swap';
import { Block, Button, Card, Chip, Screen, T, Toast } from '../ui';

const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');
const initials = (n: string) =>
  n
    .split(' ')
    .map((x) => x[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** Corpo di M-03: schermata a sé (app/turni/[id].tsx) o colonna di destra su tablet (10 Tablet, senza "‹ Turni"). */
export function ShiftDetail({ id, embedded = false }: { id: string; embedded?: boolean }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const { profile } = useAuth();
  const me = profile?.id ?? '';
  const q = useQuery({ queryKey: ['shift', id, me], queryFn: () => loadShiftDetail(id, me), enabled: !!id && !!me });
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const back = embedded ? null : (
    <Button
      kind="link"
      label={t('turni.back')}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/turni'))}
    />
  );

  if (!q.data) {
    return (
      <Screen>
        <View style={{ alignSelf: 'flex-start' }}>{back}</View>
        {q.isFetched ? <T muted>{t('turni.notFound')}</T> : null}
      </Screen>
    );
  }
  const { data, shift: s, history, entry, ozCount } = q.data;
  const p = data.projects.find((x) => x.id === s.project_id);
  const mine = s.assignments.find((a) => a.profile_id === me);
  const isTl = !!mine?.is_team_leader;
  const admin = profile?.system_role === 'admin';
  const now = Date.now();
  const started = now >= Date.parse(s.starts_at) || s.service_status !== 'not_open';
  const done = s.service_status === 'closed' || now >= Date.parse(s.ends_at);
  const status =
    s.service_status === 'open'
      ? t('turni.running')
      : done
        ? t('turni.done')
        : shiftDay(new Date(s.starts_at)) === shiftDay(new Date())
          ? t('turni.today')
          : formatWeekdayNum(new Date(s.starts_at));
  const dur = formatDuration((Date.parse(s.ends_at) - Date.parse(s.starts_at)) / 60000);
  const myDog = mine?.dog_id ? data.dogs.find((g) => g.id === mine.dog_id)?.name : null;
  const place = {
    name: s.override_location_name ?? p?.location_name ?? '',
    lat: s.override_lat ?? p?.lat ?? 0,
    lng: s.override_lng ?? p?.lng ?? 0,
    r: s.override_radius_m ?? p?.radius_m ?? 0,
  };
  const required = (data.requirements[p?.project_type ?? ''] ?? []).map((code) => data.certLabels[code] ?? code);
  const myWarnings = mine ? conflictsOf(draftOf(s), data).filter((x) => x.profileId === me) : [];
  const name = (pid: string) => data.people.find((x) => x.id === pid)?.full_name ?? '';
  const os = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web';

  async function remove() {
    try {
      await deleteShift(s.id);
      router.replace(admin ? '/pianifica' : '/turni');
    } catch (x) {
      setRemoving(false);
      setErr(errorText(x instanceof RpcError ? x.code : 'INTERNAL'));
    }
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {back}
        <Chip label={status} tone={s.service_status === 'open' ? 'ok' : undefined} />
      </View>
      <Card>
        <T v="title">{p?.code_name ?? ''}</T>
        <T>
          {t('turni.dayTime', {
            day: formatWeekdayNum(new Date(s.starts_at)),
            start: hm(s.starts_at),
            end: s.is_open_ended ? t('turni.open') : hm(s.ends_at),
          })}
        </T>
        <T muted>{s.is_open_ended ? t('turni.openText', { dur, end: hm(s.ends_at) }) : t('turni.duration', { dur })}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {s.requires_k9 ? <Chip label={t('turni.chips.k9')} /> : null}
          {myDog ? <Chip label={t('turni.chips.yourDog', { dog: myDog })} /> : null}
          {isTl ? <Chip label={t('turni.chips.tl')} /> : null}
          {s.kind === 'training' ? <Chip label={t('turni.chips.training')} /> : null}
        </View>
      </Card>
      <Block title={t('turni.blocks.what')}>
        <T>{t('turni.what.radius', { r: place.r })}</T>
        {s.is_open_ended ? <T>{t('turni.what.open')}</T> : null}
        <T>{t('turni.what.tl')}</T>
        {s.kind === 'training' ? <T>{t('turni.what.training')}</T> : null}
      </Block>
      <Block title={t('turni.blocks.where')}>
        <T v="headline">{place.name}</T>
        <View testID={TID.radiusSchema} style={{ alignItems: 'center' }}>
          <Svg width={160} height={160} viewBox="0 0 160 160">
            <Circle cx={80} cy={80} r={70} stroke={c.ink} strokeWidth={1.5} strokeDasharray="6 5" fill="none" />
            <Circle cx={80} cy={80} r={5} fill={c.ink} />
          </Svg>
          <T v="footnote">{t('turni.where.radius', { r: place.r })}</T>
        </View>
        <T v="footnote" muted>
          {t('turni.where.outside')}
        </T>
        <Button
          kind="secondary"
          label={t('turni.where.maps')}
          onPress={() => void Linking.openURL(mapsUrl({ lat: place.lat, lng: place.lng, label: place.name }, os))}
        />
      </Block>
      <Block title={t('turni.blocks.team')}>
        {s.assignments.map((a) => {
          const dog = a.dog_id ? data.dogs.find((g) => g.id === a.dog_id)?.name : null;
          return (
            <View key={a.profile_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: c['surface-2'],
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T v="footnote">{initials(name(a.profile_id))}</T>
              </View>
              <T style={{ flex: 1 }}>
                {name(a.profile_id)}
                {a.profile_id === me ? ` ${t('turni.team.you')}` : ''}
                {a.is_team_leader ? ` ${t('turni.team.tl')}` : ''}
              </T>
              {dog ? (
                <T v="footnote" muted>
                  {t('turni.dog', { dog })}
                </T>
              ) : null}
            </View>
          );
        })}
      </Block>
      <Block title={t('turni.blocks.requirements')}>
        {required.map((r) => (
          <T key={r}>{r}</T>
        ))}
        {mine ? (
          myWarnings.length ? (
            myWarnings.map((w, i) => (
              <T key={i} color={c.warn}>
                {t('turni.req.warn', { text: w.text })}
              </T>
            ))
          ) : (
            <T color={c.ok}>{t('turni.req.ok')}</T>
          )
        ) : null}
      </Block>
      {entry ? (
        <Block title={t('turni.blocks.entry')}>
          <T>
            {entry.clock_out_at
              ? t('turni.entry.closed', {
                  in: hm(entry.clock_in_at),
                  out: hm(entry.clock_out_at),
                  dur: formatDuration((Date.parse(entry.clock_out_at) - Date.parse(entry.clock_in_at)) / 60000),
                })
              : t('turni.entry.running', {
                  in: hm(entry.clock_in_at),
                  dur: formatDuration((now - Date.parse(entry.clock_in_at)) / 60000),
                })}
          </T>
          {entry.out_of_zone ? <T color={c.warn}>{t('turni.entry.outZone')}</T> : null}
        </Block>
      ) : null}
      <Block title={t('turni.blocks.notes')}>
        <T muted={!s.notes}>{s.notes || t('turni.noNotes')}</T>
      </Block>
      {s.tl_report_notes ? (
        <Block title={t('turni.blocks.report')}>
          <T>{s.tl_report_notes}</T>
        </Block>
      ) : null}
      <Block title={t('turni.blocks.history')}>
        {history
          .filter((h) => h.text)
          .map((h, i) => (
            <T key={i} v="footnote">
              {formatRome(new Date(h.at), 'EEE HH:mm')} · {h.text}
            </T>
          ))}
      </Block>
      {/* M-04 foglio cambio turno (T-21) */}
      {mine && !started ? <Button label={t('turni.swap')} onPress={() => setSwapping(true)} /> : null}
      <SwapSheet
        visible={swapping}
        shiftId={s.id}
        title={t('swap.subtitle', {
          progetto: p?.code_name ?? '',
          giorno: formatWeekdayNum(new Date(s.starts_at)),
          ora: hm(s.starts_at),
        })}
        k9={s.requires_k9 || !!mine?.dog_id}
        onClose={() => setSwapping(false)}
        onSent={(nome) => {
          setSwapping(false);
          setToast(t('swap.sent', { nome }));
        }}
      />
      <Toast text={toast} onHide={() => setToast(null)} />
      {admin ? (
        <Card>
          <T>{t('turni.manage.admin')}</T>
          <Button label={t('turni.manage.edit')} onPress={() => setEditing(true)} />
          {removing ? (
            <>
              <T>{t('turni.manage.removeConfirm')}</T>
              <Button kind="danger" label={t('turni.manage.remove')} onPress={() => void remove()} />
              <Button kind="secondary" label={t('common.cancel')} onPress={() => setRemoving(false)} />
            </>
          ) : (
            <Button kind="link" label={t('turni.manage.remove')} onPress={() => setRemoving(true)} />
          )}
        </Card>
      ) : isTl ? (
        <Card>
          <T>{t('turni.manage.tl')}</T>
          {/* le azioni del servizio arrivano con T-17 e T-18 (scheda Servizio) */}
          {started ? <Button label={t('turni.manage.end')} onPress={() => router.replace('/servizio')} /> : null}
          <Button
            kind="secondary"
            label={t('turni.manage.oz', { n: ozCount })}
            onPress={() => router.replace('/servizio')}
          />
          <Button kind="secondary" label={t('turni.manage.chat')} onPress={() => router.replace('/chat')} />
        </Card>
      ) : (
        <T muted>{t('turni.manage.other')}</T>
      )}
      {err ? (
        <View role="alert">
          <T color={c.bad}>{err}</T>
        </View>
      ) : null}
      {editing ? (
        <ShiftEditor
          data={data}
          initial={draftOf(s)}
          onClose={() => setEditing(false)}
          onSaved={(sid) => {
            setEditing(false);
            if (sid) void q.refetch();
            else router.replace('/pianifica');
          }}
        />
      ) : null}
    </Screen>
  );
}
