'use client';
// "/": il pannello apre il Calendario (09 A-02). Sito statico: il rinvio si fa nel browser.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function Home() {
  const router = useRouter();
  useEffect(() => router.replace('/calendario/'), [router]);
  return null;
}
