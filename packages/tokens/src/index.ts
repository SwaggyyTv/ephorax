// Design token di docs/10 (T-05). Vuoti finché T-05 non li scrive.
export type ColorTokens = Record<string, string>;
export const colors: { light: ColorTokens; dark: ColorTokens } = { light: {}, dark: {} };
export const projectColors: Record<string, { bg: string; text: string; solid: string }> = {};
export const spacing: number[] = [];
