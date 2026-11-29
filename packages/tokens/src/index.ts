// Design token di docs/10 (T-05). Unica fonte per colori e misure: le app non scrivono valori a mano.
// tokens.css (pannello e PWA) ha le stesse variabili: lo genera `pnpm --filter @ephorax/tokens build:css`.
export type ColorName =
  | 'bg' | 'surface' | 'surface-2' | 'fill' | 'ink' | 'on-ink' | 'muted' | 'line' | 'link'
  | 'ok' | 'ok-soft' | 'warn' | 'warn-soft' | 'bad' | 'bad-soft' | 'scrim';
export type ColorTokens = Record<string, string> & Record<ColorName, string>;

export const colors: { light: ColorTokens; dark: ColorTokens } = {
  light: {
    bg: '#F5F5F7', surface: '#FFFFFF', 'surface-2': '#EEEEF0', fill: '#E3E3E8', ink: '#1D1D1F', 'on-ink': '#FFFFFF',
    muted: '#6E6E73', line: '#E5E5EA', link: '#0066CC',
    ok: '#1F7A44', 'ok-soft': '#E8F5EC', warn: '#9A4F05', 'warn-soft': '#FBF0E1', bad: '#C4221B', 'bad-soft': '#FCEBEA',
    scrim: 'rgba(0,0,0,0.32)',
  },
  dark: {
    bg: '#000000', surface: '#1C1C1E', 'surface-2': '#2C2C2E', fill: '#3A3A3C', ink: '#F5F5F7', 'on-ink': '#000000',
    muted: '#98989D', line: '#38383A', link: '#4DA3FF',
    ok: '#4CD97B', 'ok-soft': '#12301D', warn: '#FFB340', 'warn-soft': '#3A2A12', bad: '#FF6961', 'bad-soft': '#3B1716',
    scrim: 'rgba(0,0,0,0.6)',
  },
};

export type ProjectColor = 'blue' | 'purple' | 'pink' | 'sand' | 'sage';
/** Colori progetto: in scuro sfondo = pieno al 22% su surface, testo = sfondo chiaro (docs/10). */
export const projectColors: Record<string, { bg: string; text: string; solid: string }> & Record<ProjectColor, { bg: string; text: string; solid: string }> = {
  blue: { bg: '#E6EEF8', text: '#1F4470', solid: '#2D5C93' },
  purple: { bg: '#ECE9F6', text: '#3D3470', solid: '#5B4FA8' },
  pink: { bg: '#F7E9EF', text: '#7A2448', solid: '#A83A6A' },
  sand: { bg: '#F4EEE3', text: '#6B4A18', solid: '#9A6A22' },
  sage: { bg: '#E7F0E5', text: '#2F5527', solid: '#4C7F3F' },
};
export const projectDarkAlpha = 0.22;

export const spacing: number[] = [4, 8, 12, 16, 20, 24, 32, 48];
export const screenMargin = 20;
export const cardGap = 12;

export const radius = { card: 20, cardAdmin: 16, sheet: 28, field: 10, chip: 99, segmented: 9, modal: 22 } as const;

export const shadow = {
  segmented: '0 1px 3px rgba(0,0,0,.1)',
  modal: '0 20px 60px rgba(0,0,0,.10)',
} as const;

export interface TypeToken { size: number; weight: '300' | '400' | '500' | '600' | '700'; lineHeight?: number; tracking?: number; androidSize?: number; uppercase?: boolean }
export const typography: Record<string, TypeToken> = {
  'large-title': { size: 34, weight: '700', lineHeight: 41, tracking: -0.5, androidSize: 32 },
  title: { size: 24, weight: '700', lineHeight: 30 },
  headline: { size: 17, weight: '600', lineHeight: 22 },
  body: { size: 17, weight: '400', lineHeight: 22, androidSize: 16 },
  callout: { size: 15, weight: '400', lineHeight: 20 },
  footnote: { size: 13, weight: '400', lineHeight: 18 },
  section: { size: 13, weight: '500', lineHeight: 18, tracking: 0.3, uppercase: true },
  tab: { size: 10, weight: '500' },
  timer: { size: 76, weight: '300', lineHeight: 76, tracking: -3 },
  amount: { size: 56, weight: '300', tracking: -1.5 },
  kpi: { size: 34, weight: '300', tracking: -1 },
};

export const fontFamilyWeb = '-apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", Roboto, system-ui, sans-serif';
export const sheetHandle = { width: 36, height: 5, color: '#D1D1D6' } as const;
/** 08 M-05: pulsante rotondo di Timbra (Inizia turno / Apri il servizio) e avatar. */
export const punchButton = 176;
export const avatarSize = 36;

/** Testo di tokens.css: variabili chiare, scure con prefers-color-scheme. */
/** Misure del pannello (09 Struttura comune; 10 Button, Modal). */
export const admin = {
  sidebarWidth: 240,
  breakpoint: 1024,
  contentPadY: 28,
  contentPadX: 32,
  titleSize: 30,
  buttonHeight: 38,
  modalMax: 580,
  sidePanelWidth: 320,
  calendarHour: 28,
  calendarGutter: 8,
} as const;

export function tokensCss(): string {
  const vars = (c: ColorTokens, ind: string) => Object.entries(c).map(([k, v]) => `${ind}--${k}: ${v};`).join('\n');
  const proj = Object.entries(projectColors)
    .map(([k, v]) => `  --project-${k}-bg: ${v.bg};\n  --project-${k}-text: ${v.text};\n  --project-${k}-solid: ${v.solid};`)
    .join('\n');
  return [
    '/* Generato da packages/tokens (docs/10). Non modificare a mano. */',
    ':root {',
    vars(colors.light, '  '),
    proj,
    `  --font: ${fontFamilyWeb};`,
    `  --radius-card-admin: ${radius.cardAdmin}px;`,
    `  --radius-field: ${radius.field}px;`,
    `  --radius-chip: ${radius.chip}px;`,
    `  --radius-modal: ${radius.modal}px;`,
    `  --shadow-modal: ${shadow.modal};`,
    ...Object.entries(admin).map(([k, v]) => `  --admin-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}: ${v}px;`),
    '}',
    '@media (prefers-color-scheme: dark) {',
    '  :root {',
    vars(colors.dark, '    '),
    '  }',
    '}',
    '',
  ].join('\n');
}
