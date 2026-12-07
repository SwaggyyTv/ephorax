// M-18 Altro (T-06: Sezione, Esci e piede; T-10: Operatori e Certificazioni; T-20: Chiedi ferie; T-30: La mia nota spese;
// le altre voci con i loro ticket).
// T-17: con la coda non vuota, Esci apre il foglio di M-01 (Resta / Esci comunque).
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { useAuth } from '../src/auth';
import { useCurrent } from '../src/current';
import { useOffline } from '../src/offline/OfflineProvider';
import { SosCard } from '../src/sos/SosCard';
import { Button, Card, GroupedList, Screen, Segmented, Sheet, T } from '../src/ui';

export default function Altro() {
  const { t } = useTranslation();
  const router = useRouter();
  const { profile, section, chooseSection, signOut } = useAuth();
  const cur = useCurrent(section === 'operator' ? profile?.id : undefined);
  const admin = profile?.system_role === 'admin';
  const off = useOffline();
  const [asking, setAsking] = useState(false);
  const n = off.queued.length;
  const exit = () => (n ? setAsking(true) : void signOut());
  const role = admin ? t('roles.admin') : cur.data?.isTeamLeader ? t('roles.team_leader') : t('roles.operator');
  return (
    <Screen title={t('tabs.altro')}>
      {admin && profile?.works_shifts ? (
        <Card>
          <T v="section" muted>
            {t('more.section')}
          </T>
          <Segmented
            options={[
              { value: 'admin', label: t('more.admin') },
              { value: 'operator', label: t('more.operator') },
            ]}
            value={section}
            onChange={chooseSection}
          />
          <T v="footnote" muted>
            {t('more.sectionHint')}
          </T>
        </Card>
      ) : null}
      <GroupedList
        rows={[
          ...(section === 'admin'
            ? [{ key: 'operatori', label: t('screens.operatori.title'), onPress: () => router.push('/operatori') }]
            : []),
          // M-19 Chiedi ferie: chi lavora sui turni, in sezione operatore (R-50, T-20)
          ...(section === 'operator' && profile?.works_shifts
            ? [{ key: 'ferie', label: t('more.leave'), onPress: () => router.push('/ferie') }]
            : []),
          // M-13 dal menu: TL del turno corrente o sezione admin, che non hanno la scheda Spese (08 Navigazione, T-30)
          ...(section === 'admin' || cur.data?.isTeamLeader
            ? [{ key: 'spese', label: t('more.myReport'), onPress: () => router.push('/spese') }]
            : []),
          {
            key: 'certificazioni',
            label: t('screens.certificazioni.title'),
            onPress: () => router.push('/certificazioni'),
          },
          // S-4 (D-69): solo sull'APK, l'accesso a Non disturbare per il canale SOS
          ...(Platform.OS === 'android'
            ? [{ key: 'sos-dnd', label: t('sos.dnd.title'), onPress: () => router.push('/sos/dnd') }]
            : []),
        ]}
      />
      {/* M-18: card SOS (R-85, T-33) */}
      <SosCard />
      <GroupedList rows={[{ key: 'logout', label: t('common.logout'), onPress: exit, tone: 'bad' }]} />
      <Sheet visible={asking} title={t('common.logout')} onClose={() => setAsking(false)}>
        <T>{t('more.logoutQueue', { n })}</T>
        <View style={{ gap: 8 }}>
          <Button label={t('more.stay')} onPress={() => setAsking(false)} />
          <Button kind="danger" label={t('more.logoutAnyway')} onPress={() => void signOut()} />
        </View>
      </Sheet>
      <T
        v="footnote"
        muted
      >{`${t('more.footer', { name: profile?.full_name ?? '', role })} · ${Constants.expoConfig?.version ?? ''}`}</T>
    </Screen>
  );
}
