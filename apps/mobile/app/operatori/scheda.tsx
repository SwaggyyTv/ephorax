// M-28 Operatori, scheda (08): Nome, Cognome, Nome in codice (D-64.2; il nome completo solo qui, sezione admin), Telefono, Attivo (solo admin, set-user-active; non sulla propria scheda),
// certificazioni con scadenza. Salvataggio al cambio campo, toast "Salvato". L'id arriva dall'indirizzo (?id=).
// Operatore K9 (con R-81), turni in arrivo, ore e nota spese arrivano con i loro ticket. T-10, TC-290.
import { certStatus, errorText } from '@ephorax/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { loadPerson, savePerson, saveCertExpiry, setActive, todayRome } from '../../src/anagrafiche/data';
import { useAuth } from '../../src/auth';
import { useTheme } from '../../src/theme';
import { Button, Card, Chip, Field, Screen, T, Toast } from '../../src/ui';

export default function SchedaOperatore() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const q = useQuery({ queryKey: ['person', id], queryFn: () => loadPerson(id), enabled: !!id });
  const p = q.data;
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [alias, setAlias] = useState('');
  const [phone, setPhone] = useState('');
  const [dates, setDates] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!p) return;
    setFirst(p.first_name);
    setLast(p.last_name);
    setAlias(p.alias ?? '');
    setPhone(p.phone ?? '');
    setDates(Object.fromEntries(p.certs.map((x) => [x.cert_code, x.expires_on ?? ''])));
  }, [p]);

  async function save(fn: () => Promise<unknown>) {
    try {
      await fn();
      setToast(t('common.saved'));
      void q.refetch();
    } catch (x) {
      const m = (x as Error).message ?? '';
      setToast(errorText(/^[A-Z_]+$/.test(m) ? m : 'VALIDATION'));
    }
  }

  const self = p?.id === profile?.id;
  const admin = profile?.system_role === 'admin';
  const today = todayRome();
  return (
    <Screen title={p?.legal_name ?? ''}>
      <View style={{ alignSelf: 'flex-start' }}>
        <Button kind="link" label={t('screens.operatori.backList')} onPress={() => router.back()} />
      </View>
      {p ? (
        <>
          <Card>
            <T v="footnote" muted>
              {t('admin.operatori.name')}
            </T>
            <Field
              label={t('admin.operatori.name')}
              value={first}
              onChangeText={setFirst}
              onBlur={() => first.trim() !== p.first_name && void save(() => savePerson(p.id, { first_name: first.trim() }))}
            />
            <T v="footnote" muted>
              {t('admin.operatori.lastName')}
            </T>
            <Field
              label={t('admin.operatori.lastName')}
              value={last}
              onChangeText={setLast}
              onBlur={() =>
                last.trim() && last.trim() !== p.last_name && void save(() => savePerson(p.id, { last_name: last.trim() }))
              }
            />
            <T v="footnote" muted>
              {t('admin.operatori.alias')}
            </T>
            <Field
              label={t('admin.operatori.alias')}
              value={alias}
              maxLength={40}
              onChangeText={setAlias}
              onBlur={() =>
                alias.trim() !== (p.alias ?? '') && void save(() => savePerson(p.id, { alias: alias.trim() || null }))
              }
            />
            <T v="footnote" muted>
              {t('admin.operatori.shownAs', { nome: p.full_name })}
            </T>
            <T v="footnote" muted>
              {t('admin.operatori.phone')}
            </T>
            <Field
              label={t('admin.operatori.phone')}
              value={phone}
              keyboardType="phone-pad"
              onChangeText={setPhone}
              onBlur={() =>
                phone.trim() !== (p.phone ?? '') && void save(() => savePerson(p.id, { phone: phone.trim() || null }))
              }
            />
            {admin ? (
              <Pressable
                role="switch"
                aria-label={t('admin.operatori.active')}
                aria-checked={p.active}
                disabled={self}
                onPress={() => void save(() => setActive(p.id, !p.active))}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  minHeight: 44,
                  opacity: self ? 0.5 : 1,
                }}
              >
                <T>{t('admin.operatori.active')}</T>
                <View
                  style={{
                    width: 51,
                    height: 31,
                    borderRadius: 16,
                    padding: 2,
                    backgroundColor: p.active ? c.ok : c['surface-2'],
                    alignItems: p.active ? 'flex-end' : 'flex-start',
                  }}
                >
                  <View style={{ width: 27, height: 27, borderRadius: 14, backgroundColor: c.surface }} />
                </View>
              </Pressable>
            ) : null}
            {admin && self ? (
              <T v="footnote" muted>
                {t('admin.operatori.lastAdmin')}
              </T>
            ) : null}
          </Card>
          {p.certs.map((x) => {
            const label = x.type?.label_it ?? x.cert_code;
            const st = certStatus(x.expires_on, today);
            return (
              <Card key={x.cert_code}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T v="headline">{label}</T>
                  {st === 'expired' ? (
                    <Chip label={t('screens.certificazioni.expired')} tone="bad" />
                  ) : st === 'expiring' ? (
                    <Chip label={t('screens.certificazioni.expiring')} tone="warn" />
                  ) : null}
                </View>
                {x.expires_on ? (
                  <Field
                    label={`${label} · ${t('admin.operatori.expiry')}`}
                    value={dates[x.cert_code] ?? ''}
                    onChangeText={(v) => setDates((d) => ({ ...d, [x.cert_code]: v }))}
                    onBlur={() => {
                      const v = dates[x.cert_code] ?? '';
                      if (/^\d{4}-\d{2}-\d{2}$/.test(v) && v !== x.expires_on)
                        void save(() => saveCertExpiry(p.id, x.cert_code, v));
                    }}
                  />
                ) : (
                  <T muted>{t('screens.certificazioni.noExpiry')}</T>
                )}
              </Card>
            );
          })}
        </>
      ) : null}
      <Toast text={toast} onHide={() => setToast(null)} />
    </Screen>
  );
}
