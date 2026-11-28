// T-06: storage della sessione (docs/13 TC-426; 15 Sessione mobile). Android: expo-secure-store; web: storage del browser; mai AsyncStorage.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { authStorageFor } from '../session';

function backends() {
  const mem = new Map<string, string>();
  return {
    secureStore: {
      getItemAsync: vi.fn(async (k: string) => mem.get('secure:' + k) ?? null),
      setItemAsync: vi.fn(async (k: string, v: string) => void mem.set('secure:' + k, v)),
      deleteItemAsync: vi.fn(async (k: string) => void mem.delete('secure:' + k)),
    },
    webStorage: {
      getItem: vi.fn((k: string) => mem.get('web:' + k) ?? null),
      setItem: vi.fn((k: string, v: string) => void mem.set('web:' + k, v)),
      removeItem: vi.fn((k: string) => void mem.delete('web:' + k)),
    },
  };
}

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (f === 'node_modules' || f === '__tests__') return [];
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|js)$/.test(f) ? [p] : [];
  });

describe('T-06 sessione', () => {
  test('TC-426 [T-06] Android: il token va in expo-secure-store', async () => {
    const b = backends();
    const s = authStorageFor('android', b);
    await s.setItem('sb-token', 'jwt');
    expect(b.secureStore.setItemAsync).toHaveBeenCalledWith('sb-token', 'jwt');
    expect(b.webStorage.setItem).not.toHaveBeenCalled();
    expect(await s.getItem('sb-token')).toBe('jwt');
    await s.removeItem('sb-token');
    expect(b.secureStore.deleteItemAsync).toHaveBeenCalledWith('sb-token');
  });

  test('TC-426 [T-06] web (PWA): il token va nello storage del browser', async () => {
    const b = backends();
    const s = authStorageFor('web', b);
    await s.setItem('sb-token', 'jwt');
    expect(b.webStorage.setItem).toHaveBeenCalledWith('sb-token', 'jwt');
    expect(b.secureStore.setItemAsync).not.toHaveBeenCalled();
  });

  test('TC-426 [T-06] mai AsyncStorage per il token', () => {
    const src = files(join(__dirname, '..')).map((f) => readFileSync(f, 'utf8'));
    expect(src.some((s) => s.includes('@react-native-async-storage/async-storage'))).toBe(false);
  });
});
