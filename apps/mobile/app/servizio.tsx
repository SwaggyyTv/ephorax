// Scheda Servizio del TL (08 M-09): progetto, numeri (in servizio, da gestire), card "non aperto", fuori zona da
// risolvere (R-36: Era sul punto, Correggi arrivo → M-12), richieste di fine (R-30: Conferma / Non ancora), team con lo
// stato di ognuno, Termina servizio (M-10, M-11, M-08). In tempo reale (07 Realtime). T-18, T-19.
import { errorText, formatDuration, formatRome, TID } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native'; // Android: View accessibile = testo dei figli nell'elemento con l'id (Maestro, TC-64)
import { useAuth } from '../src/auth';
import { useCurrent } from '../src/current';
import { loadService, serviceKey, type MemberState, type OzCase } from '../src/servizio/data';
import { FixArrivalSheet, useServiceEnd } from '../src/servizio/ServiceEnd';
import { supabase } from '../src/supabase';
import { useTheme } from '../src/theme';
import { isOvertime, useOvertimeSettings } from '../src/timbra/overtime';
import { Block, Button, Card, Screen, T, Toast } from '../src/ui';

const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');

export default function Servizio() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const me = profile?.id ?? '';
  const cur = useCurrent(profile?.id);
  const shiftId = cur.data?.currentShiftId ?? null;
  const q = useQuery({ queryKey: serviceKey(shiftId), enabled: !!shiftId, queryFn: () => loadService(shiftId!, me) });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [fix, setFix] = useState<OzCase | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const svcEnd = useServiceEnd(shiftId, me, setToast);

  const refresh = () => void qc.invalidateQueries({ queryKey: serviceKey(shiftId) });
  // M-09: aggiornamento in tempo reale (timbrature e pause del turno, stato del servizio)
  useEffect(() => {
    if (!shiftId) return;
    const ch = supabase
      .channel(`servizio-${shiftId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'time_entries', filter: `shift_id=eq.${shiftId}` },
        refresh,
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'breaks' }, refresh)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'shifts', filter: `id=eq.${shiftId}` },
        refresh,
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
    // refresh dipende solo da shiftId
  }, [shiftId]);

  async function call(id: string, rpc: string, args: Record<string, unknown>) {
    setBusy(id);
    setErr(null);
    const { error } = await supabase.rpc(rpc, args);
    if (error) setErr(errorText(error.message));
    setBusy(null);
    refresh();
  }

  const d = q.data;
  const ot = useOvertimeSettings();
  // R-33 TL: oltre la fine presunta con qualcuno ancora in servizio (T-25)
  const overtime = !!d && d.status === 'open' && d.inService > 0 && isOvertime(d.endsAt, new Date(), ot.after);
  const stateTone: Record<MemberState, string> = {
    in_service: c.ok,
    end_requested: c.ink,
    out_of_zone: c.warn,
    on_break: c.warn,
    out: c.muted,
    not_yet: c.muted,
  };
  return (
    <Screen title={t('tabs.servizio')}>
      {d ? (
        <T v="section" muted>
          {t('servizio.subtitle', { project: d.project })}
        </T>
      ) : null}
      {overtime ? (
        <Card tone="warn">
          <T color={c.warn}>{t('servizio.overtime')}</T>
        </Card>
      ) : null}
      {d?.status === 'not_open' ? (
        <Card tone="warn">
          <T color={c.warn}>{t('servizio.notOpen')}</T>
        </Card>
      ) : null}

      {d ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1, backgroundColor: c.surface, borderRadius: radius.card, padding: 14 }}>
            <View
              testID={TID.serviceCount}
              accessible={Platform.OS !== 'web'}
              accessibilityLabel={Platform.OS !== 'web' ? `${d.inService}/${d.clocked}` : undefined}
            >
              <T v="title">{`${d.inService}/${d.clocked}`}</T>
            </View>
            <T v="footnote" muted>
              {t('servizio.inService')}
            </T>
          </View>
          <View style={{ flex: 1, backgroundColor: c.surface, borderRadius: radius.card, padding: 14 }}>
            <View
              testID={TID.toHandleBadge}
              accessible={Platform.OS !== 'web'}
              accessibilityLabel={Platform.OS !== 'web' ? String(d.toHandle) : undefined}
              {...({ dataSet: { tone: d.toHandle ? 'warn' : 'none' } } as object)}
            >
              <T v="title" color={d.toHandle ? c.warn : c.ink}>
                {String(d.toHandle)}
              </T>
            </View>
            <T v="footnote" muted>
              {t('servizio.toHandle')}
            </T>
          </View>
        </View>
      ) : null}

      {/* R-36: fuori zona; il proprio lo verifica un admin */}
      {d?.oz.map((o) => (
        <View
          key={o.entryId}
          testID={TID.outOfZoneCard(o.name)}
          style={{ backgroundColor: c['warn-soft'], borderRadius: radius.card, padding: 16, gap: 8 }}
        >
          <T v="headline">{t('servizio.oz', { nome: o.name })}</T>
          <T v="footnote" muted>
            {o.mocked
              ? t('servizio.ozMock', { ora: hm(o.clockInAt) })
              : o.distance != null
                ? t('servizio.ozDetail', { ora: hm(o.clockInAt), d: o.distance })
                : t('servizio.ozNoPos', { ora: hm(o.clockInAt) })}
          </T>
          {o.mine ? (
            <T v="footnote" muted>
              {t('servizio.ozMine')}
            </T>
          ) : (
            <>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label={t('servizio.ozOnSite')}
                    disabled={busy === o.entryId}
                    onPress={() =>
                      void call(o.entryId, 'resolve_out_of_zone', {
                        p_time_entry_id: o.entryId,
                        p_mode: 'confirmed_on_site',
                      })
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    kind="secondary"
                    label={t('servizio.ozFix')}
                    disabled={busy === o.entryId}
                    onPress={() => setFix(o)}
                  />
                </View>
              </View>
              <T v="footnote" muted>
                {t('servizio.ozHint')}
              </T>
            </>
          )}
        </View>
      ))}

      {d?.requests.map((r) => (
        <View
          key={r.entryId}
          testID={TID.endRequestCard(r.name)}
          style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 8 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.ink }} />
            <T v="headline">{t('servizio.endRequest', { nome: r.name })}</T>
          </View>
          <T v="footnote" muted>
            {t('servizio.endRequestDetail', { ora: hm(r.requestedAt), h: formatDuration(r.workedMin) })}
          </T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button
                label={t('servizio.confirm')}
                disabled={busy === r.entryId}
                onPress={() => void call(r.entryId, 'confirm_end', { p_time_entry_id: r.entryId })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                kind="secondary"
                label={t('servizio.notYet')}
                disabled={busy === r.entryId}
                onPress={() => void call(r.entryId, 'deny_end', { p_time_entry_id: r.entryId })}
              />
            </View>
          </View>
        </View>
      ))}

      {d ? (
        <Block title={t('servizio.team')}>
          {d.team.map((m) => (
            <View
              key={m.profileId}
              testID={TID.teamRow(m.name)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}
            >
              <View style={{ flex: 1 }}>
                <T>{m.name}</T>
                <T v="footnote" muted>
                  {[m.dog ? `K9 ${m.dog}` : null, m.clockInAt ? t('servizio.since', { ora: hm(m.clockInAt) }) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </T>
              </View>
              <T v="footnote" color={stateTone[m.state]}>
                {m.state === 'out' ? t('servizio.st.out', { ora: hm(m.clockOutAt!) }) : t(`servizio.st.${m.state}`)}
              </T>
            </View>
          ))}
        </Block>
      ) : null}

      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}

      {/* R-31, R-32: Termina servizio (M-10 se ci sono altri in servizio, altrimenti M-07) */}
      {d && d.status === 'open' && d.team.some((m) => m.profileId === me && m.entryId && !m.clockOutAt) ? (
        <Button
          kind="secondary"
          label={t('servizio.finish')}
          onPress={() => svcEnd.start(d.team.filter((m) => m.profileId !== me && m.entryId && !m.clockOutAt).length)}
        />
      ) : null}

      <FixArrivalSheet
        oz={fix}
        onClose={() => setFix(null)}
        onDone={() => {
          setFix(null);
          refresh();
        }}
      />
      {svcEnd.ui}
      <Toast text={toast} onHide={() => setToast(null)} />
    </Screen>
  );
}
