/* Comportamento: o que o visitante faz e o que acontece quando algo falha. */
import { expect, test } from '@playwright/test';
import { pathToFileURL } from 'node:url';

test.describe('robustez', () => {
  const visivel = (page) => page.locator('#experiencia .job').first().evaluate((e) => getComputedStyle(e).opacity);

  test('o conteúdo aparece se o main.js não carregar', async ({ page }) => {
    await page.route('**/main.js', (r) => r.abort());
    await page.goto('/index.html');
    await expect.poll(() => visivel(page)).toBe('1');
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
      ['/index.html', '[data-theme-toggle], [data-menu-open], [data-copy]'],
      ['/projects.html', '.filters, [data-search]'],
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
    await page.goto(pathToFileURL('index.html').href);
    // o preload de fonte é recusado em file://, mas a fonte chega pelo CSS
    expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px Geist')))).toBe(true);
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
  test('o letreiro da stack anda com a rolagem da página', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/index.html');
    const posicao = (y) => page.evaluate((destino) => new Promise((ok) => {
      const faixa = document.querySelector('.marquee');
      scrollTo({ top: faixa.offsetTop - innerHeight * destino, behavior: 'instant' });
      requestAnimationFrame(() => requestAnimationFrame(() => ok(new DOMMatrix(getComputedStyle(faixa.firstElementChild).transform).e)));
    }), y);
    const entrando = await posicao(0.9);
    const saindo = await posicao(0.1);
    expect(entrando - saindo).toBeGreaterThan(100);
  });

  test('o tema alterna e fica salvo', async ({ page }) => {
    await page.goto('/index.html');
    await page.getByRole('button', { name: 'Ativar tema claro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.goto('/projects.html');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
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

  test('copiar o e-mail avisa, e o aviso fica fora da tela até lá', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-write']);
    await page.clock.install();
    await page.goto('/index.html');
    // relógio parado: o aviso some sozinho em 2,2 s e o teste não pode depender da velocidade da máquina
    await page.clock.pauseAt(Date.now() + 60_000);
    const aviso = page.getByRole('status');
    await expect(aviso).not.toBeInViewport();
    await page.getByRole('button', { name: 'Copiar e-mail' }).click();
    await expect(aviso).toHaveText('E-mail copiado');
    await expect(aviso).toBeInViewport();
  });

  test('a ampliação de imagens funciona pelo teclado', async ({ page }) => {
    await page.goto('/psicosocial.html');
    await page.locator('#telas [data-lightbox]').first().press('Enter');
    const caixa = page.getByRole('dialog', { name: 'Visualização ampliada' });
    await expect(caixa).toContainText('1 / 9');
    await page.keyboard.press('ArrowRight');
    await expect(caixa).toContainText('2 / 9');
    await page.keyboard.press('Escape');
    await expect(caixa).toBeHidden();
  });

  test('no celular, a imagem aberta troca ao arrastar e amplia com dois dedos', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto('/psicosocial.html');
    await page.locator('#telas [data-lightbox]').first().press('Enter');
    const caixa = page.getByRole('dialog', { name: 'Visualização ampliada' });
    const cdp = await ctx.newCDPSession(page);
    // cada dedo vai de um x a outro, na altura do meio da imagem
    const mover = async (...dedos) => {
      const passo = (type, i) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : dedos.map(([de, ate], id) => ({ id, x: de + ((ate - de) * i) / 10, y: 420 })) });
      await passo('touchStart', 0);
      for (let i = 1; i <= 10; i++) await passo('touchMove', i);
      await passo('touchEnd');
    };
    await mover([300, 120]);
    await expect(caixa).toContainText('2 / 9');
    await mover([165, 105], [225, 285]);
    await expect.poll(() => page.evaluate(() => window.visualViewport.scale)).toBeGreaterThan(1.5);
    const esquerda = () => page.evaluate(() => window.visualViewport.offsetLeft);
    const antes = await esquerda();
    await mover([300, 120]); // com zoom, o dedo move a imagem
    await expect.poll(esquerda).toBeGreaterThan(antes + 10);
    await expect(caixa).toContainText('2 / 9');
    await ctx.close();
  });

  test('os filtros e a busca de projetos funcionam', async ({ page }) => {
    await page.goto('/projects.html#cat=jornada');
    const visiveis = page.locator('[data-projects] > article:not([hidden])');
    await expect(visiveis).toHaveCount(4);
    await page.getByRole('button', { name: /^Todos/ }).click();
    await expect(visiveis).toHaveCount(28);
    await page.getByRole('searchbox').fill('termo que não existe');
    await expect(page.locator('[data-empty]')).toBeVisible();
    await page.locator('[data-clear]').click();
    await expect(visiveis).toHaveCount(28);
    await page.getByRole('button', { name: /^Plataforma e integrações/ }).click();
    await expect(visiveis).toHaveCount(4);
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

  test('"Voltar ao topo" não desfaz o filtro', async ({ page }) => {
    await page.goto('/projects.html#cat=jornada');
    const visiveis = page.locator('[data-projects] > article:not([hidden])');
    await expect(visiveis).toHaveCount(4);
    await page.getByRole('link', { name: 'Voltar ao topo' }).click();
    await expect(page).toHaveURL(/#conteudo$/);
    await expect(visiveis).toHaveCount(4);
  });

  test('cada tecnologia da stack leva exatamente aos cases que ela anuncia', async ({ page, context }) => {
    await page.goto('/index.html');
    const links = await page.locator('#stack a.chip').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), parseInt(a.querySelector('small').textContent, 10)]));
    expect(links.length).toBeGreaterThan(8);
    // quatro abas dividem a lista: em uma só, o teste chega perto do tempo limite
    await Promise.all(Array.from({ length: 4 }, async () => {
      const aba = await context.newPage();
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
    const previa = page.locator('[data-previa-img]');
    await page.locator('tr[data-previa]', { hasText: 'Banco de horas' }).hover();
    await expect(previa).toHaveAttribute('src', /banco-horas/);
    await page.getByRole('link', { name: 'Módulo social' }).focus();
    await expect(previa).toHaveAttribute('src', /modulo-social/);
  });

  test('a prévia do índice funciona em janela que começou estreita', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto('/index.html');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('tr[data-previa]', { hasText: 'Banco de horas' }).hover();
    await expect(page.locator('[data-previa-img]')).toHaveAttribute('src', /banco-horas/);
  });
});
