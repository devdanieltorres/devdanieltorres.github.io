# Progresso

O que foi feito em cada fase do [roadmap](EVOLUCAO.md), como foi conferido e o que falta. Atualize ao fechar uma etapa.

> Esta pasta é pública. Não registre aqui dado pessoal, dado de cliente nem detalhe de captura com problema de privacidade. Dúvidas sobre fatos profissionais vão direto ao autor.

## Situação em 27/12/2026

| Fase | Situação |
|---|---|
| 1. Fundação confiável | concluída |
| 2. Currículo de verdade | concluída |
| 3. Narrativa e prova | concluída |
| 4. Alcance | concluída |
| 5. Projeto pronto para agentes | concluída |
| 6. Revisão independente | concluída |
| 7. Conteúdo do LinkedIn e projetos novos | concluída |
| 8. Visual novo, "Ficha" | concluída |
| 9. A home apresenta o autor | concluída |
| 10. Três simulações novas na home | concluída |
| Publicação | na `main` em 22/12/2026, com as fases 1 a 7; em 25/12/2026, com a fase 8; em 26/12/2026, com as correções finais |

### Antes e depois

Lighthouse, perfil de celular, servidor local. Notas na ordem Performance / Acessibilidade / Boas práticas / SEO.

| Página | Antes (21/12) | LCP | Depois (22/12) | LCP |
|---|---|---|---|---|
| Home | 96 / 100 / 100 / 100 | 2,7 s | 100 / 100 / 100 / 100 | 1,1 s |
| Projetos | 100 / 95 / 100 / 100 | 1,4 s | 100 / 100 / 100 / 100 | 1,1 s |
| Case (psicossocial) | 100 / 99 / 100 / 100 | 1,4 s | 100 / 100 / 100 / 100 | 0,9 s |
| Currículo | não existia | – | 100 / 100 / 100 / 100 | 0,8 s |

O tempo varia alguns décimos de uma medição para outra. São números de laboratório, não de visitantes.

Nova medição depois da Fase 7, no mesmo dia: Performance 97 a 100 e as outras três notas em 100, com LCP entre 1,4 e 1,7 s. A versão anterior, medida nas mesmas condições, deu 99 e 1,7 s na home: a diferença para a tabela é da máquina, não do conteúdo novo.

| Verificação | Antes | Depois |
|---|---|---|
| Regras do axe violadas | 4 | 0, em todas as páginas e nos dois temas |
| Páginas com rolagem horizontal em 320 px | 10 | 0 |
| Requisições a terceiros | fontes do Google | nenhuma |
| Testes automáticos | nenhum | verificador estático e 81 testes de navegador |

## Fase 1: fundação confiável (21/12/2026)

- **Feito:** verificador estático, testes de navegador com axe e workflow do GitHub Actions; fontes locais; CSP; título da home sem esperar o JavaScript; conteúdo visível se o `main.js` falhar; letreiro ligado à rolagem; correções de contraste, ordem de títulos, nomes acessíveis e rolagem horizontal.
- **Arquivos:** `partials/`, `main.css`, `main.js`, `404.html`, `assets/fontes/`, `testes/`, `.github/workflows/verificar.yml`, `package.json`.

## Fase 2: currículo de verdade (21/12/2026)

- **Feito:** `curriculo.html` com botões de baixar e imprimir; PDF de uma página gerado dela, com texto selecionável e links ativos, no mesmo endereço do antigo; menu e chamadas da home apontam para a página.
- **Arquivos:** `curriculo.html`, `scripts/gerar-pdf.ps1`, `assets/docs/curriculumDaniel.pdf`, `main.css`, `index.html`, `partials/`.

## Fase 3: narrativa e prova (21/12/2026)

- **Feito:** índice "Uma plataforma, 19 módulos" com quem usa cada um e prévia da tela; stack com contagem e link para os cases que a citam; filtros completos no computador e com indicação de rolagem no celular; revisão das tarjas nas capturas.
- **Arquivos:** `index.html`, `projects.html`, `main.css`, `main.js`, `assets/projetos/`, `scripts/tarjas.json`.

## Fase 4: alcance (21/12/2026)

- **Feito:** `ProfilePage` na home e trilha estruturada nas demais páginas; dimensões e texto alternativo das imagens de compartilhamento; todos os cartões refeitos com as capas atuais e um novo para o currículo; aviso "(dados ocultados)" nos textos alternativos; sitemap e `robots.txt`.
- **Arquivos:** `<head>` das páginas, `assets/img/og/`, `scripts/gerar-og.ps1`, `sitemap.xml`, `robots.txt`.

## Fase 5: projeto pronto para agentes (21/12/2026)

- **Feito:** quatro skills, três revisores somente leitura, hook que roda o verificador ao fim do turno, `CLAUDE.md` e `README.md` atualizados.
- **Conferido:** uma sessão nova lista as skills e os agentes. Em uma cópia do projeto com um defeito plantado, o hook barrou o fim do turno e devolveu o erro ao Claude.
- **Arquivos:** `.claude/`, `CLAUDE.md`, `README.md`, `docs/`.

## Fase 6: revisão independente (22/12/2026)

Cinco revisões separadas: privacidade, visual (duas), conteúdo e código. Os roteiros são os dos agentes do projeto.

O que elas acharam e foi corrigido:

- **Letreiro parado no meio.** Defeito criado na Fase 1: `overflow: hidden` fazia da faixa o próprio contêiner de rolagem. Passou a `clip`, com teste.
- **"Voltar ao topo" desfazia o filtro de projetos.** Defeito antigo, agora com teste.
- **Prévia do índice** não funcionava em janela aberta estreita e depois alargada. Com teste.
- **Sem JavaScript**, botões sem função continuavam visíveis. Com teste.
- **Impressão:** cores do tema escuro, figuras partidas, textos sobrepostos e aviso preto em toda página da home. Conferido em PDF na home e em um case.
- **Verificador:** quebrava se faltasse a capa ou o PDF, e não notava link da stack fora do formato.
- **Contraste** da categoria na linha ativa do índice. Este foi o axe que pegou.
- **Textos** que não batiam com o próprio case, contagens da stack e ajustes de espaçamento, tabela e áreas de toque.

Os quatro testes novos foram rodados também contra uma cópia com os defeitos antigos, e falharam como deviam.

## Fase 7: conteúdo do LinkedIn e projetos novos (22/12/2026)

- **Feito:** nove cases novos, 28 no total, com filtro "Plataforma e integrações"; home, currículo e PDF reescritos a partir do perfil novo do LinkedIn, com SQL Server como banco principal, integração com ERP, IA e as experiências anteriores; endereço novo do LinkedIn em todas as páginas e no cartão de contato; diagrama `.fluxo` na solução dos cases novos.
- **Corrigido pela revisão:** a imagem aberta no celular não ampliava com dois dedos (defeito antigo, agora com teste); telas de telefone e janelas pequenas esticavam na galeria; textos que iam além do que o autor escreveu; datas do trabalho que pareciam datas do produto.
- **Conferido:** privacidade das imagens novas, visual, e fatos contra o texto do autor, cada um por um revisor separado; verificador, testes de navegador e Lighthouse.
- **Arquivos:** os nove `<slug>.html`, `index.html`, `projects.html`, `curriculo.html`, `main.css`, `assets/projetos/`, `assets/img/og/`, `scripts/`, `testes/`.

## Fase 8: visual novo, "Ficha" (24 e 25/12/2026)

- **Feito:** aparência refeita em todas as páginas a partir de uma ideia só, descrita em [ARQUITETURA.md](ARQUITETURA.md). Na home, o nome de quem visita percorre cinco telas do sistema; o retrato é iluminado por uma faixa que segue o ponteiro ou o dedo; uma fachada mostra os 28 projetos e quem usa cada um. Cases, lista de projetos, currículo, PDF, 404, cartões e ícones seguem a mesma linguagem. O tema claro virou o padrão.
- **Mantido:** URLs, downloads, dados estruturados, funcionamento direto do disco e sem JavaScript. Os fatos dos cases são os mesmos; "Desafios técnicos" e "Resultados" foram reescritos em frases mais curtas e conferidos contra a versão anterior.
- **Entrou na verificação:** testes da home (`ficha.spec.mjs`), contraste de texto sobre a foto medido por pixel, recortes e cartões conferidos contra a tela de origem, fontes sem uso, peso do JavaScript.
- **Revisão:** 25 rodadas sobre capturas e o site aberto no navegador, com papéis diferentes a cada vez (recrutamento, liderança técnica, direção de arte, acessibilidade, celular simples, papel, leitura difícil, dados pessoais). Um cético tentava derrubar cada achado importante antes da correção.
- **Medida:** Lighthouse no celular em 25/12/2026: 97 na home e de 99 a 100 na lista, em dois cases e no currículo; acessibilidade, boas práticas e SEO com 100. A suíte passou de 270 testes.
- **Arquivos:** todas as páginas, `partials/`, `main.css`, `home.css`, `simulacoes.css`, `main.js`, `ficha.js`, `retrato.js`, `scripts/`, `testes/`, `assets/capas/`, `assets/cenas/`, `assets/img/`.

## Fase 9: a home apresenta o autor (26/12/2026)

- **Feito:** home reordenada para falar do profissional antes do produto em que ele trabalha: frase com a tese na abertura, Sobre na segunda tela, seção nova de competências com a prova de cada uma, Experiência por decisão e responsabilidade. Das cinco cenas ficaram três, depois da Experiência, cada uma com o problema de engenharia em cima. Saíram a tabela dos módulos, a fachada e a ficha do contato. Função igual em toda parte: "Desenvolvedor full-stack". Currículo, PDF, cartão de contato, lista, fim dos cases e imagens de compartilhamento no mesmo tom. O porquê está em [ARQUITETURA.md](ARQUITETURA.md), em "A home apresenta o autor".
- **Mantido:** visual, URLs, conteúdo técnico dos cases e todos os fatos. Nada novo foi afirmado: o texto só usa o que o site e o currículo já diziam.
- **Medida:** em 1440 × 900, o Sobre foi de 10,8 telas para 1 tela do topo, e as simulações começam depois da quinta.
- **Entrou na verificação:** "RH" recusado no título, nas descrições, na abertura e nos títulos da home; a primeira tela com nome, função, frase e botões em 15 tamanhos de janela; a ordem das seções.
- **Arquivos:** `index.html`, `curriculo.html`, `projects.html`, os 28 cases (frase final), `partials/header.html`, `home.css`, `ficha.js`, `scripts/`, `testes/`, `assets/docs/`, `assets/img/og/`.

## Fase 10: três simulações novas na home (27/12/2026)

- **Feito:** a pedido do autor, "Três problemas que resolvi" passou a mostrar Recrutamento e seleção, Modelos de documentos e Estoque e EPI, cada um com um gesto próprio: conferir o que a IA leu em um currículo, escolher o que escrever em um modelo e disputar de novo a última unidade. A integração com o ERP e o canal de denúncias saíram da home e continuam com a simulação no próprio case. O porquê está em [ARQUITETURA.md](ARQUITETURA.md), em "As cenas da home".
- **Mantido:** visual, URLs e fatos. Os textos novos só usam o que os cases já afirmam.
- **Entrou na verificação:** os controles das três cenas no computador e no celular, com ponteiro, toque e teclado; a distância entre textos e controles em 20 tamanhos de janela; a volta ao começo; o tablet girado no meio de uma simulação. Saíram os testes do ERP e da denúncia na home; os dos cases ficaram.
- **Corrigido no caminho:** textos que encostavam nas raias do estoque em janelas baixas, e o nome comprido que encostava no saldo em 320 e em 1024 px de largura. Os dois defeitos já estavam no ar.
- **Arquivos:** `index.html`, `integracao-erp.html`, `canal-denuncias.html`, `home.css`, `simulacoes.css`, `ficha.js`, `testes/`, documentação.

## Fase 11: tempo, escala e papel (27/12/2026)

- **Feito:** a pedido do autor, com textos escritos por ele: a abertura, o Sobre e a Trajetória dizem tempo de casa, tamanho do sistema e da equipe; o currículo diz o que ele fez em cada item; a lista tem dois grupos, "Em destaque" e "Outros módulos", em nova ordem; o "Meu papel" de 16 cases ficou específico; Resultados que afirmavam melhoria sem medida passaram a descrever o que mudou. Saíram da home a competência Automação, a linha Setores e as contagens da stack.
- **Endereço:** `psicosocial.html` virou `psicossocial.html`; o antigo redireciona.
- **Fatos confirmados pelo autor em 27/12/2026:** equipe de 5 pessoas com ele, mais de 100 empresas, mais de 30 mil usuários ativos e mais de 10 mil documentos emitidos só pelo motor.
- **Entrou na verificação:** os dois grupos da lista, o redirecionamento e os links da stack sem número.

## Pendências

**Dependem do autor**

- Enviar a foto original em alta, com folga acima da cabeça, e capturas em 2x com dados fictícios para as telas menos nítidas.

- Responder às dúvidas de conteúdo levantadas nas revisões.

**Não verificado**

- Leitor de tela real e uso por pessoas. Firefox e Safari ficam fora dos testes automáticos.

**Ideias para depois**

- Versão em inglês, com texto aprovado pelo autor.
- Resultados medidos nos cases, se houver números que possam ser divulgados.
