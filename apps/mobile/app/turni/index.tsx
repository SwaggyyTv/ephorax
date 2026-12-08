// M-02 I miei turni (08): turni da oggi a 30 giorni ordinati per inizio, card con progetto, giorno, orario, team leader,
// colleghi, chip (cane, training, TL) e "Dettagli ›" → M-03; card ferie; riquadri dei cambi (T-21); campanella → M-21 (T-24). T-15, TC-309, T-21, TC-356.
import { addLocalDays, formatLocalDate, formatRome, formatWeekdayNum, shiftDay, TID } from '@ephorax/shared';
import { projectColors, radius } from '@ephorax/tokens';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useAuth } from '../../src/auth';
import { Bell } from '../../src/notifiche/Bell';
import { loadUpcoming, type Shift, type ShiftData } from '../../src/turni/data';
import { withOfflineCopy } from '../../src/offline/copy';
import { kv } from '../../src/offline/db';
import { ShiftDetail } from '../../src/turni/ShiftDetail';
import { SwapBoxes } from '../../src/turni/Swap';
import { useTheme } from '../../src/theme';
import { Card, Chip, Screen, T, Toast } from '../../src/ui';
import { Split, useTablet } from '../../src/ui/Split';

const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');

export function ShiftCard({ s, data, me, onPress }: { s: Shift; data: ShiftData; me: string; onPress(): void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const p = data.projects.find((x) => x.id === s.project_id);
  const mine = s.assignments.find((a) => a.profile_id === me);
  const tl = s.assignments.find((a) => a.is_team_leader);
  const name = (id: string) => data.people.find((x) => x.id === id)?.full_name ?? '';
  const others = s.assignments
    .filter((a) => a.profile_id !== me && !a.is_team_leader)
    .map((a) => name(a.profile_id)); // D-64.2: nome mostrato intero ("Polo M.")
  const dog = mine?.dog_id ? data.dogs.find((g) => g.id === mine.dog_id)?.name : null;
  const isToday = shiftDay(new Date(s.starts_at)) === shiftDay(new Date());
  const line3 = [
    tl ? t('turni.tl', { name: name(tl.profile_id) }) : null,
    others.length ? t('turni.with', { names: others.join(', ') }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      role="button"
      testID={TID.shiftCard(s.id)}
      onPress={onPress}
      style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 6 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View
          style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: projectColors[p?.color ?? 'blue']?.solid }}
        />
        <T v="headline" style={{ flex: 1 }}>
          {p?.code_name ?? ''}
        </T>
        <Chip label={isToday ? t('turni.today') : formatWeekdayNum(new Date(s.starts_at))} />
      </View>
      <T>
        {s.is_open_ended
          ? t('turni.timeOpen', { start: hm(s.starts_at), end: hm(s.ends_at) })
          : t('turni.time', { start: hm(s.starts_at), end: hm(s.ends_at) })}
      </T>
      {line3 ? (
        <T v="footnote" muted>
          {line3}
        </T>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {dog ? <Chip label={t('turni.dog', { dog })} /> : null}
        {s.kind === 'training' ? <Chip label={t('turni.training')} /> : null}
        {mine?.is_team_leader ? <Chip label={t('turni.youTl')} /> : null}
        <View style={{ flex: 1 }} />
        <T v="footnote" color={c.link}>
          {t('turni.details')}
        </T>
      </View>
    </Pressable>
  );
}

export default function Turni() {
  const { t } = useTranslation();
  const router = useRouter();
  const { profile } = useAuth();
  const me = profile?.id ?? '';
  const today = shiftDay(new Date());
  // T-17 (12): senza rete vale l'ultima copia sul telefono; networkMode always perché offline la richiesta non resti in pausa
  const q = useQuery({
    queryKey: ['upcoming', me, today],
    queryFn: () => withOfflineCopy(`upcoming:${me}`, () => loadUpcoming(today), kv),
    enabled: !!me,
    networkMode: 'always',
  });
  const data = q.data;
  const now = Date.now();
  const limit = Date.parse(`${addLocalDays(today, 31)}T00:00:00Z`);
  const mine = (data?.shifts ?? []).filter(
    (s) =>
      s.assignments.some((a) => a.profile_id === me) && Date.parse(s.ends_at) > now && Date.parse(s.starts_at) < limit,
  );
  const leaves = (data?.leaves ?? []).filter(
    (l) => l.profile_id === me && l.end_date >= today && l.status !== 'cancelled',
  );
  const [toast, setToast] = useState<string | null>(null);
  // 10 Tablet: la scheda si apre a destra della lista
  const tablet = useTablet();
  const [open, setOpen] = useState<string | null>(null);
  const list = (
    <Screen title={t('screens.turni.title')} right={<Bell />}>
      <SwapBoxes me={me} onToast={setToast} />
      {data && !mine.length && !leaves.length ? <T muted>{t('turni.empty')}</T> : null}
      {data
        ? mine.map((s) => (
            <ShiftCard
              key={s.id}
              s={s}
              data={data}
              me={me}
              onPress={() => (tablet ? setOpen(s.id) : router.push(`/turni/${s.id}`))}
            />
          ))
        : null}
      {leaves.map((l) => (
        <Card key={`${l.start_date}-${l.end_date}`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T v="headline" style={{ flex: 1 }}>
              {t('turni.leave')}
            </T>
            <Chip
              label={t(`turni.leaveStatus.${l.status}`)}
              tone={l.status === 'approved' ? 'ok' : l.status === 'pending' ? 'warn' : 'bad'}
            />
          </View>
          <T muted>
            {l.start_date === l.end_date
              ? formatLocalDate(l.start_date)
              : `${formatLocalDate(l.start_date)} - ${formatLocalDate(l.end_date)}`}
          </T>
        </Card>
      ))}
      <Toast text={toast} onHide={() => setToast(null)} />
    </Screen>
  );
  return tablet ? <Split list={list} detail={open ? <ShiftDetail key={open} id={open} embedded /> : null} /> : list;
}
