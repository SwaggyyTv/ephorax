// Stato della rete per i testi di Timbra (08 M-05). Sul web navigator.onLine e gli eventi online/offline; la coda
// offline vera arriva con T-17 (12).
import { useEffect, useState } from 'react';

export function useOnline(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  const [on, setOn] = useState(nav?.onLine ?? true);
  useEffect(() => {
    const w = globalThis as unknown as { addEventListener?: (e: string, f: () => void) => void; removeEventListener?: (e: string, f: () => void) => void };
    if (!w.addEventListener) return;
    const up = () => setOn(true);
    const down = () => setOn(false);
    w.addEventListener('online', up);
    w.addEventListener('offline', down);
    return () => {
      w.removeEventListener?.('online', up);
      w.removeEventListener?.('offline', down);
    };
  }, []);
  return on;
}
