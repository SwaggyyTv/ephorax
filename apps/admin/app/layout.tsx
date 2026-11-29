// Radice del pannello (T-07): token CSS, accesso con MFA e barra laterale (09 Struttura comune).
import '@ephorax/tokens/tokens.css';
import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Gate } from '../src/Gate';

export const metadata: Metadata = { title: 'Ephorax', robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <body>
        <Gate>{children}</Gate>
      </body>
    </html>
  );
}
