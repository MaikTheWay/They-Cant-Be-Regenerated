# Contribuindo

1. Trabalhe em um milestone de cada vez e leia o prompt mestre.
2. Mantenha fronteiras `apps/web` → `packages/*`; pacotes não importam de `apps/web`.
3. TypeScript strict com `noUncheckedIndexedAccess` e `exactOptionalPropertyTypes`.
4. Execute `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` conforme aplicável.
5. Registre decisões de arquitetura em ADR, alterações no `CHANGELOG.md` e pendências em `TODO.md`.
6. Não adicione rede, backend, telemetria ou armazenamento remoto sem autorização explícita.
