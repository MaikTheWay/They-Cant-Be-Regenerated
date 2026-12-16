# Licenças de terceiros

A aplicação empacota as fontes da interface para servi-las do próprio site. As versões das dependências estão fixadas em `pnpm-lock.yaml`.

- **React, React DOM, React Router, Vite, TypeScript, Biome, Vitest, Zustand, Zod, i18next, react-i18next, lucide-react:** dependências com versões fixadas no lockfile; verificar os avisos de licença correspondentes antes de distribuir.
- **DM Sans, DM Mono e Playfair Display:** pacotes `@fontsource/*` 5.3.1, licença SIL Open Font License 1.1 (OFL). As cópias integrais das licenças estão em `apps/web/public/licenses/fonts/` e são incluídas no bundle estático. As fontes são servidas localmente, sem requisições a Google Fonts.
- **Assets de cartas:** pertencem aos respectivos titulares e permanecem obtidos diretamente da fonte; não são redistribuídos neste repositório.
