---
name: novo-case
description: Adiciona um projeto (case) ao portfólio, das capturas à publicação. Use quando pedirem um case, projeto ou módulo novo no site, ou para remover, renomear ou reordenar um existente.
argument-hint: "[slug] [pasta das capturas]"
---

# Novo case

O verificador (`node testes/verificar.mjs`) acusa quase todo esquecimento abaixo com arquivo e motivo. Rode-o entre os passos.

1. **Reúna os fatos.** Peça ao usuário o que não estiver nas capturas nem no que ele escreveu: contexto, perfis que usam o módulo, papel dele, tecnologias, desafios e resultados. Não deduza tecnologia nem invente número ou resultado.
2. **Tarje e converta as capturas** com a skill `tarjar-capturas`. Nenhuma imagem entra no repositório antes disso.
3. **Crie a página.** Duplique um case parecido (`batidas-ponto.html` é o mais simples) como `<slug>.html` e troque:
   - `<title>`, `description` (50 a 170 caracteres), canonical e todos os `og:*`, inclusive `og:image:alt`. O `og:description` é a frase do card;
   - o `BreadcrumbList` em JSON-LD e a trilha visível, que precisam ser iguais (fora o complemento que só o celular mostra, " de um SaaS de RH");
   - a linha acima do título (`eyebrow`): o nome do filtro do card, ` · ` e o assunto. Ela sai também no cartão de compartilhamento;
   - `<h1>` em uma linha só, ficha (`Perfis` separados por ` · `; o Contexto diz "SaaS de RH" e em que a plataforma roda, se a stack do case não disser), textos, imagens e `view-transition-name: capa-<slug>`, que fica por último no `style` da capa;
   - as seções na ordem `contexto`, `solucao`, `desafios`, `telas`, `resultados`, `tecnologias`, e o índice lateral igual. A de `telas` leva `class="case-section palco"`; sem galeria, quem leva é `desafios`;
   - os atalhos do topo (`case-hero__atalhos`): um para `#desafios` e, se houver galeria, outro para `#telas`, com o título dessa seção ("Telas"). Se nos desafios houver uma simulação, o primeiro diz o que dá para ver ou experimentar, em poucas palavras, para os dois caberem em uma linha no celular;
   - a primeira frase da Solução e a dos Resultados curtas, em `<p><span>…</span></p>`, porque aparecem em tamanho de título e a luz as percorre linha por linha. Nelas, artigo e preposição levam `&nbsp;` depois, para não terminar linha (o verificador imprime o texto certo);
   - sem a faixa de destaques depois da capa (`.highlights`): ela é dos cinco cases do percurso da home, e os outros dizem esses fatos no texto;
   - cada desafio com o problema e a decisão, em duas ou três frases. Cuidado de interface, como aviso de espera ou texto longo que quebra a linha, vai para a Solução;
   - na Solução, o caminho do processo em `<ol class="fluxo">`, quatro a seis passos curtos (veja `recrutamento-selecao.html`);
   - moldura conforme a captura: `.browser` é a normal, com `--x`, `--y`, `--w` e `--r` no `style` para dizer, em frações da imagem, o pedaço que aparece no celular e a proporção do quadro (escolha o que dá para ler e que mostra o que a legenda diz). As figuras que não ocupam a largura toda levam também `--X`, `--Y`, `--W` e `--R`, o pedaço do computador. Se o texto da tela ficar miúdo no tablet em pé (confira a 820 px, principalmente a capa), `--mx`, `--my`, `--mw` e `--mr` escolhem um pedaço mais fechado para lá; `.browser--celular` é para captura de telefone, que ele põe dentro de um aparelho, e `.browser--estreita` não deixa uma janela pequena esticar. Abra a galeria com a tela que sustenta o case; a página inicial do sistema, se entrar, fica no fim, recortada no atalho. A primeira figura pode levar `class="sangra"`, se o `--W` dela for 0.73 ou mais. Com sete figuras ou mais, a galeria leva `class="gallery gallery--pares"`, que põe duas por linha no computador;
   - em cada figura, `data-caption` (a legenda da tela ampliada; se a da página for comprida para o celular, o que sobra no fim dela vai em `<span class="so-largo">`), `width` e `height` do arquivo e `sizes`, que é a largura da moldura dividida pela parte da tela que o recorte mostra. Em vw, no computador, no tablet e no celular: capa `78/W`, `100/W`, `96/w`; figura com `sangra` `98/W`, a primeira ou `is-wide` `72/W`, as demais `48/W`, todas com `94/W` e `92/w`. Com `--mw`, é ele que divide o valor do tablet. Menor que isso, a tela sai borrada (o verificador imprime o certo);
   - textos alternativos: descreva a tela e termine com "(dados ocultados)" se houve tarja. O aviso da seção de telas é o dos outros cases: "O que identifica pessoas e clientes foi ocultado (LGPD).";
   - as tecnologias da ficha (`<span class="chip">`) separadas por vírgula no próprio HTML, aqui e no card, para o texto copiado não sair grudado;
   - toda lista leva `role="list"`.
4. **Recorte a capa.** Em `scripts/recortes.json`, acrescente `"<slug>": [tela, x, y, largura]` em `capas`. O recorte é 16:10, em pixels da captura grande: escolha um trecho que se entenda em tamanho de cartão, sem menu lateral. Do oitavo card em diante a capa tem uns 400 px na lista: ali o recorte pede de 700 a 950 px de largura, ou o texto some. A tela é a mesma da capa do topo. Depois rode `node scripts/gerar-recortes.mjs`: ele grava `assets/capas/<slug>.webp` e a versão de celular (`<slug>-celular.webp`, tirada do `--x --y --w` da capa do case).
5. **Liste em `projects.html`:** card com `data-category` (um dos filtros existentes), `data-tec` com as tecnologias que o case cita na ficha ou na seção Tecnologias (menos PHP, CodeIgniter e SQL Server, que valem para todos e ficam em `data-base`, na grade; quem cita SQL Server leva `SQL`), `data-tags` com as palavras que a pessoa usaria na busca e que o site não escreve, a capa recortada e o mesmo nome do `<h1>`. Tecnologia ou perfil que o verificador ainda não conhece entra em `CITA` ou `COLUNA`, em `testes/verificar.mjs`. Os primeiros cards aparecem maiores, e os outros vão três por linha. Para a última fileira fechar, 28 projetos pedem 7 grandes; 29, 5; 30, 3 ou 9; 31, 7 (sempre ímpar). Se mudar, ajuste em `main.css` os `.project-card:nth-child(n + 8)`; o verificador acusa a sobra.
6. **Ligue o pager:** "Anterior" e "Próximo" do case novo e dos dois vizinhos seguem a ordem dos cards, em anel. "Mais em <tema>" aponta para o filtro do card (`projects.html#cat=<categoria>`). O retrato e a frase que apresentam o autor (`cta__retrato` e `cta__lead`), logo acima, são os mesmos em todos os cases. O "Próximo" leva a capa do case seguinte em `<picture>`, com a versão de celular e o `view-transition-name` dela, e depois do link vem `<p class="pager__frase">` com a frase do card dele.
7. **Atualize a home:** linha na tabela dos módulos (`<tr data-previa>`, mesma ordem dos cards, colunas conforme `Perfis`; só as nove primeiras aparecem de início), números nos links da stack e as contagens de projetos. A fachada tem 7 × 4 janelas no computador e 4 × 7 no celular; com outro total, mude `FACHADA` em `scripts/gerar-recortes.mjs`, as grades de `.fachada__janelas` em `assets/css/home.css` e `width` e `height` do `<img>` e do `<source>` da fachada em `index.html`. Total que não fecha um retângulo deixa janela vazia no fim. O verificador lista cada número errado em `index.html`, `projects.html`, `curriculo.html` e `scripts/gerar-og.ps1`. Rode de novo `node scripts/gerar-recortes.mjs`: a fachada só inclui o case depois que ele está em `projects.html`.
8. **Feche:**
   ```
   powershell -ExecutionPolicy Bypass -File scripts\sync-layout.ps1
   powershell -ExecutionPolicy Bypass -File scripts\gerar-og.ps1 -Somente <slug>,home,projects
   powershell -ExecutionPolicy Bypass -File scripts\gerar-pdf.ps1
   ```
   Em case novo o PDF muda sempre, porque o currículo diz quantos são os projetos. Acrescente a URL em `sitemap.xml` e atualize o `lastmod` das páginas alteradas (o da home acompanha o `dateModified` do JSON-LD).
9. **Confira** com a skill `conferir-site` e peça ao agente `revisor-privacidade` que olhe as imagens novas, inclusive a capa recortada. Os textos copiados do case duplicado são o erro mais comum: o verificador acusa os que ficaram iguais em dois cases.

## Reordenar, renomear ou remover

- **Reordenar:** quem manda é a ordem dos cards em `projects.html`. Refaça o pager do case e dos vizinhos (passo 6), a linha dele na tabela da home (passo 7), e rode `node scripts/gerar-recortes.mjs` para a fachada. Os primeiros cards são a vitrine: a troca é decisão do autor.
- **Renomear:** o nome está no `<h1>`, no `<title>` e nos `og:*`, na trilha e no JSON-LD, no card, na tabela da home, no pager dos vizinhos e no cartão de compartilhamento. O slug é o endereço da página: só mude se o autor pedir, porque os links que já circulam param de abrir.
- **Remover:** desfaça os passos 3 a 8. Saem a página, `assets/projetos/<slug>/`, as duas capas, o cartão, o card, a chave em `recortes.json` e as entradas em `tarjas.json`, a linha da tabela, a URL do sitemap e os links em outros cases. Avise o autor de que o endereço antigo passa a cair na página 404.

Em todos os casos o verificador diz o que faltou.
