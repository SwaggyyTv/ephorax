// Tab bar di docs/10: iOS (49 + area sicura) e Android Material 3 (80, pillola dietro l'icona attiva).
// Icone: i percorsi NAVI del mockup, tratto 1.6 (attiva 2.1), viewBox 24.
import { TID } from '@ephorax/shared';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '@ephorax/tokens';
import type { Tab } from '../nav';
import { useTheme } from '../theme';

function Icon({ tab, color, on }: { tab: Tab; color: string; on: boolean }) {
  const p = {
    stroke: color,
    strokeWidth: on ? 2.1 : 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  const cal = <Rect x={3.5} y={5} width={17} height={15} rx={3} {...p} />;
  const shapes: Record<Tab, React.ReactNode> = {
    turni: (
      <>
        {cal}
        <Path d="M3.5 10h17M8 3v4M16 3v4" {...p} />
      </>
    ),
    pianifica: (
      <>
        {cal}
        <Path d="M3.5 10h17M8 3v4M16 3v4M12 13v4M10 15h4" {...p} />
      </>
    ),
    timbra: (
      <>
        <Circle cx={12} cy={12} r={8.5} {...p} />
        <Path d="M12 7.5V12l3 2" {...p} />
      </>
    ),
    servizio: (
      <>
        <Circle cx={9} cy={9} r={3.2} {...p} />
        <Path d="M3.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" {...p} />
        <Circle cx={17} cy={9.5} r={2.5} {...p} />
        <Path d="M16 14.6c2.2.2 3.8 1.6 4.5 4.4" {...p} />
      </>
    ),
    spese: (
      <>
        <Path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z" {...p} />
        <Path d="M9 8.5h6M9 12h6" {...p} />
      </>
    ),
    approva: (
      <>
        <Circle cx={12} cy={12} r={8.5} {...p} />
        <Path d="M8.5 12.2l2.4 2.4 4.6-5" {...p} />
      </>
    ),
    ore: <Path d="M5 19V11M10 19V6M15 19v-5M20 19V9" {...p} />,
    chat: (
      <Path
        d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-8l-5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5z"
        {...p}
      />
    ),
    altro: (
      <>
        <Circle cx={6} cy={12} r={1.3} {...p} />
        <Circle cx={12} cy={12} r={1.3} {...p} />
        <Circle cx={18} cy={12} r={1.3} {...p} />
      </>
    ),
  };
  return (
    <Svg width={25} height={25} viewBox="0 0 24 24" aria-hidden>
      {shapes[tab]}
    </Svg>
  );
}

export function TabBar({
  tabs,
  active,
  onSelect,
  badges = {},
}: {
  tabs: Tab[];
  active: Tab;
  onSelect(t: Tab): void;
  badges?: Partial<Record<Tab, number>>;
}) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const android = Platform.OS === 'android';
  return (
    <View
      role="tablist"
      testID={TID.tabBar}
      style={{
        flexDirection: 'row',
        backgroundColor: c.surface,
        borderTopWidth: android ? 0 : 0.5,
        borderTopColor: c.line,
        height: (android ? 80 : 49) + insets.bottom,
        paddingBottom: insets.bottom,
      }}
    >
      {tabs.map((tab) => {
        const on = tab === active;
        const color = on ? c.ink : c.muted;
        const n = badges[tab] ?? 0;
        return (
          <Pressable
            key={tab}
            role="tab"
            aria-selected={on}
            aria-label={Platform.OS !== 'web' && n > 0 ? `${t(`tabs.${tab}`)} ${n}` : undefined}
            testID={TID.tab(tab)}
            onPress={() => onSelect(tab)}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: android ? 4 : 1 }}
          >
            <View
              style={
                android
                  ? {
                      width: 64,
                      height: 32,
                      borderRadius: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: on ? c['surface-2'] : 'transparent',
                    }
                  : undefined
              }
            >
              <Icon tab={tab} color={color} on={on} />
            </View>
            <Text style={{ fontSize: android ? 12 : 10, fontWeight: on ? '600' : '500', color }}>
              {t(`tabs.${tab}`)}
            </Text>
            {/* badge dopo il nome: il testo della scheda resta "Servizio 1", non "1Servizio" (T-19) */}
            {n > 0 ? (
              <View
                style={{
                  position: 'absolute',
                  top: android ? 10 : 4,
                  left: '50%',
                  marginLeft: android ? 10 : 4,
                  minWidth: 17,
                  height: 17,
                  borderRadius: 9,
                  paddingHorizontal: 4,
                  backgroundColor: c.bad,
                  borderWidth: 2,
                  borderColor: c.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: colors.light['on-ink'], fontSize: 10, fontWeight: '700' }}>{n}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
