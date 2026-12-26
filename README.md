# devdanieltorres.github.io

Portfólio e currículo de Daniel Torres, desenvolvedor full-stack, publicado no GitHub Pages.

HTML estático, sem build: edite os arquivos e faça push na `main`. Para ver, basta abrir `index.html` no navegador.

A ideia do visual, chamada "Ficha": o visitante escreve o nome e ele percorre as telas do sistema de RH, no lugar das tarjas que cobrem os dados reais. O porquê de cada escolha está em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

Feito com apoio do Claude Code. Reviso e valido cada entrega antes da publicação.

## Estrutura

```
index.html                 home
projects.html              lista de projetos com filtros e busca
curriculo.html             currículo; também é a origem do PDF
<slug>.html                um case por projeto (ex.: psicosocial.html)
404.html                   página de erro (caminhos absolutos, mantida à mão)
favicon.ico                ícone para navegador que não lê o SVG; sai de scripts\gerar-og.ps1
assets/css/main.css        tokens, componentes, temas claro/escuro, impressão
assets/css/home.css        só da home: abertura, competências, cenas, virada
assets/css/simulacoes.css  home e seis cases: tarja com o nome, assinatura, estoque, ERP
assets/js/main.js          tema, menu, telas ampliadas, filtros, busca, seção atual
assets/js/ficha.js         home e seis cases: nome do visitante, cenas, simulações
assets/js/retrato*.js      luz do retrato em WebGL e suas texturas (só na home, depois da carga)
assets/fontes/             fonte local e sua licença
assets/projetos/<slug>/    capturas em WebP: NN.webp (1900px) e NN-960.webp
assets/capas/, cenas/      recortes gerados das capturas: cards e parede da abertura
assets/img/og/             imagens de compartilhamento (1200x630)
assets/img/retrato/        retrato recortado: escuro, com luz e natural
partials/                  head, header e footer comuns a todas as páginas
scripts/                   geradores e utilitários (usam o Microsoft Edge do Windows)
testes/                    verificador, testes de navegador, prévia e capturas
docs/                      roadmap, decisões, tecnologias e andamento
documentos/                material bruto; ignorado pelo git, nunca publicar
.claude/                   skills, revisores e verificação automática do Claude Code
```

## Tarefas comuns

Rode a partir da raiz do repositório. Os scripts `.ps1` são chamados com `powershell -ExecutionPolicy Bypass -File`.

| Tarefa | Comando |
|---|---|
| Conferir se está tudo consistente | `node testes/verificar.mjs` |
| Ver o site em `http://127.0.0.1:4173` | `node testes/servidor.mjs` |
| Rodar os testes de navegador | `npm ci` (uma vez) e `npx playwright test` |
| Fotografar páginas para revisar | `node testes/capturas.mjs index.html` (com `--movimento=16`, as cenas em 16 paradas da rolagem) |
| Mudar header, footer ou `<head>` | edite `partials/*.html` e rode `scripts\sync-layout.ps1` |
| Gerar o PDF depois de editar o currículo | `scripts\gerar-pdf.ps1` |
| Tarjar dados pessoais em capturas novas | registre as áreas em `scripts\tarjas.json` e rode `scripts\tarjar-imagens.ps1` |
| Converter capturas para WebP | `scripts\otimizar-imagens.ps1 -Pasta "C:\capturas\novo" -Slug novo-case` |
| Refazer capas e cenas depois de trocar ou tarjar uma captura | `node scripts/gerar-recortes.mjs` (posições em `scripts\recortes.json`) |
| Trocar o retrato da home, ou mudar a sua luz | `node scripts/gerar-retrato.mjs` (o começo do arquivo explica o que ajustar) |
| Gerar imagens de compartilhamento | `scripts\gerar-og.ps1` (ou `-Somente banco-horas,home`) |

O verificador diz o arquivo e o motivo de cada problema. Os mesmos testes rodam no GitHub a cada push.

## Adicionar um projeto

O roteiro completo está em [.claude/skills/novo-case/SKILL.md](.claude/skills/novo-case/SKILL.md). No Claude Code, peça com `/novo-case`. Em resumo:

1. **Proteja os dados.** Antes de tudo, tarje nas capturas nomes, matrículas, CPF, telefones, assinaturas, valores e razão social ([roteiro](.claude/skills/tarjar-capturas/SKILL.md)).
2. **Crie o case** a partir de um parecido e troque textos, imagens e metadados.
3. **Recorte a capa**: posição em `scripts\recortes.json` e `node scripts/gerar-recortes.mjs`.
4. **Liste o projeto** em `projects.html`, atualize as contagens da home e ligue os links "Anterior" e "Próximo".
5. **Gere** o cartão de compartilhamento e acrescente a URL em `sitemap.xml`.
6. **Rode o verificador** até ele não acusar mais nada.

## Privacidade

As telas vêm de um sistema de RH em produção. Nomes, documentos, valores e marcas de clientes são cobertos com cor sólida, nunca com desfoque, antes de a imagem entrar no repositório. O roteiro está em [.claude/skills/tarjar-capturas/SKILL.md](.claude/skills/tarjar-capturas/SKILL.md).
