// Tema chiaro/scuro dai token di docs/10: segue il sistema (useColorScheme).
import { colors, type ColorTokens } from '@ephorax/tokens';
import { useColorScheme } from 'react-native';

export function useTheme(): { c: ColorTokens; dark: boolean } {
  const dark = useColorScheme() === 'dark';
  return { c: dark ? colors.dark : colors.light, dark };
}
