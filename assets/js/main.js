/* Script de todas as páginas; cenas e simulações, em ficha.js. Clássico e sem fetch, para
   funcionar direto do disco (file://). Catch vazio: sem armazenamento, segue sem ele. */
(function () {
  'use strict';

  var root = document.documentElement;
  var parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = (sel, ctx) => (ctx || document).querySelector(sel);
  var $$ = (sel, ctx) => [...(ctx || document).querySelectorAll(sel)];
  var area = (el) => el.getBoundingClientRect();
  // ouve um ou mais eventos, em um elemento ou em vários
  function ao(eventos, els, f, modo) {
    [].concat(els).forEach((el) => eventos.split(' ').forEach((e) => el.addEventListener(e, f, modo)));
  }
  window.apoio = { root, parado, $, $$, area, ao }; // também para o ficha.js, que vem depois

  // o segundo de dois cliques não vale no que apareceu embaixo dele
  var u = { timeStamp: -1e3 };
  ao('click', window, (ev) => { // antes das âncoras, que ouvem no document
    var a = ev.target.closest('a, button, label');
    if (ev.target === u.a?.control) return; // o do rótulo, repassado ao campo
    apoio.duas = ev.detail && ev.timeStamp - u.timeStamp < 700;
    if (apoio.duas && a !== u.a && Math.hypot(ev.x - u.x, ev.y - u.y) < 24) { ev.preventDefault(); ev.stopPropagation(); }
    else if (ev.detail) { u = ev; u.a = a; }
  }, true);

  // muda a página com as faixas (data-salto) ou, nos filtros, só a lista (data-filtrando)
  var varredura = null;
  function varrer(muda, marca) {
    if (!document.startViewTransition || parado) { muda(); return; }
    var limpar = () => { root.removeAttribute('data-salto'); root.removeAttribute('data-filtrando'); };
    limpar();
    root.setAttribute(marca || 'data-salto', '');
    var esta = varredura = document.startViewTransition(muda);
    var fim = () => { if (varredura === esta) limpar(); };
    esta.finished.then(fim, fim);
  }

  // troca a âncora do endereço, sem rolar; vazia, tira
  function ancora(nova) { history.replaceState(null, '', nova || location.pathname + location.search); }
  var outraAba = (ev) => ev.ctrlKey || ev.metaKey || ev.shiftKey;

  /* --- tema --- */
  // vale para as áreas de papel; o palco é escuro nos dois
  var botoesTema = $$('[data-theme-toggle]');
  function applyTheme(theme) {
    root.dataset.theme = theme;
    botoesTema.forEach((btn) => btn.setAttribute('aria-label', 'Ativar tema ' + (theme === 'dark' ? 'claro' : 'escuro')));
  }
  // de novo ao voltar a uma página da memória e quando outra aba muda o tema
  function temaSalvo() {
    var t;
    try { t = localStorage.getItem('theme'); } catch {}
    applyTheme(t || root.dataset.theme || 'light');
  }
  temaSalvo();
  ao('pageshow storage', window, temaSalvo);
  ao('click', botoesTema, () => {
    var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    // só palco na janela (ou o menu aberto): sem aviso, o botão pareceria quebrado
    var muda = [0.2, 0.4, 0.6, 0.8, 0.95].some((f) => {
      var el = document.elementFromPoint(2, innerHeight * f);
      return el && !el.closest('.palco, .case-hero, .site-footer, .mobile-nav');
    });
    if (!muda) showToast(`Tema ${next === 'dark' ? 'escuro' : 'claro'} ligado. ` + ($('main.palco') ? 'Esta página é sempre escura.' : 'Vale nas áreas claras.'), 1);
    varrer(() => {
      applyTheme(next);
      try { localStorage.setItem('theme', next); } catch {}
    });
  });

  /* --- cabeçalho e barra do celular ---
     O cabeçalho some ao descer e volta ao subir (ver o CSS); 300 px de uma vez são um salto.
     A barra aparece depois da primeira tela e sai onde os mesmos links estão à vista. */
  var header = $('.site-header'), barra = $('[data-barra]'), ultimo = null, perto = new Set();
  var onScroll = () => {
    requestAnimationFrame(() => { // ler scrollY já na carga faria a página se desenhar antes da hora
      var y = scrollY;
      if (ultimo === null) ultimo = y;
      header.toggleAttribute('data-scrolled', y > 8);
      if (Math.abs(y - ultimo) > 6) {
        header.toggleAttribute('data-oculto', y > ultimo && y < ultimo + 300 && y > 160 && !root.hasAttribute('data-suave'));
        ultimo = y;
      }
      barra.toggleAttribute('data-visivel', y > innerHeight * 0.7 && !perto.size);
    });
  };
  // depois de um salto ele já aparece pronto
  var chegou = () => {
    ultimo = scrollY;
    header.toggleAttribute('data-scrolled', ultimo > 8);
    header.removeAttribute('data-oculto');
  };
  ao('load', window, chegou); // a fonte mexe na altura do que vem antes da âncora
  var fim = new IntersectionObserver((entries) => {
    entries.forEach((e) => perto[e.isIntersecting ? 'add' : 'delete'](e.target));
    onScroll();
  });
  $$('#contato, .cta').forEach((el) => fim.observe(el));
  onScroll();
  ao('scroll', window, onScroll);

  /* --- menu mobile --- */
  var mobileNav = $('#mobile-nav'), abrirMenu = $('[data-menu-open]');
  ao('click', abrirMenu, () => {
    mobileNav.showModal();
    abrirMenu.setAttribute('aria-expanded', 'true');
  });
  ao('close', mobileNav, () => abrirMenu.setAttribute('aria-expanded', 'false'));
  ao('click', $$('[data-menu-close], a', mobileNav), (ev) => { if (!ev.defaultPrevented) mobileNav.close(); });

  /* --- âncoras na página ---
     Perto, a rolagem é suave; longe, seria só borrão, e as faixas abrem direto no destino.
     O botão Voltar devolve o lugar de uma vez: a suavidade só fica ligada durante o clique. */
  var suave;
  ao('click', document, (ev) => {
    var a = ev.target.closest('a[href^="#"]');
    if (!a || ev.button || outraAba(ev) || ev.altKey) return;
    var alvo = document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (!alvo) return;
    if (Math.abs(area(alvo).top) < innerHeight * 2) {
      root.setAttribute('data-suave', '');
      clearTimeout(suave);
      suave = setTimeout(() => root.removeAttribute('data-suave'), 1000);
      return;
    }
    ev.preventDefault();
    varrer(() => {
      if (mobileNav.open) mobileNav.close();
      root.removeAttribute('data-suave');
      // o navegador cuida de histórico, rolagem e foco, mas ignora a âncora em que já está
      if (location.hash === a.hash) ancora();
      location.hash = a.hash;
      chegou();
    });
  }, true);

  /* --- trilha ---
     Quem veio da página de cima volta para ela como a deixou, na mesma altura e com o filtro. */
  ao('click', $$('.breadcrumb a'), (ev) => {
    var n = window.navigation, limpo = (url) => url.replace(/index\.html|#.*/g, '');
    if (!n || outraAba(ev)) return;
    var la = n.entries().findLast((e) => limpo(e.url) === limpo(ev.currentTarget.href));
    if (la) { ev.preventDefault(); n.traverseTo(la.key); }
  });

  /* --- item ativo do menu (página) --- */
  $$('[data-nav="' + root.dataset.page + '"]').forEach((a) => a.setAttribute('aria-current', 'page'));

  /* --- scroll-spy (âncoras) --- */
  function spy(links, rootMargin) {
    var visible = new Set();
    var io = new IntersectionObserver((entries) => {
      entries.forEach((e) => visible[e.isIntersecting ? 'add' : 'delete']('#' + e.target.id));
      var current = links.find((a) => visible.has(a.hash));
      links.forEach((a) => {
        if (current && a.hash === current.hash) a.setAttribute('aria-current', 'true');
        else if (a.getAttribute('aria-current') === 'true') a.removeAttribute('aria-current');
      });
    }, { rootMargin });
    links.forEach((a) => { var alvo = $(a.hash); if (alvo) io.observe(alvo); });
  }
  spy($$('.nav a[href^="#"], .mobile-nav a[href^="#"]'), '-40% 0px -55% 0px');
  spy($$('.toc a[href^="#"]'), '-20% 0px -60% 0px');

  /* --- tempo em cada emprego: conta o mês de início e o do fim, como o LinkedIn --- */
  $$('[data-duration-from]').forEach((el) => {
    var hoje = new Date(), de = el.dataset.durationFrom.split('-');
    var ate = (el.dataset.durationTo || hoje.getFullYear() + '-' + (hoje.getMonth() + 1)).split('-');
    var m = (ate[0] - de[0]) * 12 + (ate[1] - de[1]) + 1, y = Math.floor(m / 12), mm = m % 12;
    el.textContent = [y && y + (y > 1 ? ' anos' : ' ano'), mm && mm + (mm > 1 ? ' meses' : ' mês')].filter(Boolean).join(' e ');
  });
  $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  /* --- imprimir --- */
  ao('click', $$('[data-print]'), () => print());

  /* --- copiar --- */
  // o leitor de tela só anuncia mudança em região que já existia
  document.body.insertAdjacentHTML('beforeend', '<div class="toast" role="status"></div>');
  var toast = document.body.lastElementChild;
  function showToast(msg, alto) {
    var onde = $('dialog[open]') || document.body; // fora do menu aberto, ficaria atrás
    if (toast.parentNode !== onde) onde.appendChild(toast);
    toast.toggleAttribute('data-alto', !!alto);
    toast.textContent = msg;
    toast.classList.add('is-visible');
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => toast.classList.remove('is-visible'), 1200 + msg.length * 50);
  }
  ao('click', $$('[data-copy]'), (ev) => {
    var text = ev.currentTarget.dataset.copy;
    var mostrar = () => prompt('Copie:', text);
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => showToast(text + ' copiado'), mostrar);
    else mostrar(); // sem https, o navegador não copia
  });

  /* --- lightbox --- */
  var galleryLinks = $$('[data-lightbox]');
  if (galleryLinks.length) {
    var botao = (classe, icone, rotulo) => `<button class="icon-button lightbox__${classe}" aria-label="${rotulo}"><svg aria-hidden="true"><use href="#i-${icone}"/></svg></button>`;
    document.body.insertAdjacentHTML('beforeend', `<dialog class="lightbox" aria-labelledby="legenda">
<div class="lightbox__top"><span class="lightbox__count" aria-live="polite"></span><button class="btn btn--sm lightbox__zoom"></button>${botao('close', 'close', 'Fechar')}</div>
<div class="lightbox__stage">${botao('nav lightbox__nav--prev', 'arrow', 'Imagem anterior')}<div class="lightbox__folha" role="group" aria-label="Tela ampliada"><img alt=""></div>${botao('nav lightbox__nav--next', 'arrow', 'Próxima imagem')}</div>
<div class="lightbox__bottom"><p class="lightbox__caption" id="legenda" aria-live="polite"></p></div></dialog>`);

    var dlg = document.body.lastElementChild, img = $('img', dlg), parte = (nome) => $('.lightbox__' + nome, dlg);
    var folha = parte('folha'), zoom = parte('zoom'), voltar = parte('nav--prev'), seguir = parte('nav--next');
    var items = [], index = 0, mini, dePerto, ponto;

    var show = (i) => {
      index = (i + items.length) % items.length;
      var a = items[index];
      mini = $('img', a);
      ponto = [0, 0];
      img.style.backgroundImage = 'url("' + mini.currentSrc + '")'; // enquanto a tela carrega
      img.src = a.href;
      img.alt = mini.alt;
      parte('caption').textContent = a.dataset.caption;
      parte('count').textContent = (index + 1) + ' / ' + items.length;
      voltar.hidden = seguir.hidden = items.length < 2;
      [1, items.length - 1].forEach((d) => { new Image().src = items[(index + d) % items.length].href; }); // as vizinhas
    };
    // cabe inteira e sem zoom: o arrasto troca de imagem. Senão, o dedo percorre a imagem.
    var medir = () => {
      dlg.toggleAttribute('data-cabe', folha.scrollWidth <= folha.clientWidth + 1 && visualViewport.scale < 1.05);
    };
    ao('resize', [window, visualViewport], medir);
    // um ponto da página em frações da largura da imagem
    var onde = (x, y, el) => { var r = area(el); return [(x - r.left) / r.width, (y - r.top) / r.width]; };
    // de perto, começa no canto do recorte da página e anda só até o ponto clicado nela aparecer;
    // o clicado na própria ampliação vai para o meio
    var mostrar = (perto, meio) => {
      var q = area(mini.closest('.browser')), canto = onde(q.left, q.top, mini);
      dlg.toggleAttribute('data-perto', perto);
      var l = img.offsetWidth, ate = (i, lado) => meio ? meio[i] * l - lado / 2 : Math.max(canto[i] * l, ponto[i] * l - lado * 0.8);
      zoom.textContent = perto ? 'Ver inteira' : 'Ver de perto';
      folha.tabIndex = perto ? 0 : -1; // as setas do teclado também a rolam
      folha.scrollTo(ate(0, folha.clientWidth), ate(1, folha.clientHeight));
      medir();
    };
    // abre maior do que estava na página; a captura de celular, só até a largura da janela.
    // O PNG foi capturado em escala 2: o tamanho dele é a metade, ou um quarto a mais que na página
    ao('load', img, () => {
      var png = /png$/.test(img.src), l = img.naturalWidth / (png ? 2 : 1), real = Math.max(mini.closest('.browser--celular') ? Math.min(l, innerWidth) : l, mini.offsetWidth * (png ? 1.25 : 1));
      img.style.setProperty('--perto', real + 'px');
      dlg.removeAttribute('data-perto');
      zoom.hidden = img.offsetWidth > real * 0.95; // inteira ela já está desse tamanho
      mostrar(dePerto && !zoom.hidden);
    });
    ao('click', zoom, () => mostrar(dePerto = !dePerto));
    ao('click', img, (ev) => {
      if (ev.detail < 2 && !zoom.hidden) mostrar(dePerto = !dePerto, onde(ev.clientX, ev.clientY, img));
    });

    ao('click', galleryLinks, (ev) => {
      if (outraAba(ev)) return; // lá, a imagem inteira
      ev.preventDefault();
      items = $$('[data-lightbox]', ev.currentTarget.closest('[data-gallery]'));
      dePerto = true;
      show(items.indexOf(ev.currentTarget));
      if (ev.detail && ev.target.closest('.browser')) ponto = onde(ev.clientX, ev.clientY, mini); // pelo teclado ou pelo rótulo, fica o canto
      dlg.showModal();
      ancora(); // ao fechar, a página rolaria até ela
      if (!saindo) history.pushState('luz', ''); // Voltar fecha a tela, e não o case
    });
    var saindo; // o Voltar dado ao fechar chega depois: a tela reaberta antes dele fica, e só então ganha a entrada
    var volta = () => { // quem avança de novo ou recarrega cai na entrada da tela, sem a tela
      if (saindo && dlg.open) history.pushState('luz', '');
      else if (history.state !== 'luz') dlg.close(); else if (!dlg.open) history.replaceState(null, '');
      saindo = false;
    };
    volta();
    ao('popstate', window, volta);
    ao('close', dlg, () => { if (!dlg.open && !saindo && history.state === 'luz') { saindo = true; history.back(); } }); // o evento chega depois, com a tela talvez já reaberta

    ao('click', parte('close'), () => dlg.close());
    ao('click', voltar, () => show(index - 1));
    ao('click', seguir, () => show(index + 1));
    ao('click', dlg, (ev) => {
      if (ev.target.matches('.lightbox__stage, .lightbox__folha')) dlg.close(); // a caixa em si recebe o clique dado durante a abertura
    });
    ao('keydown', document, (ev) => { // o clique pode tirar o foco do diálogo; na imagem que não cabe, as setas a rolam
      var passo = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
      if (passo && dlg.open && (ev.target !== folha || dlg.hasAttribute('data-cabe'))) { ev.preventDefault(); show(index + passo); }
    });
    var startX = null;
    ao('pointerdown', dlg, (ev) => { startX = folha.contains(ev.target) && !dlg.hasAttribute('data-cabe') ? null : ev.clientX; });
    ao('pointerup', dlg, (ev) => {
      if (startX === null) return;
      var dx = ev.clientX - startX; startX = null;
      if (Math.abs(dx) > 50 && items.length > 1) show(index + (dx < 0 ? 1 : -1));
    });
  }

  /* --- filas de filtros ---
     Rolam de lado em tela estreita: o botão tocado ou em foco entra inteiro. No focus, a fila
     correria sob o dedo, e o toque se perderia. */
  function trazer(b) {
    var fila = b.parentNode, f = area(fila), r = area(b);
    fila.scrollLeft += Math.max(0, r.right + 56 - f.right) + Math.min(0, r.left - 20 - f.left);
  }
  ao('keyup click', $$('.filters button'), (ev) => trazer(ev.currentTarget));

  /* --- filtros de projetos --- */
  var grid = $('[data-projects]');
  if (grid) {
    var cards = $$('[data-category]', grid), buttons = $$('[data-filter]'), search = $('[data-search]'), counter = $('[data-count]'), cat = 'todos';
    var norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    // permissões, imagens, painéis, gestores e relatórios, no singular
    var um = (s) => s.replace(/[oa]es\b/g, 'ao').replace(/ns\b/g, 'm').replace(/([aeou])is\b/g, '$1l').replace(/([rz])es\b/g, '$1').replace(/(\w{3})s\b/g, '$1');
    // Em destaque e Outros módulos: o subtítulo some quando nenhum cartão dele fica
    var grupos = $$('h2', grid).map((h, i) => [h].concat(cards.filter((c) => c.matches('.project-card--destaque') === !i)));
    cards.forEach((c) => {
      // data-base: o que roda a plataforma vale para todos
      c._tec = (c.dataset.tec + ', ' + grid.dataset.base).split(', ');
      c._text = [c.textContent, c.dataset.tags].concat(c._tec).join(' ');
      c._chips = $('.chips', c).innerHTML;
    });

    var apply = () => {
      var shown = 0, q = norm(search.value).trim(), livre = cat === 'todos' && !q;
      // cada palavra digitada, ou o singular dela, é o começo de uma do cartão: "ia" não acha "denúncia"
      var palavras = q.split(/\s+/).map((p) => new RegExp('(^|[^a-z0-9])(' + [p, um(p)].map((x) => x.replace(/\W/g, '\\$&')).join('|') + ')'));
      var casa = (texto) => palavras.every((p) => p.test(norm(texto) + ' ' + um(norm(texto))));
      cards.forEach((c) => {
        var ok = (cat === 'todos' || c.dataset.category === cat) && casa(c._text + ' ' + c.textContent); // o texto da tela pode ser uma tradução
        c.hidden = !ok;
        if (ok) shown++;
        // quem busca uma tecnologia a lê no cartão
        $('.chips', c).innerHTML = q && c._tec.filter(casa).join(', ') || c._chips;
      });
      grupos.forEach((g) => { g[0].hidden = g.every((c, i) => !i || c.hidden); });
      // primeiro quem tem a palavra no nome, e o grupo dele; na mesma ordem nada se move, e o foco fica
      var noNome = (c) => c.matches('article') && casa($('h3', c).textContent), antes = (a, b) => noNome(b) - noNome(a);
      var ordem = [...grupos].sort((a, b) => b.some(noNome) - a.some(noNome)).flatMap((g) => [g[0], ...g.slice(1).sort(antes)]);
      if (ordem.some((c, i) => c !== grid.children[i])) grid.append(...ordem);
      buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.filter === cat));
      counter.textContent = `Mostrando ${shown} de ${cards.length} cases`;
      counter.classList.toggle('visually-hidden', livre);
      grid.toggleAttribute('data-filtrada', !livre);
      $('[data-empty]').hidden = shown > 0;
    };

    var fromHash = () => {
      // outras âncoras (a de "Voltar ao topo") não mexem no filtro
      if (location.hash.length < 2 || /^#(cat|busca)=/.test(location.hash)) {
        var m = location.hash.match(/cat=([\w-]+)/), b = location.hash.match(/busca=([^&]+)/);
        cat = m && $('[data-filter="' + m[1] + '"]') ? m[1] : 'todos';
        if (b) try { search.value = decodeURIComponent(b[1]); } catch { search.value = ''; }
      }
      apply(); // quem volta a esta página encontra a busca como deixou
      if (cat !== 'todos') trazer($('[data-filter="' + cat + '"]'));
    };

    ao('click', buttons, (ev) => {
      cat = ev.currentTarget.dataset.filter;
      ancora(cat === 'todos' ? '' : '#cat=' + cat);
      varrer(apply, 'data-filtrando');
    });
    // a busca olha todos os temas; um tema escolhido depois restringe
    var procurar = () => {
      cat = 'todos';
      if (location.hash) ancora();
      trazer(buttons[0]);
      apply();
    };
    ao('input', search, procurar);
    ao('keydown', search, (ev) => { if (ev.key === 'Enter') search.blur(); }); // guarda o teclado do celular
    // quem copia o endereço leva a busca, como já leva o filtro
    ao('change', search, () => { if (search.value) ancora('#busca=' + encodeURIComponent(search.value)); });
    ao('click', $('[data-clear]'), () => {
      search.value = '';
      procurar();
      buttons[0].focus(); // o botão some com o aviso, e o foco cairia no começo da página
    });
    ao('hashchange pageshow', window, fromHash);
    fromHash();
  }

  /* --- troca de página ---
     Só uma capa viaja: a do destino ou, voltando à lista, a desta página. O nome dela fica no
     sessionStorage, para o script do <head> da próxima. */
  ao('pageswap', window, (ev) => {
    if (!ev.viewTransition || !ev.activation) return;
    var para = (/([\w-]+)\.html/.exec(ev.activation.entry.url) || [])[1];
    var naTela = (el) => { var r = area(el); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
    var capas = (para === 'projects' ? $$('.case-hero__cover .browser') : para ? $$('[style*="capa-' + para + '"]') : []).filter(naTela);
    var capa = capas.find((el) => el.matches(':hover')) || capas.pop();
    $$('[data-viaja]').forEach((el) => el.removeAttribute('data-viaja'));
    if (capa) capa.setAttribute('data-viaja', '');
    root.setAttribute('data-troca', '');
    try { sessionStorage.setItem('capa', capa ? /capa-([\w-]+)/.exec(capa.getAttribute('style'))[1] : ''); } catch {}
  });

  // Sinal para o script do <head>: sem ele, a classe "js" sai no load. Com ficha.js, é ele quem dá.
  if (!$('script[src$="ficha.js"]')) root.setAttribute('data-pronto', '');
})();
