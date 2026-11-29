// M-18 Altro (T-06: Sezione, Esci e piede; T-10: Operatori e Certificazioni; le altre voci con i loro ticket).
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../src/auth';
import { useCurrent } from '../src/current';
import { Card, GroupedList, Screen, Segmented, T } from '../src/ui';

export default function Altro() {
  const { t } = useTranslation();
  const router = useRouter();
  const { profile, section, chooseSection, signOut } = useAuth();
  const cur = useCurrent(section === 'operator' ? profile?.id : undefined);
  const admin = profile?.system_role === 'admin';
  const role = admin ? t('roles.admin') : cur.data?.isTeamLeader ? t('roles.team_leader') : t('roles.operator');
  return (
    <Screen title={t('tabs.altro')}>
      {admin && profile?.works_shifts ? (
        <Card>
          <T v="section" muted>{t('more.section')}</T>
          <Segmented
            options={[
              { value: 'admin', label: t('more.admin') },
              { value: 'operator', label: t('more.operator') },
            ]}
            value={section}
            onChange={chooseSection}
          />
          <T v="footnote" muted>{t('more.sectionHint')}</T>
        </Card>
      ) : null}
      <GroupedList
        rows={[
          ...(section === 'admin' ? [{ key: 'operatori', label: t('screens.operatori.title'), onPress: () => router.push('/operatori') }] : []),
          { key: 'certificazioni', label: t('screens.certificazioni.title'), onPress: () => router.push('/certificazioni') },
        ]}
      />
      <GroupedList rows={[{ key: 'logout', label: t('common.logout'), onPress: () => void signOut(), tone: 'bad' }]} />
      <T v="footnote" muted>{`${t('more.footer', { name: profile?.full_name ?? '', role })} · ${Constants.expoConfig?.version ?? ''}`}</T>
    </Screen>
  );
}
