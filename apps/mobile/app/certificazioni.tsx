// M-20 Certificazioni (08): card per certificazione con chip Valida / In scadenza (entro 30 g) / Scaduta, "Scade il
// {data}" o "Nessuna scadenza"; se K9 con cane personale, card "Il mio cane: …". Sola lettura. T-10, TC-422.
import { certStatus } from '@ephorax/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { loadPerson, loadPersonalDogs, todayRome, type Dog } from '../src/anagrafiche/data';
import { useAuth } from '../src/auth';
import { Button, Card, Chip, Screen, T } from '../src/ui';

const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function dogLine(d: Dog, t: (k: string) => string): string {
  return [
    d.name,
    d.olfactory !== 'none' ? t(`dogSkills.${d.olfactory}`) : null,
    d.patrol ? t('dogSkills.patrol') : null,
    d.protection ? t('dogSkills.protection') : null,
    t(`dogStatus.${d.status}`),
  ]
    .filter(Boolean)
    .join(' · ');
}

export default function Certificazioni() {
  const { t } = useTranslation();
  const router = useRouter();
  const { profile } = useAuth();
  const id = profile?.id ?? '';
  const me = useQuery({ queryKey: ['person', id], queryFn: () => loadPerson(id), enabled: !!id });
  const dogs = useQuery({ queryKey: ['personal-dogs'], queryFn: loadPersonalDogs, enabled: !!id });
  const today = todayRome();
  const myDog = dogs.data?.find((d) => d.owner_id === id) ?? null;
  return (
    <Screen title={t('screens.certificazioni.title')}>
      <View style={{ alignSelf: 'flex-start' }}>
        <Button kind="link" label={t('screens.certificazioni.back')} onPress={() => router.replace('/altro')} />
      </View>
      {(me.data?.certs ?? []).map((c) => {
        const status = certStatus(c.expires_on, today);
        const label = c.type?.label_it ?? c.cert_code;
        const chip =
          status === 'expired'
            ? { label: t('screens.certificazioni.expired'), tone: 'bad' as const }
            : status === 'expiring'
              ? { label: t('screens.certificazioni.expiring'), tone: 'warn' as const }
              : { label: t('screens.certificazioni.valid'), tone: 'ok' as const };
        return (
          <View key={c.cert_code} role="article" aria-label={label}>
            <Card>
              <T v="headline">{label}</T>
              <Chip label={chip.label} tone={chip.tone} />
              <T muted>
                {c.expires_on
                  ? t('screens.certificazioni.expires', { data: dmy(c.expires_on) })
                  : t('screens.certificazioni.noExpiry')}
              </T>
            </Card>
          </View>
        );
      })}
      {me.data?.is_k9 && myDog ? (
        <Card>
          <T>{t('screens.certificazioni.myDog', { text: dogLine(myDog, t) })}</T>
        </Card>
      ) : null}
    </Screen>
  );
}
