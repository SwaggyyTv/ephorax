// i18next + react-i18next con le risorse di packages/shared (D-13: solo italiano).
import { resources } from '@ephorax/shared';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

if (!i18next.isInitialized)
  void i18next.use(initReactI18next).init({
    resources,
    lng: 'it',
    fallbackLng: 'it',
    initAsync: false,
    interpolation: { escapeValue: false },
    returnNull: false,
  });

export default i18next;
