// 10 Tablet: oltre 600 pt di larghezza lista e dettaglio affiancati (Turni + Scheda turno, Approva + Dettaglio nota);
// sotto, una colonna sola e il dettaglio è una schermata con il tasto indietro. T-34, TC-415.
import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useTheme } from '../theme';

export const TABLET_MIN = 600;
export const useTablet = () => useWindowDimensions().width > TABLET_MIN;

/** Due colonne: la lista a sinistra, il dettaglio (se c'è) a destra. */
export function Split({ list, detail }: { list: ReactNode; detail: ReactNode | null }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
      <View style={{ flex: 2 }}>{list}</View>
      <View style={{ flex: 3, borderLeftWidth: 1, borderLeftColor: c.line }}>{detail}</View>
    </View>
  );
}
