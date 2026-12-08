// D-81 (M-00 da Android): il sito apre l'APK con un intent di Chrome; se l'app non c'è, il ripiego è il link dell'APK.
import { expect, test, vi } from 'vitest';

vi.mock('react-native', () => ({ Linking: {}, View: () => null }));
vi.mock('../ui', () => ({}));

test('D-81 intent con pacchetto e APK come ripiego, stesso percorso della pagina', async () => {
  const { androidIntent } = await import('../screens/Install');
  expect(androidIntent('/sos/42?x=1', 'https://example.test/e.apk')).toBe(
    'intent://sos/42?x=1#Intent;scheme=ephorax;package=it.k9pro.ephorax;S.browser_fallback_url=https%3A%2F%2Fexample.test%2Fe.apk;end',
  );
});

test("D-81 senza link dell'APK: niente pacchetto (Chrome non manda al Play Store)", async () => {
  const { androidIntent } = await import('../screens/Install');
  expect(androidIntent('/', '')).toBe('intent://#Intent;scheme=ephorax;end');
});
