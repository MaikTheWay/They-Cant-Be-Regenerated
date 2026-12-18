# Arquitetura — They-Cant-Be-Regenerated

## Stack e limites

Aplicação React + TypeScript + Vite como SPA estática, em monorepo pnpm. Navegador guarda estado de importação, seleção de arte e imagens próprias localmente; M3 usa `localStorage` para estado pequeno e IndexedDB para Blobs. Imagens de cartas referenciadas no catálogo vêm diretamente do host de imagens do Scryfall. A hospedagem Raspberry Pi servirá assets estáticos e catálogo. Não existe backend de aplicação, persistência remota ou telemetria externa.

Node é fixado em 22.24.0 e pnpm em 11.25.0. Vite 8.4.4 exige Node 20.19+ ou 22.12+. Biome é o formatter/linter. Dependências de domínio e UI permanecem no workspace; pacotes de PDF, render e catálogo são mantidos separados conforme seus marcos.

## Pacotes, rotas e dados

`apps/web` importa pacotes de `packages/*`. `packages/domain` contém contratos e não importa outros pacotes. `deck-parser` e `catalog` implementam importação/resolução. `render-core` não depende de React ou DOM. `pdf` depende do motor de render e de pdf-lib. `tools/m0-spikes` e `tools/m3` são ferramentas isoladas da aplicação; o builder M3 em Python projeta o bulk `all_cards` para JSONL comprimido.

`/import`, `/art` e `/export` compartilham a moldura da aplicação e preservam deep links/histórico. M2 persiste a lista original e decisões de importação. M3 persiste escolhas por identidade em `tcbr.art.v1`, no `localStorage`, e blobs locais no banco IndexedDB `tcbr-art-v1`. M3 não exporta PDF; schemaVersion e migrações do formato de projeto são escopo futuro.

## Catálogo M3 e fluxo de resolução

O principal asset `apps/web/public/catalog/all-printings-slim.jsonl.gz.bin` é um snapshot do bulk Scryfall `all_cards`: inclui todos os idiomas e registros de token, exclui `digital: true` e mantém o contrato slim do domínio. O manifesto adjacente registra fonte, tamanho, quantidade e SHA-256. No snapshot incluído: 543.055 linhas físicas, 9.169 digitais excluídas, 46.795.600 bytes gzip e 713.267.059 bytes JSONL descomprimidos. Os assets slim de M2 e impressões traduzidas permanecem como fallback de compatibilidade.

A tela `/art` cria um Web Worker, que baixa os assets same-origin e processa gzip/JSONL em streaming via `DecompressionStream`; não carrega o catálogo inteiro em memória. Uma passagem mantém apenas impressões que correspondem às cartas importadas; uma passagem opcional busca impressões dos IDs de token relacionados. Mensagens tipadas comunicam progresso, resultado e erro. O Worker é cancelado/terminado ao sair da tela. Só os registros relevantes chegam à UI.

A UI oferece lista de deck, grade virtualizada de impressões com miniatura, filtros objetivos, busca, preview, faces, tokens relacionados, atalhos e seleção persistida com histórico de desfazer. Imagens próprias aceitam PNG/JPEG/WebP: conferem magic bytes, limite de 15 MB e dimensão do cabeçalho antes da decodificação (8.192 px por lado e 16 MP), são decodificadas com `createImageBitmap`, recodificadas em PNG no canvas e armazenadas em IndexedDB. A recodificação remove metadados de orientação/EXIF do arquivo salvo. Avisos informam dimensão baixa ou proporção fora de 63:88 ±2%; o arquivo nunca é enviado.

## Desempenho e validação

Worker separa descompressão/parsing pesado da main thread. A virtualização limita as impressões renderizadas ao subconjunto visível/próximo. O asset completo ocupa aproximadamente 44,6 MiB comprimidos no snapshot, por isso o carregamento não usa `response.json()` nem mantém o conjunto total na heap do navegador. Metas de performance, acessibilidade WCAG completa, E2E cross-browser e medição em hardware de referência permanecem gates de M5; testes unitários e de integração dos fluxos existentes rodam via Vitest/Python.

## PWA e hospedagem

O shell estático inclui web manifest e Service Worker simples com cache local de assets da própria origem; não intercepta nem armazena imagens externas de cartas. Hospedagem no Raspberry Pi permanece estática; HTTPS confiável é requisito para PWA fora de localhost. Catálogos publicados devem permanecer sob a origem do app.

## Direção visual

Três estilos considerados: mesa de jogo premium em carvão e latão (0,07); oficina editorial em papel e verde tinta (0,04); console técnico em grafite e cobre (0,03). Escolha: mesa de jogo premium. Princípios: foco no conteúdo de cartas, hierarquia serena, controles acessíveis e redução de distrações. Paleta carvão/azul-noite, dourado fosco e verde suave comunica precisão de oficina sem imitar marcas ou molduras protegidas. Layout é uma bancada horizontal em desktop e fluxo empilhado em telas estreitas. Motivos: linha gravada, papel granulado por CSS e contornos finos. Animação curta e discreta; respeita `prefers-reduced-motion`. Tipos: Playfair Display para títulos, DM Sans para interface e DM Mono para metadados, empacotadas localmente via Fontsource sob SIL OFL 1.1. Essência: oficina privada para preparar cartas de playtest; cuidadosa, prática, discreta. Voz: direta e acolhedora. Exemplos: “Traga sua decklist. O resto ganha forma.” e “Seu deck fica com você.” Marca gráfica: carta delineada e três linhas, sem logotipo de Wizards ou de Magic. Cor própria: latão suave `#c8a66a`.

## Segurança e privacidade

Sem telemetria externa, login ou cookies. Texto inserido é renderizado como texto React escapado. Uploads são validados localmente e a saída recodificada é salva no navegador. Não há proxy de imagem: requisições externas são diretas conforme evidências de CORS de M0. Cabeçalhos CSP serão afinados após definir implantação e origem das imagens. A política da Wizards representa risco de produto documentado em M0; o projeto permanece privado e não comercial.
