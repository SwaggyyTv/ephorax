// R-33 in app: riquadro oltre la fine presunta (M-05 operatore, M-09 TL). Minuti da settings (end_reminder_after_minutes,
// end_reminder_snooze_minutes); "Sto ancora lavorando" nasconde il riquadro solo su questo telefono (kv). T-25, TC-378.
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { kv } from '../offline/db';
import { supabase } from '../supabase';

const DEF = { after: 240, snooze: 30 };

export function useOvertimeSettings() {
  const q = useQuery({
    queryKey: ['settings', 'end_reminder'],
    staleTime: 3_600_000,
    queryFn: async () => {
      const { data } = await supabase
        .from('settings')
        .select('key, value')
        .in('key', ['end_reminder_after_minutes', 'end_reminder_snooze_minutes']);
      const get = (k: string, d: number) => Number(data?.find((r) => r.key === k)?.value ?? d) || d;
      return {
        after: get('end_reminder_after_minutes', DEF.after),
        snooze: get('end_reminder_snooze_minutes', DEF.snooze),
      };
    },
  });
  return q.data ?? DEF;
}

/** Vero quando adesso è oltre la fine presunta + i minuti del promemoria. */
export const isOvertime = (endsAt: string, now: Date, afterMin: number) =>
  now.getTime() >= new Date(endsAt).getTime() + afterMin * 60_000;

/** Rinvio del riquadro per turno, salvato sul telefono. */
export function useOvertimeSnooze(shiftId: string | null, now: Date, snoozeMin: number) {
  const key = `overtimeSnooze:${shiftId ?? ''}`;
  const [until, setUntil] = useState<number | null>(null);
  useEffect(() => {
    if (!shiftId) return;
    void kv.get(key).then((v) => setUntil(v ? Number(v) : null));
  }, [key]);
  const snooze = useCallback(() => {
    const u = Date.now() + snoozeMin * 60_000;
    setUntil(u);
    void kv.set(key, String(u));
  }, [key, snoozeMin]);
  return { snoozed: until != null && now.getTime() < until, snooze };
}
