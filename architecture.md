# Arquitetura — They-Cant-Be-Regenerated

## Stack e limites

Aplicação React + TypeScript + Vite como SPA estática, em monorepo pnpm. O navegador guarda projetos, snapshots, configurações e imagens personalizadas localmente. Imagens públicas de cartas são requisitadas diretamente à origem permitida; a hospedagem Raspberry Pi servirá apenas assets estáticos e o catálogo. Não existe backend de aplicação nem persistência remota.

Node é fixado em 22.24.0 e pnpm em 11.25.0. Vite 8.4.4 exige Node 20.19+ ou 22.12+. React 19.3.1 é a versão estável consultada na documentação. Biome é o único formatter/linter. Zod, Dexie, MiniSearch, Comlink, pdf-lib e fflate entram nos marcos que os utilizarem; não devem ser adicionados por antecipação.

## Dependências

`apps/web` importa pacotes de `packages/*`. `packages/domain` contém contratos e não importa outros pacotes. `deck-parser` e `catalog` implementam resolução/importação. `render-core` não depende de React ou DOM. `pdf` depende do motor de render e de pdf-lib. `tools/catalog-builder` constrói dados estáticos em pipeline separado. Testes usam Vitest; Playwright fica para validação E2E de marcos posteriores.

## Rotas e dados

`/import`, `/art` e `/export` compartilham a moldura de aplicação. O roteador preserva deep links e histórico. A navegação permite entrar diretamente em qualquer seção durante M1; a proteção baseada em dados será implementada com cada fluxo funcional. O domínio exporta contratos de impressão e projeto. Toda gravação posterior terá schemaVersion e migrações.

## Workers e desempenho

Busca, processamento intensivo e PDF serão deslocados para Web Workers nos respectivos marcos. O app inicial não carrega ferramentas que ainda não usa. Metas de tamanho, tempos, acessibilidade e memória permanecem gates de M5, medidos no ambiente definido.

## PWA e hospedagem

O shell estático inclui web manifest e um Service Worker simples com cache local de assets da própria origem; nunca intercepta nem armazena imagens externas de cartas. A hospedagem desejada no Raspberry Pi permanece estática e HTTPS confiável é requisito para PWA fora de localhost.

## Direção visual

Três estilos considerados: mesa de jogo premium em carvão e latão (0,07); oficina editorial em papel e verde tinta (0,04); console técnico em grafite e cobre (0,03). Escolha: mesa de jogo premium. Princípios: foco no conteúdo de cartas, hierarquia serena, controles acessíveis e redução de distrações. Paleta carvão/azul-noite, dourado fosco e verde suave comunica precisão de oficina sem imitar marcas ou molduras protegidas. Layout é uma bancada horizontal em desktop e fluxo empilhado em telas estreitas. Motivos: linha gravada, papel granulado por CSS e contornos finos. Animação curta e discreta; respeita `prefers-reduced-motion`. Tipos: Playfair Display para títulos, DM Sans para interface e DM Mono para metadados, empacotadas localmente via Fontsource sob SIL OFL 1.1. Essência: oficina privada para preparar cartas de playtest; cuidadosa, prática, discreta. Voz: direta e acolhedora. Exemplos: “Traga sua decklist. O resto ganha forma.” e “Seu deck fica com você.” Marca gráfica: carta delineada e três linhas, sem logotipo de Wizards ou de Magic. Cor própria: latão suave `#c8a66a`.

## Segurança e privacidade

Sem telemetria externa, login ou cookies. Texto inserido será renderizado como texto React escapado. Uploads futuros permanecerão locais e serão validados por bytes reais. Cabeçalhos CSP serão afinados após definir uso local/auto-hospedagem e origem das imagens. A política da Wizards representa risco de produto documentado em M0; o projeto permanece privado e não comercial.
