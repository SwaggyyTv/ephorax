// T-01: radice del pannello. Barra laterale, login e token CSS arrivano con T-07.
import type { ReactNode } from 'react';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
