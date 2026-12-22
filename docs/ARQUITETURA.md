# Arquitetura e decisões

Como o site é montado e por que cada escolha foi feita. O passo a passo das tarefas está nas skills em `.claude/skills/`; as regras curtas para agentes, em `CLAUDE.md`.

## Visão geral

```
partials/ ──sync-layout.ps1──► *.html ──push na main──► GitHub Pages
curriculo.html ──gerar-pdf.ps1──► assets/docs/curriculumDaniel.pdf
capa de cada case ──gerar-og.ps1──► assets/img/og/<slug>.jpg
capturas (fora do git) ──tarjar──► otimizar──► assets/projetos/<slug>/NN.webp

testes/verificar.mjs lê tudo isso e acusa o que saiu de sincronia
```

O visitante recebe só HTML, CSS, um arquivo JavaScript, fontes e imagens do próprio domínio.

## Decisões

### Continuar sem build
O conteúdo muda pouco e cabe em 32 páginas. Um gerador resolveria a repetição do layout, que `sync-layout.ps1` já resolve, e custaria a prévia direto do disco. **Rever se** o site ganhar conteúdo em outro idioma ou passar de umas 40 páginas.

### Consistência por verificação, não por geração
Contagens, pager, trilhas, metadados e índice da home continuam escritos à mão no HTML, onde são fáceis de ler e editar. `testes/verificar.mjs` compara tudo e diz arquivo e motivo. É um script só, sem dependências, em menos de um segundo.

### Arquivos gerados levam a marca da origem
O PDF e os cartões dos cases terminam com `%origem:<sha256>` do conteúdo de onde saíram. Leitores de PDF e de JPEG ignoram o que vem depois do fim do arquivo. Isso torna detectável o erro mais provável: mudar a página e esquecer o PDF, ou ocultar um dado na capa e deixar o cartão antigo no ar.

### Currículo: uma página é a fonte
`curriculo.html` serve à tela, à impressão e ao PDF, com o mesmo texto. Coluna única e títulos comuns, para sistemas de triagem lerem na ordem certa. O PDF manteve o nome antigo porque o link já circula.

### Fontes no próprio domínio
Antes vinham do Google Fonts: duas conexões extras antes do primeiro texto e o IP do visitante enviado a terceiros. São arquivos variáveis em WOFF2, com licença OFL ao lado, e as duas da primeira tela têm `preload`.

### Política de segurança de conteúdo em `<meta>`
O GitHub Pages não permite configurar cabeçalhos. A política libera só o próprio domínio e o hash do único script embutido (o que aplica o tema antes da primeira pintura). `style-src` mantém `'unsafe-inline'` porque os nomes de transição ficam em atributos `style`. `connect-src 'self'` existe para que ferramentas de auditoria leiam o `robots.txt`. `frame-ancestors` não funciona em `<meta>`, então ficou de fora.

### O conteúdo não depende do JavaScript
O CSS só esconde o que será animado quando o `<html>` tem a classe `js`. Se `main.js` não terminar de rodar até o `load`, o script embutido retira a classe e tudo aparece. O título da home é animado só por CSS, para não atrasar a maior pintura da tela.

### Movimento como melhoria
Letreiro e linha de leitura acompanham a rolagem com `animation-timeline`, dentro de `@supports` e de `prefers-reduced-motion: no-preference`. Quem não tem suporte, ou prefere menos movimento, vê a página parada e completa. O letreiro só anda quando a pessoa rola, o que dispensa um botão de pausa.

Cuidado com `view()`: ele acompanha o contêiner de rolagem mais próximo, e `overflow: hidden` cria um. A faixa do letreiro usa `overflow: clip` por isso.

### Impressão
Papel usa sempre as cores claras, qualquer que seja o tema. Grades aninhadas viram blocos, porque o Chromium sobrepõe o conteúdo delas na quebra de página. O verificador não percebe mudança de estilo no PDF do currículo: quem mexer em `@media print` gera o arquivo de novo.

### Prova ao lado da afirmação
- **Stack:** cada tecnologia citada em algum case vira link para a lista filtrada, com a contagem. As que nenhum case cita levam o nome do empregador onde foram usadas. O verificador lê a ficha e a seção Tecnologias de cada case, então o número não pode ser inflado.
- **Índice da plataforma:** a tabela da home mostra os módulos e quem usa cada um, conforme o campo "Perfis" de cada case.

- **Perfis fora das três colunas:** o índice da home tem Colaborador, Gestão, RH e "Outros perfis". Um case com "Todos os perfis" marca as três primeiras e mostra "Demais áreas" na última. O verificador confere as duas pontas.

### Fluxo do case em HTML, não em imagem
Os cases novos explicam o caminho do processo com `.fluxo`: uma lista ordenada, com setas feitas em CSS e sem texto para o leitor de tela. Fica em linha a partir de 1100 px e empilhada abaixo disso. Acompanha o tema, é lida, traduzida e impressa como texto, o que uma imagem não faria.

### Capturas de formatos diferentes
A moldura `.browser` corta toda imagem na mesma proporção larga (1900 × 908), que alinha a galeria. `.browser--inteira` mostra a captura toda e `.browser--celular` mostra o topo de telas de telefone em 3:4, sem esticar até a coluna, e `.browser--estreita` faz o mesmo com janelas pequenas. A capa de `modernizacao-php` junta duas capturas reais de celular em uma imagem larga, para caber no card e no cartão de compartilhamento.

### Hero tipográfico
Uma ilustração técnica já foi testada e retirada pelo autor. A evolução ficou na escala do título.

## Testes

| Camada | O que cobre | Tempo |
|---|---|---|
| `testes/verificar.mjs` | consistência entre arquivos, metadados, imagens, dados estruturados, CSP, codificação | menos de 1 s |
| `testes/paginas.spec.mjs` | toda página nos dois temas: axe (WCAG 2.2 AA e boas práticas), console, rede externa; largura de 320 a 1440 px | cerca de 40 s |
| `testes/comportamento.spec.mjs` | tema, menu, filtros, busca, índice, fluxo do case, letreiro, lightbox, copiar, falha do JavaScript, sem JavaScript, `file://`, movimento reduzido | cerca de 20 s |
| `testes/capturas.mjs` | imagens para revisão visual (não reprova sozinho) | cerca de 20 s para 4 páginas |

Usam o navegador já instalado: Edge no Windows, Chrome no GitHub Actions. O workflow só verifica; a publicação continua sendo o push na `main`.

## Limites conhecidos

- Firefox e Safari não fazem parte dos testes automáticos.
- O axe encontra só parte dos problemas de acessibilidade; não houve teste com leitor de tela real nem com pessoas.
- O histórico do git ainda guarda capturas antigas. A limpeza está descrita no `README.md` e depende de decisão do autor.
