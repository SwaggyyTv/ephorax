// Il pannello è un sito statico (docs/02 Stack: `output: 'export'`, niente codice server; D-26).
// trailingSlash: ogni pagina è cartella/index.html, servita direttamente dal Worker di soli asset (T-07).
import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  trailingSlash: true,
  transpilePackages: ['@ephorax/shared', '@ephorax/tokens'],
};

export default config;
