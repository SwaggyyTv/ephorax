// M-28 Operatori, elenco (08): nome, chip Non attivo / K9, "{ruolo} · cane Max · Scheda ›". Solo sezione admin. T-10, TC-290.
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { loadPeople, loadPersonalDogs } from '../../src/anagrafiche/data';
import { useTheme } from '../../src/theme';
import { Button, Chip, Screen, T } from '../../src/ui';

export default function Operatori() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const people = useQuery({ queryKey: ['people'], queryFn: loadPeople });
  const dogs = useQuery({ queryKey: ['personal-dogs'], queryFn: loadPersonalDogs });
  return (
    <Screen title={t('screens.operatori.title')}>
      <View style={{ alignSelf: 'flex-start' }}>
        <Button kind="link" label={t('screens.operatori.back')} onPress={() => router.replace('/altro')} />
      </View>
      {(people.data ?? []).map((p) => {
        const dog = dogs.data?.find((d) => d.owner_id === p.id);
        const role = t(`roles.${p.system_role}`);
        return (
          <Pressable
            key={p.id}
            role="button"
            aria-label={p.legal_name}
            onPress={() => router.push(`/operatori/scheda?id=${p.id}`)}
            style={{ backgroundColor: c.surface, borderRadius: 16, padding: 16, gap: 6 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <T v="headline">{p.legal_name}</T>
              {!p.active ? <Chip label={t('admin.operatori.inactive')} /> : null}
              {p.is_k9 ? <Chip label={t('admin.operatori.k9')} /> : null}
            </View>
            <T muted>
              {dog ? t('screens.operatori.rowDog', { role, dog: dog.name }) : t('screens.operatori.row', { role })}
            </T>
          </Pressable>
        );
      })}
    </Screen>
  );
}
