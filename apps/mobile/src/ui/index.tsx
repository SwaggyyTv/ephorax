// Componenti base di docs/10 (T-06): colori e misure solo dai token.
import { radius, screenMargin, sheetHandle, typography, type TypeToken } from '@ephorax/tokens';
import { createElement, useEffect, type ReactNode } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';

export function typeStyle(name: keyof typeof typography): TextStyle {
  const t = typography[name] as TypeToken;
  return {
    fontSize: Platform.OS === 'android' && t.androidSize ? t.androidSize : t.size,
    fontWeight: t.weight,
    ...(t.lineHeight ? { lineHeight: t.lineHeight } : {}),
    ...(t.tracking ? { letterSpacing: t.tracking } : {}),
    ...(t.uppercase ? { textTransform: 'uppercase' } : {}),
  };
}

type TextVariant = keyof typeof typography;
export function T({
  v = 'body',
  muted,
  color,
  children,
  style,
}: {
  v?: TextVariant;
  muted?: boolean;
  color?: string;
  children: ReactNode;
  style?: TextStyle;
}) {
  const { c } = useTheme();
  return <Text style={[typeStyle(v), { color: color ?? (muted ? c.muted : c.ink) }, style]}>{children}</Text>;
}

/** Titolo della schermata: heading di livello 1 (large-title). */
export function Title({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Text role="heading" aria-level={1} style={[typeStyle('large-title'), { color: c.ink }]}>
      {children}
    </Text>
  );
}

/** Schermata con sfondo bg, margini e aree sicure. */
export function Screen({
  title,
  children,
  scroll = true,
  right,
}: {
  title?: string;
  children?: ReactNode;
  scroll?: boolean;
  right?: ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const body = (
    <View style={{ paddingHorizontal: screenMargin, paddingTop: insets.top + 12, paddingBottom: 24, gap: 12 }}>
      {title && right ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Title>{title}</Title>
          {right}
        </View>
      ) : title ? (
        <Title>{title}</Title>
      ) : null}
      {children}
    </View>
  );
  return <View style={{ flex: 1, backgroundColor: c.bg }}>{scroll ? <ScrollView>{body}</ScrollView> : body}</View>;
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'link';
export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  testID,
}: {
  label: string;
  onPress?: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  testID?: string;
}) {
  const { c } = useTheme();
  const bg =
    kind === 'primary' ? c.ink : kind === 'secondary' ? c['surface-2'] : kind === 'danger' ? c.bad : 'transparent';
  const fg = kind === 'primary' ? c['on-ink'] : kind === 'danger' ? c['on-ink'] : kind === 'link' ? c.link : c.ink;
  const h = kind === 'link' ? 44 : 50; // 10 Tocco minimo: almeno 44×44 anche per i link (TC-413)
  return (
    <Pressable
      role="button"
      // Android/iOS: etichetta e stato sul pulsante stesso, così TalkBack (e Maestro) lo leggono come un elemento solo anche
      // da disabilitato. Sul web il nome viene già dal testo (un aria-label in più confonderebbe getByLabel dei campi)
      accessibilityLabel={Platform.OS === 'web' ? undefined : label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({
        height: h,
        borderRadius: h / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
        opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <Text style={[typeStyle('headline'), { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, tone, testID }: { children: ReactNode; tone?: 'bad' | 'warn' | 'ok'; testID?: string }) {
  const { c } = useTheme();
  const bg = tone ? c[`${tone}-soft`] : c.surface;
  return (
    <View testID={testID} style={{ backgroundColor: bg, borderRadius: radius.card, padding: 16, gap: 8 }}>
      {children}
    </View>
  );
}

export function Chip({ label, tone }: { label: string; tone?: 'bad' | 'warn' | 'ok' }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        height: 28,
        borderRadius: radius.chip,
        paddingHorizontal: 12,
        justifyContent: 'center',
        backgroundColor: tone ? c[`${tone}-soft`] : c['surface-2'],
      }}
    >
      <Text style={[typeStyle('footnote'), { color: tone ? c[tone] : c.ink, fontWeight: '500' }]}>{label}</Text>
    </View>
  );
}

export interface ListRow {
  key: string;
  label: string;
  onPress?: () => void;
  right?: ReactNode;
  tone?: 'bad';
}
/** Lista raggruppata con titoletto (section). */
export function GroupedList({ title, rows, footer }: { title?: string; rows: ListRow[]; footer?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {title ? <Text style={[typeStyle('section'), { color: c.muted, paddingHorizontal: 16 }]}>{title}</Text> : null}
      <View style={{ backgroundColor: c.surface, borderRadius: radius.card, overflow: 'hidden' }}>
        {rows.map((r, i) => (
          <Pressable
            key={r.key}
            role={r.onPress ? 'button' : undefined}
            onPress={r.onPress}
            style={{
              minHeight: 48,
              paddingHorizontal: 16,
              paddingVertical: 12,
              flexDirection: 'row',
              alignItems: 'center',
              borderTopWidth: i ? 1 : 0,
              borderTopColor: c.line,
            }}
          >
            <Text style={[typeStyle('body'), { flex: 1, color: r.tone ? c.bad : c.ink }]}>{r.label}</Text>
            {r.right}
          </Pressable>
        ))}
      </View>
      {footer ? <Text style={[typeStyle('footnote'), { color: c.muted, paddingHorizontal: 16 }]}>{footer}</Text> : null}
    </View>
  );
}

/** Controllo segmentato: ogni segmento è un radio. */
export function Segmented<V extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange(v: V): void;
}) {
  const { c } = useTheme();
  return (
    <View
      role="radiogroup"
      style={{ flexDirection: 'row', backgroundColor: c['surface-2'], borderRadius: radius.segmented, padding: 2 }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            role="radio"
            aria-checked={on}
            onPress={() => onChange(o.value)}
            style={{
              flex: 1,
              height: 32,
              borderRadius: radius.segmented - 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? c.surface : 'transparent',
            }}
          >
            <Text style={[typeStyle('footnote'), { fontWeight: '600', color: c.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const { c } = useTheme();
  const { label, style, ...rest } = props;
  return (
    <TextInput
      aria-label={label}
      placeholder={label}
      placeholderTextColor={c.muted}
      style={[
        typeStyle('body'),
        {
          height: 50,
          borderRadius: radius.field,
          backgroundColor: c['surface-2'],
          color: c.ink,
          paddingHorizontal: 14,
        },
        style,
      ]}
      {...rest}
    />
  );
}

/** Foglio dal basso (docs/10 Sheet): barra Annulla · titolo · azione. */
// Chiuso, il foglio si toglie subito (niente animazione di uscita): con l'orologio fermo dei test l'animazione non
// finirebbe e il foglio resterebbe a schermo (T-17, TC-62b).
export function Sheet({
  visible,
  title,
  onClose,
  cancelLabel,
  action,
  children,
}: {
  visible: boolean;
  title: string;
  onClose(): void;
  cancelLabel?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  return (
    // sul web niente animazione: react-native-web mette role="dialog" solo a fine animazione, e con l'orologio fermo dei
    // test (o un'animazione interrotta) resterebbe un aria-modal senza ruolo (axe, TC-413)
    // il nome del dialogo sta sul Modal, che sul web è l'elemento con role="dialog" (axe aria-dialog-name)
    <Modal
      {...({ 'aria-label': title } as object)}
      visible={visible}
      transparent
      animationType={Platform.OS === 'web' ? 'none' : 'slide'}
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim }}>
        <View
          // sul web il dialogo è il Modal (un solo role="dialog"); su Android/iOS il pannello resta il dialogo
          role={Platform.OS === 'web' ? undefined : 'dialog'}
          aria-label={Platform.OS === 'web' ? undefined : title}
          style={{
            backgroundColor: c.surface,
            borderTopLeftRadius: radius.sheet,
            borderTopRightRadius: radius.sheet,
            padding: 16,
            paddingBottom: insets.bottom + 16,
            gap: 12,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: sheetHandle.width,
              height: sheetHandle.height,
              borderRadius: sheetHandle.height,
              backgroundColor: sheetHandle.color,
            }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1, alignItems: 'flex-start' }}>
              {cancelLabel ? <Button kind="link" label={cancelLabel} onPress={onClose} /> : null}
            </View>
            <Text style={[typeStyle('headline'), { color: c.ink }]}>{title}</Text>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>{action}</View>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

/** Messaggio breve in basso che sparisce da solo. */
export function Toast({ text, onHide, ms = 3000 }: { text: string | null; onHide(): void; ms?: number }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!text) return;
    const id = setTimeout(onHide, ms);
    return () => clearTimeout(id);
  }, [text, onHide, ms]);
  if (!text) return null;
  return (
    <View
      role="status"
      style={{
        position: 'absolute',
        left: screenMargin,
        right: screenMargin,
        bottom: insets.bottom + 90,
        backgroundColor: c.ink,
        borderRadius: radius.card,
        padding: 14,
      }}
    >
      <Text style={[typeStyle('callout'), { color: c['on-ink'] }]}>{text}</Text>
    </View>
  );
}

/** Blocco della scheda (08 M-03): card bianca con titoletto grigio maiuscolo; region con il titolo come nome. */
export function Block({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View
      role="region"
      aria-label={title}
      style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 8 }}
    >
      <Text style={[typeStyle('section'), { color: c.muted }]}>{title}</Text>
      {children}
    </View>
  );
}

/** Scelta da elenco: sul web un <select> vero (accessibile, come nei form del browser); altrove righe da toccare. */
export function Select({
  label,
  value,
  options,
  onChange,
  testID,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange(v: string): void;
  testID?: string;
}) {
  const { c } = useTheme();
  if (Platform.OS === 'web') {
    return createElement(
      'select',
      {
        'aria-label': label,
        'data-testid': testID,
        value,
        onChange: (e: { target: { value: string } }) => onChange(e.target.value),
        style: {
          ...typeStyle('body'),
          height: 50,
          borderRadius: radius.field,
          border: 0,
          backgroundColor: c['surface-2'],
          color: c.ink,
          paddingLeft: 12,
          paddingRight: 12,
        },
      },
      options.map((o) => createElement('option', { key: o.value, value: o.value }, o.label)),
    );
  }
  return (
    <View role="radiogroup" aria-label={label} testID={testID} style={{ gap: 4 }}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          onPress={() => onChange(o.value)}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={[typeStyle('body'), { color: c.ink, fontWeight: o.value === value ? '600' : '400' }]}>
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Casella da spuntare con etichetta (checkbox accessibile). */
export function Check({
  label,
  checked,
  onChange,
  disabled,
  hideLabel,
}: {
  label: string;
  checked: boolean;
  onChange(v: boolean): void;
  disabled?: boolean;
  /** solo per chi legge lo schermo: il testo è già accanto (riga della spesa in M-25b) */
  hideLabel?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      aria-disabled={disabled}
      onPress={() => onChange(!checked)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, opacity: disabled ? 0.6 : 1 }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          borderWidth: 2,
          borderColor: checked ? c.ink : c.muted,
          backgroundColor: checked ? c.ink : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <Text style={{ color: c['on-ink'], fontSize: 14, lineHeight: 16 }}>✓</Text> : null}
      </View>
      {hideLabel ? null : <Text style={[typeStyle('body'), { color: c.ink, flex: 1 }]}>{label}</Text>}
    </Pressable>
  );
}
