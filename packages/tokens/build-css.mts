// Scrive tokens.css dai token (T-05). `pnpm --filter @ephorax/tokens build:css`.
import { writeFileSync } from 'node:fs';
import { tokensCss } from './src/index.ts';
// anche nella PWA, che la carica come file (niente stili inline per la CSP, T-07)
for (const out of ['./tokens.css', '../../apps/mobile/public/tokens.css']) writeFileSync(new URL(out, import.meta.url), tokensCss());
