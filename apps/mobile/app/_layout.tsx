// Radice dell'app (T-06): provider, M-00 sulla PWA, M-01, M-01b, poi le schede (08 Avvio e Navigazione).
import '../src/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/auth';
import { OfflineProvider } from '../src/offline/OfflineProvider';
import { Install, isStandalone } from '../src/screens/Install';
import { Login } from '../src/screens/Login';
import { Mfa } from '../src/screens/Mfa';
import { SetPassword } from '../src/screens/SetPassword';
import { Shell } from '../src/Shell';
import { UpdateGate } from '../src/UpdateGate';
import { useTheme } from '../src/theme';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } });
const web = Platform.OS === 'web';

function Root() {
  const { c } = useTheme();
  const { phase, mfaPrompt, passwordLink } = useAuth();
  const [continued, setContinued] = useState(() => !web || isStandalone());

  useEffect(() => {
    if (!web) return;
    document.body.style.backgroundColor = c.bg;
    document.documentElement.style.colorScheme = 'light dark';
  }, [c.bg]);
  useEffect(() => {
    // service worker della PWA (02 Target iPhone, 11): push e aggiornamento al riavvio
    if (web && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }, []);

  // D-77: dal link di invito o di reset si sceglie la password prima di tutto (anche prima di M-00 nel browser)
  if (passwordLink.kind && !passwordLink.expired && phase !== 'signedOut') {
    if (phase === 'loading') return <View style={{ flex: 1, backgroundColor: c.bg }} />;
    // con la verifica in due passaggi attiva la password si cambia solo dopo il codice (aal2)
    if (mfaPrompt) return <Mfa />;
    return <SetPassword kind={passwordLink.kind} />;
  }
  if (!continued) return <Install onContinue={() => setContinued(true)} />;
  if (phase === 'loading') return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (phase === 'signedOut') return <Login />;
  if (mfaPrompt) return <Mfa />;
  return (
    <OfflineProvider>
      <Shell />
      <UpdateGate />
    </OfflineProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Root />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
