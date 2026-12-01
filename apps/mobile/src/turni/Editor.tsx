// M-24 Editor turno (08): foglio a tutto schermo. Progetto, Giorno, Inizio, Fine (fine ≤ inizio = giorno dopo), turno
// aperto, K9, note, operatori con TL e cane (D-07), avvisi di R-11 sotto ogni persona, riepilogo, Salva turno /
// Salva comunque ({n}), in modifica Rimuovi turno. Avvisi da conflicts() locale; decide save_shift. Come nel pannello
// (A-04), in modifica contano solo gli avvisi nuovi (D-45). T-15, TC-308.
import {
  addLocalDays,
  conflicts,
  countConflicts,
  defaultDogFor,
  errorText,
  formatRome,
  romeToUtc,
  shiftDay,
  type Conflict,
} from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Button, Check, Field, Select, T, typeStyle } from '../ui';
import { deleteShift, RpcError, saveShift, type Shift, type ShiftData } from './data';

export interface Draft {
  id: string | null;
  updated_at: string | null;
  project_id: string;
  day: string;
  start: string;
  end: string;
  open: boolean;
  k9: boolean;
  notes: string;
  people: { profile_id: string; dog_id: string | null; tl: boolean }[];
}

const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');
export function draftOf(s: Shift): Draft {
  return {
    id: s.id,
    updated_at: s.updated_at,
    project_id: s.project_id,
    day: shiftDay(new Date(s.starts_at)),
    start: hm(s.starts_at),
    end: hm(s.ends_at),
    open: s.is_open_ended,
    k9: s.requires_k9,
    notes: s.notes ?? '',
    people: s.assignments.map((a) => ({ profile_id: a.profile_id, dog_id: a.dog_id, tl: a.is_team_leader })),
  };
}
export function timesOf(d: Pick<Draft, 'day' | 'start' | 'end'>): { s: Date; e: Date } {
  const s = romeToUtc(d.day, d.start);
  let e = romeToUtc(d.day, d.end);
  if (e <= s) e = romeToUtc(addLocalDays(d.day, 1), d.end);
  return { s, e };
}
export function conflictsOf(d: Draft, data: ShiftData): Conflict[] {
  const { s, e } = timesOf(d);
  return conflicts(
    {
      ...(d.id ? { id: d.id } : {}),
      projectId: d.project_id,
      startsAt: s,
      endsAt: e,
      requiresK9: d.k9,
      assignments: d.people.map((p) => ({ profileId: p.profile_id, dogId: p.dog_id })),
    },
    data.ctx,
  );
}
const valid = (d: Draft) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d.day) && /^\d{2}:\d{2}$/.test(d.start) && /^\d{2}:\d{2}$/.test(d.end);

export function ShiftEditor({
  data,
  initial,
  onClose,
  onSaved,
}: {
  data: ShiftData;
  initial: Draft;
  onClose(): void;
  onSaved(id: string | null): void;
}) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [d, setD] = useState<Draft>(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  const list = useMemo(() => (valid(d) && d.project_id ? conflictsOf(d, data) : []), [d, data]);
  const before = useMemo(() => (initial.id && valid(initial) ? conflictsOf(initial, data) : []), [initial, data]);
  const n = countConflicts(
    list.filter((x) => !before.some((b) => b.code === x.code && b.profileId === x.profileId && b.text === x.text)),
  );
  const people = data.people.filter((p) => p.active && p.works_shifts);

  function toggle(pid: string, on: boolean) {
    const person = data.people.find((p) => p.id === pid)!;
    const own = data.dogs.find((g) => g.ownership === 'personal' && g.owner_id === pid && g.active)?.id ?? null;
    setD((x) => ({
      ...x,
      people: on
        ? [
            ...x.people,
            {
              profile_id: pid,
              dog_id: person.is_k9 ? defaultDogFor({ id: pid, personalDogId: own }, { requiresK9: x.k9 }) : null,
              tl: x.people.length === 0,
            },
          ]
        : x.people.filter((p) => p.profile_id !== pid),
    }));
  }
  const patch = (pid: string, p: Partial<Draft['people'][number]>) =>
    setD((x) => ({
      ...x,
      people: x.people.map((y) => (y.profile_id === pid ? { ...y, ...p } : p.tl ? { ...y, tl: false } : y)),
    }));

  async function save() {
    setErr(null);
    if (!valid(d)) return setErr(errorText('VALIDATION'));
    const { s, e } = timesOf(d);
    setBusy(true);
    try {
      // sul telefono il pulsante "Salva comunque ({n})" è già la conferma (M-24)
      const r = await saveShift(
        {
          shift_id: d.id,
          updated_at: d.updated_at,
          project_id: d.project_id,
          starts_at: s.toISOString(),
          ends_at: e.toISOString(),
          is_open_ended: d.open,
          requires_k9: d.k9,
          notes: d.notes.trim() || null,
          assignments: d.people.map((p) => ({ profile_id: p.profile_id, dog_id: p.dog_id, is_team_leader: p.tl })),
        },
        n > 0,
      );
      onSaved(r.shift_id);
    } catch (x) {
      setErr(errorText(x instanceof RpcError ? x.code : 'INTERNAL'));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!d.id) return;
    try {
      await deleteShift(d.id);
      onSaved(null);
    } catch (x) {
      setRemoving(false);
      setErr(errorText(x instanceof RpcError ? x.code : 'INTERNAL'));
    }
  }

  const title = d.id ? t('admin.calendario.editor.edit') : t('admin.calendario.editor.new');
  const tone = (x: Conflict) => (x.level === 'info' ? c.muted : c.warn);
  const Line = ({ x }: { x: Conflict }) => (
    <T v="footnote" color={tone(x)}>
      {x.level === 'info' ? 'i ' : '! '}
      {x.text}
    </T>
  );
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View role="dialog" aria-label={title} style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: 52 }}>
          <Text role="heading" aria-level={2} style={[typeStyle('headline'), { color: c.ink, flex: 1 }]}>
            {title}
          </Text>
          <Button kind="link" label={t('admin.calendario.editor.close')} onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 24 }}>
          <Select
            label={t('admin.calendario.editor.project')}
            value={d.project_id}
            options={data.projects
              .filter((p) => p.active || p.id === d.project_id)
              .map((p) => ({ value: p.id, label: p.code_name }))}
            onChange={(v) => set({ project_id: v })}
          />
          <Field label={t('admin.calendario.editor.day')} value={d.day} onChangeText={(v) => set({ day: v })} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label={t('admin.calendario.editor.start')}
                value={d.start}
                onChangeText={(v) => set({ start: v })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field label={t('admin.calendario.editor.end')} value={d.end} onChangeText={(v) => set({ end: v })} />
            </View>
          </View>
          <Check label={t('admin.calendario.editor.open')} checked={d.open} onChange={(v) => set({ open: v })} />
          {/* seconda frase fuori dall'etichetta: "fine" non deve dare il nome al campo Fine (D-46) */}
          <T v="footnote" muted>
            {t('admin.calendario.editor.openHint')}
          </T>
          <Check label={t('admin.calendario.editor.k9')} checked={d.k9} onChange={(v) => set({ k9: v })} />
          {list
            .filter((x) => x.profileId === null)
            .map((x) => (
              <Line key={x.code} x={x} />
            ))}
          <Field
            label={t('admin.calendario.editor.notes')}
            value={d.notes}
            placeholder={t('admin.calendario.editor.notesPlaceholder')}
            onChangeText={(v) => set({ notes: v })}
            maxLength={1000}
          />
          <T v="section" muted>
            {t('admin.calendario.editor.operators')}
          </T>
          {people.map((p) => {
            const sel = d.people.find((x) => x.profile_id === p.id);
            const dogs = data.dogs.filter((g) => g.active && (g.ownership === 'pool' || g.owner_id === p.id));
            return (
              <View
                key={p.id}
                role="group"
                aria-label={p.full_name}
                style={{
                  backgroundColor: c.surface,
                  borderRadius: radius.field,
                  paddingHorizontal: 12,
                  paddingVertical: 4,
                  gap: 4,
                }}
              >
                <Check label={p.full_name} checked={!!sel} onChange={(v) => toggle(p.id, v)} />
                {sel ? (
                  <View style={{ gap: 6, paddingBottom: 6 }}>
                    <Pressable
                      role="radio"
                      aria-checked={sel.tl}
                      onPress={() => patch(p.id, { tl: true })}
                      style={{ minHeight: 36, justifyContent: 'center' }}
                    >
                      <T v="footnote" color={sel.tl ? c.ink : c.muted}>
                        {sel.tl ? '● ' : '○ '}
                        {t('admin.calendario.editor.teamLeader')}
                      </T>
                    </Pressable>
                    {p.is_k9 ? (
                      <Select
                        label={t('admin.calendario.editor.dog')}
                        value={sel.dog_id ?? ''}
                        options={[
                          { value: '', label: t('admin.calendario.editor.noDog') },
                          ...dogs.map((g) => ({
                            value: g.id,
                            label:
                              g.ownership === 'personal'
                                ? t('admin.calendario.editor.personalDog', { name: g.name })
                                : g.name,
                          })),
                        ]}
                        onChange={(v) => patch(p.id, { dog_id: v || null })}
                      />
                    ) : null}
                  </View>
                ) : null}
                {list
                  .filter((x) => x.profileId === p.id)
                  .map((x, i) => (
                    <Line key={i} x={x} />
                  ))}
              </View>
            );
          })}
          <View style={{ backgroundColor: n ? c['warn-soft'] : c['ok-soft'], borderRadius: radius.field, padding: 12 }}>
            <T v="footnote" color={n ? c.warn : c.ok}>
              {n ? t('admin.calendario.editor.warn', { n }) : t('admin.calendario.editor.ok')}
            </T>
          </View>
          {err ? (
            <View role="alert">
              <T v="footnote" color={c.bad}>
                {err}
              </T>
            </View>
          ) : null}
          <Button
            label={n ? t('admin.calendario.editor.saveAnyway', { n }) : t('admin.calendario.editor.save')}
            disabled={busy}
            onPress={() => void save()}
          />
          {d.id ? (
            removing ? (
              <View style={{ gap: 8 }}>
                <T>{t('admin.calendario.removeConfirm')}</T>
                <Button kind="danger" label={t('admin.calendario.remove')} onPress={() => void remove()} />
                <Button kind="secondary" label={t('common.cancel')} onPress={() => setRemoving(false)} />
              </View>
            ) : (
              <Button kind="link" label={t('admin.calendario.editor.remove')} onPress={() => setRemoving(true)} />
            )
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
