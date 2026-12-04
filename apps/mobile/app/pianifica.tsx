// M-23 Pianifica (08, sezione admin): striscia dei giorni della settimana (oggi nel cerchio nero), Nuovo turno → M-24,
// card dei turni del giorno con chip "{n} avvisi" (R-11), orario, persone + cani · Gestisci › → M-03. T-15, TC-308.
import { addLocalDays, countConflicts, formatRome, mondayOf, romeToUtc, shiftDay } from '@ephorax/shared';
import { projectColors, radius } from '@ephorax/tokens';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { loadWeek } from '../src/turni/data';
import { conflictsOf, draftOf, ShiftEditor, type Draft } from '../src/turni/Editor';
import { useTheme } from '../src/theme';
import { Button, Chip, Screen, T } from '../src/ui';

const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');
const first = (name: string) => name.split(' ')[0] ?? name;

export default function Pianifica() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const today = shiftDay(new Date());
  const monday = mondayOf(today);
  const [day, setDay] = useState(today);
  const [draft, setDraft] = useState<Draft | null>(null);
  const q = useQuery({ queryKey: ['week', monday], queryFn: () => loadWeek(monday) });
  const data = q.data;
  const days = Array.from({ length: 7 }, (_, i) => addLocalDays(monday, i));
  const ds = romeToUtc(day, '00:00').getTime();
  const de = romeToUtc(addLocalDays(day, 1), '00:00').getTime();
  const shifts = (data?.shifts ?? []).filter((s) => Date.parse(s.starts_at) < de && Date.parse(s.ends_at) > ds);
  // turno nuovo senza ora: 05:30-16:00 come nel pannello (D-46, deciso da Andrea il 04/12/2026)
  const blank = (): Draft => ({
    id: null,
    updated_at: null,
    project_id: data?.projects.find((p) => p.active)?.id ?? '',
    day,
    start: '05:30',
    end: '16:00',
    open: false,
    k9: false,
    notes: '',
    people: [],
  });

  return (
    <Screen title={t('tabs.pianifica')}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {days.map((d) => {
          const on = d === day;
          const label = formatRome(romeToUtc(d, '12:00'), 'EEE d');
          return (
            <Pressable
              key={d}
              role="button"
              aria-label={label.charAt(0).toUpperCase() + label.slice(1)}
              aria-pressed={on}
              onPress={() => setDay(d)}
              style={{
                alignItems: 'center',
                gap: 4,
                paddingVertical: 6,
                paddingHorizontal: 8,
                borderRadius: radius.field,
                backgroundColor: on ? c.surface : 'transparent',
              }}
            >
              <T v="footnote" muted>
                {formatRome(romeToUtc(d, '12:00'), 'EEE')}
              </T>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: d === today ? c.ink : 'transparent',
                }}
              >
                <T v="headline" color={d === today ? c['on-ink'] : c.ink}>
                  {Number(d.slice(8))}
                </T>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      <Button label={t('pianifica.newShift')} disabled={!data} onPress={() => setDraft(blank())} />
      {data && !shifts.length ? <T muted>{t('pianifica.empty')}</T> : null}
      {data
        ? shifts.map((s) => {
            const p = data.projects.find((x) => x.id === s.project_id);
            const n = countConflicts(conflictsOf(draftOf(s), data));
            const names = s.assignments
              .map((a) => first(data.people.find((x) => x.id === a.profile_id)?.full_name ?? ''))
              .join(', ');
            const dogs = s.assignments
              .flatMap((a) => (a.dog_id ? [data.dogs.find((g) => g.id === a.dog_id)?.name ?? ''] : []))
              .join(', ');
            return (
              <Pressable
                key={s.id}
                role="button"
                onPress={() => router.push(`/turni/${s.id}`)}
                style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 6 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: projectColors[p?.color ?? 'blue']?.solid,
                    }}
                  />
                  <T v="headline" style={{ flex: 1 }}>
                    {p?.code_name ?? ''}
                  </T>
                  {n ? <Chip tone="warn" label={t('pianifica.warnings', { n })} /> : null}
                </View>
                <T>
                  {t('turni.time', { start: hm(s.starts_at), end: s.is_open_ended ? t('turni.open') : hm(s.ends_at) })}
                </T>
                <T v="footnote" muted>
                  {dogs ? t('pianifica.dogs', { names, dogs }) : t('pianifica.people', { names })}
                </T>
              </Pressable>
            );
          })
        : null}
      {draft && data ? (
        <ShiftEditor
          data={data}
          initial={draft}
          onClose={() => setDraft(null)}
          onSaved={() => {
            setDraft(null);
            void q.refetch();
          }}
        />
      ) : null}
    </Screen>
  );
}
