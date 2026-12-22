# devdanieltorres.github.io

Portfólio e currículo de Daniel Torres, desenvolvedor full-stack, publicado no GitHub Pages.

HTML estático, sem build: edite os arquivos e faça push na `main`.

## Estrutura

```
index.html              home
projects.html           lista de projetos com filtros e busca
curriculo.html          currículo; também é a origem do PDF
<slug>.html             um case por projeto (ex.: psicosocial.html)
404.html                página de erro (caminhos absolutos, mantida à mão)
assets/css/main.css     design system (tokens, componentes, temas claro/escuro, impressão)
assets/js/main.js       tema, menu, lightbox, filtros, scroll-spy, animações
assets/fontes/          fontes locais e suas licenças
assets/projetos/<slug>/ capturas em WebP: NN.webp (1900px) e NN-960.webp
assets/img/og/          imagens de compartilhamento (1200x630)
partials/               head, header e footer comuns a todas as páginas
scripts/                utilitários em PowerShell (usam o Microsoft Edge do Windows)
testes/                 verificador, testes de navegador, prévia e capturas
docs/                   roadmap, decisões, tecnologias e histórico
documentos/             material bruto do autor; ignorado pelo git, nunca publicar
.claude/                skills, revisores e verificação automática do Claude Code
```

## Tarefas comuns

Rode a partir da raiz do repositório. Os scripts `.ps1` são chamados com `powershell -ExecutionPolicy Bypass -File`.

| Tarefa | Comando |
|---|---|
| Conferir se está tudo consistente | `node testes/verificar.mjs` |
| Ver o site em `http://127.0.0.1:4173` | `node testes/servidor.mjs` |
| Rodar os testes de navegador | `npm ci` (uma vez) e `npx playwright test` |
| Fotografar páginas para revisar | `node testes/capturas.mjs index.html` |
| Mudar header, footer ou `<head>` | edite `partials/*.html` e rode `scripts\sync-layout.ps1` |
| Gerar o PDF depois de editar o currículo | `scripts\gerar-pdf.ps1` |
| Tarjar dados pessoais em capturas novas | registre as áreas em `scripts\tarjas.json` e rode `scripts\tarjar-imagens.ps1` |
| Converter capturas para WebP | `scripts\otimizar-imagens.ps1 -Pasta "C:\capturas\novo" -Slug novo-case` |
| Gerar imagens de compartilhamento | `scripts\gerar-og.ps1` (ou `-Somente banco-horas,home`) |

O verificador diz o arquivo e o motivo de cada problema. Os mesmos testes rodam no GitHub a cada push.

## Adicionar um projeto

O roteiro completo está em [.claude/skills/novo-case/SKILL.md](.claude/skills/novo-case/SKILL.md). No Claude Code, peça com `/novo-case`. Em resumo:

1. **Proteja os dados.** Antes de tudo, tarje nas capturas nomes, matrículas, CPF, telefones, assinaturas, valores e razão social ([roteiro](.claude/skills/tarjar-capturas/SKILL.md)).
2. **Crie o case** a partir de um parecido e troque textos, imagens e metadados.
3. **Liste o projeto** em `projects.html` e no índice da home, e ligue os links "Anterior" e "Próximo".
4. **Gere** o cartão de compartilhamento e acrescente a URL em `sitemap.xml`.
5. **Rode o verificador** até ele não acusar mais nada.

## Privacidade: histórico do git

As capturas antigas, sem tarja, e os rascunhos `doc.txt` foram retirados do site. Os originais estão em `..\portfolio-originais\`, fora do repositório. Mesmo assim, eles **continuam no histórico público do GitHub**.

Para apagá-los de vez é preciso reescrever o histórico. A operação é irreversível e reescreve todos os commits:

```bash
pip install git-filter-repo
git clone --mirror https://github.com/devdanieltorres/devdanieltorres.github.io.git
cd devdanieltorres.github.io.git
git filter-repo --path-glob 'assets/projetos/*.png' --path-glob 'assets/projetos/*/doc.txt' --invert-paths
git push --force
```

Depois do push forçado, peça ao suporte do GitHub a limpeza do cache de objetos antigos, se necessário.
