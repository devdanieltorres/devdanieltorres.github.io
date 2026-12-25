# Evolução do portfólio

Visão geral, diagnóstico e roadmap. O andamento de cada fase fica em [PROGRESSO.md](PROGRESSO.md), as decisões técnicas em [ARQUITETURA.md](ARQUITETURA.md) e as ferramentas em [TECNOLOGIAS.md](TECNOLOGIAS.md).

> Esta pasta é pública, como todo o repositório. Não registre aqui dado pessoal, dado de cliente nem detalhe de captura com problema de privacidade.

## Decisão de partida: evoluir, não reconstruir

A base é recente e sólida: HTML estático, CSS em camadas com tokens, JavaScript sem dependências, tema claro/escuro, transições entre páginas e identidade editorial própria. Uma reescrita em framework custaria a conversão de 22 páginas e a prévia direto do disco, sem resolver nenhum dos problemas encontrados. O trabalho é corrigir, completar e proteger o que existe.

A Fase 8 trocou toda a aparência, mas manteve essa decisão: mesma estrutura, mesmas URLs, mesmo verificador, sem build.

## Diagnóstico (21/12/2026)

Medido em servidor local com gzip, Lighthouse 13.9 (mobile) e axe-core 4.14 nas 22 páginas, nos dois temas.

| Página | Performance | Acessibilidade | Boas práticas | SEO | LCP |
|---|---|---|---|---|---|
| Home | 96 | 100 | 100 | 100 | 2,7 s |
| Projetos | 100 | 95 | 100 | 100 | 1,4 s |
| Case (psicossocial) | 100 | 99 | 100 | 100 | 1,4 s |

As notas são altas. Os problemas abaixo apareceram na inspeção visual, no axe e na leitura do código.

| # | Problema | Impacto | Fase |
|---|---|---|---|
| 1 | O PDF do currículo é um modelo genérico, com erros de texto ("PORTIFÓLIO", "em - ---"), link do portfólio incompleto e visual sem relação com o site | Alto: é o arquivo que o recrutador guarda | 2 |
| 2 | Rolagem horizontal em telas de 320 px em 10 cases | Alto no celular | 1 |
| 3 | Se `main.js` falhar, o conteúdo com `.reveal` fica invisível | Alto: página em branco | 1 |
| 4 | Título do hero só aparece depois do JavaScript, o que atrasa o LCP | Médio | 1 |
| 5 | A máscara da animação corta as descendentes do título (o "q") | Médio, visível na primeira tela | 1 |
| 6 | Fontes vêm do Google: requisição a terceiros que bloqueia a renderização | Médio | 1 |
| 7 | Letreiro de tecnologias se move sozinho, sem controle de pausa (WCAG 2.2.2), e aparece duplicado com movimento reduzido | Médio | 1 |
| 8 | axe: ordem de títulos, contraste no painel de contato, link sem distinção no texto, nome acessível da marca | Médio | 1 |
| 9 | Separadores ausentes entre colunas da ficha dos cases | Baixo, visível | 1 |
| 10 | Nenhum teste: contagens, pager, slugs e layout são mantidos à mão em mais de 20 arquivos | Alto para evoluir com segurança | 1 |
| 11 | A seção Stack afirma tecnologias sem mostrar onde foram usadas | Alto para credibilidade | 3 |
| 12 | Os 19 projetos parecem soltos; não fica claro que são módulos de uma mesma plataforma, nem quem usa cada um | Alto para posicionamento | 3 |
| 13 | Filtros de projetos truncados sem indicação de que há mais | Médio | 3 |
| 14 | Dados estruturados só na home; cases sem trilha e sem dimensões da imagem de compartilhamento | Médio | 4 |
| 15 | O conhecimento de manutenção está só em texto, sem skills, revisores nem verificação automática | Médio | 5 |

## Roadmap

A ordem segue dependência e impacto: primeiro a rede de proteção, depois o que o recrutador leva embora, depois a narrativa, o alcance e a manutenção.

### Fase 1: fundação confiável

- **Objetivo:** corrigir os defeitos e impedir que voltem.
- **Resolve:** itens 2 a 10.
- **Melhorias:** verificador estático, testes de navegador, CI, fontes locais, hero sem dependência de JavaScript, letreiro que só anda com a rolagem, política de segurança de conteúdo (CSP).
- **Tecnologias:** Node (só para verificar), Playwright, axe-core, GitHub Actions.
- **Skills e agents:** nenhum; é trabalho sequencial nos mesmos arquivos.
- **Arquivos:** `partials/`, `main.css`, `main.js`, `404.html`, todas as páginas via `sync-layout.ps1`, `testes/`, `.github/workflows/`.
- **Depende de:** nada.
- **Riscos:** a CSP bloquear algo ao abrir por `file://`; a troca de fontes mudar métricas de texto.
- **Pronto quando:** verificador e testes passam; zero violações do axe; sem rolagem horizontal de 320 a 1440 px; nenhuma requisição externa.
- **Benefício:** site estável e seguro para as próximas mudanças.

### Fase 2: currículo de verdade

- **Objetivo:** página de currículo e PDF com a mesma origem e a mesma identidade.
- **Resolve:** item 1.
- **Melhorias:** `curriculo.html` legível em tela e impressa; PDF em A4 gerado dessa página, com texto selecionável e links ativos.
- **Tecnologias:** CSS de impressão e Edge headless, já usado pelos scripts.
- **Skills e agents:** revisão de conteúdo contra o PDF anterior, para nenhum fato mudar.
- **Arquivos:** `curriculo.html`, `main.css`, `scripts/gerar-pdf.ps1`, `partials/`, `index.html`, `sitemap.xml`.
- **Depende de:** Fase 1 (fontes locais, testes).
- **Riscos:** quebra de página ruim; sistemas de triagem que não leem duas colunas (por isso, coluna única).
- **Pronto quando:** PDF em até 2 páginas, texto extraível na ordem certa, conteúdo conferido com o original.
- **Benefício:** o arquivo que circula passa a ter o nível do site, e nunca mais diverge dele.

### Fase 3: narrativa e prova

- **Objetivo:** mostrar o que foi construído e onde cada tecnologia foi usada.
- **Resolve:** itens 11, 12 e 13.
- **Melhorias:** índice da plataforma (módulos por perfil de usuário), stack com link para os cases que a comprovam, filtros completos no desktop e com indicação de rolagem no celular, título do hero em escala maior.
- **Tecnologias:** HTML e CSS nativos; animações ligadas à rolagem só como melhoria progressiva.
- **Skills e agents:** levantamento de tecnologia por case feito por agente; revisão visual ao final.
- **Arquivos:** `index.html`, `projects.html`, `main.css`, `main.js`.
- **Depende de:** Fase 1.
- **Riscos:** atribuir tecnologia que o case não cita (o verificador confere); home longa demais.
- **Pronto quando:** toda tecnologia com link leva a cases que a citam; o índice funciona por teclado e no celular.
- **Benefício:** a afirmação vira evidência, e 19 telas viram um sistema.

### Fase 4: alcance

- **Objetivo:** ser bem entendido por buscadores e bem apresentado ao compartilhar.
- **Resolve:** item 14.
- **Melhorias:** `ProfilePage` na home, `BreadcrumbList` nos cases, dimensões e texto alternativo nas imagens de compartilhamento, cartão próprio para o currículo, aviso de tarja nos textos alternativos, `sitemap.xml` atualizado.
- **Tecnologias:** JSON-LD (schema.org).
- **Skills e agents:** nenhum.
- **Arquivos:** `<head>` de todas as páginas, `sitemap.xml`, `scripts/gerar-og.ps1`.
- **Depende de:** Fases 2 e 3 (conteúdo final).
- **Riscos:** dado estruturado divergir do conteúdo visível (o verificador confere).
- **Pronto quando:** todo JSON-LD é válido e coerente com a página.
- **Benefício:** resultados e cartões de link mais completos.

### Fase 5: projeto pronto para agentes

- **Objetivo:** transformar o conhecimento de manutenção em ferramenta.
- **Resolve:** item 15.
- **Melhorias:** skills para as tarefas recorrentes, agentes revisores somente leitura, verificação automática ao fim de cada turno, `CLAUDE.md` enxuto.
- **Tecnologias:** recursos de projeto do Claude Code (`.claude/`).
- **Skills e agents:** são a própria entrega.
- **Arquivos:** `.claude/`, `CLAUDE.md`, `README.md`, `docs/`.
- **Depende de:** Fases 1 a 4 (os comandos precisam existir).
- **Riscos:** excesso de configuração; por isso, só entra o que tem uso recorrente.
- **Pronto quando:** cada skill e agente foi executado ao menos uma vez.
- **Benefício:** um case novo segue um roteiro verificado, não a memória.

### Fase 6: revisão independente

- **Objetivo:** conferir o conjunto com olhos que não participaram da implementação.
- **Melhorias:** revisão de código, revisão visual e nova medição, comparada a esta linha de base.
- **Depende de:** todas.
- **Pronto quando:** os achados relevantes estão corrigidos e o resto está registrado como pendência.

### Fase 7: conteúdo do LinkedIn e projetos novos

- **Objetivo:** pôr o site em dia com o perfil do LinkedIn, que tinha ficado à frente dele.
- **Melhorias:** nove cases, textos da home e do currículo, stack, dados estruturados e endereço do LinkedIn.
- **Depende de:** Fases 1 a 5 (verificador, tarjas e roteiro de case).
- **Riscos:** capturas novas com dados reais e afirmação sem fonte; por isso, tudo passa por tarja, revisão de privacidade e conferência com o texto original.
- **Pronto quando:** 28 cases no verificador, testes sem falha e site publicado.

### Fase 8: visual novo, "Ficha"

- **Objetivo:** dar ao site uma ideia que só serve para este trabalho. O visitante escreve o nome e ele percorre as telas do sistema de RH, no lugar das tarjas que cobrem os dados reais.
- **Melhorias:** home com cenas ligadas à rolagem e retrato iluminado; palco escuro e papel claro; uma fonte só; capas recortadas e telas legíveis no celular; topo dos cases, lista de projetos, currículo, cartões e ícones na mesma linguagem.
- **Mantido:** URLs, fatos, downloads, dados estruturados e a regra de não ter dependência nem build.
- **Tecnologias:** animações ligadas à rolagem, transições entre páginas e WebGL2 puro, todos como melhoria.
- **Arquivos:** `main.css`, `home.css`, `ficha.js`, `retrato.js`, `partials/`, todas as páginas, `scripts/gerar-recortes.mjs`, `scripts/og.html`, `testes/`.
- **Depende de:** todas as anteriores.
- **Riscos:** movimento e peso prejudicarem leitura, acesso ou velocidade. Por isso a página é completa sem animação, sem WebGL e sem JavaScript, com teste para cada caso.
- **Pronto quando:** testes sem falha, Lighthouse no nível da versão anterior e duas rodadas seguidas de crítica sem achado importante.

## Avaliado e deixado de fora

| Ideia | Motivo |
|---|---|
| Migrar para Astro, Next.js ou similar | Exige build e reescrita sem ganho para o visitante; `sync-layout.ps1` já resolve a repetição |
| Bibliotecas de animação e 3D (GSAP, Motion, three.js) | O CSS nativo e 11 KB de WebGL2 cobrem o que o site usa |
| Rolagem suavizada por script | Tira do visitante o controle da página e atrapalha teclado e leitor de tela |
| Som, cursor próprio e tela de carregamento | Chamam atenção para si, não para o trabalho |
| Assistente de IA na página | Precisa de servidor e chave, custa por uso e pode inventar fatos profissionais |
| Formulário de contato | Depende de serviço externo; e-mail e WhatsApp já funcionam |
| Análise de visitas | Decisão do dono do site: envolve terceiros e LGPD |
| Versão em inglês | Boa ideia, mas é conteúdo profissional, que precisa de revisão antes de ir ao ar |
| Capas azuis usadas no LinkedIn | Destoam da identidade do site; o fluxo que elas mostram virou o componente `.fluxo` |
| Case de avaliação de desempenho e PDI | Decisão de conteúdo |
| Esquema técnico na abertura | Já testado e removido em 16/10/2026. A Fase 8 usa o retrato, não um esquema |
| Relógio ou registro de ponto como tema visual | Lugar-comum em sistema de RH, e soa a vigilância |
