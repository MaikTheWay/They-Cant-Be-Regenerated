# They-Cant-Be-Regenerated

Editor local-first para preparar decklists de playtest e gerar páginas imprimíveis. Projeto em andamento por marcos M0–M6. Uso previsto: privado, pessoal e não comercial.

## Requisitos locais

Node.js 22.24.0 (arquivo `.nvmrc`) e pnpm 11.25.0 (`packageManager`). Na raiz:

```sh
corepack enable pnpm
pnpm install
pnpm dev
```

Scripts: `pnpm dev`, `pnpm build`, `pnpm preview`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm catalog:build`.

## Status atual

M0: evidências técnicas e limitações em `docs/spikes.md`. M1: shell SPA, rotas, tema, contratos iniciais, i18n, logger, manifesto PWA e verificações de base. Importação, seleção de arte e PDF ainda serão construídos em M2–M4.

A aplicação não é afiliada nem endossada pela Wizards of the Coast. O uso futuro do conteúdo está sujeito aos direitos aplicáveis e à revisão do proprietário.

## Spikes M0

Veja `tools/m0-spikes/README.md`. Harnesses e resultados são referências técnicas, não módulos da aplicação.
