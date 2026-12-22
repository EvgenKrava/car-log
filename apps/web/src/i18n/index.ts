import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import type { Language } from './resolve-language';
import enCommon from './locales/en/common.json';
import ukCommon from './locales/uk/common.json';
import enGarage from './locales/en/garage.json';
import ukGarage from './locales/uk/garage.json';
import enVehicle from './locales/en/vehicle.json';
import ukVehicle from './locales/uk/vehicle.json';
import enCar from './locales/en/car.json';
import ukCar from './locales/uk/car.json';
import enAuth from './locales/en/auth.json';
import ukAuth from './locales/uk/auth.json';
import enEvent from './locales/en/event.json';
import ukEvent from './locales/uk/event.json';
import enImport from './locales/en/import.json';
import ukImport from './locales/uk/import.json';
import enReminders from './locales/en/reminders.json';
import ukReminders from './locales/uk/reminders.json';
import enAdmin from './locales/en/admin.json';
import ukAdmin from './locales/uk/admin.json';
import enShare from './locales/en/share.json';
import ukShare from './locales/uk/share.json';
import enChat from './locales/en/chat.json';
import ukChat from './locales/uk/chat.json';
import enPush from './locales/en/push.json';
import ukPush from './locales/uk/push.json';

import ruCommon from './locales/ru/common.json';
import ruGarage from './locales/ru/garage.json';
import ruVehicle from './locales/ru/vehicle.json';
import ruCar from './locales/ru/car.json';
import ruAuth from './locales/ru/auth.json';
import ruEvent from './locales/ru/event.json';
import ruImport from './locales/ru/import.json';
import ruReminders from './locales/ru/reminders.json';
import ruAdmin from './locales/ru/admin.json';
import ruShare from './locales/ru/share.json';
import ruChat from './locales/ru/chat.json';
import ruPush from './locales/ru/push.json';

export const LANG_STORAGE_KEY = 'carlog.lang';

const detector = new LanguageDetector();

void i18n
  .use(detector)
  .use(initReactI18next)
  .init({
    fallbackLng: 'en',
    supportedLngs: ['en', 'uk', 'ru'],
    nonExplicitSupportedLngs: true,
    ns: ['common', 'garage', 'vehicle', 'car', 'auth', 'event', 'import', 'reminders', 'admin', 'share', 'chat', 'push'],
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    detection: {
      // The `ot_lang` cookie is shared by every Only Tools app on *.onlytools.click, so a
      // language picked in one app (or on onlytools.click) applies to all of them.
      order: ['cookie', 'localStorage', 'navigator'],
      lookupCookie: 'ot_lang',
      cookieDomain: location.hostname.endsWith('onlytools.click') ? 'onlytools.click' : undefined,
      cookieMinutes: 60 * 24 * 365,
      lookupLocalStorage: LANG_STORAGE_KEY,
      // Nothing is saved on detection: only a language picked in the profile is remembered (chooseLanguage),
      // so the app follows the browser until then.
      caches: [],
    },
    resources: {
      en: { common: enCommon, garage: enGarage, vehicle: enVehicle, car: enCar, auth: enAuth, event: enEvent, import: enImport, reminders: enReminders, admin: enAdmin, share: enShare, chat: enChat, push: enPush },
      uk: { common: ukCommon, garage: ukGarage, vehicle: ukVehicle, car: ukCar, auth: ukAuth, event: ukEvent, import: ukImport, reminders: ukReminders, admin: ukAdmin, share: ukShare, chat: ukChat, push: ukPush },
      ru: { common: ruCommon, garage: ruGarage, vehicle: ruVehicle, car: ruCar, auth: ruAuth, event: ruEvent, import: ruImport, reminders: ruReminders, admin: ruAdmin, share: ruShare, chat: ruChat, push: ruPush },
    },
  });

/** Switches the language and remembers it for every Only Tools app. */
export async function chooseLanguage(code: Language): Promise<void> {
  detector.cacheUserLanguage(code, ['cookie', 'localStorage']);
  await i18n.changeLanguage(code);
}

export default i18n;
