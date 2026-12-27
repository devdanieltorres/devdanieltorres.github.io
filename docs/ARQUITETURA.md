# Arquitetura e decisões

Como o site é montado e por que cada escolha foi feita. O passo a passo das tarefas está nas skills em `.claude/skills/`; as regras curtas para agentes, em `CLAUDE.md`.

## Visão geral

```
partials/ ──sync-layout.ps1──► *.html ──push na main──► GitHub Pages
curriculo.html ──gerar-pdf.ps1──► assets/docs/curriculumDaniel.pdf
capturas (fora do git) ──tarjar──► otimizar──► assets/projetos/<slug>/NN.webp
telas tarjadas ──gerar-recortes.mjs──► assets/capas, assets/cenas e as tarjas da abertura
capa recortada ──gerar-og.ps1──► assets/img/og/<slug>.jpg
foto original ──gerar-retrato.mjs──► assets/img/retrato e as texturas da luz

testes/verificar.mjs lê tudo isso e acusa o que saiu de sincronia
```

O visitante recebe só HTML, CSS, JavaScript, uma fonte e imagens do próprio domínio.

## O conceito: "Ficha"

As telas do portfólio são de um sistema de verdade, com os dados cobertos por retângulos arredondados. O visual nasce daí: a **tarja**, com o mesmo raio de 6 px, é o único elemento gráfico do site. Fechada, protege. Acesa, vira marca-texto, botão e item atual do menu.

Na home, quem quiser escreve o próprio nome, e ele ocupa as tarjas de três simulações: confere o que a IA leu em um currículo, entra em um modelo de documento e disputa a última camisa do estoque. Cada uma explica um problema de engenharia que o autor resolveu.

### A home apresenta o autor
Até 26/12/2026 a home era um passeio pelo produto: o Sobre ficava a mais de dez telas do topo, e quem recrutava em outro setor saía com a impressão de um perfil só de RH. A ordem agora é a da leitura de um recrutador: o que ele faz, quem é, o que sabe fazer com a prova ao lado, onde trabalhou e, só então, as simulações.

- **Uma tese só:** "Desenvolvo software do banco de dados à interface, e cuido do que acontece quando algo falha". Vale em qualquer setor, e os cases a comprovam. O fim da frase é a tarja acesa da abertura.
- **RH é contexto, e não identidade.** Aparece no Sobre, na Experiência e nos cases, que são desse setor. Não aparece no `<title>`, nas descrições, na abertura nem nos títulos da home, e o verificador recusa se voltar.
- **O nome da empresa** aparece como empregador, na Trajetória. Os textos começam pelo que ele fez, e não pelo que o produto tem.
- **Três simulações, e não cinco.** Cada uma é um problema de engenharia que existe em qualquer sistema. Em 27/12/2026 o autor escolheu os projetos: recrutamento, modelos de documentos e estoque. Das cenas antigas de vaga e de contrato, que mostravam funcionalidade, nada voltou: agora o recrutamento fala de segurança em IA, e os modelos, de injeção de código. A integração com o ERP e o canal de denúncias saíram da home e continuam com a simulação no próprio case. A tabela dos módulos e a fachada eram documentação do produto: a lista completa está em `projects.html`.
- **Competência com prova:** cada linha diz o que foi feito e leva ao case. A automação, que aconteceu na Dataprev e não tem case, fica só na Trajetória.

### Três superfícies e uma luz
- **Palco:** quase preto nos dois temas. Cabeçalho, rodapé, menu do celular, topo dos cases e a lista de projetos.
- **Papel:** branco. É o tema claro, padrão do site.
- **Papel noturno:** o tema escuro. Só o papel muda; o palco não.
- **Luz:** um amarelo só (`--luz`). Texto sobre ela é sempre preto, porque o contrário não teria contraste. No papel ela é fundo, nunca cor de texto. A luz perde força se estiver em toda parte: no máximo uma tarja acesa grande por tela. A exceção é a virada da home, quando ela toma a tela inteira, uma vez só, nos dois temas.

### Um gesto só
Todo movimento é a luz varrendo da esquerda para a direita: título, botão, capa, página nova. Em título de duas linhas ela corre uma e depois a outra, na ordem da leitura: o degradê pinta o `<span>` de dentro, e não o bloco. Nada surge de baixo para cima com opacidade. O conteúdo existe antes da animação; nenhum texto espera rolagem ou JavaScript para ficar visível.

O que cobre um dado abre por tempo, uma vez, quando chega à tela. Ligado à rolagem, ficava pela metade para quem parava ali ou vinha pelo menu.

## Decisões

### Continuar sem build
O conteúdo muda pouco e cabe em 32 páginas. Um gerador resolveria a repetição do layout, que `sync-layout.ps1` já resolve, e custaria a prévia direto do disco. **Rever se** o site ganhar conteúdo em outro idioma ou passar de umas 40 páginas.

### Consistência por verificação, não por geração
Contagens, pager, trilhas e metadados continuam escritos à mão no HTML, onde são fáceis de ler e editar. `testes/verificar.mjs` compara tudo e diz arquivo e motivo. É um script só, sem dependências, em menos de um segundo.

### Arquivos gerados levam a marca da origem
O PDF e os cartões terminam com `%origem:<sha256>` do que lhes deu origem. Leitores de PDF e de JPEG ignoram o que vem depois do fim do arquivo. Os recortes têm a mesma conta em `scripts/recortes.lock.json`. Isso torna detectável o erro mais provável: ocultar um dado na tela e deixar no ar o recorte ou o cartão antigo.

O cartão de um projeto mostra a capa do celular, já recortada no assunto, nítida e com o título pousado no canto dela. Quem recebe um link lê a frase que o projeto tem na lista. A `description` é outro texto, escrito para a página de resultados do buscador.

### Currículo: uma página é a fonte
`curriculo.html` serve à tela, à impressão e ao PDF, com o mesmo texto. Coluna única e títulos comuns, para sistemas de triagem lerem na ordem certa. Na impressão, o espaço entre palavras é um pouco maior: a fonte aproxima tanto certas letras que alguns leitores de PDF juntavam as palavras. O PDF manteve o nome antigo porque o link já circula. No celular, onde ninguém imprime, o segundo botão salva o contato.

### Uma fonte, no próprio domínio
Special Gothic variável, em um arquivo WOFF2 com largura e peso, licença OFL ao lado e `preload`. A reserva é a Arial, com métricas ajustadas em cada peso para ocupar o mesmo espaço, então o texto quase não se mexe quando a fonte chega. As larguras de texto ficam em `em` pelo mesmo motivo: `ch` mede o zero da fonte que está na tela, e com a reserva as colunas encolhiam 22%. A fonte não tem setas: elas vêm do sprite de ícones.

### Política de segurança de conteúdo em `<meta>`
O GitHub Pages não permite configurar cabeçalhos. A política libera só o próprio domínio e o hash do único script embutido (o que aplica o tema antes da primeira pintura e, na troca de página, marca a capa que viaja). `style-src` mantém `'unsafe-inline'` porque nomes de transição e posições ficam em atributos `style`. `form-action 'none'`: o campo do nome não envia nada, por definição. `connect-src 'self'` existe para que ferramentas de auditoria leiam o `robots.txt`. `frame-ancestors` não funciona em `<meta>`, então ficou de fora.

### O nome do visitante não sai do navegador
Ele entra na página só como texto (`textContent`), fica em `sessionStorage`, some quando a aba fecha e nunca vai para endereço, link ou requisição. Há teste para isso, inclusive com `<script>` digitado como nome. Assim que a pessoa digita, o campo desliga o preenchimento automático: sem isso, o navegador guardava o nome no histórico de formulários, e ele continuava no computador depois de fechar a aba. A assinatura também é calculada no próprio navegador, e a página diz que nada foi enviado.

### As cenas da home
- **HTML e CSS descrevem a cena pronta.** É o que se vê com movimento reduzido, sem JavaScript e na impressão, e é onde o celular termina.
- **Um gesto por projeto.** No recrutamento, conferir: a luz lê o currículo linha por linha, acha uma ordem escrita para a IA, e a pessoa descobre qual campo ela alterou. No modelo, escrever: uma variável, um dado que falta ou um comando, e o que cada um vira. No estoque, disputar: a unidade volta, e da segunda vez quem leva é a outra pessoa. A rolagem conta a história sozinha; o controle é para quem quiser mexer.
- **O primeiro toque passa o comando.** Daí em diante a rolagem não troca mais nada naquela cena. Quem rola de volta para antes do controle a encontra como no começo; quem gira o tablet, não. Pelo teclado, o foco em um controle leva a página até onde ele já vale.
- **Janela larga:** com 1024 × 600 ou mais e movimento liberado, cada cena fica presa enquanto a página rola. No estoque, `ficha.js` transforma a rolagem em variáveis de 0 a 1 (`--bate`, `--trava`) e o CSS desenha a partir delas. Nas outras duas, a rolagem só troca o passo (`data-passo`), e o CSS o acende no tempo: quem para no meio não encontra texto meio coberto. De 1200 a 1536 px de largura bastam 544 de altura: um notebook Full HD com o Windows a 150% deixa uns 570. Em monitor em pé (janela mais estreita que dois terços da altura) elas ficam empilhadas, como no tablet: presas, deixariam meia tela vazia. Quem decide é o `home.css`, e o script só pergunta se a cena está presa.
- **A tarja que viaja** é um elemento só, levado de uma parada (`data-parada`) à outra. Enquanto ela viaja, as tarjas das telas ficam escondidas, para o nome aparecer uma única vez. No computador, quem escreve o nome e aperta Enter desce junto com ela: a tarja sai do campo e pousa em "Quem confere". No celular a página desce sozinha até a primeira simulação, e cada cena tem a sua tarja. O nome é opcional; sem ele, as tarjas dizem "Você". A camisa que saiu do estoque fica com o nome. Entre o currículo e o estoque não há viagem: a tarja passaria por cima da nota e dos títulos. No modelo o nome nasce da luz, e a corrida já começa com o dela.
- **Que problema é:** em cima do título, cada cena diz o tema, como "Concorrência", que quem é de outro setor também reconhece. O nome do projeto está no link, igual ao do card e ao do case. Em janela baixa demais o tema fica só para o leitor de tela.
- **Rolagem nativa.** Nada é sequestrado: só se lê a posição. A exceção é a descida depois do Enter, que o navegador faria em menos de meio segundo, sem dar tempo de ver o nome viajar. Ela leva um segundo e para com a roda, com o dedo que rola, com outra tecla ou com um clique novo. O segundo Enter e o segundo de dois cliques não a param: vêm da mão que treme ou do hábito de clicar duas vezes.
- **Girar o tablet ou mudar a janela de tamanho** troca o desenho e a altura da página. `ficha.js` guarda em que parte a pessoa estava e devolve o mesmo lugar.
- **Celular:** as cenas ficam em sequência normal, com recortes verticais que dão para ler, e cada tarja se escreve ao entrar na tela. A simulação vem logo depois da primeira frase; a explicação técnica e o link fecham a cena. É a ordem do próprio HTML, a mesma do Tab e do leitor de tela, e no computador a grade junta as duas partes do texto. A leitura do currículo, as três linhas do modelo e a corrida acontecem no tempo, uma vez, quando a nota embaixo delas chega à tela: presas à rolagem, passavam antes de alguém olhar.
- **Quem ouve a página** não encontra as tarjas, que são desenho (`aria-hidden`). Uma frase escondida em cada cena conta o que acontece, com o nome.
- **Antes de o script chegar,** em rede lenta, já dá para escrever o nome e tocar na seta. O formulário leva `method="dialog"`, que fora de uma caixa de diálogo não envia nada: o envio comum cancelava os downloads que faltavam, e a página ficava sem script.
- **O caminho de volta ao campo.** No começo do caminho, um clique na tarja que viaja leva até ele. Enquanto ela viaja, o campo fica transparente, mas continua no caminho do Tab, e quem chega a ele volta para o começo do percurso.
- **A virada no celular** já traz a frase escrita no escuro, apagada, e a faixa de luz passa por cima dela. É uma cópia decorativa, feita em CSS com as mesmas quebras de linha; a frase de verdade é a que acende.
- **Nome comprido** encolhe até 70% para caber na tarja; se nem assim couber, fica só o primeiro nome.
- **Assinar com o dedo** (no case do cadastro de assinatura): quem anda para o lado já assina. Muita letra começa na vertical, e aí o navegador entende rolagem; se a página quase não andou, o quadro prende o dedo por alguns segundos, e a segunda tentativa vale em qualquer direção. Um toque simples faz o mesmo. Quem está só rolando passa por cima sem parar, e um tremor do dedo, com menos de 24 px para o lado, não vira assinatura.
- **Toque:** o toque na foto dos projetos abre a tela em tamanho de leitura. Botões e filtros só acendem sob o ponteiro (`:hover`) onde há ponteiro, porque no toque continuariam acesos depois que o dedo sai; ali quem responde é `:active`.
- **Clique duplo.** O segundo de dois cliques não vale no que apareceu embaixo dele: o filtro que correu para o lado, o cartão que tomou o lugar de "Limpar busca", o X do menu que acabou de abrir. A regra fica em um lugar só, no começo do `main.js`, e vale para o site inteiro.
- **A ordem do currículo passou pela proteção,** e a nota da cena diz isso. É o que interessa mostrar: o que ainda segura o erro quando ela passa. Tocar no campo certo não é erro; acende na folha a linha de onde ele veio e manda procurar em outro. Corrigido e gravado, o currículo não muda mais.
- **O comando do modelo é só texto da página.** Nada ali é interpretado, nem na simulação: as três respostas já estão escritas no HTML.
- **O estoque é uma camisa,** desenhada em SVG: cheia enquanto há uma unidade, vazia depois que alguém leva. Na home, em "Disputar de novo", quem leva corre em cima e entra no cartão, e quem perde para na trava, embaixo. No case, a trava segura quem perde só até a primeira retirada gravar; ela abre, e ele lê o saldo que sobrou.
- **O ERP, no case da integração,** é uma torre que apaga quando cai. A simulação começa com ele no ar e tem quatro passos: efetivar, conferir, derrubar, religar. A gravação falha no meio e é conferida no ERP, que é a parte difícil do problema. A falha aparece como uma tarja fechada: algo chegou, e não se sabe o quê. Conferir não grava nada, só acende. O pedido não anda sozinho quando o ERP volta, porque no sistema é uma pessoa quem efetiva.
- **A denúncia, no case do canal,** responde à escolha: quem marca "Sim" vê o próprio nome aparecer. A troca é do CSS (`:has()`).
- **Os controles ficam no pé da janela,** e o texto, no alto. Como um não empurra o outro, o título, as raias e os campos encolhem em janela baixa; no monitor largo isso começa antes, porque ali o `rem` é maior. Um teste mede, em 20 tamanhos de janela e com o aviso mais comprido, que nada encosta em nada.
- **O quadro da assinatura também pede o nome.** Quem chega ao case sem ter escrito nada encontra um campo ao lado do botão de assinar. Assinar não tira a folha do lugar: o resultado ocupa o espaço do convite.

### Tamanhos de tela
As larguras e alturas dos `@media` estão em `em`. Quem usa letra maior no navegador recebe antes o desenho mais estreito, em vez de texto apertado. Celular estreito com letra grande cai abaixo de `21em`, onde botões, cards e nomes compridos têm regra própria para nada passar da largura.

Quem abre o espaço entre letras e linhas (WCAG 1.4.12) recebe as cenas soltas, como no movimento reduzido: presas na altura da janela, elas cortariam o texto. `ficha.js` percebe pelo título de uma cena e marca `data-espacado` no `<html>`; no `home.css`, tudo o que prende uma cena vale só para `.js:not([data-espacado])`.

Alguns navegadores escurecem páginas claras por conta própria, no celular com tema escuro. Aqui isso apagava os títulos, cuja letra é um degradê. O `only` em `color-scheme` desliga essa conversão.

A barra de ação do celular depende também da altura: com zoom de 400% ou o telefone deitado, ela tomaria um quarto da janela, então some. Currículo e contato continuam no cabeçalho e no rodapé. Enquanto a barra aparece, o botão do currículo sai do cabeçalho: seriam dois iguais na mesma tela.

De 1360 px em diante, Trajetória e Stack começam os valores na mesma coluna, a terceira de doze, e a ficha do Sobre se alinha aos textos da Trajetória, na oitava.

Acima de 1500 px, letra, espaço e largura do conteúdo crescem juntos, até 3 px por `rem`. Sem isso a página encolhia no meio da tela, logo abaixo de uma abertura que vai de ponta a ponta. O tamanho de letra escolhido no navegador continua valendo, porque a conta parte de `100%`.

Até 1920 px o conteúdo vai de margem a margem, e na home, até 2560; daí em diante, fica centralizado, e o cabeçalho das páginas internas acompanha a margem dele. Nos cases, de 1600 px em diante, Contexto e Tecnologias entram na grade dos desafios, com o título à esquerda. A largura que sobra vai para a legenda ao lado da tela e para o vão entre elas: a captura não passa muito do tamanho do arquivo nem da altura da janela.

O tablet em pé não é um celular esticado. A partir de 800 px o cabeçalho traz o menu inteiro e fica à vista ao descer. De 700 px em diante os temas da lista de projetos quebram em linhas, com a busca no fim da última, e as capas têm um recorte só para essa largura, mais perto e mais alto. Na home, a folha do currículo e os campos dividem a janela, e o cartão do estoque ocupa a linha toda.

### O nome volta em seis cases
Os cases de estoque, da integração com o ERP e do canal de denúncias têm uma simulação junto dos desafios técnicos, onde ela explica a decisão. O de modelos de documentos mostra o que o editor recebe e o que sai no documento, com expressões tiradas das próprias telas. No de recrutamento, o nome aparece sobre a capa, na coluna Entrevista, e só para quem o escreveu. No de cadastro de assinatura, quem assina vê acenderem os oito bytes que abrem todo PNG, ao lado dos de um programa com nome de imagem, que o servidor recusa. Os seis usam `simulacoes.css` e o mesmo `ficha.js` da home, com o nome já escrito, se houver. Sem JavaScript, as simulações aparecem no estado final e, no papel, somem.

### Cenário em um tom só
A parede da abertura é feita de capturas, mas ali elas são cenário. Sai do gerador em tons de cinza, para a única cor ser a da luz. A cor das telas aparece onde elas são prova: capas e galerias.

### Troca de página
A página nova entra em oito faixas, da esquerda para a direita, cada uma com um fio de luz na frente. O fio não é um elemento: a página antiga se recolhe alguns pixels antes de a nova chegar, e entre as duas aparece o fundo do grupo, que é a cor da luz. Só uma capa viaja: a do projeto que liga as duas páginas. Todas têm `view-transition-name`, mas com várias em movimento ao mesmo tempo a troca virava uma pilha de fantasmas. Por isso `main.js` marca a escolhida com `data-viaja` ao sair, o script do `<head>` marca a correspondente ao chegar, e enquanto `data-troca` está no `<html>` o CSS apaga o nome das outras. A imagem fica cortada na moldura (`overflow: clip`): sem isso, ela passava da borda e cobria o texto do cartão na volta. A capa antiga fica embaixo até a nova chegar, para que em rede lenta nada voe em branco. Depois da troca, ela vira o fundo do quadro (`--chegada`) até a tela do case carregar.

As mesmas faixas servem à troca de tema e aos saltos longos dentro da página. Do alto da home ao contato são mais de dez telas, e rolar tudo em um segundo só mostrava borrão. Âncora a menos de duas telas rola suave; mais longe, as faixas abrem direto no destino. O botão Voltar devolve o lugar de uma vez. O cabeçalho não entra na fusão: do transparente ao preto, o papel de baixo apareceria como um clarão.

Nos filtros de projetos, a mesma luz passa só pela lista. O resto da página fica no lugar, e o clique seguinte já chega ao botão.

No celular, o menu ocupa a tela toda e termina com LinkedIn, GitHub e e-mail, que a barra fixa não tem. Com o telefone deitado ele fica em duas colunas, para caber sem rolar.

O tema só muda o papel. Se a tela inteira for palco no momento da troca, um aviso diz onde a mudança vale. Ele sai como uma dica escura embaixo do botão: no rodapé cobria os botões da abertura, e em amarelo se confundia com a tarja da frase. No computador ele passa por cima do começo da frase da abertura, por três segundos.

### A luz do retrato em três camadas
1. **Foto escura e foto iluminada**, prontas, em WebP. A segunda entra por uma varredura em CSS. É tudo o que muita gente vai ver, e já é a composição completa.
2. **WebGL2 puro** (`retrato.js`, 11 KB), depois que a página carregou: a faixa segue a rolagem e o ponteiro, ou o dedo, enquanto ele está em cima do rosto; no menu, no nome e nos botões, fica nos olhos. Ela se curva sobre o rosto com um mapa de relevo calculado uma vez, fora do site. O primeiro quadro é igual à foto, então a troca não se percebe; `gerar-retrato.mjs` faz as fotos com o mesmo desenho que roda no site, e precisa rodar de novo se a luz mudar.
3. **Quem não recebe a segunda camada:** movimento reduzido, economia de dados, rede lenta, sem WebGL2, placa que perde o contexto duas vezes ou que não acompanha.

Quem leva a luz para baixo acende o pescoço, e em janelas menores o nome passa por cima dele. Ali há uma sombra atrás do nome (`.abertura h1::before`), que não existe onde o nome já fica mais abaixo: ela apagaria a camisa sem necessidade.

O desenho corre em um worker, porque ligar a placa de vídeo prende por algumas centenas de milissegundos a linha em que acontece. Worker não existe em `file://`; ali ele corre na página. As texturas ficam em `retrato-mapas.js` como `data:` pelo mesmo motivo: imagem local não vira textura em `file://`.

### Movimento que não custa a primeira tela
Animar máscara, ou variável registrada dentro de um degradê, repinta a cada quadro. Na abertura isso custava metade do carregamento no celular. A varredura do retrato e a da capa dos cases usam só deslocamento de camada. Os títulos ainda usam degradê, porque são pequenos e só mudam com a rolagem.

Degradê de duas cores iguais, que preenche como uma cor só, custa de 100 a 300 ms na primeira vez em que a placa o desenha. Serve para animar a largura do marca-texto; em estado parado, use cor chapada.

Com movimento reduzido não há transição nenhuma, nem de 0,01 ms: um script que muda um estilo e mede em seguida leria o valor antigo.

Cuidado com `view()`: ele acompanha o contêiner de rolagem mais próximo, e `overflow: hidden` cria um. Use `overflow: clip`. O mesmo vale para `position: sticky`.

### O conteúdo não depende do JavaScript
O `<html>` recebe a classe `js` antes da primeira pintura, e o CSS só mostra controles e prende cenas quando ela existe. Se `main.js` não terminar de rodar até o `load`, o script embutido retira a classe e a página volta à versão completa sem script. Se faltar só o `ficha.js`, também: nas páginas que o carregam, é ele quem dá o sinal de pronto, na última linha. Ele vem depois do `main.js` e usa as funções dele (`window.apoio`), em vez de repeti-las.

### Impressão
Papel usa sempre as cores claras, qualquer que seja o tema, inclusive no que na tela é palco. O desenho das cenas largas vale só para `screen`: no papel, mesmo impressa no meio de uma cena, a home sai empilhada, com cada cena pronta e inteira em uma folha. A lista de projetos vira um catálogo de três por linha. Na galeria, o recorte e a legenda são os do celular, duas telas por linha. Controles e simulações que só fazem sentido com clique ficam de fora, e com eles os botões e o rodapé: na lista e nos cases, o contato vai por extenso na chamada final. A partir da segunda folha, o pé traz o nome e o número dela, também no PDF do currículo. Grades aninhadas viram blocos, porque o Chromium sobrepõe o conteúdo delas na quebra de página. As regras que afetam o currículo ficam entre `/* folha:inicio */` e `/* folha:fim */`, e entram na conta que diz se o PDF está em dia.

### Quando o fundo some
Muita coisa aqui é fundo que significa algo: a tarja, a camisa do estoque, a torre do ERP. No alto contraste do sistema e na impressão sem gráficos, o navegador apaga os fundos. Nesses dois casos o desenho com significado mantém a cor (`forced-color-adjust: none`, com as cores do próprio sistema, e `print-color-adjust: exact`), e o resto se resolve em texto e linha.

### Sublinhado no Safari
O Safari até o 26.1 descarta `text-decoration` quando a cor ou a espessura vêm no mesmo valor, e o link fica sem sinal de link. Por isso a linha, a cor e a espessura vão em propriedades separadas. O verificador recusa a forma curta.

### Prova ao lado da afirmação
- **Sobre:** começa pelo cargo atual e pela escala do sistema, volta à Dataprev e ao suporte, e a ficha ao lado só diz o que a abertura ainda não disse. Na Trajetória, o emprego atual ocupa o espaço; os anteriores ficam compactos, com o número dentro da frase.
- **Números:** cada um aparece dentro do emprego em que aconteceu, com a unidade ao lado. Numa faixa própria, longe do contexto, pareciam enfeite.
- **Stack:** a ordem é a do foco de trabalho: a base da plataforma, o back-end, as integrações e, por último, o front-end. PHP, CodeIgniter e SQL Server são o cartaz da seção, em uma linha do tamanho da coluna (três no celular), e o título vira rótulo: quem passa rápido lê os três nomes, e não "Ferramentas". A plataforma inteira roda neles, e por isso os três links abrem a lista inteira (`data-base`, na grade de `projects.html`, com a versão do PHP). A linha diz também desde quando e onde. E cada case repete a base no campo Contexto, porque muita gente só vê a página dele. Cada uma das outras tecnologias citadas em algum case vira link para a lista filtrada, sem contagem; se só um case a cita, o link vai direto para ele e leva o nome. As que nenhum case cita levam o nome do empregador onde foram usadas. No celular a lista mostra só os nomes, porque o link leva até o case; as que não têm link continuam dizendo onde foram usadas. O verificador lê a ficha e a seção Tecnologias de cada case, então nenhum link leva a uma lista vazia.

### A lista de projetos
São dois grupos: "Em destaque", com os sete que o autor escolheu, e "Outros módulos". Com filtro ou busca, o grupo que fica sem cartões perde o subtítulo, e o que tem a palavra no nome de um projeto vem primeiro. Sem filtro, os nove primeiros aparecem maiores (cinco, no celular) e o primeiro ocupa a linha toda: a ordem dos cards já é uma escolha. Com filtro ou busca, todos têm o mesmo peso, porque quem escolheu foi a pessoa, e o nome vem antes da capa: a primeira tela já diz o que sobrou. No celular, sem filtro, os cinco maiores fazem o mesmo, e a primeira tela já mostra o nome do primeiro projeto; com o aparelho deitado, a capa vai para o lado do texto. No celular a fila de filtros rola de lado, e o escolhido entra inteiro na tela, também quando vem do endereço; com o mouse, que não tem como arrastá-la, e no tablet, onde ela cabe, quebra em linhas. A fila anda no clique ou quando a tecla sobe, nunca no foco: ali o botão correria sob o dedo, e o toque se perderia. A busca aceita as palavras em qualquer ordem, pelo começo de cada uma, no singular ou no plural, e o card mostra a tecnologia que ela encontrou. O projeto que tem a palavra no nome vem primeiro. `data-tags` guarda as palavras de quem procura e que o site não usa, como "ouvidoria" e "helpdesk". Ela lê o que está na tela, então funciona também na página traduzida pelo navegador. Em janela baixa o título e a frase ficam em uma linha cada, para quem filtra ver os cartões mudarem. Quem digita procura em todos os temas: a busca desliga o filtro, em vez de esconder o que achou, e no celular a fila volta ao começo, onde "Todos" aparece aceso. Filtro e busca vão para o endereço, para o link copiado levar os dois. A trilha do case volta para a lista como ela estava, com o filtro e na mesma altura; onde o navegador não tem a Navigation API, é um link comum. Se nada aparece, a lista vazia leva às competências do currículo, que citam mais do que os cases. A lista termina como os cases, com o convite para conversar e o retrato na faixa de luz.

### A ordem do case
Contexto, solução, desafios técnicos, telas, resultados e tecnologias. Na Solução e nos Resultados, a primeira frase já diz o principal, então ela leva o tamanho de título e o nome da seção vira rótulo. No celular, o texto de abertura e os links para os desafios técnicos e para as telas vêm antes da capa, e tudo isso cabe na primeira tela com um pedaço da captura: sozinha, ela não diz o que o projeto é. Os links existem também no computador: o primeiro é para quem quer saber como foi feito, e o segundo, para quem quer ver. Quando há uma simulação nos desafios, o primeiro diz o que dá para experimentar ali; no celular ele pousa na simulação, com o botão dela acima da barra fixa. Em janela baixa de notebook o alto do case fica mais junto, para a captura aparecer sem rolar. As decisões vêm antes da galeria porque são o que um líder técnico procura; as telas comprovam depois. Cada desafio diz o problema e o que foi decidido, em duas ou três frases; o que é só cuidado de interface fica na Solução. Os Resultados não repetem a Solução: dizem só o que a página ainda não disse, e muitas vezes isso é uma frase. No computador ela é maior que os títulos das seções, para pesar mais que a lista de tecnologias que vem depois. No recrutamento, o case mais longo, a página pública da vaga fica na Solução, ao lado da lista: no celular eram seis janelas seguidas só de texto. Pelo mesmo motivo, só cinco cases têm a faixa de destaques depois da capa (recrutamento, modelos de documentos, estoque, ERP e denúncias); nos outros, os fatos dela estão no texto. No fim, o convite para conversar vem antes do próximo projeto e diz quem fez o trabalho, com o retrato na mesma faixa de luz da home, porque muita gente recebe só o link de um case. Pelo mesmo motivo o cabeçalho das páginas internas leva nome e função: na mesma linha quando há largura, uma embaixo do outro no resto. E no celular a trilha diz de que são os projetos: "Projetos de um SaaS de RH". Ao lado do projeto anterior, "Mais em <tema>" volta à lista já filtrada, e o próximo vem com a frase do card dele.

Nos textos grandes do case, artigo e preposição vão presos à palavra seguinte com `&nbsp;`: uma linha que termina em "do" ou em "a" atrapalha a leitura de uma frase curta. O verificador confere.

Uma seção do meio fica no palco: as telas ou, nos cases sem galeria, os desafios. As capturas são quase todas brancas e ganham destaque no preto; a página ganha um segundo ritmo, em vez de vinte blocos iguais sobre papel.

### Telas legíveis
Uma tela de computador inteira em 390 px é ilegível. Cada captura diz, em frações da imagem, qual pedaço aparece em tamanho de leitura: `--x`, `--y` e `--w` no celular e, nas figuras menores da galeria, `--X`, `--Y` e `--W` no computador (`--r` e `--R` são as proporções do quadro). Onde o pedaço do computador ficaria miúdo no tablet em pé, `--mx`, `--my`, `--mw` e `--mr` dizem o de lá. Clicar na imagem a abre de perto: no tamanho real, nunca menor do que já estava na página. Ela começa no canto do pedaço que a página mostra e anda só o que falta para o ponto clicado aparecer. Outro clique, ou "Ver inteira", mostra a captura toda, e a escolha vale até fechar; clicar na captura inteira aproxima, com o ponto no meio. O botão Voltar do navegador fecha a tela aberta, em vez de sair do case, e a página fica onde estava (por isso a âncora sai do endereço quando a tela abre). No celular é igual: ela abre maior que a janela, no mesmo pedaço, e corre com o dedo. Enquanto a tela grande não chega, aparece a miniatura que a página já tinha. Em janela baixa (telefone deitado, zoom de 400%) a imagem fica com a altura toda e a legenda vem depois, rolando. Os cards usam uma capa recortada em 16:10, sem o menu lateral do sistema e mais fechada nos cards pequenos, e no celular outra mais fechada, `<slug>-celular.webp`, com o pedaço que o case mostra. `.browser--celular` e `.browser--estreita` evitam que capturas de telefone e janelas pequenas estiquem; a de telefone aparece dentro de um aparelho. A primeira tela da galeria pode sangrar até a borda direita (`.sangra`), mas só quando o recorte tem ao menos 73% da largura da captura: abaixo disso a imagem estica e borra. Galeria de sete telas ou mais vai em pares desencontrados (`gallery--pares`), para o case não virar uma coluna sem fim.

A galeria abre com a tela que sustenta o case. A página inicial do sistema, igual em todos os módulos, só mostra o atalho: vai no fim, recortada nele. No redesign da tela inicial, o antes e o depois dividem o mesmo quadro (`.compara`), e a versão escolhida entra por cima, da esquerda para a direita. São dois botões de opção e CSS, sem script; no papel, e em navegador sem `:has()`, as duas ficam uma embaixo da outra.

### Fluxo do case em HTML, não em imagem
Os cases mais novos explicam o caminho do processo com `.fluxo`: uma lista ordenada que a luz percorre uma etapa por vez, conforme a rolagem, até parar na última. Com todas acesas, nenhuma se destacava. Fica em linha a partir de 1024 px e empilhada abaixo disso. Acompanha o tema, é lida, traduzida e impressa como texto, o que uma imagem não faria.

## Testes

| Camada | O que cobre | Tempo |
|---|---|---|
| `testes/verificar.mjs` | consistência entre arquivos, metadados, imagens, recortes, dados estruturados, CSP, fontes, peso do JavaScript, codificação | menos de 1 s |
| `testes/paginas.spec.mjs` | toda página nos dois temas: axe (WCAG 2.2 AA e boas práticas), console, rede externa; largura de 320 a 1440 px | cerca de 50 s |
| `testes/ficha.spec.mjs` | home: nome, percurso, ordem das seções, controles das três cenas com ponteiro, toque e teclado, simulações dos cases, assinatura, números já descobertos para quem vem pelo menu, texto espaçado, retrato com e sem WebGL, contraste do texto sobre a foto, impressão, foco | cerca de 40 s |
| `testes/comportamento.spec.mjs` | tema, menu, filtros, busca, fluxo do case, lightbox, copiar, troca de página, falha do JavaScript, sem JavaScript, `file://`, movimento reduzido, alto contraste, escurecimento automático, letra grande, impressão da lista | cerca de 20 s |
| `testes/capturas.mjs` | imagens para revisão visual, com ou sem movimento (não reprova sozinho) | cerca de 20 s para 4 páginas |

O axe não mede contraste de texto sobre foto. `ficha.spec.mjs` mede pelos pixels, com a luz nos olhos e em dois pontos do nome.

Usam o navegador já instalado: Edge no Windows, Chrome no GitHub Actions. O workflow roda a cada push, em qualquer branch, e só verifica; a publicação continua sendo o push na `main`.

## Limites conhecidos

- Firefox e Safari não fazem parte dos testes automáticos.
- O axe encontra só parte dos problemas de acessibilidade; não houve teste com leitor de tela real nem com pessoas.
- A foto do retrato tem 1200 px e corta o topo do cabelo. Uma original maior melhoraria a abertura em telas grandes.
