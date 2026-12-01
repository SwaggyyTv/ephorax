// M-14 Foglio "Nuova spesa" (08; R-70, R-71, R-72). Importo in centesimi interi (le cifre digitate sono centesimi),
// progetto del turno attivo oppure tra quelli dei miei turni degli ultimi 31 giorni, categorie a pillole, foto dello
// scontrino obbligatoria (tocco = fotocamera, tieni premuto = galleria), anticipo VIP, nota. La spesa va nella coda
// (12): prima il file nel bucket receipts, poi add_expense con lo stesso expense_id. T-30, TC-66, TC-389, TC-390.
import { errorText, formatMoney, formatRome } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { newOpId } from '../ids';
import { useOffline } from '../offline/OfflineProvider';
import { useTheme } from '../theme';
import { Button, Field, Select, Sheet, T, typeStyle } from '../ui';
import type { ExpenseContext } from './data';
import { useReceiptPicker, type Receipt } from './receipt';

export const CATEGORIES = ['fuel', 'meals', 'taxi', 'hotel', 'parking', 'dog', 'other'] as const;

/** Le cifre digitate sono centesimi: "1250" → 1250 (12,50 €); "12,00" → 1200. Massimo 5.000 € (R-71). */
export const centsFromInput = (s: string) => Math.min(500_000, Number(s.replace(/\D/g, '').slice(0, 7) || '0'));

export function NewExpense({
  visible,
  onClose,
  me,
  monthLabel,
  ctx,
  onDone,
}: {
  visible: boolean;
  onClose(): void;
  me: string;
  monthLabel: string;
  ctx: ExpenseContext | undefined;
  onDone(): void;
}) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const off = useOffline();
  const [cents, setCents] = useState(0);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number] | null>(null);
  const { height } = useWindowDimensions();
  const [project, setProject] = useState('');
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [vip, setVip] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const picker = useReceiptPicker(setReceipt);

  const projects = ctx?.projects ?? [];
  const chosen = ctx?.active ? null : project || projects[0]?.id || '';
  const ready = !!receipt && !!category && cents > 0 && (!!ctx?.active || !!chosen) && !busy;

  function reset() {
    setCents(0);
    setCategory(null);
    setProject('');
    setReceipt(null);
    setVip(false);
    setNote('');
    setErr(null);
  }
  async function submit() {
    if (!receipt || !category || !ready) return;
    setBusy(true);
    setErr(null);
    const at = new Date();
    const id = newOpId();
    // 07: {uid}/{yyyy-mm}/{expense_id}.jpg con il mese di spent_on (R-70)
    const path = `${me}/${formatRome(at, 'yyyy-MM')}/${id}.jpg`;
    const first = await off.enqueue(
      'add_expense',
      null,
      {
        p_expense_id: id,
        p_category: category,
        p_amount_cents: cents,
        p_vip_advance: vip,
        p_project_id: chosen || null,
        p_receipt_path: path,
        p_note: note.trim() || null,
      },
      at,
      { bytes: receipt.blob ? await receipt.blob.arrayBuffer() : undefined, base64: receipt.base64 },
    );
    setBusy(false);
    if (first && first.kind === 'business') return setErr(errorText(first.code));
    if (first && first.kind === 'rejected') return setErr(errorText(first.error));
    reset();
    onDone();
  }

  return (
    <Sheet
      visible={visible}
      title={t('spese.new.title')}
      cancelLabel={t('spese.new.cancel')}
      onClose={() => {
        reset();
        onClose();
      }}
    >
      <ScrollView
        style={{ maxHeight: height * 0.8 }}
        contentContainerStyle={{ gap: 12 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline' }}>
          <TextInput
            aria-label={t('spese.new.amount')}
            placeholder={t('spese.new.amountPlaceholder')}
            placeholderTextColor={c.muted}
            inputMode="decimal"
            keyboardType="decimal-pad"
            value={cents ? formatMoney(cents).replace(/\s?€$/, '') : ''}
            onChangeText={(s) => setCents(centsFromInput(s))}
            style={{ fontSize: 56, fontWeight: '300', color: c.ink, textAlign: 'center', minWidth: 160 }}
          />
          {cents ? <Text style={{ fontSize: 56, fontWeight: '300', color: c.ink }}> €</Text> : null}
        </View>

        {ctx?.active ? (
          <T v="footnote" muted style={{ textAlign: 'center' }}>
            {t('spese.new.linked', { progetto: ctx.active.project })}
          </T>
        ) : projects.length ? (
          <Select
            label={t('spese.new.project')}
            value={chosen ?? ''}
            options={projects.map((p) => ({ value: p.id, label: p.code_name }))}
            onChange={setProject}
          />
        ) : (
          <T v="footnote" color={c.warn}>
            {t('spese.new.noProject')}
          </T>
        )}

        <View
          role="radiogroup"
          aria-label={t('spese.new.category')}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
        >
          {CATEGORIES.map((k) => {
            const on = k === category;
            return (
              <Pressable
                key={k}
                role="button"
                aria-pressed={on}
                onPress={() => setCategory(k)}
                style={{
                  height: 44, // 10 Tocco minimo (TC-413)
                  borderRadius: radius.chip,
                  paddingHorizontal: 14,
                  justifyContent: 'center',
                  backgroundColor: on ? c.ink : c['surface-2'],
                }}
              >
                <Text style={[typeStyle('footnote'), { fontWeight: '600', color: on ? c['on-ink'] : c.ink }]}>
                  {t(`expenseCategory.${k}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {receipt ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Image source={{ uri: receipt.uri }} style={{ width: 64, height: 64, borderRadius: radius.field }} />
            <Button kind="link" label={t('spese.new.retake')} onPress={() => picker.open(false)} />
          </View>
        ) : (
          <Pressable
            role="button"
            onPress={() => picker.open(false)}
            onLongPress={() => picker.open(true)}
            style={{
              borderRadius: radius.card,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: c.line,
              padding: 20,
              alignItems: 'center',
              gap: 4,
            }}
          >
            <Text style={[typeStyle('headline'), { color: c.ink }]}>{t('spese.new.photo')}</Text>
            <Text style={[typeStyle('footnote'), { color: c.muted }]}>{t('spese.new.photoRequired')}</Text>
          </Pressable>
        )}
        {picker.input}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T>{t('spese.new.vip')}</T>
            <T v="footnote" muted>
              {t('spese.new.vipHint')}
            </T>
          </View>
          <Switch aria-label={t('spese.new.vip')} value={vip} onValueChange={setVip} />
        </View>
        <Field label={t('spese.new.note')} value={note} onChangeText={setNote} maxLength={200} />

        {err ? (
          <View role="alert">
            <T v="footnote" color={c.bad}>
              {err}
            </T>
          </View>
        ) : null}
        <Button label={t('spese.new.submit', { mese: monthLabel })} disabled={!ready} onPress={() => void submit()} />
        {!receipt ? (
          <T v="footnote" muted style={{ textAlign: 'center' }}>
            {t('spese.new.needPhoto')}
          </T>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}
