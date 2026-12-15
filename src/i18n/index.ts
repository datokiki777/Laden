import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import de from './locales/de.json'
import en from './locales/en.json'
import ka from './locales/ka.json'
import ro from './locales/ro.json'
import bg from './locales/bg.json'
import sl from './locales/sl.json'
import { LANGUAGES } from '../lib/types'

// UI strings live here. Catalog item names live in the database (translations table).
void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      de: { translation: de },
      en: { translation: en },
      ka: { translation: ka },
      ro: { translation: ro },
      bg: { translation: bg },
      sl: { translation: sl },
    },
    supportedLngs: [...LANGUAGES],
    fallbackLng: 'de',
    detection: { order: ['localStorage', 'navigator'], caches: ['localStorage'], lookupLocalStorage: 'laden.lang' },
    interpolation: { escapeValue: false },
  })

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng
})

export default i18n
