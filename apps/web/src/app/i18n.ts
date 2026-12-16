import i18n from "i18next";
import { initReactI18next } from "react-i18next";

void i18n.use(initReactI18next).init({
  resources: {
    "pt-BR": { translation: { import: "Importar", art: "Escolher artes", export: "Exportar PDF" } },
    en: { translation: { import: "Import", art: "Choose art", export: "Export PDF" } },
  },
  lng: "pt-BR",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export default i18n;
