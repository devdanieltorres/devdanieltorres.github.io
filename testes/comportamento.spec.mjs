/* Comportamento: o que o visitante faz e o que acontece quando algo falha. */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// os totais saem da lista: projeto novo não quebra os testes
const LISTA = readFileSync('projects.html', 'utf8');
const TOTAL = LISTA.match(/<article class="project-card/g).length;
const PAUSA = 750; // dois cliques em menos de 700 ms, no mesmo ponto, contam como um clique duplo
// dois cliques no mesmo ponto, com o tempo contado dentro da página: com a máquina ocupada, os do Playwright se afastam
const clicarDuasVezes = (page, x, y, ms) => page.evaluate(async ([ponto, pausa]) => {
  const clicar = () => document.elementFromPoint(...ponto).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: ponto[0], clientY: ponto[1] }));
  clicar();
  await new Promise((ok) => setTimeout(ok, pausa));
  clicar();
}, [[x, y], ms]);
const DE = (cat) => LISTA.split(`data-category="${cat}"`).length - 1;

test.describe('robustez', () => {
  const visivel = (page) => page.locator('#experiencia .job').first().evaluate((e) => getComputedStyle(e).opacity);

  test('o conteúdo aparece se o main.js não carregar', async ({ page }) => {
    await page.route('**/main.js', (r) => r.abort());
    await page.goto('/index.html');
    await expect.poll(() => visivel(page)).toBe('1');
  });

  test('sem o ficha.js, a home fica na versão pronta, e não pela metade', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.route('**/ficha.js', (r) => r.abort());
    await page.goto('/index.html');
    await expect(page.locator('html')).not.toHaveClass(/\bjs\b/);
    await expect(page.locator('.convite')).toBeHidden(); // o campo não faria nada
    await expect(page.locator('.corrida__saldo b').last()).toBeVisible();
    await page.goto('/controle-quadro.html'); // página que não usa o ficha.js: segue inteira
    await expect(page.locator('html')).toHaveAttribute('data-pronto', '');
  });

  test('o conteúdo aparece sem JavaScript', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('/index.html');
    await expect(page.locator('#experiencia .job').first()).toHaveCSS('opacity', '1');
    await ctx.close();
  });

  test('sem JavaScript, somem os controles que dependem dele', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } });
    const page = await ctx.newPage();
    for (const [url, seletor] of [
      ['/index.html', '[data-theme-toggle], [data-menu-open], [data-copy], [data-convite], [data-perfil], [data-assinar], [data-erp-botao]'],
      ['/projects.html', '.filters, [data-search]'],
      ['/estoque-epi.html', '[data-disputa-botao]'],
      ['/integracao-erp.html', '[data-erp-botao]'],
      ['/cadastro-assinatura.html', '[data-assinar]'],
      ['/curriculo.html', '[data-print]'],
    ]) {
      await page.goto(url);
      const alvos = await page.locator(seletor).all();
      expect(alvos.length, url).toBeGreaterThan(0);
      for (const alvo of alvos) await expect(alvo, url).toBeHidden();
    }
    await expect(page.getByRole('link', { name: /PDF/ }).first()).toBeVisible();
    await ctx.close();
  });

  test('abre direto do disco (file://) com estilo e script', async ({ page }) => {
    const erros = [];
    page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    // com a máquina ocupada o navegador estima a rede como 3g, e aí o site não pede a luz do retrato
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ effectiveType: '4g', saveData: false }) }));
    await page.goto(pathToFileURL('index.html').href);
    // o preload de fonte é recusado em file://, mas a fonte chega pelo CSS (fonts.check() diria sim até para fonte inexistente)
    await expect.poll(() => page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')))).toContain('Special Gothic');
    // sem worker em file://, a luz do retrato liga na própria página, com as texturas em data:
    await expect.poll(() => page.evaluate(() => typeof window.RETRATO_MAPAS)).toBe('object');
    await expect(page.locator('html')).toHaveAttribute('data-pronto', '');
    await expect(page.locator('.brand__mark').first()).toHaveCSS('display', 'grid');
    expect(erros.filter((e) => !/fontes\/|ERR_FAILED/.test(e))).toEqual([]);
  });

  test('nada se move sozinho com movimento reduzido', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  });
});

test.describe('interações', () => {
  test('o tema alterna e fica salvo', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: 'Ativar tema escuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.goto('/projects.html');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Ativar tema claro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    // a lista é escura nos dois temas: sem o aviso, o botão pareceria quebrado
    await expect(page.getByRole('status')).toContainText('Tema claro ligado');
  });

  test('o tema trocado em outra aba vale nesta', async ({ page, context }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/projects.html');
    const outra = await context.newPage();
    await outra.setViewportSize({ width: 1440, height: 900 });
    await outra.goto('/curriculo.html');
    const antes = await page.locator('html').getAttribute('data-theme');
    await outra.locator('[data-theme-toggle]:visible').first().click();
    await expect(outra.locator('html')).not.toHaveAttribute('data-theme', antes);
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', antes);
  });

  test('nas páginas internas, o cabeçalho diz a função embaixo do nome, sem crescer', async ({ page }) => {
    for (const [largura, texto] of [[390, 'full-stack PHP'], [820, 'full-stack PHP'], [960, 'Desenvolvedor full-stack PHP'], [1024, 'Desenvolvedor full-stack PHP']]) {
      await page.setViewportSize({ width: largura, height: 800 });
      await page.goto('/estoque-epi.html');
      const funcao = page.locator('.site-header .brand__funcao'), nome = page.locator('.site-header .brand__text');
      expect((await funcao.innerText()).trim(), String(largura)).toMatch(new RegExp(`^${texto}$`, 'i'));
      const [a, b, topo] = [await nome.boundingBox(), await funcao.boundingBox(), await page.locator('.site-header').boundingBox()];
      expect(b.y, String(largura)).toBeGreaterThanOrEqual(a.y + a.height - 2);
      expect(b.y + b.height).toBeLessThanOrEqual(topo.y + topo.height);
      expect(topo.height).toBeLessThanOrEqual(65);
      const vizinho = await page.locator('.site-header :is(nav, .btn, button):visible').first().boundingBox();
      expect(b.x + b.width).toBeLessThan(vizinho.x);
    }
    await page.goto('/index.html'); // na home, a função já está na abertura
    await expect(page.locator('.site-header .brand__funcao')).toBeHidden();
  });

  test('onde a troca de tema não se vê, um aviso diz onde ela vale', async ({ page }) => {
    const aviso = page.getByRole('status');
    // com papel na janela, a mudança fala por si
    await page.goto('/index.html#experiencia');
    await expect(page.locator('#experiencia h2')).toBeInViewport();
    await page.getByRole('button', { name: 'Ativar tema escuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(aviso).toHaveText('');
    // no alto da home só há palco
    await page.goto('/index.html');
    await page.getByRole('button', { name: 'Ativar tema claro' }).click();
    await expect(aviso).toHaveText('Tema claro ligado. Vale nas áreas claras.');
    await expect(aviso).toBeInViewport();
    // é uma dica do botão: não cobre o campo, os botões nem os dados da abertura
    for (const [width, height] of [[1440, 900], [1366, 650], [1024, 640], [820, 1180]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      await page.locator('.site-header [data-theme-toggle]').click();
      await expect(aviso).toBeInViewport({ ratio: 1 });
      const cobertos = await aviso.evaluate((el) => {
        const a = el.getBoundingClientRect();
        return [...document.querySelectorAll('.abertura :is(h1, .campos, a, input, button), .site-header :is(a, button)')]
          .filter((e) => { const b = e.getBoundingClientRect(); return b.left < a.right && b.right > a.left && b.top < a.bottom - 2 && b.bottom > a.top + 2; }).map((e) => e.textContent.trim() || e.tagName);
      });
      expect(cobertos, `${width} × ${height}`).toEqual([]);
    }
    // com o menu do celular aberto, o aviso sai na frente dele
    await page.setViewportSize({ width: 390, height: 800 });
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await menu.getByRole('button', { name: 'Ativar tema escuro' }).click();
    await expect(menu.getByRole('status')).toContainText('Tema escuro ligado');
    await expect(page.locator('html')).not.toHaveAttribute('data-salto'); // as faixas da troca já passaram
    await menu.getByRole('link', { name: 'PDF do currículo' }).click({ trial: true, timeout: 1000 }); // sem cobrir os botões
  });

  test('o menu do celular abre, navega e fecha', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/index.html');
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await expect(menu).toBeVisible();
    await menu.getByRole('link', { name: 'Experiência' }).click();
    await expect(menu).toBeHidden();
    await expect(page).toHaveURL(/#experiencia$/);
  });

  test('o menu do celular cabe na tela estreita, com letra grande e deitada, com os contatos à vista', async ({ browser, baseURL }) => {
    for (const [width, height, letra] of [[390, 664, 16], [320, 568, 16], [360, 640, 24], [667, 331, 16], [568, 320, 16]]) {
      const ctx = await browser.newContext({ baseURL, viewport: { width, height }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), onde = `${width} × ${height}, letra de ${letra} px`;
      await (await ctx.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: letra } });
      await page.goto('/curriculo.html');
      await page.getByRole('button', { name: 'Abrir menu' }).tap();
      const menu = page.getByRole('dialog', { name: 'Menu' });
      for (const nome of ['LinkedIn', 'GitHub', 'E-mail', 'WhatsApp']) await expect(menu.getByRole('link', { name: nome }), `${onde}: ${nome}`).toBeVisible();
      const [direita, rola] = await menu.evaluate((d) => [Math.max(...[...d.querySelectorAll('a, button')].map((e) => e.getBoundingClientRect().right)), d.scrollHeight - d.clientHeight]);
      expect(direita, `${onde}: nada sai pela direita`).toBeLessThanOrEqual(width);
      if (letra === 16) expect(rola, `${onde}: cabe sem rolar`).toBe(0);
      await ctx.close();
    }
  });

  test('salto longo abre direto no destino, e o "voltar" do navegador devolve o lugar', async ({ page }) => {
    await page.goto('/index.html');
    await page.evaluate(() => { window.paradas = new Set(); addEventListener('scroll', () => window.paradas.add(Math.round(scrollY))); });
    const topo = (id) => page.evaluate((i) => Math.round(document.getElementById(i).getBoundingClientRect().top), id);
    for (const vez of ['primeira', 'com o endereço já em #contato']) {
      await page.locator('.nav').getByRole('link', { name: 'Contato' }).click();
      await expect.poll(async () => Math.abs(await topo('contato')), { message: vez }).toBeLessThan(120);
      await expect(page.locator('html')).not.toHaveAttribute('data-salto');
      await expect(page).toHaveURL(/#contato$/);
      if (vez === 'primeira') {
        // a rolagem não passa pelas cenas do meio
        expect(await page.evaluate(() => window.paradas.size)).toBeLessThan(4);
        await page.goBack();
        await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(50);
        await page.goForward();
        await expect.poll(async () => Math.abs(await topo('contato'))).toBeLessThan(120);
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      }
    }
    // o teclado continua de onde a página parou, e não do menu
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement.closest('#contato'))).toBe(true);
  });

  test('no celular, a âncora chega com o cabeçalho à vista e a seção encostada nele', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/index.html');
    const raiz = page.locator('html'), cabecalho = page.locator('.site-header');
    const chegou = async (id, respiro) => {
      await expect(raiz).not.toHaveAttribute('data-salto');
      await expect(raiz).not.toHaveAttribute('data-suave');
      await expect(cabecalho, id).toBeInViewport({ ratio: 1 });
      const vao = await page.evaluate((i) => document.getElementById(i).getBoundingClientRect().top - document.querySelector('.site-header').getBoundingClientRect().bottom, id);
      expect(Math.abs(vao - respiro), `${id}: vão de ${vao} px`).toBeLessThan(1);
    };
    // Sobre está longe do contato e abre em um salto; dela até Experiência é perto, e a página rola
    for (const [secao, id, respiro] of [['Contato', 'contato', 0], ['Sobre', 'sobre', 356], ['Experiência', 'experiencia', 20]]) {
      await page.getByRole('button', { name: 'Abrir menu' }).click();
      await page.getByRole('dialog').getByRole('link', { name: secao }).click();
      await chegou(id, respiro); // área escura encosta; o papel deixa um respiro, e Sobre deixa à vista o rosto na luz, logo acima
      if (id === 'sobre') {
        expect(await page.locator('.virada__dia img').evaluate((img) => {
          const r = img.getBoundingClientRect();
          return Math.min(r.bottom, innerHeight) - Math.max(r.top, document.querySelector('.site-header').getBoundingClientRect().bottom);
        }), 'altura do retrato à vista').toBeGreaterThan(300);
      }
    }
    // link no meio do texto, com o cabeçalho escondido pela rolagem
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect(cabecalho).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => scrollTo({ top: 3000, behavior: 'instant' })); // um salto não esconde o cabeçalho; descer, sim
    await expect(cabecalho).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => scrollBy({ top: 200, behavior: 'instant' }));
    await expect(cabecalho).not.toBeInViewport();
    await page.locator('.abertura a[href="#contato"]').evaluate((a) => a.click());
    await chegou('contato', 0);
  });

  test('no celular, quem chega pelo endereço antigo #projetos lê o título inteiro', async ({ page }) => {
    for (const [width, height] of [[320, 568], [390, 664], [600, 900]]) {
      await page.setViewportSize({ width, height });
      await page.goto('about:blank');
      await page.goto('/index.html#projetos');
      const vao = () => page.evaluate(() => document.querySelector('#projetos h2').getBoundingClientRect().top - document.querySelector('.site-header').getBoundingClientRect().bottom);
      await expect.poll(vao, `${width} px`).toBeLessThan(80);
      await expect(page.locator('.site-header')).toBeInViewport({ ratio: 1 });
      expect(await vao(), `${width} px`).toBeGreaterThan(10);
    }
  });

  test('endereço errado: a saída fica à vista também em janela baixa', async ({ page }) => {
    for (const [width, height] of [[1366, 650], [1280, 600], [844, 390], [390, 664], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/404.html');
      for (const nome of ['Ir para o início', 'Ver projetos']) await expect(page.getByRole('link', { name: nome }), `${nome}, ${width} × ${height}`).toBeInViewport({ ratio: 1 });
    }
  });

  test('copiar o telefone ou o e-mail diz o que foi copiado, e o aviso fica fora da tela até lá', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.clock.install();
    await page.goto('/index.html');
    // relógio parado: o aviso some sozinho em 2,2 s e o teste não pode depender da velocidade da máquina
    await page.clock.pauseAt(Date.now() + 60_000);
    const aviso = page.getByRole('status');
    await expect(aviso).not.toBeInViewport();
    for (const nome of ['Copiar número', 'Copiar e-mail']) {
      const botao = page.getByRole('button', { name: nome }), valor = await botao.getAttribute('data-copy');
      await botao.click();
      await expect(aviso).toHaveText(valor + ' copiado');
      await expect(aviso).toBeInViewport();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(valor);
    }
  });

  test('no celular, o currículo oferece salvar o contato; no computador, imprimir', async ({ page }) => {
    const salvar = page.getByRole('link', { name: 'Salvar contato' }), imprimir = page.getByRole('button', { name: 'Imprimir' });
    for (const [width, cabe, some] of [[390, salvar, imprimir], [1280, imprimir, salvar]]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/curriculo.html');
      await expect(cabe, `${width} px`).toBeVisible();
      await expect(some, `${width} px`).toBeHidden();
    }
    await page.setViewportSize({ width: 390, height: 700 });
    const [arquivo] = await Promise.all([page.waitForEvent('download'), salvar.click()]);
    expect(arquivo.suggestedFilename()).toBe('Daniel-Torres.vcf');
  });

  test('onde há mouse, o botão de copiar fica ao lado do que ele copia', async ({ page }) => {
    for (const width of [960, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/index.html');
      for (const nome of ['Copiar número', 'Copiar e-mail']) {
        const vao = await page.getByRole('button', { name: nome }).evaluate((b) => { const r = document.createRange(); r.selectNodeContents(b.previousElementSibling); return b.getBoundingClientRect().left - r.getBoundingClientRect().right; });
        expect(vao, `${nome}, ${width} px`).toBeLessThan(32);
      }
    }
  });

  test('no computador, o Sobre, a Trajetória e a Stack dividem as mesmas duas colunas', async ({ page }) => {
    for (const width of [1366, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/index.html');
      for (const coluna of [['.job h3', '.pilha__areas .chips'], ['.registro', '.job .list', '.pilha__dica']]) {
        const x = await page.evaluate((alvos) => alvos.map((s) => Math.round(document.querySelector(s).getBoundingClientRect().left)), coluna);
        expect(Math.max(...x) - Math.min(...x), `${width} px, ${coluna}: ${x}`).toBeLessThan(3);
      }
    }
  });

  test('o escurecimento automático do navegador não mexe nas cores do site', async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const parada = async () => { // a captura só vale quando a página para de mudar
      for (let antes, agora = await page.screenshot(); ; antes = agora, agora = await page.screenshot()) if (antes?.equals(agora)) return agora; else await page.waitForTimeout(100);
    };
    for (const pagina of ['/index.html#sobre', '/banco-horas.html#solucao']) {
      const fotos = [];
      for (const enabled of [false, true]) {
        await cdp.send('Emulation.setAutoDarkModeOverride', { enabled });
        await page.goto('about:blank');
        await page.goto(pagina);
        await expect(page.locator('html')).toHaveAttribute('data-pronto', '');
        await page.evaluate(() => document.fonts.ready);
        fotos.push(await parada());
      }
      expect(fotos[0].equals(fotos[1]), pagina).toBe(true);
    }
  });

  test('a ampliação de imagens funciona pelo teclado', async ({ page }) => {
    await page.goto('/psicosocial.html');
    const telas = page.locator('#telas [data-lightbox]'), caixa = page.locator('.lightbox'), total = await telas.count();
    for (const tela of await telas.all()) await expect(tela).toHaveAccessibleName(/Ampliar/); // o que está escrito nela faz parte do nome
    await telas.first().press('Enter');
    await expect(caixa).toContainText('1 / ' + total);
    await page.keyboard.press('ArrowRight');
    await expect(caixa).toContainText('2 / ' + total);
    await expect(caixa).toHaveRole('dialog');
    await expect(caixa).toHaveAccessibleName(await telas.nth(1).getAttribute('data-caption')); // o nome da janela é a legenda da tela aberta
    // de perto a tela passa da janela: com o foco nela, as mesmas setas a percorrem
    const folha = caixa.locator('.lightbox__folha');
    await expect.poll(() => folha.evaluate((f) => f.scrollWidth - f.clientWidth)).toBeGreaterThan(100);
    const antes = await folha.evaluate((f) => f.scrollLeft);
    await folha.focus();
    expect(await caixa.locator('.lightbox__stage').evaluate((e) => getComputedStyle(e, '::after').borderTopWidth)).toBe('3px'); // o contorno do foco fica por dentro: por fora, a janela o cortaria
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => folha.evaluate((f) => f.scrollLeft)).toBeGreaterThan(antes);
    await expect(caixa).toContainText('2 / ' + total);
    await caixa.getByRole('button', { name: 'Ver inteira' }).press('Enter');
    await expect(caixa.locator('img')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(caixa).toBeHidden();
  });

  test('o botão Voltar do navegador fecha a tela aberta, e só depois sai do case', async ({ page }) => {
    await page.goto('/projects.html');
    await page.goto('/estoque-epi.html');
    const caixa = page.locator('.lightbox'), conta = caixa.locator('.lightbox__count');
    const abrir = async () => { await page.locator('#telas [data-lightbox]').first().press('Enter'); await expect.poll(() => caixa.evaluate((d) => d.open && d.getAnimations().length)).toBe(0); };
    await abrir();
    await page.waitForTimeout(550); // passado o tempo de um clique duplo
    await caixa.locator('img').click(); // mostra a tela inteira e leva o foco para ela, mas as setas seguem trocando de tela
    await expect(caixa.getByRole('button', { name: 'Ver de perto' })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(conta).toHaveText(/^2 \//);
    await page.goBack();
    await expect(caixa).toBeHidden();
    await expect(page).toHaveURL(/estoque-epi\.html$/);
    // fechada pelo botão ou pelo teclado, não deixa uma volta a mais
    for (const fechar of [() => caixa.getByRole('button', { name: 'Fechar' }).press('Enter'), () => page.keyboard.press('Escape')]) {
      await abrir();
      await fechar();
      await expect(caixa).toBeHidden();
      await expect.poll(() => page.evaluate(() => history.state)).toBeNull();
    }
    await page.goBack();
    await expect(page).toHaveURL(/projects\.html$/);
    // quem avança passa pela entrada da tela, que já não está aberta; dali, tudo se repete
    await page.goForward();
    await page.goForward();
    await expect(caixa).toBeHidden();
    await abrir();
    await page.goBack();
    await expect(caixa).toBeHidden();
  });

  // fechar volta uma entrada no histórico; com a âncora no endereço, o navegador rolava até ela
  for (const [onde, width, height] of [['no computador', 1440, 900], ['no celular', 390, 664]]) {
    test(`${onde}, fechar a tela ampliada deixa a página onde estava, mesmo para quem veio pelo atalho`, async ({ page }) => {
      const caixa = page.locator('.lightbox'), raiz = page.locator('html');
      const fechar = { botão: () => caixa.getByRole('button', { name: 'Fechar' }).click(), Esc: () => page.keyboard.press('Escape'), Voltar: () => page.goBack() };
      await page.setViewportSize({ width, height });
      for (const [nome, fecha] of Object.entries(fechar)) {
        await page.goto('about:blank'); // só a primeira tela depois de abrir a página saltava
        await page.goto('/estoque-epi.html');
        await page.locator('.case-hero__atalho').first().click();
        await expect(page).toHaveURL(/#desafios$/);
        await expect(raiz).not.toHaveAttribute('data-salto');
        await expect(raiz).not.toHaveAttribute('data-suave');
        const link = page.locator('#telas [data-lightbox]').nth(2);
        await link.evaluate((a) => a.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await link.press('Enter');
        await expect.poll(() => caixa.evaluate((d) => d.open && d.getAnimations().length)).toBe(0);
        const antes = await page.evaluate(() => scrollY);
        await page.waitForTimeout(550); // passado o tempo de um clique duplo
        await fecha();
        await expect(caixa).toBeHidden();
        await page.waitForTimeout(300);
        expect(Math.abs(await page.evaluate(() => scrollY) - antes), nome).toBeLessThan(2);
        await expect(link, nome).toBeFocused();
      }
    });
  }

  test('ampliar mostra a tela maior do que na página, e o clique alterna com ela inteira', async ({ page }) => {
    const caixa = page.locator('.lightbox'), imagem = caixa.locator('img'), folha = caixa.locator('.lightbox__folha');
    const largura = (alvo) => alvo.evaluate((i) => i.offsetWidth);
    for (const [width, height] of [[1440, 900], [768, 1024]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/integracao-erp.html');
      for (const i of [0, 2]) { // a que vai até a borda e uma recortada
        const onde = `${width} × ${height}, tela ${i + 1}`, link = page.locator('#telas [data-lightbox]').nth(i), naPagina = await largura(link.locator('img'));
        await link.press('Enter');
        await expect.poll(() => caixa.evaluate((d) => d.getAnimations().length)).toBe(0); // a caixa abre da esquerda para a direita
        await expect.poll(() => largura(imagem), onde).toBeGreaterThan(naPagina);
        // começa no canto do pedaço que a página mostrava
        const [x, y] = await link.locator('.browser').evaluate((q) => {
          const a = q.getBoundingClientRect(), b = q.querySelector('img').getBoundingClientRect();
          return [(a.left - b.left) / b.width, (a.top - b.top) / b.width];
        });
        const rolagem = () => folha.evaluate((f) => ({ x: f.scrollLeft, y: f.scrollTop, sobraX: f.scrollWidth - f.clientWidth, sobraY: f.scrollHeight - f.clientHeight }));
        const r = await rolagem(), l = await largura(imagem);
        expect(Math.abs(r.x - Math.min(x * l, r.sobraX)), onde).toBeLessThan(3);
        expect(Math.abs(r.y - Math.min(y * l, r.sobraY)), onde).toBeLessThan(3);

        await page.waitForTimeout(550); // passado o tempo de um clique duplo
        await page.mouse.click(width / 2, height / 2);
        await expect(caixa.getByRole('button', { name: 'Ver de perto' }), onde).toBeVisible();
        await expect(imagem, onde).toBeInViewport({ ratio: 1 });
        // as setas não cobrem a tela
        const [tela, seta] = [await imagem.boundingBox(), await caixa.getByRole('button', { name: 'Próxima imagem' }).boundingBox()];
        expect(seta.y, onde).toBeGreaterThanOrEqual(tela.y + tela.height);
        // o ponto clicado vai para o meio da janela, até onde a tela alcança
        await page.mouse.click(tela.x + tela.width * 0.7, tela.y + tela.height * 0.6);
        await expect(caixa.getByRole('button', { name: 'Ver inteira' })).toBeVisible();
        const s = await rolagem(), meio = await folha.evaluate((f) => f.clientWidth / 2);
        expect(Math.abs(s.x - Math.min(0.7 * l - meio, s.sobraX)), onde).toBeLessThan(6);
        await page.keyboard.press('Escape');
        await expect(caixa).toBeHidden();
        await page.waitForTimeout(550);
      }
    }
  });

  for (const [width, height] of [[1440, 900], [1024, 768], [768, 1024], [390, 664], [844, 390]]) {
    test(`a tela abre mostrando o ponto clicado, e pelo rótulo "Ampliar", o canto do recorte (${width} × ${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/canal-denuncias.html');
      const caixa = page.locator('.lightbox'), folha = caixa.locator('.lightbox__folha');
      const abrir = async (x, y, onde) => {
        await page.mouse.click(x, y);
        await expect.poll(() => caixa.evaluate((d) => d.open && d.querySelector('img').complete && d.getAnimations().length), onde).toBe(0);
      };
      const fechar = async () => {
        await page.keyboard.press('Escape');
        await expect(caixa).toBeHidden();
        await page.waitForTimeout(500); // o próximo clique não pode parecer o segundo de um clique duplo
      };
      for (const [i, fx, fy] of [[0, 0.06, 0.1], [0, 0.94, 0.9], [2, 0.9, 0.85]]) {
        const onde = `tela ${i + 1}, clique em ${fx}, ${fy}`, quadro = page.locator('#telas [data-lightbox] .browser').nth(i);
        // o ponto vai para o meio da janela; as frações são da largura da imagem inteira
        const [cx, cy, x, y] = await quadro.evaluate((q, [fx, fy]) => {
          const r = q.getBoundingClientRect();
          scrollBy({ top: r.top + r.height * fy - innerHeight / 2, behavior: 'instant' });
          const a = q.getBoundingClientRect(), b = q.querySelector('img').getBoundingClientRect(), p = [a.left + a.width * fx, a.top + a.height * fy];
          return [...p, (p[0] - b.left) / b.width, (p[1] - b.top) / b.width];
        }, [fx, fy]);
        await abrir(cx, cy, onde);
        const naJanela = await folha.evaluate((f, [x, y]) => {
          const i = f.querySelector('img').getBoundingClientRect(), v = f.getBoundingClientRect();
          return [(i.left + x * i.width - v.left) / v.width, (i.top + y * i.width - v.top) / v.height];
        }, [x, y]);
        for (const p of naJanela) { expect(p, onde).toBeGreaterThanOrEqual(0); expect(p, onde).toBeLessThanOrEqual(1); }
        await fechar();
      }
      const link = page.locator('#telas [data-lightbox]').nth(2);
      const [rx, ry, canto] = await link.evaluate((a) => {
        scrollBy({ top: a.getBoundingClientRect().bottom - innerHeight / 2, behavior: 'instant' });
        const r = a.getBoundingClientRect(), q = a.querySelector('.browser').getBoundingClientRect(), b = a.querySelector('img').getBoundingClientRect();
        return [r.right - 20, r.bottom + 22, (q.left - b.left) / b.width];
      });
      await abrir(rx, ry, 'rótulo');
      const [de, ate] = await folha.evaluate((f, canto) => [f.scrollLeft, Math.min(canto * f.querySelector('img').offsetWidth, f.scrollWidth - f.clientWidth)], canto);
      expect(Math.abs(de - ate)).toBeLessThan(3);
    });
  }

  test('em nenhuma janela a tela aberta fica menor do que na página', async ({ page }) => {
    const caixa = page.locator('.lightbox');
    for (const [width, height] of [[390, 664], [375, 553], [667, 331], [320, 256]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/documentos-folha.html');
      const links = page.locator('#telas [data-lightbox]');
      for (let i = 0; i < await links.count(); i++) { // recortes de computador e captura de celular
        const onde = `${width} × ${height}, tela ${i + 1}`, naPagina = await links.nth(i).locator('img').evaluate((e) => e.offsetWidth);
        await links.nth(i).press('Enter');
        await expect.poll(() => caixa.locator('img').evaluate((e) => (e.complete ? e.offsetWidth : 0)), onde).toBeGreaterThanOrEqual(naPagina);
        await expect(caixa.getByRole('button', { name: 'Fechar' }), onde).toBeInViewport({ ratio: 1 });
        await page.keyboard.press('Escape');
        await expect(caixa).toBeHidden();
      }
    }
  });

  test('na ampliação, a barra de rolagem não troca de imagem; com Ctrl, a imagem abre em outra aba', async ({ page, context }) => {
    await page.goto('/integracao-erp.html');
    const caixa = page.locator('.lightbox'), folha = caixa.locator('.lightbox__folha');
    await page.locator('#telas [data-lightbox]').first().press('Enter');
    await expect.poll(() => folha.evaluate((f) => f.scrollWidth > f.clientWidth)).toBe(true);
    await folha.evaluate((f) => { for (const [tipo, clientX] of [['pointerdown', 600], ['pointerup', 200]]) f.dispatchEvent(new PointerEvent(tipo, { clientX, bubbles: true })); });
    await expect(caixa.locator('.lightbox__count')).toHaveText(/^1 \//);
    await page.keyboard.press('Escape');
    await expect(caixa).toBeHidden();
    await page.waitForTimeout(550); // passado o tempo de um clique duplo
    const outra = context.waitForEvent('page');
    await page.locator('#telas [data-lightbox]').first().click({ modifiers: ['Control'] });
    await expect(await outra).toHaveURL(/\.webp$/);
    await expect(caixa).toBeHidden();
  });

  test('o segundo de dois cliques não fecha a imagem, não a reabre nem segue o que está embaixo', async ({ page }) => {
    await page.goto('/estoque-epi.html');
    const caixa = page.locator('.lightbox'), tela = page.locator('#telas [data-lightbox]').first();
    const abrir = async () => { await tela.dblclick(); await expect(caixa).toBeVisible(); await expect.poll(() => caixa.evaluate((d) => d.getAnimations().length)).toBe(0); };
    await abrir();
    await page.waitForTimeout(550); // passado o tempo de um clique duplo
    await expect(caixa).toBeVisible();
    await caixa.getByRole('button', { name: 'Próxima imagem' }).dblclick(); // aqui os dois cliques valem
    await expect(caixa.locator('.lightbox__count')).toHaveText(/^3 \//);
    await caixa.getByRole('button', { name: 'Fechar' }).dblclick();
    await expect(caixa).toBeHidden();
    await expect(page).toHaveURL(/estoque-epi\.html$/);
    await page.waitForTimeout(550);
    await abrir();
    await page.waitForTimeout(550);
    await caixa.getByRole('button', { name: 'Ver inteira' }).click();
    const link = await page.locator('.toc a').first().boundingBox();
    await page.mouse.dblclick(link.x + 20, link.y + link.height / 2); // no fundo, em cima de um link do índice
    await expect(caixa).toBeHidden();
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(/estoque-epi\.html$/);
  });

  test('em janela baixa, a imagem aberta usa a altura toda e a legenda vem depois', async ({ page }) => {
    const caixa = page.locator('.lightbox');
    for (const [width, height] of [[667, 331], [844, 390], [320, 256]]) { // telefone deitado e zoom de 400%
      await page.setViewportSize({ width, height });
      await page.goto('/estoque-epi.html');
      await page.locator('#telas [data-lightbox]').nth(1).press('Enter');
      await expect.poll(() => caixa.locator('.lightbox__folha').evaluate((i) => Math.round(i.getBoundingClientRect().height)), `${width} × ${height}`).toBeGreaterThan(height * 0.95);
      const [imagem, legenda] = await caixa.evaluate((d) => ['.lightbox__folha', '.lightbox__caption'].map((s) => d.querySelector(s).getBoundingClientRect()).map((r) => ({ top: r.top, bottom: r.bottom })));
      expect(legenda.top, `${width} × ${height}`).toBeGreaterThanOrEqual(imagem.bottom);
      await expect(caixa.getByRole('button', { name: 'Fechar' })).toBeInViewport();
      await expect(caixa.locator('.lightbox__count')).toBeInViewport();
      await caixa.evaluate((d) => d.scrollTo(0, d.scrollHeight));
      await expect(caixa.locator('.lightbox__caption')).toBeInViewport({ ratio: 0.6 });
      await expect(caixa.getByRole('button', { name: 'Fechar' })).toBeInViewport({ ratio: 1 });
    }
  });

  test('no celular, a imagem aberta corre com o dedo, troca pelas setas e amplia com dois dedos', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const caixa = page.locator('.lightbox'), folha = caixa.locator('.lightbox__folha');
    const abrir = async (link) => {
      await link.press('Enter');
      await expect.poll(() => caixa.evaluate((d) => d.getAnimations().length)).toBe(0); // a caixa abre da esquerda para a direita
      await expect.poll(() => caixa.locator('img').evaluate((i) => i.complete && i.offsetWidth)).toBeGreaterThan(100);
    };
    const cdp = await ctx.newCDPSession(page);
    // cada dedo vai de um x a outro, na altura do meio da imagem
    const mover = async (...dedos) => {
      const passo = (type, i) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : dedos.map(([de, ate], id) => ({ id, x: de + ((ate - de) * i) / 10, y: 420 })) });
      await passo('touchStart', 0);
      for (let i = 1; i <= 10; i++) await passo('touchMove', i);
      await passo('touchEnd');
    };
    // captura de celular: cabe na janela, então o dedo troca de imagem
    await page.goto('/documentos-folha.html');
    await abrir(page.locator('#telas [data-lightbox]:has(.browser--celular)').first());
    const contador = caixa.locator('.lightbox__count'), escala = () => page.evaluate(() => window.visualViewport.scale);
    await expect(contador).toHaveText('2 / 4');
    await mover([300, 120]);
    await expect(contador).toHaveText('3 / 4');
    await mover([165, 105], [225, 285]);
    await expect.poll(escala).toBeGreaterThan(1.5);
    await mover([300, 120]); // com zoom, o dedo deixa de trocar
    await expect(contador).toHaveText('3 / 4');

    // tela de computador: abre maior que a janela, e o dedo a percorre
    await page.goto('/psicosocial.html');
    expect(await escala()).toBe(1);
    await abrir(page.locator('#telas [data-lightbox]').first());
    const correu = () => folha.evaluate((f) => f.scrollLeft);
    expect(await folha.evaluate((f) => f.scrollWidth / f.clientWidth)).toBeGreaterThan(1.8);
    const inicio = await correu();
    await mover([300, 120]);
    await expect.poll(correu).toBeGreaterThan(inicio + 60);
    // o toque durante a inércia só a interrompe: espera a rolagem parar
    await expect.poll(async () => { const a = await correu(); await page.waitForTimeout(100); return (await correu()) - a; }).toBe(0);
    const total = await page.locator('#telas [data-lightbox]').count();
    await expect(caixa).toContainText('1 / ' + total);
    await caixa.getByRole('button', { name: 'Próxima imagem' }).tap();
    await expect(caixa).toContainText('2 / ' + total);
    // o dedo que erra a seta por pouco ainda troca a imagem, em vez de fechar a caixa
    for (const [nome, qual] of [['Próxima imagem', '3 / '], ['Imagem anterior', '2 / ']]) {
      const s = await caixa.getByRole('button', { name: nome }).boundingBox();
      await page.touchscreen.tap(s.x + s.width / 2, s.y - 12);
      await expect(caixa).toContainText(qual + total);
    }
    await mover([165, 105], [225, 285]);
    await expect.poll(escala).toBeGreaterThan(1.5);
    const esquerda = () => page.evaluate(() => window.visualViewport.offsetLeft);
    const antes = await esquerda();
    await mover([300, 120]); // com zoom, o dedo move a imagem
    await expect.poll(esquerda).toBeGreaterThan(antes + 10);
    await expect(caixa).toContainText('2 / ' + total);
    await ctx.close();
  });

  test('no toque, a página não rola por trás da imagem aberta', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    await page.goto('/recrutamento-selecao.html');
    const caixa = page.locator('.lightbox'), altura = () => page.evaluate(() => Math.round(scrollY));
    await page.locator('#telas [data-lightbox]').first().press('Enter');
    await expect.poll(() => caixa.evaluate((d) => d.getAnimations().length)).toBe(0);
    const antes = await altura();
    expect(antes).toBeGreaterThan(500);
    for (const [de, ate] of [[500, 150], [150, 500]]) {
      for (let i = 0; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ id: 1, x: 195, y: de + ((ate - de) * i) / 10 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(400);
      expect(await altura()).toBe(antes);
    }
    await page.keyboard.press('Escape');
    await expect(caixa).toBeHidden();
    expect(await altura()).toBe(antes);
    await ctx.close();
  });

  test('o tempo de cada emprego conta o mês de entrada e o de saída', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00'));
    await page.goto('/index.html');
    await expect(page.locator('[data-duration-from]')).toHaveText(['3 anos e 2 meses', '1 ano e 6 meses', '11 meses']);
  });

  test('os filtros e a busca de projetos funcionam', async ({ page }) => {
    await page.goto('/projects.html#cat=jornada');
    const visiveis = page.locator('[data-projects] > article:not([hidden])');
    await expect(visiveis).toHaveCount(DE('jornada'));
    await page.getByRole('button', { name: /^Todos/ }).click();
    await expect(visiveis).toHaveCount(TOTAL);
    await page.getByRole('searchbox').fill('termo que não existe');
    await expect(page.locator('[data-empty]')).toBeVisible();
    await page.locator('[data-clear]').click();
    await expect(visiveis).toHaveCount(TOTAL);
    await expect(page.getByRole('button', { name: /^Todos/ })).toBeFocused(); // o botão clicado some com o aviso
    // só a lista é varrida pela luz; o resto da página fica no lugar
    const varreu = page.evaluate(() => new Promise((ok) => {
      const olha = () => {
        const partes = document.getAnimations().map((a) => a.effect.pseudoElement).filter((p) => p?.startsWith('::view-transition-new'));
        if (partes.length) ok(partes); else requestAnimationFrame(olha);
      };
      olha();
    }));
    await page.getByRole('button', { name: /^Plataforma e integrações/ }).click();
    expect(await varreu).toEqual(['::view-transition-new(lista)']);
    await expect(visiveis).toHaveCount(DE('plataforma'));
    // um filtro atrás do outro: as faixas da troca não seguram o segundo clique
    const pessoas = page.getByRole('button', { name: /^Gestão de pessoas/ }), alvo = await pessoas.boundingBox();
    await page.waitForTimeout(800);
    await page.getByRole('button', { name: /^Jornada/ }).click();
    await page.waitForFunction(() => document.getAnimations().some((a) => a.effect.pseudoElement?.startsWith('::view-transition-new')));
    await page.mouse.click(alvo.x + alvo.width / 2, alvo.y + alvo.height / 2);
    await expect(pessoas).toHaveAttribute('aria-pressed', 'true');
  });

  test('no tablet em pé, o menu e os filtros aparecem inteiros, e a busca fecha a última linha deles', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
    const fora = (seletor) => page.locator(seletor).evaluateAll((l) => l.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 1 || r.left < 0 || r.right > innerWidth; }).length);
    for (const [width, height, links] of [[768, 1024, 0], [820, 1180, 5]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/projects.html');
      const onde = `${width} × ${height}`;
      expect(await fora('[data-filter], [data-search]'), onde).toBe(0);
      const [ultimo, busca] = await Promise.all([page.locator('[data-filter]').last().boundingBox(), page.locator('[data-search]').boundingBox()]);
      expect(Math.abs(ultimo.y + ultimo.height / 2 - busca.y - busca.height / 2), onde).toBeLessThan(4);
      expect(busca.x, onde).toBeGreaterThan(ultimo.x + ultimo.width);
      await expect(page.locator('.site-header .nav a:visible'), onde).toHaveCount(links);
    }
    // com o menu inteiro, o cabeçalho fica à vista ao descer, e o último link cabe na janela
    for (const pagina of ['index', 'estoque-epi']) {
      await page.goto(`/${pagina}.html`);
      expect(await fora('.site-header :is(.nav a, .btn, .theme-toggle)'), pagina).toBe(0);
      await page.evaluate(() => new Promise((ok) => { scrollTo({ top: 300, behavior: 'instant' }); requestAnimationFrame(() => { scrollTo({ top: 400, behavior: 'instant' }); setTimeout(ok, 500); }); }));
      expect((await page.locator('.site-header').boundingBox()).y, pagina).toBe(0);
    }
    await ctx.close();
  });

  test('quem aumenta o espaço entre as letras não perde nada do cabeçalho', async ({ page }) => {
    for (const pagina of ['index', 'projects']) {
      await page.goto(`/${pagina}.html`);
      await page.addStyleTag({ content: '* { letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }' });
      for (const width of [800, 960, 1024]) {
        await page.setViewportSize({ width, height: 900 });
        const sobra = await page.locator('.site-header :is(.brand, .nav a, .btn, .theme-toggle)').evaluateAll((l) => l.every((e, i) => { const r = e.getBoundingClientRect(); return r.right <= innerWidth && (!i || r.left >= l[i - 1].getBoundingClientRect().right); }));
        expect(sobra, `${pagina}, ${width} px`).toBe(true);
      }
    }
  });

  test('em monitor grande, o cabeçalho das páginas internas começa e termina com o conteúdo', async ({ page }) => {
    for (const [width, height] of [[1920, 950], [2560, 1300], [3440, 1440]]) {
      await page.setViewportSize({ width, height });
      for (const [pagina, conteudo] of [['projects', '.projects-grid'], ['estoque-epi', 'h1']]) {
        await page.goto(`/${pagina}.html`);
        const [marca, texto] = await page.evaluate((s) => ['.site-header .brand', s].map((x) => document.querySelector(x).getBoundingClientRect().left), conteudo);
        expect(Math.abs(marca - texto), `${pagina}, ${width} px`).toBeLessThan(4);
      }
    }
  });

  test('em monitor grande, nenhuma tela larga do case passa da coluna, da altura da janela ou muito do tamanho do arquivo', async ({ page }) => {
    for (const pagina of ['arquitetura-multicliente', 'cadastro-assinatura', 'recrutamento-selecao', 'assinatura-documentos']) {
      await page.goto(`/${pagina}.html`);
      for (const [width, height] of [[1600, 900], [1920, 950], [2560, 1300]]) {
        await page.setViewportSize({ width, height });
        const telas = await page.locator('#telas .gallery:not(.gallery--pares) > figure:is(.is-wide, :first-child):not(.sangra) .browser').evaluateAll((l) => {
          const coluna = document.querySelector('#telas').getBoundingClientRect().right;
          return l.map((e) => { const r = e.getBoundingClientRect(), i = e.querySelector('img'); return { passa: Math.round(r.right - coluna), alta: Math.round(r.height - innerHeight), escala: +(i.getBoundingClientRect().width / 1900).toFixed(2), celular: e.matches('.browser--celular, .browser--estreita') }; });
        });
        expect(telas.length, pagina).toBeGreaterThan(0);
        const ruins = telas.filter((t) => t.passa > 1 || t.alta > 0 || !t.celular && t.escala > 1.15);
        expect(ruins, `${pagina}, ${width} × ${height}`).toEqual([]);
      }
    }
  });

  test('na solução do recrutamento, a página pública fica ao lado da lista no computador e embaixo dela no celular', async ({ page }) => {
    for (const [width, height, lado] of [[1440, 900, true], [390, 664, false]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/recrutamento-selecao.html');
      const [lista, tela] = await page.locator('#solucao > .list, #solucao .browser').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, fim: r.right, pe: r.bottom }; }));
      expect(tela.x > lista.fim, `${width} px`).toBe(lado);
      expect(tela.y > lista.pe, `${width} px`).toBe(!lado);
      await page.locator('#solucao [data-lightbox]').click();
      await expect(page.locator('.lightbox')).toBeVisible();
      await expect(page.locator('.lightbox__nav--next')).toBeHidden(); // é uma tela só: não há para onde andar
    }
  });

  test('com o mouse, os filtros quebram em linhas: nenhum fica fora da janela', async ({ page }) => {
    for (const width of [610, 720, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/projects.html');
      expect(await page.locator('[data-filter]').evaluateAll((l) => l.filter((b) => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).length), `${width} px`).toBe(0);
    }
  });

  test('a busca acha pelo começo das palavras, em qualquer ordem, e mostra no cartão a tecnologia procurada', async ({ page }) => {
    await page.goto('/projects.html');
    const visiveis = page.locator('[data-projects] > article:not([hidden])'), busca = page.getByRole('searchbox'), vazio = page.locator('[data-empty]');
    const achados = async (termo) => { await busca.fill(termo); return visiveis.locator('h2, h3').allTextContents(); };
    expect(await achados('ia')).toEqual(['Recrutamento e seleção', 'Modernização do PHP 5.6 ao 8.5'].map((t) => expect.stringMatching(t.replace(/\s/g, '\\s')))); // e não "denúncia" ou "gerencial"
    for (const termo of ['integração erp', 'ERP integracao', 'erp sen']) expect(await achados(termo), termo).toEqual([expect.stringContaining('Integração')]);
    expect((await achados('banco horas'))[0]).toContain('Banco'); // o nome vem primeiro; outros cards também falam em banco e em horário
    for (const [termo, nome] of [['multi tenant', 'Arquitetura'], ['php 5.6', 'Modernização'], ['recaptcha', 'Segurança'], ['nr-1', 'Psicossocial']]) expect(await achados(termo), termo).toEqual([expect.stringContaining(nome)]);
    expect(await achados('(')).toEqual([]); // sinal solto não derruba a busca
    // as palavras de quem procura, mesmo quando o site usa outra
    for (const [termo, nome] of [['webservice', 'Integração'], ['ouvidoria', 'Canal'], ['helpdesk', 'Central'], ['proteção individual', 'Estoque'], ['contrato de experiência', 'Modelos'], ['saúde mental', 'Psicossocial']]) expect((await achados(termo))[0], termo).toContain(nome);

    const tecnologias = visiveis.first().locator('.chips'), original = await page.locator('.project-card .chips').evaluateAll((l) => l.map((e) => e.innerHTML));
    await achados('chart.js');
    for (const chips of await visiveis.locator('.chips').allTextContents()) expect(chips).toBe('Chart.js');
    await achados('');
    expect(await page.locator('.project-card .chips').evaluateAll((l) => l.map((e) => e.innerHTML))).toEqual(original);
    await expect(tecnologias).toContainText('Google Gemini');

    // a base da plataforma vale para todos, e o plural acha o mesmo que o singular
    for (const termo of ['php', 'PHP 8', 'codeigniter', 'sql server', 'php 8.5']) expect((await achados(termo)).length, termo).toBe(TOTAL);
    expect(new Set(await visiveis.locator('.chips').allTextContents())).toEqual(new Set(['PHP 8.5'])); // a versão, também no case que só escreve "PHP"
    for (const [varios, um] of [['relatórios', 'relatório'], ['permissões', 'permissão'], ['painéis', 'painel'], ['imagens', 'imagem'], ['gestores', 'gestor']]) {
      const lista = await achados(um);
      expect(lista.length, um).toBeGreaterThan(0);
      expect(await achados(varios), varios).toEqual(lista);
    }
    await busca.press('Enter'); // no celular, guarda o teclado
    await expect(busca).not.toBeFocused();

    // quem digita procura em todos os temas, mesmo com um deles ligado
    await achados('');
    await page.getByRole('button', { name: /^Jornada/ }).click();
    await busca.fill('gemini');
    await expect(visiveis).toHaveCount(1);
    await expect(page.getByRole('button', { name: /^Todos/ })).toHaveAttribute('aria-pressed', 'true');
    await busca.fill('nada disso existe');
    await expect(vazio.getByRole('link', { name: 'Ver competências no currículo' })).toBeVisible();
    await page.getByRole('button', { name: 'Limpar busca' }).click();
    await expect(busca).toHaveValue('');
    await expect(visiveis).toHaveCount(TOTAL);
  });

  test('quem procura pelo nome do projeto o vê primeiro, também na página traduzida; sem busca, a ordem volta', async ({ page }) => {
    await page.goto('/projects.html');
    const visiveis = page.locator('[data-projects] > article:not([hidden])'), busca = page.getByRole('searchbox');
    const nomes = () => visiveis.locator('h3').allTextContents(), ordem = await nomes();
    await busca.fill('ponto');
    const achados = await nomes();
    expect(achados.length).toBeGreaterThan(1);
    expect(achados[0]).toMatch(/^Batidas\sde\sponto$/);
    await busca.fill('');
    expect(await nomes()).toEqual(ordem);
    // o tradutor do navegador troca o texto da página, e não os atributos
    await visiveis.locator('h3 a[href="banco-horas.html"]').evaluate((a) => { a.innerHTML = '<font><font>Time bank</font></font>'; });
    await busca.fill('time bank');
    expect(await nomes()).toEqual(['Time bank']);
  });

  test('em notebook, o filtro deixa ver o começo dos projetos', async ({ page }) => {
    for (const [width, height] of [[1280, 600], [1366, 650], [1920, 720]]) {
      await page.goto('about:blank');
      await page.setViewportSize({ width, height });
      await page.goto('/projects.html');
      await page.getByRole('button', { name: /^Jornada/ }).click();
      await expect(page.locator('html')).not.toHaveAttribute('data-filtrando', /.*/);
      const vista = await page.locator('[data-projects] > article:not([hidden])').first().evaluate((e) => innerHeight - e.getBoundingClientRect().top);
      expect(vista, `${width} × ${height}`).toBeGreaterThan(60);
    }
  });

  test('as tecnologias copiadas da página saem separadas por vírgula', async ({ page }) => {
    const copiado = (seletor) => page.locator(seletor).first().evaluate((e) => { const s = getSelection(); s.selectAllChildren(e); return String(s).trim(); });
    await page.goto('/projects.html');
    expect(await copiado('.chips')).toBe('Google Gemini, API REST');
    await page.goto('/recrutamento-selecao.html');
    expect(await copiado('.facts .chips')).toBe('PHP 8, CodeIgniter, SQL Server, Google Gemini, WhatsApp, OpenAPI');
  });

  test('no celular, o filtro escolhido entra inteiro na tela, sem mover a página', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    const inteiro = (botao) => botao.evaluate((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth - 48; }); // 48 px: o esmaecido da borda
    await page.goto('/projects.html#cat=plataforma');
    await expect.poll(() => inteiro(page.locator('[data-filter="plataforma"]'))).toBe(true);
    await page.goto('/projects.html');
    const filtros = page.locator('[data-filter]');
    await filtros.first().focus();
    for (let i = 0; i < await filtros.count(); i++) {
      if (i) await page.keyboard.press('Tab');
      await expect(filtros.nth(i)).toBeFocused();
      expect(await inteiro(filtros.nth(i)), await filtros.nth(i).textContent()).toBe(true);
    }
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  test('no celular, quem digita na busca vê "Todos" aceso, mesmo vindo do último tema', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto('/projects.html#cat=comunicacao');
    const todos = page.locator('[data-filter="todos"]');
    await expect(page.locator('[data-filter="comunicacao"]')).toBeInViewport({ ratio: 1 });
    await expect(todos).not.toBeInViewport();
    await page.locator('[data-search]').pressSequentially('erp');
    await expect(todos).toHaveAttribute('aria-pressed', 'true');
    await expect(todos).toBeInViewport({ ratio: 1 });
  });

  test('no toque, o filtro cortado na borda responde ao primeiro toque', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), botoes = page.locator('.filters button');
    for (const pagina of ['/projects.html', '/index.html']) {
      await page.goto(pagina);
      const [n, y] = await botoes.evaluateAll((l) => {
        scrollTo({ top: l[0].getBoundingClientRect().top + scrollY - 300, behavior: 'instant' });
        const i = l.findIndex((b) => { const r = b.getBoundingClientRect(); return r.left < innerWidth - 40 && r.right > innerWidth - 40; }), r = l[i].getBoundingClientRect();
        return [i, r.top + r.height / 2];
      });
      await page.waitForTimeout(400); // o cabeçalho some ao descer
      await page.touchscreen.tap(350, y);
      await expect(botoes.nth(n), pagina).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => botoes.nth(n).evaluate((b) => b.getBoundingClientRect().right <= innerWidth - 48), pagina).toBe(true); // e entra inteiro
    }
    await ctx.close();
  });

  test('o segundo de dois toques não vale no que apareceu embaixo do dedo', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
    const duasVezes = async (x, y) => { await clicarDuasVezes(page, x, y, 260); await page.waitForTimeout(700); };
    const meio = async (alvo) => { const r = await alvo.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    // o filtro cortado na borda corre para dentro da tela, e o vizinho fica no lugar dele
    await page.goto('/projects.html');
    const botoes = page.locator('.filters button');
    const [n, x, y] = await botoes.evaluateAll((l) => {
      const i = l.findIndex((b) => { const r = b.getBoundingClientRect(); return r.left < innerWidth - 24 && r.right > innerWidth - 12; }), r = l[i].getBoundingClientRect();
      return [i, Math.min(innerWidth - 14, r.left + 14), r.top + r.height / 2];
    });
    await duasVezes(x, y);
    await expect(botoes.nth(n)).toHaveAttribute('aria-pressed', 'true');
    // "Limpar busca" sai, e no lugar dele aparece um cartão
    await page.goto('/projects.html');
    const busca = page.locator('[data-search]'), limpar = page.locator('[data-clear]');
    await busca.fill('zzzz');
    await limpar.scrollIntoViewIfNeeded();
    await duasVezes(...await meio(limpar));
    await expect(busca).toHaveValue('');
    await expect(page).toHaveURL(/projects\.html$/);
    // o botão do menu fica embaixo do X que o fecha
    const menu = page.locator('#mobile-nav');
    await page.goto('/index.html');
    await duasVezes(...await meio(page.locator('[data-menu-open]')));
    await expect(menu).toBeVisible();
    await page.waitForTimeout(PAUSA);
    await menu.locator('[data-menu-close]').first().tap();
    await expect(menu).toBeHidden();
    await ctx.close();
  });

  test('sem filtro, o primeiro projeto abre a lista em destaque; com filtro, ninguém ocupa a linha toda', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/projects.html');
    const lista = page.locator('[data-projects]'), frase = page.locator('.project-card__frase');
    const naLinha = () => lista.evaluate((l) => [...l.children].filter((a) => a.offsetWidth === l.clientWidth).length);
    await expect(frase).toBeVisible();
    expect(await naLinha()).toBe(1);
    // em nenhuma largura a última fileira termina com um buraco
    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await lista.evaluate((l) => Math.abs(l.getBoundingClientRect().right - l.lastElementChild.getBoundingClientRect().right) < 2), `${width} px`).toBe(true);
    }
    await page.getByRole('button', { name: /^Gestão de pessoas/ }).click(); // a categoria do projeto em destaque
    await expect(lista).toHaveAttribute('data-filtrada', '');
    await expect(frase).toBeHidden();
    expect(await naLinha()).toBe(0);
  });

  test('com filtro, o nome dos projetos se lê na primeira tela, antes da capa', async ({ page }) => {
    for (const tamanho of [{ width: 1440, height: 900 }, { width: 1920, height: 950 }, { width: 390, height: 664 }]) {
      await page.setViewportSize(tamanho);
      await page.goto('/projects.html#cat=jornada');
      const nome = page.locator('.project-card:visible h3').first(), onde = `${tamanho.width} px`;
      await expect(page.locator('.project-card:visible')).toHaveCount(DE('jornada'));
      if (tamanho.width > 700) await expect(nome, onde).toBeInViewport({ ratio: 1 });
      const [texto, capa] = await Promise.all([nome.boundingBox(), page.locator('.project-card:visible img').first().boundingBox()]);
      expect(texto.y + texto.height, onde).toBeLessThan(capa.y);
    }
  });

  test('no celular, a primeira tela da lista já diz o nome do primeiro projeto, e nos cards grandes ele vem antes da capa', async ({ page }) => {
    for (const [width, height] of [[390, 664], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/projects.html');
      await expect(page.locator('.project-card h3').first(), `${width} × ${height}`).toBeInViewport({ ratio: 1 });
      const depois = await page.locator('.project-card:nth-child(-n + 5)').evaluateAll((l) => l.filter((c) => c.querySelector('h3').getBoundingClientRect().bottom > c.querySelector('img').getBoundingClientRect().top).length);
      expect(depois, `${width} × ${height}`).toBe(0);
    }
  });

  test('quem volta do case encontra a busca como deixou', async ({ page }) => {
    const visiveis = page.locator('[data-projects] > article:not([hidden])'), busca = page.getByRole('searchbox');
    await page.goto('/projects.html#busca=PWA');
    await expect(visiveis).toHaveCount(1);
    await busca.fill('banco de horas');
    await expect(visiveis.first()).toContainText('Banco de horas');
    const n = await visiveis.count();
    await visiveis.first().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/banco-horas\.html$/);
    await page.goBack();
    await expect(busca).toHaveValue('banco de horas');
    await expect(visiveis).toHaveCount(n);
  });

  test('a trilha do case devolve a lista com o filtro e a altura de antes', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/projects.html');
    const filtro = page.getByRole('button', { name: /^Assinatura eletrônica/ }), trilha = page.locator('.breadcrumb').getByRole('link', { name: 'Projetos' }), html = page.locator('html');
    await filtro.click();
    await expect(filtro).toHaveAttribute('aria-pressed', 'true');
    await expect(html).not.toHaveAttribute('data-filtrando', /.*/); // a luz terminou de passar pela lista
    const card = page.locator('[data-projects] > article:not([hidden])').last();
    await card.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const antes = await page.evaluate(() => Math.round(scrollY));
    expect(antes).toBeGreaterThan(300);
    await card.getByRole('link').first().click();
    await expect(page.locator('.case-hero h1')).toBeVisible();
    await expect(html).toHaveAttribute('data-pronto', ''); // antes do script, a trilha é um link comum
    await trilha.click();
    await expect(page).toHaveURL(/\/projects\.html#cat=assinatura$/);
    await expect(filtro).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(antes);
    // quem chegou ao case por outro caminho vai para a lista, como em qualquer link
    await page.goto('/index.html');
    await page.goto('/banco-horas.html');
    await page.evaluate(() => { navigation.entries = () => [navigation.currentEntry]; });
    await trilha.click();
    await expect(page).toHaveURL(/\/projects\.html$/);
  });

  test('a busca digitada vai para o endereço, e o endereço a devolve', async ({ page, context }) => {
    await page.goto('/projects.html');
    const busca = page.getByRole('searchbox');
    await busca.fill('banco de horas');
    await busca.press('Enter');
    await expect(page).toHaveURL(/\/projects\.html#busca=banco%20de%20horas$/);
    const outra = await context.newPage();
    await outra.goto(page.url());
    await expect(outra.getByRole('searchbox')).toHaveValue('banco de horas');
    await expect(outra.locator('[data-projects] > article:not([hidden])').first()).toContainText('Banco de horas');
    await busca.fill('');
    await busca.press('Enter');
    await expect(page).toHaveURL(/\/projects\.html$/);
  });

  test('no papel, nenhuma legenda sai pela metade, os desafios se separam e o contato vai por extenso', async ({ page }) => {
    await page.setViewportSize({ width: 794, height: 1123 }); // a folha A4
    await page.emulateMedia({ media: 'print' });
    for (const slug of ['recrutamento-selecao', 'tela-inicial-rh', 'gestao-atestados', 'tela-inicial-colab', 'central-atendimentos']) {
      await page.goto(`/${slug}.html`);
      const pelaMetade = await page.locator('.gallery figcaption').evaluateAll((l) => l.map((f) => [f.innerText.replace(/\s+/g, ' ').trim(), f.querySelector('b').innerText.trim()])
        .filter(([tudo, titulo]) => tudo.length < titulo.length + 8 || /[:,;\s]\s*\.$/.test(tudo)).map(([tudo]) => tudo));
      expect(pelaMetade, slug).toEqual([]);
      expect(await page.locator('.challenge h3').first().evaluate((e) => getComputedStyle(e).breakAfter), slug).toBe('auto');
      expect(await page.locator('.cta__lead').evaluate((e) => getComputedStyle(e, '::after').content), slug).toMatch(/\d{5}-\d{4} · \S+@\S+ · /);
      await expect(page.locator('.cta .btn').first(), slug).toBeHidden();
    }
  });

  test('na impressão, a capa do case aparece, as listas guardam os marcadores e a lista de projetos vira catálogo', async ({ page }) => {
    await page.goto('/integracao-erp.html');
    await page.emulateMedia({ media: 'print' });
    // sem fundos, o navegador imprime branco no lugar deles: nada com fundo pode ficar por cima da captura
    const tapa = await page.locator('.case-hero__cover .browser').evaluate((e) => ['::before', '::after']
      .map((p) => getComputedStyle(e, p)).filter((s) => s.content !== 'none' && (s.backgroundImage !== 'none' || s.backgroundColor !== 'rgba(0, 0, 0, 0)')).length);
    expect(tapa).toBe(0);
    const marcador = await page.locator('.list li').first().evaluate((e) => getComputedStyle(e, '::before').printColorAdjust);
    expect(marcador).toBe('exact');
    await expect(page.locator('.breadcrumb')).toBeHidden();
    // a lista de projetos sai como catálogo, com todos os cards do mesmo tamanho
    await page.goto('/projects.html');
    expect(await page.locator('.project-card').evaluateAll((l) => new Set(l.map((c) => c.offsetWidth)).size)).toBe(1);
  });

  test('no alto contraste do sistema, as tarjas e o filtro ligado continuam visíveis', async ({ page }) => {
    // some quem fica transparente ou da cor da tela
    const some = (alvo) => page.locator(alvo).first().evaluate((e) => {
      const prova = document.body.appendChild(document.createElement('i'));
      prova.style.backgroundColor = 'Canvas';
      const tela = getComputedStyle(prova).backgroundColor, cor = getComputedStyle(e).backgroundColor;
      prova.remove();
      return cor === tela || /^rgba.* 0\)$/.test(cor);
    });
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/projects.html');
    expect(await some('.filter[aria-pressed="false"]')).toBe(true);
    expect(await some('.filter[aria-pressed="true"]')).toBe(false);
    await page.goto('/index.html');
    for (const alvo of ['.sua-ficha .tarja', '.indice__sim']) expect(await some(alvo), alvo).toBe(false);
    await expect(page.locator('.convite__campo')).not.toHaveCSS('border-top-width', '0px'); // sem o amarelo, é a borda que diz que ali se escreve
    await expect(page.locator('.parede')).toBeHidden(); // sem a sombra que a separa, ela passaria por trás do texto
  });

  test('no celular, o case diz o que é, oferece o atalho e mostra um pedaço da tela já na chegada', async ({ page }) => {
    for (const [width, height] of [[390, 664], [360, 640], [375, 553]]) {
      await page.setViewportSize({ width, height });
      for (const pagina of ['recrutamento-selecao', 'integracao-erp', 'estoque-epi', 'controle-quadro']) {
        await page.goto(`/${pagina}.html`);
        for (const alvo of ['.case-hero__lead', '[href="#desafios"].case-hero__atalho', '[href="#telas"].case-hero__atalho']) await expect(page.locator(alvo), `${pagina}, ${width} × ${height}, ${alvo}`).toBeInViewport({ ratio: 1 });
        const capa = await page.locator('.case-hero__cover .browser').boundingBox();
        expect(height - capa.y, `${pagina}, ${width} × ${height}`).toBeGreaterThan(100);
      }
    }
  });

  test('o case tem um atalho para os desafios técnicos, à vista na chegada; com simulação, ele diz o que há para ver', async ({ page }) => {
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      for (const [pagina, nome] of [['banco-horas', 'Ir para os desafios técnicos'], ['integracao-erp', 'Ver a gravação falhar'], ['modelos-documentos', 'Ver o modelo virar contrato']]) {
        const onde = `${pagina}, ${width} px`;
        await page.goto(`/${pagina}.html`);
        const atalho = page.getByRole('link', { name: nome });
        await expect(atalho, onde).toBeInViewport({ ratio: 1 });
        await atalho.click();
        await expect(page.locator('#desafios h2'), onde).toBeInViewport();
      }
    }
  });

  test('antes e depois dividem o mesmo quadro, e as duas versões saem no papel', async ({ page }) => {
    const antes = page.locator('.compara__antes'), depois = page.locator('.compara__depois');
    const quadro = (f) => f.locator('.browser').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top + scrollY, r.width, r.height].map(Math.round); });
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/tela-inicial-colab.html');
      expect(await quadro(antes)).toEqual(await quadro(depois));
      await expect(antes.locator('figcaption')).toBeVisible();
      await expect(depois.getByRole('link')).toBeHidden();
      await page.getByText('Depois', { exact: true }).click();
      await expect(depois.locator('figcaption')).toBeVisible();
      await expect(antes.locator('.browser')).toBeHidden(); // só depois que a luz passa
      await expect(antes.locator('a')).toBeHidden();
      await page.keyboard.press('ArrowLeft');
      await expect(page.getByRole('radio', { name: 'Antes' })).toBeChecked();
      await expect(antes.getByRole('link')).toBeVisible();
      for (const versao of ['Depois', 'Antes']) { // um clique logo depois do outro, em lugares diferentes: valem os dois
        await page.getByText(versao, { exact: true }).click();
        await expect(page.getByRole('radio', { name: versao })).toBeChecked();
      }
    }
    await page.emulateMedia({ media: 'print' });
    for (const versao of [antes, depois]) await expect(versao.locator('.browser')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Antes' })).toBeHidden();
  });

  test('com a letra do navegador em 24 px, o desenho muda antes de apertar', async ({ page, context }) => {
    // muda a letra padrão da aba, como a pessoa faria nas configurações; abrir outro navegador só para isso já travou
    await (await context.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24 } });
    for (const pagina of ['index', 'projects', 'integracao-erp', 'curriculo']) {
      await page.goto(`/${pagina}.html`);
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), pagina).toBe('24px');
      for (const [width, height, recolhido] of [[1100, 720, true], [1280, 720, false]]) { // para essa letra, a de 1280 px é um tablet
        await page.setViewportSize({ width, height });
        await expect(page.getByRole('button', { name: 'Abrir menu' }), `${pagina}, ${width} px`).toBeVisible({ visible: recolhido });
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${pagina}, ${width} px`).toBeLessThanOrEqual(width);
      }
    }
  });

  test('no celular, com letra grande, nada passa da largura da janela', async ({ browser, baseURL }) => {
    // a emulação de celular alarga a janela até o que sobra: por isso compara com a largura pedida
    for (const [width, letra] of [[360, 21], [360, 24], [320, 24]]) {
      const ctx = await browser.newContext({ baseURL, viewport: { width, height: 640 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
      await (await ctx.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: letra } });
      for (const pagina of ['index', 'projects', 'curriculo', '404', 'modelos-documentos', 'psicosocial', 'integracao-erp', 'estoque-epi', 'documentos-assinados']) {
        await page.goto(`/${pagina}.html`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${pagina}, ${width} px, letra de ${letra} px`).toBeLessThanOrEqual(width);
      }
      await ctx.close();
    }
  });

  test('o fluxo do case fica em linha no computador e empilhado no celular', async ({ page }) => {
    const topos = () => page.locator('.fluxo > li').evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().top)));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/canal-denuncias.html');
    const emLinha = await topos();
    expect(emLinha).toHaveLength(5);
    expect(new Set(emLinha).size).toBe(1);
    await page.setViewportSize({ width: 390, height: 844 });
    const empilhado = await topos();
    expect(empilhado).toEqual([...new Set(empilhado)].sort((a, b) => a - b));
    expect(empilhado).toHaveLength(5);
  });

  test('no diagrama do case, a luz passa pelas etapas e fica só na última', async ({ page }) => {
    const acesas = () => page.locator('.fluxo strong').evaluateAll((l) => l.map((e) => { const c = getComputedStyle(e); return c.backgroundColor === 'rgb(255, 228, 92)' || (c.backgroundImage !== 'none' && c.backgroundSize.startsWith('100%')); }));
    for (const reducedMotion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion });
      await page.goto('/canal-denuncias.html');
      await page.locator('.fluxo').evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 90, behavior: 'instant' }));
      await expect.poll(acesas, reducedMotion).toEqual([false, false, false, false, true]);
    }
  });

  test('"Voltar ao topo" não desfaz o filtro', async ({ page }) => {
    await page.goto('/projects.html#cat=jornada');
    const visiveis = page.locator('[data-projects] > article:not([hidden])');
    await expect(visiveis).toHaveCount(DE('jornada'));
    await page.getByRole('link', { name: 'Voltar ao topo' }).click();
    await expect(page).toHaveURL(/#conteudo$/);
    await expect(visiveis).toHaveCount(DE('jornada'));
  });

  test('a base da plataforma é o cartaz da seção, e no celular a ferramenta sem link diz onde foi usada', async ({ page }) => {
    await page.goto('/index.html');
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 600, 700, 820, 1024, 1366, 1920, 2560]) {
      await page.setViewportSize({ width, height: 800 });
      const m = await page.locator('.pilha__base').evaluate((p) => {
        const corpo = (e) => parseFloat(getComputedStyle(e).fontSize), nomes = [...p.querySelectorAll('a')].map((a) => a.getBoundingClientRect()), coluna = p.getBoundingClientRect();
        return { vezes: corpo(p) / corpo(document.querySelector('#stack h2')), linhas: new Set(nomes.map((r) => Math.round(r.top))).size, sobra: Math.max(...nomes.map((r) => r.right)) - coluna.right, pagina: document.documentElement.scrollWidth - innerWidth };
      });
      expect(m.vezes, `${width} px`).toBeGreaterThan(2.4);
      if (width >= 700) expect(m.linhas, `${width} px`).toBe(1);
      expect(Math.max(m.sobra, m.pagina), `${width} px`).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 390, height: 664 });
    const larguras = (seletor) => page.locator(seletor).evaluateAll((l) => l.map((e) => e.getBoundingClientRect().width));
    const semLink = await larguras('#stack span.chip small');
    expect(semLink.length).toBeGreaterThan(5);
    expect(Math.min(...semLink)).toBeGreaterThan(40);
    expect(Math.max(...await larguras('#stack a.chip small'))).toBeLessThan(2); // o link leva até lá
  });

  test('cada tecnologia da stack leva exatamente aos cases que ela anuncia', async ({ page, context }) => {
    await page.goto('/index.html');
    // com um case só, o link vai direto para ele e diz o nome no lugar do número
    const diretos = await page.locator('#stack a.chip:not([href^="projects.html"])').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.querySelector('small').textContent.replace(/^em /, '')]));
    const cartoes = Object.fromEntries(await page.locator('tr[data-previa] th a').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.textContent])));
    expect(diretos.length).toBeGreaterThan(5);
    for (const [href, nome] of diretos) expect(cartoes[href], href).toContain(nome);
    const links = await page.locator('#stack a[href^="projects.html"]').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), Number(a.querySelector('small')?.textContent.match(/\d+/)) || a.textContent]));
    expect(links.length).toBeGreaterThan(12);
    // a base da plataforma não traz número: vale para todos
    await page.goto('/projects.html');
    const base = (await page.locator('[data-projects]').getAttribute('data-base')).split(', ').map((t) => t.replace(/ \d.*/, '')), total = await page.locator('[data-tec]').count();
    expect(links.filter(([, n]) => typeof n === 'string').map(([, n]) => n)).toEqual(base);
    for (const link of links) if (typeof link[1] === 'string') link[1] = total;
    expect(links.every(([, n]) => n > 1)).toBe(true);
    // quatro abas dividem a lista: em uma só, o teste chega perto do tempo limite
    await Promise.all(Array.from({ length: 4 }, async () => {
      const aba = await context.newPage();
      await aba.route(/\/assets\/capas\//, (r) => r.abort()); // só a contagem interessa
      for (let link; (link = links.shift());) {
        const [href, n] = link;
        await aba.goto('about:blank');
        await aba.goto(`/${href}`);
        await expect(aba.locator('[data-projects] > article:not([hidden])'), href).toHaveCount(n);
      }
    }));
  });

  test('o índice da plataforma troca a prévia com o mouse e com o teclado', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/index.html');
    const previa = page.locator('[data-previa-img]'), indice = page.locator('.indice');
    await indice.locator('tr[data-previa]', { hasText: 'Modelos de documentos' }).hover();
    await expect(previa).toHaveAttribute('src', /modelos-documentos/);
    await indice.getByRole('link', { name: 'Segurança de aplicação' }).focus();
    await expect(previa).toHaveAttribute('src', /seguranca-aplicacao/);
  });

  test('quem só rola o índice vê a prévia da linha que está no meio da janela', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/index.html');
    const linhas = page.locator('tr[data-previa]');
    for (const i of [3, 6]) {
      const linha = linhas.nth(i), capa = (await linha.locator('a').first().getAttribute('href')).replace('.html', '');
      await linha.evaluate((tr) => { const r = tr.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight * 0.455, behavior: 'instant' }); });
      await expect(linha).toHaveAttribute('data-atual', '');
      await expect(page.locator('tr[data-atual]')).toHaveCount(1);
      await expect(page.locator('[data-previa-img]')).toHaveAttribute('src', new RegExp(capa));
    }
  });

  test('no índice, o que rola passa por baixo da linha fixa dos títulos', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/index.html');
    const naFrente = await page.locator('.indice tbody abbr').first().evaluate((sigla) => {
      const titulo = document.querySelector('.indice thead th:last-child'), meio = (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
      sigla.scrollIntoView({ block: 'center', behavior: 'instant' });
      // na primeira volta a linha ainda sobe junto e prende; na segunda, a sigla a alcança
      for (let i = 0; i < 3; i++) scrollBy({ top: meio(sigla)[1] - meio(titulo)[1], behavior: 'instant' });
      const [x, y] = meio(sigla);
      return [Math.abs(y - meio(titulo)[1]) < 2, document.elementFromPoint(x, y).tagName];
    });
    expect(naFrente).toEqual([true, 'TH']);
  });

  test('a linha inteira do índice é o link: abre o case, e com Ctrl ou o botão do meio, em outra aba', async ({ page, context }) => {
    for (const [width, height] of [[1440, 900], [2560, 1300], [800, 900]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      const linha = page.locator('tr[data-previa]', { hasText: 'Modelos de documentos' });
      await linha.scrollIntoViewIfNeeded();
      const c = await linha.boundingBox(), y = c.y + c.height / 2, fim = c.x + c.width - 4;
      // o mouse vai ao ponto, sem mirar um elemento: quem recebe o clique é o link que cobre a linha
      for (const botao of ['ControlOrMeta', 'middle']) {
        const aba = context.waitForEvent('page');
        if (botao === 'middle') await page.mouse.click(fim, y, { button: 'middle' });
        else { await page.keyboard.down(botao); await page.mouse.click(fim, y); await page.keyboard.up(botao); }
        const nova = await aba;
        await expect(nova, `${width} px, ${botao}`).toHaveURL(/\/modelos-documentos\.html$/);
        await nova.close();
      }
      await expect(page).toHaveURL(/\/index\.html$/);
      expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest('a'), [c.x + c.width + 4, y]), 'fora da linha, nada').toBeNull();
      await page.mouse.click(c.x + c.width / 2, y);
      await expect(page).toHaveURL(/\/modelos-documentos\.html$/);
    }
  });

  test('no celular, a barra de ação espera a primeira tela e sai na chamada final', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [pagina, meio] of [['recrutamento-selecao', '#telas h2'], ['curriculo', '.folha > section:nth-of-type(3) h2']]) {
      await page.goto(`/${pagina}.html`);
      const barra = page.locator('[data-barra]');
      // o currículo aparece em um lugar só: no cabeçalho ou na barra. Na página dele, o botão marca onde se está
      const noCabecalho = page.locator('.header-actions .btn'), naBarra = (sim) => expect(noCabecalho, pagina).toBeVisible({ visible: !sim || pagina === 'curriculo' });
      await expect(barra, pagina).not.toHaveAttribute('data-visivel');
      await naBarra(false);
      await page.locator(meio).scrollIntoViewIfNeeded();
      await expect(barra, pagina).toHaveAttribute('data-visivel', '');
      await naBarra(true);
      await page.locator('.cta .btn').first().scrollIntoViewIfNeeded();
      await expect(barra, pagina).not.toHaveAttribute('data-visivel');
      await naBarra(false);
    }
  });

  test('no case de estoque, a mesma unidade nunca sai para os dois', async ({ page }) => {
    await page.goto('/estoque-epi.html');
    const caixa = page.locator('[data-disputa]'), botao = page.locator('[data-disputa-botao]'), saldo = caixa.locator('.disputa__saldo b:visible');
    await expect(saldo).toHaveText('1');
    for (const quem of ['voce', 'outra', 'voce']) {
      await botao.dblclick(); // dois cliques valem um: o segundo devolveria a unidade
      await expect(caixa).toHaveAttribute('data-levou', quem);
      await expect(saldo).toHaveText('0');
      await expect(page.locator('[data-disputa-aviso]')).toContainText('esperou na trava e achou saldo 0');
      await page.waitForTimeout(PAUSA);
      await botao.click();
      await expect(saldo).toHaveText('1');
      await page.waitForTimeout(PAUSA);
    }
  });

  test('com outro nome, a disputa do estoque recomeça', async ({ page }) => {
    await page.goto('/estoque-epi.html');
    const caixa = page.locator('[data-disputa]'), aviso = page.locator('[data-disputa-aviso]'), convite = await aviso.textContent();
    await page.locator('[data-disputa-botao]').click();
    await expect(aviso).toContainText('Você levou a unidade');
    // a volta pelo botão do navegador, depois de escrever o nome na home
    await page.evaluate(() => { sessionStorage.setItem('nome-na-ficha', 'Zoraide'); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
    await expect(caixa.locator('[data-nome]').first()).toHaveText('Zoraide');
    await expect(caixa).toHaveAttribute('data-disputa', 'pronta');
    await expect(aviso).toHaveText(convite);
  });

  test('na disputa do estoque, a trava segura quem perde e abre, e ele lê o saldo que sobrou', async ({ page }) => {
    await page.goto('/estoque-epi.html');
    const caixa = page.locator('[data-disputa]'), botao = page.locator('[data-disputa-botao]');
    // de cada raia: a altura da trava, o que o balcão diz e onde está a tarja
    const raias = () => caixa.locator('.disputa__raia').evaluateAll((els) => els.map((e) => ({
      trava: getComputedStyle(e, '::after').scale, leu: getComputedStyle(e, '::before').content, x: Math.round(e.querySelector('.tarja').getBoundingClientRect().left)
    })));
    const largada = await raias();
    expect(largada.map((r) => [r.trava, r.leu])).toEqual([['1 0', 'none'], ['1 0', 'none']]);
    for (let vez = 0; vez < 2; vez++) {
      await botao.click();
      const perdeu = (await caixa.getAttribute('data-levou')) === 'voce' ? 1 : 0;
      await expect.poll(async () => (await raias())[perdeu].trava).toBe('1'); // fechada: a primeira retirada ainda grava
      await expect.poll(async () => (await raias()).map((r) => r.trava)).toEqual(['1 0', '1 0']);
      const fim = await raias();
      expect(fim[perdeu].leu).toBe('"Achou saldo 0"');
      expect(fim[1 - perdeu].leu).toBe('none');
      expect(fim[1 - perdeu].x).toBeGreaterThan(fim[perdeu].x); // só quem levou entra no balcão
      // uma propriedade só: com left na thread principal e translate no compositor, a tarja recuava antes de avançar
      expect(await caixa.locator('.tarja').evaluateAll((els) => els.map((e) => [getComputedStyle(e).left, getComputedStyle(e).transitionProperty]))).toEqual([['0px', 'translate'], ['0px', 'translate']]);
      await botao.click(); // devolve a unidade
      await expect.poll(raias).toEqual(largada);
      await page.waitForTimeout(PAUSA);
    }
  });

  test('no case, o índice ao lado marca sempre uma seção', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const slug of ['integracao-erp', 'documentos-assinar']) {
      await page.goto(`/${slug}.html`);
      const semMarca = await page.evaluate(async () => {
        const secoes = document.querySelectorAll('.case-section'), y = (e) => e.getBoundingClientRect().top + scrollY, vazios = [];
        const fim = y(secoes[secoes.length - 1]);
        for (let topo = y(secoes[0]) - innerHeight * 0.3; topo < fim; topo += innerHeight * 0.2) {
          scrollTo({ top: topo, behavior: 'instant' });
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
          if (document.querySelectorAll('.toc [aria-current]').length !== 1) vazios.push(Math.round(topo));
        }
        return vazios;
      });
      expect(semMarca, slug).toEqual([]);
    }
  });

  test('no celular, o atalho do case pousa com a simulação e o botão dela acima da barra', async ({ browser, baseURL }) => {
    for (const [width, height] of [[390, 664], [360, 640]]) {
      const ctx = await browser.newContext({ baseURL, viewport: { width, height }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
      for (const pagina of ['estoque-epi', 'integracao-erp', 'canal-denuncias']) {
        await page.goto(`/${pagina}.html`);
        await page.locator('.case-hero__atalho').first().tap();
        await expect(page.locator('[data-barra]')).toHaveAttribute('data-visivel', '');
        await expect(page.locator('html')).not.toHaveAttribute('data-salto');
        if (pagina === 'estoque-epi') await page.locator('[data-disputa-botao]').click(); // a frase do resultado é a mais comprida
        const sobra = await page.evaluate(() => document.querySelector('.barra').getBoundingClientRect().top - Math.max(...[...document.querySelectorAll('#desafios .simulacao :is(button, p)')].map((e) => e.getBoundingClientRect().bottom)));
        expect(sobra, `${pagina}, ${width} × ${height}`).toBeGreaterThanOrEqual(0);
      }
      await ctx.close();
    }
  });

  test('o segundo atalho do case tem o nome da galeria e leva até ela, com o título embaixo do cabeçalho', async ({ page }) => {
    for (const [width, height] of [[1440, 900], [390, 664]]) for (const [pagina, name] of [['controle-quadro', 'Telas'], ['tela-inicial-colab', 'Antes e depois']]) {
      await page.setViewportSize({ width, height });
      await page.goto(`/${pagina}.html`);
      await page.locator('.case-hero').getByRole('link', { name, exact: true }).click();
      await expect(page).toHaveURL(/#telas$/);
      await expect(page.locator('#telas h2')).toHaveText(name);
      await expect(page.locator('html')).not.toHaveAttribute('data-salto');
      const topo = () => page.evaluate(() => Math.round(document.querySelector('#telas h2').getBoundingClientRect().top - Math.max(0, document.querySelector('.site-header').getBoundingClientRect().bottom)));
      await expect.poll(topo, `${pagina}, ${width} × ${height}`).toBeGreaterThanOrEqual(0);
      expect(await topo(), `${pagina}, ${width} × ${height}`).toBeLessThan(height * 0.25);
    }
  });

  test('em notebook, o atalho do estoque pousa com o botão da disputa à vista', async ({ page }) => {
    for (const [width, height] of [[1366, 607], [1280, 600], [1366, 650], [1536, 730]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/estoque-epi.html');
      await page.locator('.case-hero__atalho').first().click();
      for (const alvo of ['[data-disputa-botao]', '#desafios h2']) await expect(page.locator(alvo), `${width} × ${height}, ${alvo}`).toBeInViewport({ ratio: 1 });
    }
  });

  test('em rede lenta, a capa que viajou fica no lugar até a tela do case chegar', async ({ page }) => {
    await page.route('**/assets/projetos/integracao-erp/**', async (rota) => { await new Promise((ok) => { setTimeout(ok, 2500); }); await rota.continue().catch(() => {}); });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/projects.html');
    await page.getByRole('link', { name: 'Integração com ERP Senior' }).click();
    await expect(page).toHaveURL(/\/integracao-erp\.html$/);
    await expect(page.locator('html')).toHaveAttribute('data-chegou', '');
    await expect(page.locator('html')).not.toHaveAttribute('data-troca');
    expect(await page.locator('.case-hero__cover img').evaluate((i) => i.complete)).toBe(false);
    await expect(page.locator('.case-hero__cover .browser')).toHaveCSS('background-image', /\/assets\/capas\/integracao-erp\.webp"\)$/);
  });

  test('a troca de página leva só a capa do projeto e termina limpa', async ({ page }) => {
    const erros = [];
    page.on('pageerror', (e) => erros.push(String(e)));
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) erros.push(m.text()); });
    // a imagem que passa da moldura cobriria o texto do cartão enquanto viaja
    await page.addInitScript(() => addEventListener('pagereveal', (ev) => ev.viewTransition?.ready.then(() => {
      sessionStorage.moldura = ['old', 'new'].map((p) => getComputedStyle(document.documentElement, `::view-transition-${p}(capa-integracao-erp)`).overflow);
    }, () => {})));
    const html = page.locator('html');
    const terminou = async () => {
      await expect(html).toHaveAttribute('data-chegou', ''); // houve transição
      await expect(html).not.toHaveAttribute('data-troca');
      expect(await page.locator('[data-viaja]').count()).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => sessionStorage.moldura)).toBe('clip,clip');
    };
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/projects.html');
    await page.getByRole('link', { name: 'Integração com ERP Senior' }).click();
    await expect(page).toHaveURL(/\/integracao-erp\.html$/);
    await terminou();
    await expect(page.locator('.case-hero__cover [data-viaja]')).toHaveCount(1);
    await page.goBack();
    await expect(page).toHaveURL(/\/projects\.html$/);
    await terminou();
    expect(erros).toEqual([]);
  });

  test('a prévia do índice funciona em janela que começou estreita', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto('/index.html');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('tr[data-previa]', { hasText: 'Modelos de documentos' }).hover();
    await expect(page.locator('[data-previa-img]')).toHaveAttribute('src', /modelos-documentos/);
  });
});
