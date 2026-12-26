# Tecnologias e ferramentas

O que foi adotado, o que foi descartado e com base em quê. Pesquisa feita em 21/12/2026 e revista em 23/12/2026 para o visual novo.

## No site

| Tecnologia | Uso | Observação |
|---|---|---|
| HTML, CSS e JavaScript puros | tudo | nenhuma dependência chega ao visitante |
| Camadas (`@layer`) e propriedades CSS | temas e componentes | já existiam |
| Unidades de contêiner (`cqi`) | abertura da home: retrato, parede de telas e campo do nome escalam juntos | uma medida só governa a composição |
| [Transições entre páginas](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@view-transition) | a capa do card vira a capa do case e a página nova abre em faixas | sem suporte, a navegação é a comum |
| [Animações ligadas à rolagem](https://web.dev/blog/web-platform-10-2026) | títulos, fluxo dos cases, lista de projetos e, no celular, as tarjas da home | chegaram ao último dos grandes navegadores em outubro de 2026, por isso seguem dentro de `@supports` |
| WebGL2 puro, em worker com `OffscreenCanvas` | luz do retrato | 11 KB, sem biblioteca; sem ele ficam as duas fotos prontas |
| `crypto.subtle` | SHA-256 da assinatura de demonstração | calculado no navegador, nada é enviado |
| Fonte WOFF2 local com `preload` | [Special Gothic](https://github.com/google/fonts/tree/main/ofl/specialgothic) variável, licença OFL | um arquivo de 72 KB para todos os pesos e larguras; [boas práticas de fontes](https://web.dev/articles/font-best-practices) |
| JSON-LD | `ProfilePage` na home, `BreadcrumbList` nas demais | [documentação do Google](https://developers.google.com/search/docs/appearance/structured-data/profile-page) |

## Na verificação

| Ferramenta | Por que entrou |
|---|---|
| Node 24 | roda o verificador sem instalar nada |
| [Playwright](https://playwright.dev/docs/release-notes) 1.66 | controla o navegador já instalado; também gera as capturas |
| axe-core 4.14 | regras de WCAG 2.2 AA em toda página, nos dois temas |
| GitHub Actions | repete tudo a cada push, com permissão só de leitura |

Lighthouse foi usado para medir, sem virar dependência: a nota oscila entre máquinas e reprovaria por ruído.

## Na preparação das imagens

Usadas por `scripts/gerar-retrato.mjs` e `scripts/gerar-recortes.mjs`. O modelo e o seu executor somam 64 MB, ficam fora do repositório e só são precisos para uma foto nova. Nada disso chega ao visitante.

| Ferramenta | Uso |
|---|---|
| [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) (Apache-2.0) com [onnxruntime-web](https://www.npmjs.com/package/onnxruntime-web) (MIT) | relevo do rosto, para a luz se curvar sobre ele |
| Canvas do próprio Edge | recorte do retrato, recortes das telas e cartões de compartilhamento |

## No trabalho com agentes

Base: documentação do Claude Code ([skills](https://code.claude.com/docs/en/skills.md), [subagents](https://code.claude.com/docs/en/sub-agents.md), [hooks](https://code.claude.com/docs/en/hooks.md), [memória](https://code.claude.com/docs/en/memory.md)). Tudo fica no projeto, em `.claude/`; nada foi alterado na configuração global.

| Recurso | O que faz | Por que existe |
|---|---|---|
| skill `novo-case` | roteiro para incluir um projeto | toca mais de dez pontos em seis arquivos |
| skill `tarjar-capturas` | oculta dados e converte imagens | erro aqui é público e permanente |
| skill `atualizar-curriculo` | muda fatos no currículo, na home e no PDF | o mesmo fato aparece em vários lugares |
| skill `conferir-site` | ordem das verificações | evita declarar pronto sem ter visto |
| agente `revisor-privacidade` | procura dado legível nas imagens | imagem publicada não se recolhe; merece sempre uma segunda leitura |
| agente `revisor-visual` | procura defeitos em capturas | muitas imagens, contexto separado |
| agente `revisor-conteudo` | confere veracidade e português | quem escreve não vê o próprio erro |
| hook `Stop` | roda o verificador ao fim de cada turno | consistência sem depender de lembrar |

Os três revisores têm só `Read`, `Grep` e `Glob`, então não conseguem alterar arquivos. O hook roda no fim do turno, e não a cada edição, porque mudanças em vários arquivos ficam inconsistentes no meio do caminho.

### Avaliado e não adotado

| Opção | Motivo |
|---|---|
| Servidor MCP de navegador | o Playwright instalado já faz o que se precisa, sem mais um processo e mais uma aprovação |
| [Agent teams](https://code.claude.com/docs/en/agent-teams.md) | experimental, desligado por padrão, e o trabalho aqui é sequencial nos mesmos arquivos |
| Agente que implementa | as mudanças se cruzam em `main.css` e nas páginas; dividir geraria conflito |
| Regras de permissão no projeto | é decisão de quem usa a máquina |
| Plugins de terceiros | nenhum resolve algo que já não esteja coberto |
