// Scrive tokens.css dai token (T-05). `pnpm --filter @ephorax/tokens build:css`.
import { writeFileSync } from 'node:fs';
import { tokensCss } from './src/index.ts';
writeFileSync(new URL('./tokens.css', import.meta.url), tokensCss());
