/* O nome escrito na home aparece nas tarjas dela e dos cases que carregam este arquivo.
   Privacidade: entra na página só como texto (textContent), fica só no sessionStorage e não vai
   em endereço, link nem requisição. */
(function () {
  'use strict';

  var { root, parado, $, $$, area, ao } = window.apoio; // de main.js, que vem antes
  // quanto de um trecho já passou, de 0 a 1, com começo e fim macios
  function passou(v, trecho) {
    var t = Math.min(1, Math.max(0, (v - trecho[0]) / (trecho[1] - trecho[0])));
    return t < 0.5 ? 4 * t ** 3 : 1 + 4 * (t - 1) ** 3;
  }

  /* === o nome === */
  var PADRAO = 'Você', CHAVE = 'nome-na-ficha';
  var MENOR = 0.7; // até quanto a letra encolhe para caber na tarja
  var FOLGA = 0.985; // na conta exata, meio pixel de sobra já trazia as reticências
  var nome = PADRAO, primeiro;
  var campo = $('#seu-nome');
  var mudou = []; // quem precisa saber quando o nome muda
  var desligarErp = () => {}; // devolve a cena do ERP ao começo; definida junto dela

  function guardar(v) { try { v ? sessionStorage.setItem(CHAVE, v) : sessionStorage.removeItem(CHAVE); } catch {} }
  function guardado() { try { return sessionStorage.getItem(CHAVE) || ''; } catch { return ''; } }

  // Reduz a letra para o nome caber; se nem assim, só o primeiro. Mede todas antes de mexer em alguma.
  function caber(els, curto) {
    var n = curto ? primeiro : nome, apertadas = [];
    els.forEach((el) => {
      el.style.fontSize = nome === PADRAO ? '' : 100 / FOLGA + '%'; // o de exemplo sempre cabe
      el.textContent = el.dataset.nome === 'maiusculas' ? n.toLocaleUpperCase('pt-BR') : n;
    });
    if (nome === PADRAO) return;
    els.map((el) => el.scrollWidth > el.clientWidth && el.clientWidth / el.scrollWidth || 1).forEach((cabe, i) => {
      if (cabe < MENOR && n.indexOf(' ') > 0) apertadas.push(els[i]);
      else els[i].style.fontSize = cabe < 1 ? Math.max(MENOR, cabe) * 100 + '%' : '';
    });
    if (apertadas.length) caber(apertadas, true);
  }
  function usarNome(digitado) {
    var limpo = (digitado || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    guardar(limpo);
    nome = limpo || PADRAO;
    primeiro = nome.split(' ')[0];
    root.toggleAttribute('data-com-nome', !!limpo);
    caber($$('[data-nome]'));
    mudou.forEach((f) => f(limpo));
  }

  /* === percurso ligado à rolagem ===
     Trechos (0 a 1) viram variáveis de CSS; cada perna leva a tarja de uma parada a outra.
     Fora dela, a tarja que aparece é a da própria tela. */
  var TRECHOS = {
    epi: { bate: [0.18, 0.7], trava: [0.42, 0.54] },
    ferias: { anda: [0, 0.4] },
    denuncia: { fecha: [0.3, 0.58] },
    virada: { alarga: [0, 0.34], abre: [0.3, 0.8] }
  };
  var PASSA = { epi: 0.6, ferias: 0.46 }; // daqui em diante a cena recebe data-passou
  // a parada 0 é o campo. Em "siga", mais baixa que a janela, a conta é em px a partir do alto da seção
  var PERNAS = [
    [0, 1, 'siga', 160, 'epi', 0],
    [1, 2, 'epi', 0.08, 'epi', 0.62],
    [2, 3, 'epi', 1.5, 'epi', 1.5], // sem viagem: fica com a camisa
    [3, 4, 'ferias', 0.06, 'ferias', 0.2],
    [4, 5, 'ferias', 0.25, 'ferias', 0.4],
    [5, 6, 'ferias', 1.6, 'denuncia', 0.14]
  ];
  // Dentro da cena a tarja vai direto. De uma a outra, desce e só depois atravessa, para não cobrir
  // os títulos.
  var DIRETO = { x: [0, 1], y: [0, 1] }, DESCE = { x: [0.55, 1], y: [0, 0.6] };
  var teto, CHAO = 24; // ela fica na janela, sem cobrir o cabeçalho fixo
  var cenas = $$('[data-cena]').map((el) => ({ el, nome: el.dataset.cena, p: -1 }));
  var paradas = {}, letras = {}, recuos = {}, viajante, ultimaParada = null, altura = 0, girando = 0;
  $$('[data-parada]').forEach((el) => { paradas[el.dataset.parada] = el; });

  // com o pedido efetivado, quem segue viagem é a tarja da última etapa
  var gravada = $('.cena .etapas li:last-child .tarja');
  function parada(n) { return n === 5 && $('[data-erp="gravado"]') ? gravada : paradas[n]; }
  // quem prende as cenas, ou não, é o home.css
  function presas() { return getComputedStyle($('.cena__quadro')).position === 'sticky'; }
  function conferirEspaco() {
    var s = getComputedStyle($('.cena h3'));
    root.toggleAttribute('data-espacado', parseFloat(s.letterSpacing) > 0 || parseFloat(s.lineHeight) > parseFloat(s.fontSize) * 1.2);
  }
  function medir() {
    altura = innerHeight;
    teto = presas() ? 72 : 0;
    cenas.forEach((c) => {
      c.topo = area(c.el).top + scrollY;
      c.curso = Math.max(1, c.el.offsetHeight - altura);
    });
    for (var n in paradas) {
      letras[n] = parseFloat(getComputedStyle(n === '0' ? campo : paradas[n]).fontSize);
      recuos[n] = parseFloat(getComputedStyle(paradas[n]).paddingLeft);
    }
  }
  // quanto o nome ocupa em relação ao tamanho da letra
  var emes = {};
  function medirNome() {
    var b = viajante.firstChild;
    viajante.style.width = 'max-content'; viajante.style.fontSize = '100px';
    [nome, primeiro].forEach((n) => { b.textContent = n; emes[n] = nome !== PADRAO && b.offsetWidth / 100; });
    pedir();
  }
  function posicao(cena, p) {
    var c = cenas.find((c) => c.nome === cena);
    return c.topo + p * (cena === 'siga' ? 1 : c.curso);
  }
  function pousar(n) {
    if (n === ultimaParada) return;
    ultimaParada = n;
    for (var k in paradas) paradas[k].toggleAttribute('data-aqui', +k === n);
    paradas[0].toggleAttribute('data-saiu', n !== 0);
    if (gravada) gravada.toggleAttribute('data-saiu', n !== 5);
  }

  var pedido = false;
  function pedir() { if (!pedido) { pedido = true; requestAnimationFrame(desenhar); } }
  function desenhar() {
    pedido = false;
    if (!presas()) return;
    var y = scrollY;
    cenas.forEach((c) => {
      var p = Math.min(1, Math.max(0, (y - c.topo) / c.curso));
      if (p === c.p) return;
      c.p = p;
      for (var v in TRECHOS[c.nome]) c.el.style.setProperty('--' + v, passou(p, TRECHOS[c.nome][v]).toFixed(4));
      if (c.nome in PASSA) c.el.toggleAttribute('data-passou', p >= PASSA[c.nome]);
    });
    if (!girando && y < posicao('ferias', PASSA.ferias)) desligarErp();

    // no meio de uma perna a tarja viaja; fora delas, está na última parada a que chegou
    var aqui = 0;
    for (var i = 0; i < PERNAS.length; i++) {
      var perna = PERNAS[i];
      var ini = posicao(perna[2], perna[3]), fim = posicao(perna[4], perna[5]) - 1; // a rolagem para em pixel inteiro; a posição pode ter fração
      if (y < ini || y < fim && perna[1] === 6 && $('[data-escolhida]')) break; // ali manda a resposta, e não a rolagem
      if (y < fim) { levar(perna, (y - ini) / (fim - ini)); return; }
      aqui = perna[1];
    }
    pousar(aqui);
    viajante.removeAttribute('data-visivel');
  }
  // põe a tarja entre as duas paradas da perna; quanto vai de 0 a 1
  function levar(perna, quanto) {
    pousar(-1);
    var s = viajante.style, de = perna[0], para = perna[1], a = area(parada(de)), b = area(parada(para));
    var jeito = perna[2] !== perna[4] ? DESCE : DIRETO;
    var x = passou(quanto, jeito.x), y = passou(quanto, jeito.y);
    // o tamanho muda junto com a travessia: antes dela, a tarja sairia da janela
    var entre = (m, n) => m + (n - m) * x, px = (v) => v.toFixed(1) + 'px';
    var h = entre(a.height, b.height), larg = entre(a.width, b.width), letra = entre(letras[de], letras[para]), recuo = entre(recuos[de], recuos[para]);
    var topo = Math.min(Math.max(a.top + (b.top - a.top) * y, teto), altura - h - CHAO);
    // a mesma regra de caber(), a cada quadro
    var vao = (larg - 2 * recuo) / letra, texto = vao < MENOR * emes[nome] ? primeiro : nome, cabe = vao / emes[texto];
    if (viajante.textContent !== texto) viajante.firstChild.textContent = texto;
    s.transform = `translate3d(${px(entre(a.left, b.left))},${px(topo)},0)`;
    s.width = px(larg);
    s.height = px(h);
    s.fontSize = px(letra * Math.min(1, Math.max(MENOR, cabe * FOLGA)));
    s.paddingLeft = px(recuo);
    viajante.setAttribute('data-visivel', '');
    viajante.toggleAttribute('data-rotulo', !de); // no começo do caminho, um clique nela volta ao campo
  }
  // janela menor ou papel: cena pronta, sem rolagem, com os valores padrão do CSS
  function soltar() {
    if (ultimaParada === null) return;
    cenas.forEach((c) => { c.el.removeAttribute('style'); c.el.removeAttribute('data-passou'); c.p = -1; });
    ultimaParada = null; viajante.removeAttribute('data-visivel'); paradas[0].removeAttribute('data-saiu');
  }
  function ligarPercurso() {
    if (!presas()) { soltar(); return; }
    medir(); medirNome(); desenhar();
  }
  if (cenas.length && paradas[0]) {
    document.body.insertAdjacentHTML('beforeend', '<label for="seu-nome" class="viajante tarja" aria-hidden="true"><b></b></label>');
    viajante = document.body.lastElementChild;
    mudou.push(ligarPercurso);
    ao('scroll', window, pedir);
    ao('beforeprint', window, soltar);
    ao('afterprint', window, ligarPercurso);
    // fontes, imagens e o espaço do texto mudam a altura depois da primeira medida
    new ResizeObserver(() => { conferirEspaco(); ligarPercurso(); }).observe($('main'));

    // quem gira o tablet ou muda a janela continua na parte que lia
    var partes = $$('main > section, .cena'), lugar = null, alta, pausa;
    function anotar() {
      var meio = innerHeight / 2;
      alta = cenas[1].el.offsetHeight;
      lugar = null;
      if (scrollY) partes.forEach((el) => {
        var r = area(el);
        if (r.top <= meio && r.bottom > meio) lugar = { el, em: (meio - r.top) / r.height };
      });
    }
    ao('scroll', window, () => { clearTimeout(pausa); pausa = setTimeout(anotar, 150); });
    ao('resize', window, () => {
      var de = lugar, h = cenas[1].el.offsetHeight;
      if (de && h !== alta) {
        alta = h;
        girando++; // até voltar ao lugar, a cena do ERP não recomeça
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            var r = area(de.el);
            // com o pedido andando, não volta para antes da queda
            scrollBy(0, r.top + Math.max(de.em, de.el.dataset.cena === 'ferias' && $('[data-erp]').dataset.erp !== 'fora' && 0.49) * r.height - innerHeight / 2);
            girando--;
          });
        });
      }
      ligarPercurso(); caber($$('[data-nome]'));
    });
  }

  /* === o campo === */
  function rolar(y) { scrollTo(0, y); }
  // leva um segundo, para o voo ser visto, e para com a roda, o dedo que rola, uma tecla ou um clique,
  // mas não com o segundo Enter
  function voar(alvo) {
    var de = scrollY, ate, inicio, fim = new AbortController();
    alvo.scrollIntoView();
    ate = scrollY;
    rolar(de);
    ao('wheel pointercancel keydown click', window, (ev) => { if (ev.key !== 'Enter') fim.abort(); }, { signal: fim.signal });
    requestAnimationFrame(function passo(agora) {
      if (fim.signal.aborted) return;
      inicio = inicio || agora;
      var t = Math.min(1, (agora - inicio) / 1000);
      rolar(de + (ate - de) * passou(t, [0, 1]));
      if (t === 1) fim.abort();
      requestAnimationFrame(passo);
    });
  }
  ao('input', document, (ev) => { ev.target.autocomplete = 'off'; }); // o navegador não guarda o nome para quem vier depois
  if (campo) {
    campo.value = campo.value || guardado(); // em rede lenta, a pessoa escreve antes de este arquivo chegar
    ao('input', campo, () => usarNome(campo.value));
    // quem clica na tarja que já saiu, ou volta com o Tab, encontra o campo no lugar
    ao('click keyup', campo.form, (ev) => {
      if ((!ev.key || ev.key === 'Tab' && !ev.ctrlKey) && paradas[0].hasAttribute('data-saiu')) rolar(posicao('siga', 0));
    });
    ao('submit', campo.form, (ev) => {
      ev.preventDefault();
      usarNome(campo.value);
      // o leitor de tela diz o título da primeira cena, e o teclado virtual fecha
      var cena = $('.cena'), titulo = $('h3', cena);
      titulo.tabIndex = -1;
      titulo.focus({ preventScroll: true });
      if (parado) cena.scrollIntoView(); else voar(cena);
    });
  }
  usarNome(campo ? campo.value : guardado());
  // quem volta a uma página guardada na memória encontra o nome de agora
  ao('pageshow', window, (ev) => {
    if (!ev.persisted) return;
    if (campo) campo.value = guardado();
    usarNome(guardado());
  });
  document.fonts.ready.then(() => { caber($$('[data-nome]')); if (viajante) ligarPercurso(); });

  $$('.identidade input').forEach((op) => {
    ao('click', op, () => { // e não change: o "Não" já vem marcado, e tocar nele também é responder
      op.closest('.identidade').setAttribute('data-escolhida', '');
      if (viajante) pedir();
    });
  });

  /* === assinatura === */
  (function () {
    var tela = $('[data-assinatura]'), dica = $('[data-assinar-texto]'), porNome = $('[data-assinar-nome]'), outro = $('.assinar__campo'), apagar = $('[data-assinar-limpar]');
    if (!tela) return;
    var g = tela.getContext('2d'), largura, inicio, anterior, vez = 0, escrita, traco = 0, partida, pausa;
    if (matchMedia('(hover: none)').matches) dica.textContent = 'Toque no quadro amarelo. Depois, assine com o dedo.';
    var convite = dica.textContent;

    function preparar() {
      var r = area(tela), d = Math.min(devicePixelRatio || 1, 2);
      tela.width = Math.round(r.width * d); tela.height = Math.round(r.height * d);
      g.scale(d, d);
      g.strokeStyle = g.fillStyle = '#10131c'; g.lineWidth = Math.max(1.8, r.width / 190); g.lineCap = g.lineJoin = 'round';
      tela.setAttribute('data-assinada', '');
      largura = r.width;
      return r;
    }
    function limpar() {
      vez++; escrita = false; traco = 0;
      tela.width = tela.width;
      tela.removeAttribute('data-assinada');
      dica.textContent = convite; apagar.hidden = true;
    }
    function concluir() {
      var hora = new Date().toLocaleTimeString('pt-BR'), esta = ++vez;
      // quem assinou de novo ou limpou não vê o resultado anterior
      var dizer = (mais) => { if (esta === vez) dica.textContent = 'Assinado às ' + hora + '. ' + mais + 'Nada foi enviado.'; };
      apagar.hidden = false;
      dizer('');
      tela.toBlob((png) => dizer('O desenho virou um PNG de ' + Math.ceil(png.size / 1024) + ' KB. '));
    }
    function ponto(ev) { var r = area(tela); return [ev.clientX - r.left, ev.clientY - r.top]; }

    // Um toque não assina, e o dedo que sobe ou desce rola a página; de lado, já assina. Quem tocou antes,
    // ou começou na vertical (D, L, M) e quase não rolou, assina por uns segundos em qualquer direção.
    function armar(tempo) {
      clearTimeout(pausa);
      tela.setAttribute('data-assinando', '');
      if (tempo) pausa = setTimeout(() => {
        tela.removeAttribute('data-assinando');
        if (!tela.hasAttribute('data-assinada')) dica.textContent = convite;
      }, tempo);
    }
    function convidar() {
      armar(8000);
      if (!tela.hasAttribute('data-assinada')) dica.textContent = 'Agora assine com o dedo.';
    }
    ao('pointerdown pointermove pointerup', tela, (ev) => { if (!ev.isPrimary) ev.stopImmediatePropagation(); }); // um segundo dedo não risca
    ao('pointerdown', tela, (ev) => { if (!ev.button) { inicio = ponto(ev); partida = scrollY; } });
    function comecar(ev) {
      if (escrita || !tela.hasAttribute('data-assinada') || largura !== area(tela).width) { escrita = false; traco = 0; preparar(); }
      vez++;
      armar();
      try { tela.setPointerCapture(ev.pointerId); } catch {}
      anterior = inicio;
    }
    ao('pointermove', tela, (ev) => {
      if (inicio && !anterior) {
        var p = ponto(ev), dx = Math.abs(p[0] - inicio[0]), dy = Math.abs(p[1] - inicio[1]);
        if (ev.pointerType === 'touch' && !tela.hasAttribute('data-assinando') ? dx > 24 && dx > 2 * dy : dx + dy > 2) comecar(ev);
      }
      if (!anterior) return;
      (ev.getCoalescedEvents?.() || []).concat(ev).forEach((e) => {
        var p = ponto(e);
        g.beginPath(); g.moveTo(anterior[0], anterior[1]); g.lineTo(p[0], p[1]); g.stroke();
        traco += Math.hypot(p[0] - anterior[0], p[1] - anterior[1]);
        anterior = p;
      });
    });
    ao('pointerup pointercancel', tela, (ev) => {
      var tentou = inicio && ev.pointerType === 'touch' && (!anterior || traco < 40) && (ev.type !== 'pointerup' || Math.abs(ponto(ev)[1] - inicio[1]) < 24);
      if (anterior) {
        armar(2500);
        if (traco < 40) limpar(); // risco curto não é assinatura
        else concluir();
      }
      inicio = anterior = null;
      if (tentou && ev.type === 'pointerup') convidar();
      else if (tentou) ao('touchend', tela, () => {
        setTimeout(() => { if (Math.abs(scrollY - partida) < tela.offsetHeight) convidar(); }, 350); // o impulso já passou
      }, { once: true });
    });
    function escreverNome() {
      var r = preparar(), corpo = r.height * 0.62;
      escrita = true;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      do { g.font = 'italic ' + corpo + 'px "Segoe Script", "Snell Roundhand", "Bradley Hand", cursive'; corpo *= 0.92; } while (g.measureText(nome).width > r.width * 0.92 && corpo > 8);
      g.fillText(nome, r.width / 2, r.height * 0.78);
      concluir();
    }
    ao('submit', porNome.form, (ev) => {
      ev.preventDefault();
      if (outro.value.trim()) {
        usarNome(outro.value);
        outro.value = '';
        porNome.focus(); // com nome, este campo sai de cena
      }
      if (guardado() || nome !== PADRAO) escreverNome(); else outro.focus();
    });
    ao('click', apagar, () => { limpar(); porNome.focus(); });
    mudou.push((limpo) => { if (escrita) limpo ? escreverNome() : limpar(); });
  })();

  /* === ERP ===
     O pedido não anda sozinho: com o ERP de volta, é uma pessoa quem efetiva. */
  (function () {
    var etapas = $('[data-erp]'), botao = $('[data-erp-botao]'), aviso = $('[data-erp-aviso]');
    if (!etapas) return;
    var inicial = aviso.textContent;
    var PASSOS = {
      fora: { botao: 'Religar o ERP', proximo: 'no-ar', aviso: 'Novo pedido à espera em Efetivação, com o ERP fora do ar.' },
      'no-ar': { botao: 'Efetivar o pedido', proximo: 'gravado', aviso: 'ERP no ar. O pedido já pode ser efetivado.' },
      gravado: { botao: 'Derrubar o ERP', proximo: 'fora', aviso: 'Pedido efetivado e gravado no ERP Senior.' }
    };
    // o case mostra também a falha no meio da gravação, que só o próprio ERP esclarece
    if (etapas.hasAttribute('data-erp-confere')) {
      PASSOS['no-ar'].proximo = 'falhou';
      PASSOS.falhou = { botao: 'Conferir no ERP', proximo: 'gravado', aviso: 'A gravação falhou no meio. Falta saber o que chegou ao ERP.' };
      PASSOS.gravado.aviso = 'Conferido no ERP Senior: o dado já estava gravado. Nada a reenviar.';
    }
    function passar(estado) {
      var passo = PASSOS[estado];
      etapas.dataset.erp = estado;
      botao.textContent = passo.botao;
      aviso.textContent = 'Simulação. ' + passo.aviso;
      if (viajante) pedir();
      caber($$('[data-nome]', etapas));
    }
    ao('click', botao, () => { if (!apoio.duas) passar(PASSOS[etapas.dataset.erp].proximo); });
    // no percurso o botão só aparece depois da queda: quem chega pelo teclado leva a cena até lá
    ao('focus', botao, () => {
      if (cenas.length && presas() && scrollY < posicao('ferias', PASSA.ferias)) rolar(posicao('ferias', 0.7));
    });
    // quem rola de volta para antes da queda encontra a cena como no começo
    desligarErp = () => {
      if (etapas.dataset.erp === 'fora' && aviso.textContent === inicial) return;
      passar('fora');
      aviso.textContent = inicial;
    };
  })();

  /* === duas retiradas, uma unidade ===
     Só no case de estoque. Uma vez cada um chega primeiro: a regra vale para os dois. */
  (function () {
    var caixa = $('[data-disputa]'), botao = $('[data-disputa-botao]'), aviso = $('[data-disputa-aviso]');
    if (!caixa) return;
    var convite = botao.textContent, inicial = aviso.textContent, vez = 0;
    function devolver() {
      caixa.dataset.disputa = 'pronta';
      botao.textContent = convite;
      aviso.textContent = inicial;
    }
    devolver();
    mudou.push(devolver);
    ao('click', botao, () => {
      if (apoio.duas) return; // o segundo de dois cliques devolveria a unidade
      if (caixa.dataset.disputa === 'feita') { devolver(); return; }
      var voce = vez++ % 2 === 0;
      caixa.dataset.levou = voce ? 'voce' : 'outra';
      caixa.dataset.disputa = 'feita';
      botao.textContent = 'Devolver a unidade';
      aviso.textContent = 'Simulação. ' + (voce ? nome + ' levou a unidade. A outra' : 'A outra pessoa levou a unidade. A sua') + ' retirada esperou na trava e achou saldo 0.';
    });
  })();

  /* === dados da ficha ===
     O que está fora da tela ganha tarja e se descobre no tempo, uma vez, quando chega. As notas da
     disputa e do ERP já vêm marcadas: o saldo e a queda esperam por elas. */
  var chegada = new IntersectionObserver((vistos) => {
    var vez = 0;
    vistos.forEach((v) => {
      var el = v.target;
      if (!v.isIntersecting) { el.setAttribute('data-coberto', ''); return; }
      el.style.transitionDelay = vez++ * 0.07 + 's';
      el.removeAttribute('data-coberto');
      chegada.unobserve(el);
    });
  });
  $$('.valor, [data-coberto]').forEach((el) => chegada.observe(el));

  /* === luz do retrato ===
     Só depois da carga, com movimento, sem economia de dados nem rede lenta; sem ela, ficam as fotos. */
  var rede = navigator.connection || {};
  if ($('[data-retrato]') && !parado && !rede.saveData && !/[23]g/.test(rede.effectiveType)) {
    ao('load', window, () => {
      var ocioso = window.requestIdleCallback || function (f) { setTimeout(f, 600); };
      ocioso(() => {
        var s = document.createElement('script');
        s.src = 'assets/js/retrato.js';
        document.head.appendChild(s);
      });
    });
  }
  root.setAttribute('data-pronto', ''); // ver a última linha de main.js
})();
