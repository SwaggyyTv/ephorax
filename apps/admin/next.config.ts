// T-01: il pannello è un sito statico (docs/02 Stack: `output: 'export'`, niente codice server).
import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  trailingSlash: false,
};

export default config;
