# They-Cant-Be-Regenerated

Editor local-first para preparar decklists de playtest, escolher impressões/arte e, nos próximos marcos, gerar páginas imprimíveis. Projeto em andamento M0–M6. Uso previsto: privado, pessoal e não comercial; não publicar sem solicitação explícita.

## Requisitos locais

Node.js 22.24.0 (`.nvmrc`) e pnpm 11.25.0 (`packageManager`). Na raiz:

```sh
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm dev
```

Comandos disponíveis: `pnpm dev`, `pnpm build`, `pnpm preview`, `pnpm typecheck`, `pnpm lint` e `pnpm test`. O teste raiz executa os testes Vitest dos workspaces e os testes `unittest` do builder M3. `pnpm audit --prod` verifica vulnerabilidades das dependências de produção.

## Estado dos marcos

- **M0 concluído:** evidências técnicas e limitações em `docs/spikes.md`.
- **M1 concluído:** monorepo, shell SPA, rotas, tema, contratos iniciais, i18n-base, logger, manifesto PWA e CI.
- **M2 concluído:** importação/revisão local de decklists, resolução e sugestões sem seleção automática.
- **M3 concluído:** tela `/art`, impressões e idiomas do catálogo físico local, filtros, faces, tokens, atalhos, seleção com undo e imagens próprias validadas e guardadas localmente. O catálogo primário tem 543.055 registros físicos no snapshot incluído; o manifesto documenta contagem e hashes. Detalhes e reprodução em [`tools/m3/README.md`](tools/m3/README.md).
- **M4–M6 pendentes:** exportação PDF, hardening/validação ampla e editor de molduras/textos, nesta ordem.

A seleção de cartas usa dados de catálogo distribuídos com o app. As imagens públicas permanecem URLs referenciadas pelo catálogo e são carregadas diretamente pelo navegador; uploads próprios não são enviados à rede. O projeto não tem backend de aplicação nem armazenamento remoto.

## Privacidade e uso de conteúdo

A aplicação não é afiliada nem endossada pela Wizards of the Coast. O uso futuro do conteúdo está sujeito aos direitos aplicáveis e à revisão do proprietário; manter o protótipo privado e não comercial conforme os requisitos do produto.

## Referências

- [`architecture.md`](architecture.md): arquitetura e limites de implementação.
- [`requirements.md`](requirements.md): requisitos do produto.
- [`TODO.md`](TODO.md): marcos concluídos e pendências.
- `docs/adr/`: decisões de arquitetura.
- `tools/m0-spikes/README.md`: ferramentas de pesquisa M0, isoladas da aplicação.
