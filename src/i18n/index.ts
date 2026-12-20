import i18n, { changeLanguage as i18nChangeLanguage, use as registerI18nPlugin } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_LANGUAGE, SupportedLanguage } from '../types/i18n';

// Import canonical English locale and US spelling delta overrides
import enAU from './locales/en-AU.json';
import enUSOverrides from './locales/en-US.json';

type JsonObject = { [key: string]: unknown };

function isPlainObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function deepMerge<T extends JsonObject>(base: T, overrides: JsonObject): T {
  const result: JsonObject = { ...base };
  for (const [key, value] of Object.entries(overrides)) {
    const baseValue = result[key];
    result[key] =
      isPlainObject(baseValue) && isPlainObject(value) ? deepMerge(baseValue, value) : value;
  }
  return result as T;
}

export const resources = {
  'en-AU': {
    translation: enAU,
  },
  'en-US': {
    translation: deepMerge(enAU, enUSOverrides),
  },
};

registerI18nPlugin(initReactI18next).init({
  resources,
  lng: DEFAULT_LANGUAGE,
  fallbackLng: 'en-AU',
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
});

export default i18n;

export const changeLanguage = (language: SupportedLanguage) => {
  return i18nChangeLanguage(language);
};
