// Cambio turno (08 M-04 foglio "Con chi cambi?", M-02 riquadri dei cambi; 05 R-60…R-65; 07 swap_candidates,
// request_swap, respond_swap, cancel_swap). T-21, TC-68, TC-356.
import { errorText, formatRome, formatWeekdayNum, TID } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { supabase } from '../supabase';
import { useTheme } from '../theme';
import { Button, Chip, Sheet, T, typeStyle } from '../ui';

const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');

interface Candidate {
  profile_id: string;
  name: string;
  is_k9: boolean;
  blocked: string[];
  warnings: string[];
}
interface SwapRow {
  id: string;
  shift_id: string;
  from_profile: string;
  to_profile: string;
  starts_at: string;
  project: string;
  a: string;
  b: string;
}

async function rpcData<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return (data as { data: T }).data;
}

/** Riga del candidato: testo con tono (data-tone per i test) e Scegli. */
function CandidateRow({ c: x, busy, onChoose }: { c: Candidate; busy: boolean; onChoose(): void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const blocked = x.blocked.length > 0;
  const tone = blocked ? 'bad' : x.warnings.length ? 'warn' : 'ok';
  const text = blocked
    ? t('swap.blocked', { motivi: x.blocked.join(', ') })
    : x.warnings.length
      ? t('swap.warn', { avvisi: x.warnings.join(', ') })
      : t('swap.ok');
  return (
    <View
      role="listitem"
      testID={TID.swapCandidate(x.name)}
      accessible
      accessibilityLabel={`${x.name}. ${text}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T>{x.name}</T>
          {x.is_k9 ? <Chip label={t('swap.k9chip')} /> : null}
        </View>
        <Text
          {...({ dataSet: { tone } } as object)}
          style={[typeStyle('footnote'), { color: tone === 'bad' ? c.bad : tone === 'warn' ? c.warn : c.ok }]}
        >
          {text}
        </Text>
      </View>
      <View testID={TID.swapChoose(x.name)} accessible={false}>
        <Button kind="secondary" label={t('swap.choose')} disabled={blocked || busy} onPress={onChoose} />
      </View>
    </View>
  );
}

/** M-04 Foglio cambio turno. */
export function SwapSheet({
  visible,
  shiftId,
  title,
  k9,
  onClose,
  onSent,
}: {
  visible: boolean;
  shiftId: string;
  title: string;
  k9: boolean;
  onClose(): void;
  onSent(name: string): void;
}) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['swap-candidates', shiftId],
    enabled: visible,
    queryFn: () => rpcData<Candidate[]>('swap_candidates', { p_shift_id: shiftId }),
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function choose(x: Candidate) {
    setBusy(true);
    setErr(null);
    try {
      await rpcData('request_swap', { p_shift_id: shiftId, p_to_profile: x.profile_id });
      void qc.invalidateQueries({ queryKey: ['swaps'] });
      onSent(x.name);
    } catch (e) {
      setErr(errorText(e instanceof Error ? e.message : 'INTERNAL'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet visible={visible} title={t('swap.title')} cancelLabel={t('swap.close')} onClose={onClose}>
      <T v="footnote" muted>
        {title}
      </T>
      {k9 ? <T v="footnote">{t('swap.k9')}</T> : null}
      <View role="list">
        {(q.data ?? []).map((x) => (
          <CandidateRow key={x.profile_id} c={x} busy={busy} onChoose={() => void choose(x)} />
        ))}
      </View>
      {q.isSuccess && !q.data.length ? <T muted>{t('swap.none')}</T> : null}
      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}
    </Sheet>
  );
}

const loadSwaps = () => rpcData<SwapRow[]>('my_swaps', {});

/** M-02: riquadro ambra del mio cambio in attesa e riquadro delle richieste che ricevo. */
export function SwapBoxes({ me, onToast }: { me: string; onToast(t: string): void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['swaps', me], enabled: !!me, queryFn: loadSwaps });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function act(
    fn: string,
    args: Record<string, unknown>,
    done?: (r: { status?: string; reasons?: string[] } | undefined) => void,
  ) {
    setBusy(true);
    setErr(null);
    try {
      const r = await rpcData<{ status?: string; reasons?: string[] } | undefined>(fn, args);
      done?.(r);
    } catch (e) {
      setErr(errorText(e instanceof Error ? e.message : 'INTERNAL'));
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: ['swaps'] });
      void qc.invalidateQueries({ queryKey: ['upcoming'] });
    }
  }
  const rows = q.data ?? [];
  const day = (r: SwapRow) => formatWeekdayNum(new Date(r.starts_at));
  return (
    <>
      {rows
        .filter((r) => r.from_profile === me)
        .map((r) => (
          <View
            key={r.id}
            testID={TID.swapBox}
            style={{ backgroundColor: c['warn-soft'], borderRadius: radius.card, padding: 16, gap: 8 }}
          >
            <T>{t('swap.pending', { nome: r.b, progetto: r.project, giorno: day(r) })}</T>
            <View style={{ alignSelf: 'flex-start' }}>
              <Button
                kind="secondary"
                label={t('swap.cancel')}
                disabled={busy}
                onPress={() => void act('cancel_swap', { p_swap_id: r.id })}
              />
            </View>
          </View>
        ))}
      {rows
        .filter((r) => r.to_profile === me)
        .map((r) => (
          // tocco sul riquadro → M-03 di quel turno (R-64: il destinatario lo vede anche prima del cambio)
          <Pressable
            key={r.id}
            testID={TID.swapBox}
            onPress={() => router.push(`/turni/${r.shift_id}`)}
            style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 8 }}
          >
            <T>{t('swap.incoming', { nome: r.a, progetto: r.project, giorno: day(r), ora: hm(r.starts_at) })}</T>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Button
                  label={t('swap.accept')}
                  disabled={busy}
                  onPress={() =>
                    void act('respond_swap', { p_swap_id: r.id, p_accept: true }, (x) =>
                      onToast(
                        x?.status === 'blocked'
                          ? t('swap.blockedNow', { motivi: (x.reasons ?? []).join(', ') })
                          : t('swap.accepted'),
                      ),
                    )
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  kind="secondary"
                  label={t('swap.decline')}
                  disabled={busy}
                  onPress={() =>
                    void act('respond_swap', { p_swap_id: r.id, p_accept: false }, () => onToast(t('swap.declined')))
                  }
                />
              </View>
            </View>
          </Pressable>
        ))}
      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}
    </>
  );
}
