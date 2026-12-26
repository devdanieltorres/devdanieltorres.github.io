/* A home "Ficha": o nome do visitante, as cenas, a assinatura, as janelas e a luz do retrato. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

// os totais saem da lista: projeto novo não quebra os testes
const LISTA = readFileSync('projects.html', 'utf8');
const TOTAL = LISTA.match(/<article class="project-card/g).length;

const NOME = 'Zoraide'; // todos os nomes destes testes são inventados
const COMPUTADOR = { width: 1440, height: 900 };
const CELULAR = { width: 390, height: 844 };
const NOTEBOOK = { width: 1280, height: 570 }; // Full HD com o Windows a 150%
const EM_PE = { width: 1080, height: 1920 }; // monitor girado, comum em mesa de quem programa
const TELAS = [['no computador', COMPUTADOR], ['no celular', CELULAR]];

// rola até o ponto p (0 a 1) de uma cena presa e espera a página desenhar
const irPara = (page, cena, p) => page.evaluate(([nome, ponto]) => new Promise((ok) => {
  const el = document.querySelector(`[data-cena="${nome}"]`);
  const topo = el.getBoundingClientRect().top + scrollY;
  scrollTo({ top: topo + ponto * Math.max(1, el.offsetHeight - innerHeight), behavior: 'instant' });
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok)));
}), [cena, p]);

// o da abertura; no celular o rótulo continua: "Seu nome percorre as telas. Nada é enviado."
const campoDoNome = (page) => page.getByRole('textbox', { name: /^Seu nome(?!,)/ });
const campoDaAssinatura = (page) => page.getByRole('textbox', { name: 'Seu nome, para assinar' });
const LUZ = 'rgb(255, 228, 92)';
const PAUSA = 750; // dois cliques em menos de 700 ms, no mesmo ponto, contam como um clique duplo
const passoDoErp = async (page, nome) => { await page.waitForTimeout(PAUSA); await page.getByRole('button', { name: nome }).click(); };
// dois cliques no mesmo ponto, com o tempo contado dentro da página: com a máquina ocupada, os do Playwright se afastam
const clicarDuasVezes = (page, x, y, ms) => page.evaluate(async ([ponto, pausa]) => {
  const clicar = () => document.elementFromPoint(...ponto).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: ponto[0], clientY: ponto[1] }));
  clicar();
  await new Promise((ok) => setTimeout(ok, pausa));
  clicar();
}, [[x, y], ms]);

const ouvirErros = (page) => {
  const erros = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) erros.push(m.text()); });
  page.on('pageerror', (e) => erros.push(String(e)));
  return erros;
};

test.describe('o nome do visitante', () => {
  test('preenche as telas e não sai da aba', async ({ page, context }) => {
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url() + (r.postData() ?? '')));
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    const campo = campoDoNome(page);
    const nomes = () => page.locator('[data-nome]').evaluateAll((els) => [...new Set(els.map((e) => e.textContent))].sort());
    expect(await nomes()).toEqual(['VOCÊ', 'Você']);

    await campo.fill(`  ${NOME}   Lima `);
    expect(await nomes()).toEqual(['ZORAIDE LIMA', 'Zoraide Lima']);
    // na parede, tarjas curtas: só o primeiro nome, uma depois da outra
    const naParede = page.locator('.parede .n b');
    await expect(naParede.filter({ hasText: /^Zoraide$/ })).toHaveCount(await naParede.count());
    await expect(naParede.last()).toBeVisible();

    const rastros = await page.evaluate(() => [location.href, document.cookie, JSON.stringify(localStorage), JSON.stringify(history.state), ...[...document.links].map((a) => a.href)].join(' '));
    expect(rastros).not.toMatch(/zoraide/i);

    // continua na mesma aba, não vai para outra
    await page.goto('/projects.html');
    await page.goto('/index.html');
    await expect(campo).toHaveValue(`${NOME} Lima`);
    const outra = await context.newPage();
    await outra.goto('/index.html');
    await expect(campoDoNome(outra)).toHaveValue('');
    await outra.close();

    await campo.fill('');
    expect(await nomes()).toEqual(['VOCÊ', 'Você']);
    expect(await page.evaluate(() => sessionStorage.getItem('nome-na-ficha'))).toBeNull();
    expect(pedidos.join(' ')).not.toMatch(/zoraide/i);
  });

  test('escrito e enviado antes de o script chegar, não se perde nem derruba a página', async ({ page }) => {
    const erros = ouvirErros(page);
    let soltar;
    await page.route('**/ficha.js', async (r) => { await new Promise((ok) => { soltar = ok; }); await r.continue(); });
    await page.goto('/index.html', { waitUntil: 'commit' });
    await campoDoNome(page).fill(NOME);
    // sem o script, o envio é do navegador: antes, ele cancelava os downloads que faltavam e a página morria ali
    await campoDoNome(page).press('Enter');
    await page.locator('.convite button').click();
    soltar();
    await expect(page.locator('html')).toHaveAttribute('data-com-nome', '');
    await expect(page.locator('html')).toHaveAttribute('data-pronto', '');
    await expect(campoDoNome(page)).toHaveValue(NOME);
    await expect(page.locator('.celular [data-nome]')).toHaveText(NOME);
    await expect(page).toHaveURL(/\/index\.html$/);
    expect(erros).toEqual([]);
  });

  test('quem volta a uma página guardada na memória encontra o nome de agora', async ({ page }) => {
    await page.goto('/index.html');
    await campoDoNome(page).fill('Outro nome');
    // o navegador dos testes não guarda páginas: imita a volta de um case onde o nome mudou
    await page.evaluate((n) => { sessionStorage.setItem('nome-na-ficha', n); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }, NOME);
    await expect(campoDoNome(page)).toHaveValue(NOME);
    await expect(page.locator('.celular [data-nome]')).toHaveText(NOME);
  });

  test('entra só como texto', async ({ page }) => {
    let dialogos = 0;
    page.on('dialog', (d) => { dialogos++; d.dismiss(); });
    await page.goto('/index.html');
    for (const codigo of ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>']) {
      await campoDoNome(page).fill(codigo);
      await expect(page.locator('.celular [data-nome]')).toHaveText(codigo);
      await expect(page.locator('[data-nome] *, .parede .n b *')).toHaveCount(0);
    }
    expect(dialogos).toBe(0);
  });

  test('no celular, um nome longo e sem espaços não alarga a página', async ({ browser, baseURL }) => {
    for (const width of [320, 390]) {
      const ctx = await browser.newContext({ baseURL, viewport: { width, height: 664 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
      await page.goto('/index.html');
      for (const nome of ['<script>alert(1)</script>', 'Wolfeschlegelsteinhausenbergerdorff']) {
        await campoDoNome(page).fill(nome);
        // a emulação de celular alarga a janela até o que sobra: por isso compara com a largura pedida
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width} px, ${nome}`).toBe(width);
      }
      await ctx.close();
    }
  });

  test('com Enter, a página desce até o percurso, que responde ao nome, sem recarregar', async ({ page }) => {
    const erros = ouvirErros(page);
    await page.goto('/index.html');
    const campo = campoDoNome(page);
    const titulo = page.locator('#proj-titulo'), original = await titulo.textContent();
    await campo.fill(`${NOME} Lima`);
    await campo.press('Enter');
    await expect(titulo).toBeInViewport();
    await expect(titulo).toHaveText(`Siga ${NOME}`);
    await expect(titulo).toBeFocused(); // é o que o leitor de tela diz, e o próximo Tab segue daqui
    await expect(titulo.locator('span span')).toHaveCSS('background-color', LUZ); // o nome pousou no título
    // o campo viajou com a tarja e volta a existir na abertura
    await page.waitForFunction(() => { const topo = (e) => Math.round(e.getBoundingClientRect().top); return topo(document.querySelector('#projetos')) <= Math.ceil(parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0); });
    await page.evaluate(() => { dispatchEvent(new WheelEvent('wheel')); scrollTo({ top: 0, behavior: 'instant' }); }); // a roda encerra os últimos quadros da descida
    await campo.fill('');
    await expect(titulo).toHaveText(original);
    await campo.fill(NOME);
    await expect(campo).toHaveValue(NOME);
    expect(new URL(page.url()).search).toBe('');
    expect(erros).toEqual([]); // a política de segurança recusaria o envio do formulário
  });

  for (const [onde, janela] of [['no celular', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }], ['no computador', { viewport: COMPUTADOR }]]) test(`${onde}, o Enter leva a tarja do campo ao nome no título, ou a "Você" sem nome, e só uma aparece de cada vez`, async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, ...janela }), page = await ctx.newPage();
    for (const [nome, alvo] of [['', '.percurso__regra b'], [`${NOME} Lima`, '#proj-titulo span span']]) {
      await page.goto('/index.html');
      await campoDoNome(page).fill(nome);
      const filme = page.evaluate(([destino, luz]) => new Promise((ok) => {
        const quadros = [], estado = (e) => { const c = getComputedStyle(e); return c.color === 'rgba(0, 0, 0, 0)' ? 'vazio' : c.backgroundColor === luz ? 'aceso' : 'apagado'; };
        requestAnimationFrame(function olha() {
          const v = document.querySelector('.viajante[data-visivel]'), campo = document.querySelector('[data-parada="0"]'), pouso = document.querySelector(destino), voce = document.querySelector('.percurso__regra b');
          const agora = { pouso: estado(pouso), voce: estado(voce), campo: getComputedStyle(campo).opacity };
          if (v) quadros.push({ topo: v.getBoundingClientRect().top, ...agora });
          else if (quadros.length) return ok({ quadros, topo: pouso.getBoundingClientRect().top, ...agora });
          requestAnimationFrame(olha);
        });
      }), [alvo, LUZ]);
      const saida = (await page.locator('[data-parada="0"]').boundingBox()).y;
      await campoDoNome(page).press('Enter');
      const { quadros, ...fim } = await filme;
      if (janela.isMobile) { // no computador quem a leva é a rolagem, e um quadro perdido a adianta
        expect(Math.abs(quadros[0].topo - saida), nome).toBeLessThan(60); // sai de cima do campo
        expect(Math.abs(quadros.at(-1).topo - fim.topo), nome).toBeLessThan(8); // e pousa em cima do lugar dela
      }
      expect(quadros.filter((q) => q.campo !== '0' || q.pouso !== 'vazio' || nome && q.voce !== 'apagado'), nome).toEqual([]); // no caminho, o campo e o lugar dela esperam vazios
      if (nome && janela.isMobile) expect(quadros.slice(1).filter((q, i) => q.topo > quadros[i].topo + 3)).toEqual([]); // sobe sempre, sem voltar
      expect(fim, nome).toMatchObject({ pouso: 'aceso', voce: nome ? 'apagado' : 'aceso', campo: janela.isMobile ? '1' : '0' }); // no computador, a tarja só volta ao campo com a página
      await expect(page.locator('#proj-titulo')).toBeInViewport({ ratio: 1 });
    }
    // no toque, com um nome escrito, as tarjas das telas deixam de levar ao campo: o dedo que rola não as aperta sem querer
    if (janela.isMobile) for (const rotulo of await page.locator('label.tarja').all()) await expect(rotulo).toHaveCSS('pointer-events', 'none');
    await ctx.close();
  });

  test('a descida do Enter para com a roda do mouse, o dedo que rola ou uma tecla, mas não com o próprio Enter ainda apertado', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    for (const [tipo, evento, opcoes, para] of [['WheelEvent', 'wheel', {}, true], ['PointerEvent', 'pointercancel', {}, true], ['KeyboardEvent', 'keydown', { key: 'Escape' }, true], ['KeyboardEvent', 'keydown', { key: 'Enter', repeat: true }, false]]) {
      await page.goto('/index.html');
      const alvo = await page.evaluate(() => document.querySelector('#projetos').getBoundingClientRect().top + scrollY);
      await campoDoNome(page).fill(NOME);
      await campoDoNome(page).press('Enter');
      // o gesto chega como evento, sem deslocamento: quem para a página é o script
      const ali = await page.evaluate(([nome, qual, com]) => new Promise((ok) => {
        requestAnimationFrame(function olha() {
          if (scrollY < 20) return requestAnimationFrame(olha);
          window.dispatchEvent(new window[nome](qual, com));
          requestAnimationFrame(() => ok(scrollY));
        });
      }), [tipo, evento, opcoes]);
      expect(ali).toBeLessThan(alvo - 100);
      await page.waitForTimeout(1200); // mais do que a descida inteira leva
      const fim = await page.evaluate(() => scrollY), onde = `${evento} ${opcoes.key ?? ''}`;
      if (para) expect(fim, onde).toBeLessThanOrEqual(ali + 1); else expect(fim, onde).toBeGreaterThan(alvo - 100);
    }
  });

  test('na mão que treme, o segundo Enter, clique ou toque não cancela a descida', async ({ browser, baseURL }) => {
    for (const [como, opcoes] of [['Enter', { viewport: COMPUTADOR }], ['clique', { viewport: COMPUTADOR }], ['toque', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }]]) {
      const ctx = await browser.newContext({ baseURL, ...opcoes }), page = await ctx.newPage();
      await page.goto('/index.html');
      await campoDoNome(page).fill(NOME);
      const seta = await page.locator('.convite__campo [type="submit"]').boundingBox();
      if (como === 'Enter') {
        await page.keyboard.press('Enter');
        await page.waitForTimeout(200);
        await page.keyboard.press('Enter');
      } else await clicarDuasVezes(page, seta.x + seta.width / 2, seta.y + seta.height / 2, 200);
      await page.waitForTimeout(1300); // a descida leva um segundo
      await expect(page.locator('#proj-titulo'), como).toBeInViewport({ ratio: 1 });
      await expect(page.locator('#proj-titulo span span'), como).toHaveCSS('background-color', LUZ);
      await ctx.close();
    }
  });

  test('sem nome escrito, a tarja vazia pousa em "Você" e não cobre o link nem toma o clique dele', async ({ page }) => {
    for (const tamanho of [COMPUTADOR, NOTEBOOK, { width: 1180, height: 820 }]) {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      const r = await page.evaluate(async () => {
        const viajante = document.querySelector('.viajante'), link = document.querySelector('.percurso__topo a'), voce = document.querySelector('.percurso__regra b');
        const fim = document.querySelector('.cena--vaga').getBoundingClientRect().top + scrollY + 40, achado = { cobre: 0, toma: 0, pousa: 999 };
        for (let y = 0; y <= fim; y += 20) {
          scrollTo({ top: y, behavior: 'instant' });
          for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
          if (!viajante.hasAttribute('data-visivel')) continue;
          const [v, l, b] = [viajante, link, voce].map((e) => e.getBoundingClientRect());
          if (Math.min(v.right, l.right) - Math.max(v.left, l.left) > 2 && Math.min(v.bottom, l.bottom) - Math.max(v.top, l.top) > 2) achado.cobre += 20;
          if (document.elementFromPoint(l.left + l.width / 2, l.top + l.height / 2)?.closest('.viajante')) achado.toma += 20;
          achado.pousa = Math.min(achado.pousa, Math.hypot(v.left - b.left, v.top - b.top));
        }
        return achado;
      });
      expect(r, `${tamanho.width} × ${tamanho.height}`).toMatchObject({ cobre: 0, toma: 0 });
      expect(r.pousa, `${tamanho.width} × ${tamanho.height}`).toBeLessThan(6);
    }
  });

  test('digitado o nome, o navegador deixa de guardá-lo no histórico de formulários', async ({ page }) => {
    await page.goto('/index.html');
    for (const campo of [campoDoNome(page), campoDaAssinatura(page)]) {
      await expect(campo).toHaveAttribute('autocomplete', 'given-name'); // antes de digitar, a sugestão do navegador ajuda
      await campo.pressSequentially('Zo');
      await expect(campo).toHaveAttribute('autocomplete', 'off');
      await campo.fill('');
    }
  });

  test('no título, o nome composto e curto vai inteiro, em uma linha; os outros, só o primeiro', async ({ page }) => {
    const titulo = page.locator('#proj-titulo');
    for (const width of [320, 390, 1024, 1440]) {
      await page.setViewportSize({ width, height: 768 });
      await page.goto('/index.html');
      for (const [nome, chamado] of [['Ana Beatriz Moreira', 'Ana Beatriz'], ['João Pedro', 'João Pedro'], ['Maria da Silva', 'Maria'], ['Luiz Henrique Santana', 'Luiz'], [NOME, NOME]]) {
        await campoDoNome(page).fill(nome);
        await expect(titulo).toHaveText(`Siga ${chamado}`);
        const [linhas, direita] = await titulo.locator('span span').evaluate((e) => [e.getClientRects().length, e.getBoundingClientRect().right]);
        expect(linhas, `${chamado}, ${width} px`).toBe(1);
        expect(direita, `${chamado}, ${width} px`).toBeLessThanOrEqual(width);
      }
    }
  });

  test('um clique no menu durante a descida do Enter leva aonde o menu diz', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    await campoDoNome(page).fill(NOME);
    await campoDoNome(page).press('Enter');
    await page.locator('.nav').getByRole('link', { name: 'Contato' }).evaluate((a) => new Promise((ok) => {
      requestAnimationFrame(function olha() {
        if (scrollY < 20) return requestAnimationFrame(olha);
        a.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); // o que vem antes de todo clique
        a.click();
        ok();
      });
    }));
    await page.waitForTimeout(1200); // mais do que a descida inteira leva
    await expect(page.locator('#contato h2')).toBeInViewport();
  });

  test('a tarja que viaja pela vaga também leva ao campo', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    const viajante = page.locator('.viajante');
    for (const p of [0.29, 0.57]) { // do formulário ao Kanban e, nele, de uma coluna à outra
      await irPara(page, 'vaga', p);
      await expect(viajante).toHaveAttribute('data-visivel', '');
      const r = await viajante.boundingBox();
      await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
      await expect(campoDoNome(page), `em ${p}`).toBeFocused();
      await expect(page.locator('.convite__campo'), `em ${p}`).toBeInViewport({ ratio: 1 });
    }
    // nas outras cenas ela é só desenho, e o que está embaixo continua clicável
    await irPara(page, 'epi', 0.35);
    await expect(viajante).toHaveCSS('pointer-events', 'none');
  });

  test('as tarjas da vaga são rótulos do campo: um clique nelas, ou o Tab, o traz à vista', async ({ page }) => {
    const campo = campoDoNome(page), caixa = page.locator('.convite__campo');
    const aVista = async () => {
      await expect(campo).toBeFocused();
      await expect(caixa).toBeInViewport({ ratio: 1 });
      await expect(caixa).toHaveCSS('opacity', '1');
    };
    for (const tamanho of [CELULAR, COMPUTADOR]) {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await irPara(page, 'vaga', 0.02);
      await page.locator('.celular label').click();
      await aVista();
    }
    // no computador ele fica sem tinta enquanto a tarja viaja, mas continua no caminho do Tab
    await irPara(page, 'vaga', 0);
    await expect(caixa).toHaveCSS('opacity', '0');
    await page.getByRole('link', { name: `Pular para os ${TOTAL} projetos` }).evaluate((a) => a.focus({ preventScroll: true }));
    await page.keyboard.press('Shift+Tab');
    await expect(caixa.getByRole('button')).toBeFocused();
    await expect(caixa).toHaveCSS('opacity', '1');
    await page.keyboard.press('Shift+Tab');
    await aVista();
  });

  test('com o foco ainda no campo, rolar pelo teclado ou trocar de aba não devolve a página ao topo', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    const campo = campoDoNome(page), altura = () => page.evaluate(() => Math.round(scrollY));
    await campo.fill(NOME);
    let antes = 0;
    for (let i = 0; i < 3; i++) {
      // o navegador perde a tecla que chega junto com o fim da rolagem anterior, em qualquer página
      const fim = page.evaluate(() => new Promise((ok) => { addEventListener('scrollend', () => setTimeout(() => ok(Math.round(scrollY)), 150), { once: true }); }));
      await page.keyboard.press('PageDown', { delay: 50 });
      const agora = await fim;
      expect(agora).toBeGreaterThan(antes + 400);
      antes = agora;
    }
    await expect(campo).toBeFocused();
    for (const tecla of [{ key: 'Tab', ctrlKey: true }, { key: 'Alt' }]) await campo.dispatchEvent('keyup', { ...tecla, bubbles: true }); // o que chega de Ctrl + Tab e de Alt + Tab
    expect(await altura()).toBe(antes);
  });

  test('quem ouve a página encontra o nome nas cinco cenas', async ({ page }) => {
    for (const tamanho of [CELULAR, COMPUTADOR]) {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await campoDoNome(page).fill(NOME);
      for (const cena of ['vaga', 'contrato', 'epi', 'ferias', 'denuncia']) expect(await page.locator(`[data-cena="${cena}"]`).ariaSnapshot(), `${cena}, ${tamanho.width} px`).toContain(NOME);
    }
  });

  test('onde a tarja não viaja, o nome já está aceso no título', async ({ page }) => {
    for (const [width, height, reducedMotion] of [[1440, 900, 'reduce'], [1280, 540, 'no-preference'], [390, 664, 'no-preference']]) {
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      await campoDoNome(page).fill(NOME);
      await expect(page.locator('#proj-titulo span span'), `${width} × ${height}, movimento ${reducedMotion}`).toHaveCSS('background-color', LUZ);
    }
  });

  test('no título, acento e perna de letra ficam dentro da caixa acesa', async ({ page, context }) => {
    const lupa = await context.newPage(); // em branco, sem a política de segurança do site
    await page.bringToFront();
    for (const tamanho of [CELULAR, COMPUTADOR]) {
      await page.setViewportSize(tamanho);
      for (const nome of ['Ítalo', 'Thiago', 'Jaqueline']) {
        await page.goto('/index.html');
        await campoDoNome(page).fill(nome);
        const caixa = page.locator('#proj-titulo span span');
        await caixa.evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 200, behavior: 'instant' }));
        await expect.poll(() => caixa.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(LUZ);
        await expect(page.locator('.viajante[data-visivel]')).toHaveCount(0);
        // a primeira e a última linha de luz, sem os cantos: um ponto escuro nelas é letra cortada
        const r = await caixa.boundingBox(), foto = await page.screenshot({ clip: { x: r.x + 8, y: Math.ceil(r.y), width: r.width - 16, height: Math.floor(r.height) - 1 } });
        const cortadas = await lupa.evaluate(async (b64) => {
          const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
          const c = new OffscreenCanvas(im.width, im.height).getContext('2d'); c.drawImage(im, 0, 0);
          return [1, im.height - 2].map((y) => { const d = c.getImageData(0, y, im.width, 1).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 150) n++; return n; });
        }, foto.toString('base64'));
        expect(cortadas, `${nome}, ${tamanho.width} px`).toEqual([0, 0]);
      }
    }
  });

  test('aceito da sugestão do navegador, continua escuro sobre a luz', async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    test.skip(!await cdp.send('Autofill.enable').then(() => true, () => false), 'navegador sem o domínio Autofill');
    await page.goto('/index.html');
    const campo = campoDoNome(page);
    await campo.click();
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 }), { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#seu-nome' });
    const { node } = await cdp.send('DOM.describeNode', { nodeId });
    await cdp.send('Autofill.trigger', { fieldId: node.backendNodeId, address: { fields: [{ name: 'NAME_FIRST', value: NOME }, { name: 'NAME_FULL', value: NOME }] } });
    await expect(campo).toHaveValue(NOME);
    expect(await campo.evaluate((e) => { const s = getComputedStyle(e); return [e.matches(':autofill'), s.webkitTextFillColor, s.boxShadow]; })).toEqual([true, 'rgb(11, 11, 12)', expect.stringContaining(`${LUZ} 0px 0px 0px`)]);
    await expect(page.locator('[data-nome]').first()).toHaveText(NOME); // e entra nas telas
  });

  for (const tamanho of [COMPUTADOR, NOTEBOOK]) test(`no caminho, está sempre em um lugar só (${tamanho.width} × ${tamanho.height})`, async ({ page }) => {
    await page.setViewportSize(tamanho);
    await page.goto('/index.html');
    await campoDoNome(page).fill(NOME);
    const erradas = await page.evaluate(async () => {
      const quadro = () => new Promise(requestAnimationFrame);
      const fim = document.querySelector('[data-cena="denuncia"]').getBoundingClientRect().bottom + scrollY - innerHeight;
      const fora = [];
      for (let i = 0; i <= 80; i++) {
        scrollTo({ top: (fim * i) / 80, behavior: 'instant' });
        await quadro(); await quadro(); await quadro();
        // no contrato terminado e com a camisa, o nome fica onde entrou: quem segue é a assinatura, ou o pedido seguinte
        const vistas = [...document.querySelectorAll('[data-parada], .viajante, #proj-titulo [data-aqui]')].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
        const soltas = vistas.filter((e) => !e.closest('[data-cena="contrato"][data-passou], [data-cena="epi"][data-passou]'));
        if (!vistas.length || soltas.length > 1) fora.push(`${Math.round(scrollY)} px: ${soltas.map((e) => e.getAttribute('data-parada') ?? (e.matches('.viajante') ? 'viajante' : 'título')).join(' e ') || 'nenhuma'}`);
      }
      return fora;
    });
    expect(erradas).toEqual([]);
  });

  test('no notebook, a folha do contrato fica embaixo do cabeçalho, com e sem o nome', async ({ page }) => {
    for (const [width, height] of [[1280, 560], [1366, 593], [1536, 560]]) {
      await page.setViewportSize({ width, height });
      for (const nome of ['', NOME]) {
        await page.goto('/index.html');
        if (nome) await campoDoNome(page).fill(nome);
        await irPara(page, 'contrato', 0.95);
        const [folha, cabecalho] = await page.evaluate(() => [document.querySelector('.contrato__folha').getBoundingClientRect().top, document.querySelector('.site-header').getBoundingClientRect().bottom]);
        expect(folha, `${width} × ${height}, ${nome || 'sem nome'}`).toBeGreaterThan(cabecalho - 2);
        await page.evaluate(() => sessionStorage.clear());
      }
    }
  });

  test('no contrato assinado, o nome fica impresso depois que a cena passa', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    await campoDoNome(page).fill(NOME);
    const impresso = page.locator('[data-cena="contrato"] [data-parada]');
    for (const p of [0.5, 1]) {
      await irPara(page, 'contrato', p);
      await expect(impresso).toHaveText(new RegExp(NOME, 'i'));
      await expect(impresso, `em ${p}`).toHaveCSS('visibility', 'visible');
    }
    await page.evaluate(() => scrollBy({ top: innerHeight / 3, behavior: 'instant' }));
    await expect(page.locator('.viajante')).toHaveAttribute('data-visivel', '');
    await expect(impresso).toHaveCSS('visibility', 'visible');
  });
});

test.describe('as cenas', () => {
  for (const [onde, tamanho] of TELAS) {
    test(`${onde}, dá para assinar com o ponteiro, pelo botão e limpar`, async ({ page }) => {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await irPara(page, 'contrato', 0.85);
      const folha = page.locator('[data-assinatura]'), dica = page.locator('[data-assinar-texto]');
      const assinado = /^Assinado às \d\d:\d\d:\d\d\. SHA-256 [0-9a-f]{12}… Nada foi enviado\.$/;
      const convite = await dica.textContent();
      await folha.scrollIntoViewIfNeeded();
      const c = await folha.boundingBox();
      const ir = (x, y) => page.mouse.move(c.x + c.width * x, c.y + c.height * y, { steps: 5 });
      await ir(0.2, 0.6);
      await page.mouse.down();
      for (const [x, y] of [[0.35, 0.2], [0.5, 0.8], [0.7, 0.3], [0.85, 0.6]]) await ir(x, y);
      await page.mouse.up();
      await expect(dica).toHaveText(assinado);

      await page.getByRole('button', { name: 'Limpar' }).click();
      await expect(dica).toHaveText(convite);
      await expect(folha).not.toHaveAttribute('data-assinada');
      const escrever = page.getByRole('button', { name: 'Usar meu nome escrito' }), outro = campoDaAssinatura(page);
      await expect(escrever).toBeFocused();
      // sem nome, o botão pede um ali mesmo; com ele, assina, e o nome passa a valer na página toda
      await escrever.press('Enter');
      await expect(outro).toBeFocused();
      await expect(folha).not.toHaveAttribute('data-assinada');
      await outro.fill(NOME);
      await outro.press('Enter');
      await expect(dica).toHaveText(assinado);
      await expect(outro).toBeHidden();
      await expect(escrever).toBeFocused();
      await expect(page.locator('#seu-nome')).toHaveValue(NOME); // o campo da abertura, que ficou para trás
      // a assinatura escrita é do nome: sem ele, some
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.locator('#seu-nome').fill('');
      await expect(folha).not.toHaveAttribute('data-assinada');
      await expect(dica).toHaveText(convite);
    });

    test(`${onde}, o pedido só chega ao ERP quando ele volta e o RH efetiva`, async ({ page }) => {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await irPara(page, 'ferias', 0.9);
      const noErp = page.locator('[data-erp] li').last().locator('.tarja'), aviso = page.locator('[data-erp-aviso][aria-live]');
      await expect(noErp).toBeHidden();
      await page.getByRole('button', { name: 'Religar o ERP' }).click();
      await expect(aviso).toContainText('ERP no ar');
      await expect(noErp).toBeHidden();
      await passoDoErp(page, 'Efetivar o pedido');
      await expect(noErp).toBeVisible();
      await expect(aviso).toContainText('gravado no ERP Senior');
      await passoDoErp(page, 'Derrubar o ERP');
      await expect(noErp).toBeHidden();
      await expect(aviso).toContainText('ERP fora do ar');
    });

    test(`${onde}, a denúncia só mostra o nome de quem escolhe se identificar`, async ({ page }) => {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await irPara(page, 'denuncia', 0.95);
      const nao = page.getByRole('radio', { name: 'Não' }), sim = page.getByRole('radio', { name: 'Sim' });
      await nao.scrollIntoViewIfNeeded();
      // quanto da tarja preta está recolhido, da direita para a esquerda
      const aberta = () => page.locator('.identidade__nome').evaluate((e) => {
        const corte = getComputedStyle(e, '::after').clipPath.match(/^inset\(-?\dpx (?:calc\()?([\d.]+)%/);
        return corte ? Math.round(+corte[1]) : 0;
      });
      await expect(nao).toBeChecked();
      if (tamanho === COMPUTADOR) {
        await expect.poll(aberta).toBe(0);
        // o "Não" já vem marcado; tocar nele enquanto o nome ainda chega também é responder
        await irPara(page, 'denuncia', 0.06);
        await expect(page.locator('.viajante')).toHaveAttribute('data-visivel', '');
        await nao.click();
        await expect(page.locator('.viajante')).not.toHaveAttribute('data-visivel');
        await expect.poll(aberta).toBe(0);
      }
      await sim.check();
      await expect.poll(aberta).toBe(100);
      await nao.check();
      await expect.poll(aberta).toBeLessThan(100);
    });
  }

  test('sem espaço para a viagem, o ERP cai quando a nota chega à tela; com movimento reduzido, já chega caído', async ({ page }) => {
    const estados = page.locator('.cena .etapas__estado span'), botao = page.getByRole('button', { name: 'Religar o ERP' });
    const conferir = async (caiu, onde) => {
      await expect(estados.first(), onde).toHaveCSS('visibility', caiu ? 'hidden' : 'visible');
      await expect(estados.last(), onde).toHaveCSS('visibility', caiu ? 'visible' : 'hidden');
      await expect(botao, onde).toHaveCSS('opacity', caiu ? '1' : '0');
    };
    for (const tamanho of [CELULAR, { width: 820, height: 1180 }, EM_PE]) {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await expect(page.locator('.cena__quadro').first(), 'a cena não prende a tela').not.toHaveCSS('position', 'sticky');
      await conferir(false, `${tamanho.width} px, antes`);
      await page.locator('.cena [data-erp-aviso]').scrollIntoViewIfNeeded();
      await conferir(true, `${tamanho.width} px, depois`);
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');
    await conferir(true, 'movimento reduzido');
  });

  test('no celular, o quadro corre até Entrevista, e o nome sai de Inscritos e pousa lá', async ({ page }) => {
    await page.setViewportSize(CELULAR);
    await page.goto('/index.html');
    await campoDoNome(page).fill(NOME);
    const kanban = page.locator('.kanban'), tarja = kanban.locator('.kanban__cartao .tarja');
    const em = (altura) => kanban.evaluate(async (e, h) => {
      scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight * h, behavior: 'instant' });
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
      const [q, f, t] = [e, e.querySelector('.kanban__faixa'), e.querySelector('.kanban__cartao .tarja')].map((x) => x.getBoundingClientRect());
      return { faixa: Math.round(f.left - q.left), nome: (t.left - f.left) / f.width, dentro: t.left >= q.left && t.right <= q.right };
    }, altura);
    const inicio = await em(0.62), meio = await em(0.4), fim = await em(0.05);
    expect(inicio.faixa).toBeGreaterThan(-5); // a primeira coluna encosta na borda esquerda
    expect(inicio.nome).toBeLessThan(0.15);
    expect(meio.faixa).toBeLessThan(inicio.faixa);
    expect(fim.faixa).toBeLessThan(meio.faixa - 100);
    expect(fim.nome).toBeGreaterThan(0.75); // na quarta coluna
    for (const [onde, q] of Object.entries({ inicio, fim })) expect(q.dentro, onde).toBe(true);
    await expect(tarja).toHaveText(NOME);
  });

  test('no tablet em pé, o telefone e o Kanban dividem a janela, com a mesma altura', async ({ page }) => {
    for (const [width, height] of [[768, 1024], [820, 1180], [1080, 1920]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      const [t, k] = await page.locator('.cena--vaga :is(.celular, .kanban)').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, fim: r.right }; }));
      expect(Math.abs(t.y - k.y), `${width} px`).toBeLessThan(2);
      expect(Math.abs(t.h - k.h), `${width} px`).toBeLessThan(2);
      expect(Math.abs(k.fim - width), `${width} px`).toBeLessThan(1); // o quadro sai pela borda, como no celular
      expect(t.w / width, `${width} px`).toBeGreaterThan(0.4);
    }
  });

  test('no celular, a camisa sai e o saldo muda na frente de quem lê, e não antes', async ({ page }) => {
    await page.setViewportSize(CELULAR);
    await page.goto('/index.html');
    const corrida = page.locator('.corrida'), nota = page.locator('.cena--epi .cena__nota');
    const saldo = () => corrida.locator('.corrida__saldo b').evaluateAll((els) => els.filter((e) => getComputedStyle(e).opacity > 0.5).map((e) => e.textContent).join());
    const altura = (h) => nota.evaluate((e, v) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight * v, behavior: 'instant' }), h);
    await altura(1.05); // o cartão inteiro à vista, a nota ainda não
    await page.waitForTimeout(1200); // mais do que a disputa inteira leva
    await expect(nota).toHaveAttribute('data-coberto');
    expect(await saldo()).toBe('1');
    await altura(0.6);
    await expect(nota).not.toHaveAttribute('data-coberto');
    await expect.poll(saldo).toBe('0');
    await altura(1.05); // visto uma vez, fica feito
    expect(await saldo()).toBe('0');
  });

  test('no celular, o contrato assinado continua preenchido para quem rola de volta', async ({ page }) => {
    await page.setViewportSize(CELULAR);
    await page.goto('/index.html');
    await campoDoNome(page).fill(NOME);
    const folha = page.locator('.contrato');
    const animados = () => folha.evaluate((e) => [e, ...e.querySelectorAll('*')].filter((x) => getComputedStyle(x).animationName !== 'none').length);
    expect(await animados()).toBeGreaterThan(0); // as variáveis viram dados com a rolagem
    await page.getByRole('button', { name: 'Usar meu nome escrito' }).click();
    await expect(page.locator('[data-assinatura]')).toHaveAttribute('data-assinada');
    expect(await animados()).toBe(0);
    await page.getByRole('button', { name: 'Limpar' }).click();
    expect(await animados()).toBeGreaterThan(0);
  });

  test('no celular, a simulação vem logo depois da primeira frase, e o Tab segue a ordem que se vê', async ({ page }) => {
    await page.setViewportSize(CELULAR);
    await page.goto('/index.html');
    const foraDeOrdem = await page.locator('.cena').evaluateAll((cenas) => cenas.flatMap((cena) => {
      const partes = ['h3', 'h3 + p', '.celular, .contrato, .corrida, .etapas, .identidade', '.cena__nota', '.cena__tecnica', '.cena__mais a.link'].map((s) => cena.querySelector(s)).filter(Boolean);
      const topos = partes.map((e) => e.getBoundingClientRect().top);
      return topos.every((t, i) => !i || t > topos[i - 1]) ? [] : [cena.dataset.cena + ': ' + topos.map(Math.round)];
    }));
    expect(foraDeOrdem).toEqual([]);
    const erp = page.getByRole('button', { name: 'Religar o ERP' }), nao = page.getByRole('radio', { name: 'Não' });
    const seguir = async (ultimo, ...links) => {
      await ultimo.focus();
      for (const link of links) {
        await page.keyboard.press('Tab');
        await expect(page.locator('.cena').getByRole('link', { name: link })).toBeFocused();
      }
    };
    await seguir(erp, 'Ver o case da integração com ERP');
    await expect(page.locator('.cena--ferias [data-coberto]')).toHaveCount(0); // o ERP caiu à vista: já há uma ficha, e a nota seguinte leva a ela
    await seguir(nao, 'sua ficha', 'Ver o case do canal de denúncias');
  });

  test('no case da integração, a gravação que falha no meio é conferida no ERP', async ({ page }) => {
    await page.goto('/integracao-erp.html');
    const etapas = page.locator('[data-erp]'), noErp = etapas.locator('li').last().locator('.tarja'), aviso = page.locator('[data-erp-aviso][aria-live]');
    const luz = () => noErp.evaluate((e) => parseFloat(getComputedStyle(e).backgroundSize));
    await page.getByRole('button', { name: 'Efetivar o pedido' }).dblclick(); // dois cliques valem um
    await expect(aviso).toContainText('falhou no meio');
    // a tarja está lá, fechada: algo chegou ao ERP, e não se sabe o quê. Conferir não grava nada, só acende
    await expect(noErp).toBeVisible();
    await expect(noErp.locator('b')).toBeHidden();
    expect(await luz()).toBe(0);
    await passoDoErp(page, 'Conferir no ERP');
    await expect(aviso).toContainText('Conferido no ERP Senior');
    await expect(aviso).toContainText('Nada a reenviar');
    await expect(noErp.locator('b')).toBeVisible();
    await expect.poll(luz).toBe(100);
    await passoDoErp(page, 'Derrubar o ERP');
    await expect(noErp).toBeHidden();
    await passoDoErp(page, 'Religar o ERP');
    await expect(etapas).toHaveAttribute('data-erp', 'no-ar');
  });

  test('no case do canal de denúncias, o nome só aparece para quem escolhe se identificar', async ({ page }) => {
    for (const tamanho of [CELULAR, COMPUTADOR]) {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await campoDoNome(page).fill(NOME);
      await page.goto('/canal-denuncias.html');
      const caixa = page.locator('.simulacao .identidade'), coberto = () => caixa.locator('.identidade__nome').evaluate((e) => !getComputedStyle(e, '::after').clipPath.includes('100%'));
      await expect(caixa.locator('[data-nome]')).toHaveText([NOME, NOME]); // na legenda, para quem ouve, e na tarja
      await expect(page.getByRole('radio', { name: 'Não' })).toBeChecked();
      expect(await coberto()).toBe(true);
      await page.getByRole('radio', { name: 'Sim' }).check();
      await expect.poll(coberto).toBe(false);
      await page.getByRole('radio', { name: 'Não' }).check();
      await expect.poll(coberto).toBe(true);
    }
  });

  test('na denúncia, o título responde à escolha, e a tarja preta cobre o nome até a borda', async ({ page, context }) => {
    const lupa = await context.newPage(); // em branco, sem a política de segurança do site
    await page.bringToFront();
    const titulo = page.locator('#cena-denuncia'), nao = titulo.getByText('Aqui, seu nome não entra.'), sim = titulo.getByText('Você quis, seu nome entra.');
    for (const tamanho of [COMPUTADOR, NOTEBOOK, CELULAR]) {
      const onde = `${tamanho.width} px`, tarja = page.locator('.cena .identidade__nome');
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await campoDoNome(page).fill(NOME);
      if (tamanho === CELULAR) await tarja.evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight * 0.25, behavior: 'instant' }));
      else await irPara(page, 'denuncia', 0.9);
      await expect(nao, onde).toBeVisible();
      await expect(sim, onde).toBeHidden();
      // a altura da janela põe a borda no meio de um pixel: ali o amarelo de baixo vazava como um fio
      const r = await tarja.boundingBox();
      const amarelos = async () => lupa.evaluate(async (b64) => {
        const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
        const c = new OffscreenCanvas(im.width, im.height).getContext('2d'); c.drawImage(im, 0, 0);
        const d = c.getImageData(0, 0, im.width, im.height).data; let n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.min(d[i], d[i + 1]) - d[i + 2] > 25) n++;
        return n;
      }, (await page.screenshot({ clip: { x: r.x + 10, y: Math.floor(r.y) - 2, width: 200, height: 6 } })).toString('base64'));
      await expect.poll(amarelos, onde).toBe(0);
      await page.getByRole('radio', { name: 'Sim' }).check();
      await expect(sim, onde).toBeVisible();
      await expect(nao, onde).toBeHidden();
      await expect(page.getByText('Só se você quiser.'), onde).toBeHidden(); // ela já quis
      await page.getByRole('radio', { name: 'Não' }).check();
      await expect(nao, onde).toBeVisible();
      await expect(sim, onde).toBeHidden();
    }
  });

  test('nas etapas do ERP nada se sobrepõe, e a faixa cabe na janela', async ({ page }) => {
    await page.goto('/index.html');
    await campoDoNome(page).fill(NOME);
    for (const [width, height] of [[1024, 705], [1024, 768], [1254, 545], [1280, 570], [1280, 600], [1280, 720], [1366, 593], [1366, 641], [1366, 768], [1440, 900], [1536, 545], [1536, 730], [1920, 720], [1920, 950], [2560, 720]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250); // a página volta ao ponto em que estava antes de o teste rolar
      await irPara(page, 'ferias', 0.9);
      for (const estado of ['fora', 'gravado']) {
        const defeitos = await page.evaluate((estado) => {
          const etapas = document.querySelector('.cena [data-erp]'), botao = document.querySelector('.cena [data-erp-botao]'), saida = [];
          for (let i = 0; i < 4 && etapas.getAttribute('data-erp') !== estado; i++) botao.click();
          document.getAnimations().forEach((a) => { if (a.effect?.target?.closest('.etapas')) a.finish(); });
          const caixa = (e) => { const r = document.createRange(); r.selectNodeContents(e.matches('.etapas__nome') ? e.firstChild : e); return e.matches('.etapas__nome, .etapas__frase') ? r.getBoundingClientRect() : e.getBoundingClientRect(); };
          for (const coluna of etapas.children) {
            const partes = [...coluna.querySelectorAll('.etapas__nome, .etapas__estado span, .tarja, .etapas__frase, .btn')].filter((e) => e.offsetWidth && getComputedStyle(e).visibility === 'visible');
            partes.forEach((a, i) => partes.slice(i + 1).forEach((b) => {
              const p = caixa(a), q = caixa(b);
              if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) saida.push(`${a.textContent.slice(0, 20)} × ${b.textContent.slice(0, 20)}`);
            }));
          }
          const passa = etapas.getBoundingClientRect().bottom - innerHeight;
          return passa > 1 ? [...saida, `a faixa passa ${Math.round(passa)} px da janela`] : saida;
        }, estado);
        expect(defeitos, `${width} × ${height}, ${estado}`).toEqual([]);
      }
    }
  });

  test('o case do ERP leva à cena da página inicial em que ele cai', async ({ page }) => {
    for (const tamanho of [COMPUTADOR, NOTEBOOK, CELULAR]) {
      await page.setViewportSize(tamanho);
      await page.goto('/integracao-erp.html');
      await page.getByRole('link', { name: 'simulação do ERP caindo' }).click();
      await expect(page).toHaveURL(/\/index\.html#cena-ferias$/);
      await expect(page.locator('#cena-ferias'), `${tamanho.width} px`).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.cena [data-erp]'), `${tamanho.width} px`).toBeInViewport();
    }
  });

  test('quem rola de volta encontra o ERP como no começo', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    await irPara(page, 'ferias', 0.9);
    const etapas = page.locator('[data-erp]');
    await page.getByRole('button', { name: 'Religar o ERP' }).click();
    await expect(etapas).toHaveAttribute('data-erp', 'no-ar');
    await irPara(page, 'ferias', 0.2);
    await expect(etapas).toHaveAttribute('data-erp', 'fora');
  });

  test('girar o tablet não derruba de novo o ERP que a pessoa religou', async ({ page }) => {
    const deitado = { width: 1180, height: 820 }, empe = { width: 820, height: 1180 };
    for (const [comeco, ...depois] of [[deitado, empe, deitado, { width: 1366, height: 700 }], [empe, deitado, empe]]) {
      await page.setViewportSize(comeco);
      await page.goto('/index.html');
      if (comeco === deitado) await irPara(page, 'ferias', 0.8);
      else await page.locator('.cena--ferias h3').evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 420, behavior: 'instant' })); // a cena mal passou do meio da janela
      for (const nome of ['Religar o ERP', 'Efetivar o pedido']) await passoDoErp(page, nome);
      await page.waitForTimeout(250); // o lugar é anotado 150 ms depois da rolagem
      for (const janela of depois) {
        await page.setViewportSize(janela);
        await page.waitForTimeout(300);
        await expect(page.locator('[data-erp]'), `de ${comeco.width} para ${janela.width} × ${janela.height}`).toHaveAttribute('data-erp', 'gravado');
      }
    }
  });

  test('quem gira o tablet ou muda a janela de tamanho continua na mesma cena', async ({ page }) => {
    const deitado = { width: 1180, height: 820 }, empe = { width: 820, height: 1180 };
    await page.setViewportSize(deitado);
    await page.goto('/index.html');
    const lendo = () => page.evaluate(() => {
      const partes = [...document.querySelectorAll('main > section, .cena')].filter((e) => { const r = e.getBoundingClientRect(); return r.top <= innerHeight / 2 && r.bottom > innerHeight / 2; });
      return partes.at(-1).className;
    });
    const esperar = () => page.evaluate(() => new Promise((ok) => { setTimeout(ok, 250); })); // o lugar é anotado 150 ms depois da rolagem
    // a página devolve o leitor ao lugar dois quadros depois do aviso de mudança; rolar antes disso seria desfeito
    const mudarJanela = async (tamanho) => {
      await page.setViewportSize(tamanho);
      await page.evaluate(({ width, height }) => new Promise((ok) => { let faltam = 5; const quadro = () => { if (innerWidth === width && innerHeight === height) faltam--; if (faltam) requestAnimationFrame(quadro); else ok(); }; quadro(); }), tamanho);
    };
    for (const [cena, depois] of [['contrato', empe], ['denuncia', deitado], ['virada', empe]]) {
      await irPara(page, cena, 0.5);
      await esperar();
      const antes = await lendo();
      expect(antes).toContain(cena);
      await mudarJanela(depois);
      expect(await lendo()).toBe(antes);
    }
    await mudarJanela(COMPUTADOR);
    await irPara(page, 'denuncia', 0.5);
    await esperar();
    await mudarJanela({ width: COMPUTADOR.width, height: 640 }); // só a altura muda
    expect(await lendo()).toContain('denuncia');
  });

  test('a ficha do contato só aparece para quem escreveu o nome ou viu o ERP cair', async ({ page }) => {
    const ficha = page.locator('[data-sua-ficha]');
    for (const tamanho of [CELULAR, COMPUTADOR]) {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html#contato'); // chegou direto, sem passar pelas cenas
      await expect(ficha).toBeHidden();
      await page.goto('/index.html');
      await campoDoNome(page).fill(NOME);
      await expect(ficha).toBeVisible();
      await expect(ficha).toContainText(NOME);
      const anuncio = page.locator('.cena__ficha'); // "A sua ficha está no fim da página."
      expect(await anuncio.evaluate((e) => getComputedStyle(e).display)).not.toBe('none');
      await campoDoNome(page).fill('');
      await expect(ficha).toBeHidden();
      expect(await anuncio.evaluate((e) => getComputedStyle(e).display)).toBe('none');
    }
    for (const [tamanho, reducedMotion] of [[CELULAR, 'no-preference'], [{ width: 820, height: 1180 }, 'no-preference'], [COMPUTADOR, 'no-preference'], [COMPUTADOR, 'reduce']]) {
      const onde = `${tamanho.width} px, movimento ${reducedMotion}`;
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await expect(ficha, onde).toBeHidden();
      await page.locator('.cena [data-erp-aviso]').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect(ficha, onde).toBeVisible();
    }
  });

  test('a ficha do contato chega coberta e abre quando entra na tela', async ({ page }) => {
    const cobertas = page.locator('[data-sua-ficha] :is(dd, .tarja)[data-coberto]'); // o nome também
    for (const tamanho of [CELULAR, COMPUTADOR]) {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await campoDoNome(page).fill(NOME);
      await expect(cobertas).toHaveCount(6);
      await page.locator('[data-sua-ficha]').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect(cobertas).toHaveCount(0);
      await expect(page.locator('[data-sua-ficha] dd').first()).toBeInViewport();
    }
  });

  test('o que ficou pendente na ficha do contato leva ao lugar de resolver, à vista e sem nada por cima', async ({ page }) => {
    const ficha = page.locator('[data-sua-ficha]'), assinar = page.locator('.contrato [data-assinatura]'), religar = page.getByRole('button', { name: 'Religar o ERP' });
    for (const tamanho of [COMPUTADOR, NOTEBOOK, { width: 1920, height: 950 }, { width: 820, height: 1180 }, { width: 390, height: 664 }]) {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await campoDoNome(page).fill(NOME);
      for (const [pendente, alvo] of [['Espera a sua assinatura', assinar], ['Esperam o ERP voltar', religar]]) {
        const onde = `${tamanho.width} × ${tamanho.height}, ${pendente}`;
        await ficha.scrollIntoViewIfNeeded();
        await ficha.getByRole('link', { name: pendente }).click();
        await expect(alvo, onde).toBeInViewport({ ratio: 1 });
        await expect(page.locator('html')).not.toHaveAttribute('data-salto');
        const livre = await alvo.evaluate((e) => {
          const r = e.getBoundingClientRect(), fixos = [...document.querySelectorAll('.header, .barra, .viajante[data-visivel]')].filter((f) => getComputedStyle(f).visibility === 'visible');
          return fixos.filter((f) => { const q = f.getBoundingClientRect(); return q.width && q.left < r.right && q.right > r.left && q.top < r.bottom - 1 && q.bottom > r.top + 1; }).map((f) => f.className);
        });
        expect(livre, onde).toEqual([]);
      }
    }
  });

  test('no case da assinatura, o desenho vira PNG e os oito bytes do cabeçalho acendem', async ({ page }) => {
    const erros = ouvirErros(page), folha = page.locator('[data-assinatura]'), dica = page.locator('[data-assinar-texto]'), passa = page.locator('.bytes__seu .bytes__passa');
    for (const tamanho of [CELULAR, COMPUTADOR]) {
      await page.setViewportSize(tamanho);
      await page.goto('/cadastro-assinatura.html');
      const convite = await dica.textContent();
      await expect(passa).toHaveCSS('visibility', 'hidden');
      await page.getByRole('link', { name: 'Assinar e conferir o arquivo' }).click();
      await expect(page.locator('html')).not.toHaveAttribute('data-salto');
      await folha.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const c = await folha.boundingBox();
      await page.mouse.move(c.x + c.width * 0.2, c.y + c.height * 0.5);
      await page.mouse.down();
      for (const [x, y] of [[0.4, 0.3], [0.6, 0.7], [0.8, 0.4]]) await page.mouse.move(c.x + c.width * x, c.y + c.height * y, { steps: 5 });
      await page.mouse.up();
      await expect(dica).toHaveText(/^Assinado às \d\d:\d\d:\d\d\. O desenho virou um PNG de \d+ KB\. Nada foi enviado\.$/);
      await expect(passa).toHaveCSS('visibility', 'visible');
      // são mesmo os primeiros oito bytes do arquivo desenhado
      const bytes = await folha.evaluate((t) => new Promise((ok) => t.toBlob((b) => b.arrayBuffer().then((a) => ok([...new Uint8Array(a.slice(0, 8))].map((n) => n.toString(16).padStart(2, '0').toUpperCase()))))));
      expect(await page.locator('.bytes__seu .bytes__lista span').allTextContents()).toEqual(bytes);
      await page.getByRole('button', { name: 'Limpar' }).click();
      await expect(dica).toHaveText(convite);
      await expect(passa).toHaveCSS('visibility', 'hidden');
    }
    expect(erros).toEqual([]);
  });

  test('na capa de recrutamento, o nome entra em Entrevista, e só para quem o escreveu', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/recrutamento-selecao.html');
    const naCapa = page.locator('.capa-nome'), aviso = page.getByText('O seu nome é simulação.');
    await expect(naCapa).toBeHidden();
    await expect(aviso).toBeHidden();
    await page.evaluate((n) => sessionStorage.setItem('nome-na-ficha', n), NOME);
    await page.reload();
    await expect(naCapa).toHaveText(NOME);
    await expect(naCapa).toBeVisible();
    await expect(aviso).toBeVisible();
    // a tarja fica dentro da tela, e não por cima da moldura ou da legenda, e no mesmo cartão da captura em cada recorte
    for (const [width, height] of [[1440, 900], [820, 1180], [768, 1024]]) {
      await page.setViewportSize({ width, height });
      const r = await naCapa.evaluate((e) => {
        const n = e.getBoundingClientRect(), q = e.closest('.browser').getBoundingClientRect(), i = e.closest('.browser').querySelector('img').getBoundingClientRect();
        return { dentro: n.left >= q.left && n.right <= q.right && n.top >= q.top && n.bottom <= q.bottom, x: (n.left - i.left) / i.width, y: (n.top - i.top) / i.height };
      });
      expect(r.dentro, `${width} px`).toBe(true);
      expect(r.x, `${width} px`).toBeCloseTo(0.712, 2);
    }
  });

  test('a ficha do contato conta o que a pessoa fez nas cenas', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    const linha = (rotulo) => page.locator('[data-sua-ficha] dl > div', { hasText: rotulo }).locator('dd');
    await campoDoNome(page).fill(NOME);
    await expect(linha('Vaga')).toHaveText('Em entrevista');
    await expect(linha('Contrato')).toHaveText('Espera a sua assinatura');
    await expect(linha('Férias')).toHaveText('Esperam o ERP voltar');
    await expect(linha('Denúncia')).toHaveText('Nada consta');
    await irPara(page, 'contrato', 0.85);
    await page.getByRole('button', { name: 'Usar meu nome escrito' }).click();
    await irPara(page, 'ferias', 0.9);
    for (const nome of ['Religar o ERP', 'Efetivar o pedido']) await passoDoErp(page, nome);
    await irPara(page, 'denuncia', 0.95);
    await page.getByRole('radio', { name: 'Sim' }).check();
    await expect(linha('Vaga')).toHaveText('Preenchida');
    await expect(linha('Contrato')).toHaveText('Assinado nesta visita');
    await expect(linha('Férias')).toHaveText('No ERP Senior');
    await expect(linha('Denúncia')).toHaveText('Com o seu nome');
    // quem abre um case e volta por outro caminho encontra a ficha como a deixou
    await page.goto('/projects.html');
    await page.goto('/index.html');
    for (const [rotulo, texto] of [['Vaga', 'Preenchida'], ['Contrato', 'Assinado nesta visita'], ['Férias', 'No ERP Senior'], ['Denúncia', 'Com o seu nome']]) await expect(linha(rotulo)).toHaveText(texto);
    await expect(page.getByRole('radio', { name: 'Sim' })).toBeChecked();
    await page.getByRole('radio', { name: 'Não' }).check();
    await expect(linha('Denúncia')).toHaveText('Nada consta');
  });

  test('no toque, o dedo que rola a página não assina; o traço para o lado, ou depois de um toque, sim', async ({ page }) => {
    await page.setViewportSize(CELULAR);
    await page.goto('/index.html');
    const folha = page.locator('[data-assinatura]'), dica = page.locator('[data-assinar-texto]');
    await folha.scrollIntoViewIfNeeded();
    await expect(folha).toHaveCSS('touch-action', 'pan-y');
    const dedo = (...pontos) => folha.evaluate((tela, caminho) => {
      const c = tela.getBoundingClientRect();
      caminho.forEach(([x, y], i) => tela.dispatchEvent(new PointerEvent(i === 0 ? 'pointerdown' : i === caminho.length - 1 ? 'pointerup' : 'pointermove', { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true, clientX: c.x + x, clientY: c.y + y })));
    }, pontos);
    await dedo([80, 10], [82, 30], [83, 60], [83, 60]); // rolando a página
    await expect(folha).not.toHaveAttribute('data-assinada');
    await dedo([60, 40], [90, 42], [140, 30], [140, 30]);
    await expect(folha).toHaveAttribute('data-assinada');
    await expect(dica).toContainText('Nada foi enviado');
    await page.getByRole('button', { name: 'Limpar' }).click();
    await expect(folha).not.toHaveAttribute('data-assinando', { timeout: 4000 });
    await dedo([80, 10], [94, 12], [99, 60], [99, 60]); // rolagem em arco: não assina nem arma o quadro
    await expect(folha).not.toHaveAttribute('data-assinando');
    await dedo([80, 40], [92, 41], [80, 40], [100, 42], [80, 40], [80, 40]); // só um toque, mesmo de mão que treme: arma o quadro, que passa a aceitar qualquer direção
    await expect(folha).not.toHaveAttribute('data-assinada');
    await expect(folha).toHaveCSS('touch-action', 'none');
    await expect(dica).toHaveText('Agora assine com o dedo.');
    await dedo([80, 40], [84, 44], [84, 44]); // risco curto demais
    await expect(folha).not.toHaveAttribute('data-assinada');
    await dedo([80, 10], [82, 40], [84, 66], [84, 66]);
    await expect(folha).toHaveAttribute('data-assinada');
    // a palma ou um segundo dedo na folha não risca
    const riscou = await folha.evaluate((tela) => {
      const c = tela.getBoundingClientRect(), passo = (tipo, pointerId, x, y) => tela.dispatchEvent(new PointerEvent(tipo, { pointerType: 'touch', pointerId, isPrimary: pointerId === 7, bubbles: true, clientX: c.x + x, clientY: c.y + y }));
      passo('pointerdown', 7, 60, 20); passo('pointermove', 7, 90, 30);
      const antes = tela.toDataURL();
      passo('pointerdown', 8, 160, 60); passo('pointermove', 8, 180, 20); passo('pointerup', 8, 180, 20);
      const mudou = tela.toDataURL() !== antes;
      passo('pointermove', 7, 120, 25); passo('pointerup', 7, 120, 25);
      return [mudou, tela.toDataURL() !== antes];
    });
    expect(riscou).toEqual([false, true]);
  });

  test('com o dedo de verdade, o traço que vira rolagem arma o quadro, e o seguinte assina', async ({ browser, baseURL }) => {
    const contexto = await browser.newContext({ baseURL, viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
    const page = await contexto.newPage(), cdp = await contexto.newCDPSession(page);
    await page.goto('/index.html');
    const folha = page.locator('[data-assinatura]'), dica = page.locator('[data-assinar-texto]');
    await expect(dica).toHaveText('Toque no quadro amarelo. Depois, assine com o dedo.');
    const riscar = async (...cantos) => { // em partes do quadro, com o dedo passando pelo caminho
      await folha.evaluate((t) => t.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForTimeout(100);
      const q = await folha.boundingBox(), tocar = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ id: 1, x: q.x + p[0] * q.width, y: q.y + p[1] * q.height }] : [] });
      await tocar('touchStart', cantos[0]);
      for (let c = 1; c < cantos.length; c++) for (let i = 1; i <= 7; i++) {
        await page.waitForTimeout(12);
        await tocar('touchMove', [0, 1].map((e) => cantos[c - 1][e] + ((cantos[c][e] - cantos[c - 1][e]) * i) / 7));
      }
      await tocar('touchEnd');
      await page.waitForTimeout(600);
    };
    await riscar([0.5, 0.5], [0.5, -3]); // quem só está rolando a página segue rolando
    await expect(folha).not.toHaveAttribute('data-assinando');
    for (const letra of [[[0.2, 0.15], [0.17, 0.85], [0.55, 0.6], [0.85, 0.6]], [[0.15, 0.85], [0.25, 0.15], [0.35, 0.85], [0.85, 0.6]]]) { // L e A
      await riscar(...letra);
      await expect(folha).not.toHaveAttribute('data-assinada');
      await expect(dica).toHaveText('Agora assine com o dedo.');
      await riscar(...letra);
      await expect(folha).toHaveAttribute('data-assinada');
      await expect(dica).toContainText('Nada foi enviado');
      await page.reload();
    }
    await contexto.close();
  });

  test('o contrato troca as variáveis pelos dados, e o que é pessoal fica sob tarja', async ({ page }) => {
    await page.goto('/index.html');
    const dados = page.locator('.contrato__variaveis b');
    const visivel = () => dados.evaluateAll((els) => els.map((e) => +getComputedStyle(e).clipPath.replace(/inset\((.*)\)/, '$1').split(' ')[1]?.replace(/[^\d.]/g, '') || 0));
    await irPara(page, 'contrato', 0.44);
    await expect.poll(async () => Math.min(...await visivel())).toBe(100); // o parser ainda está achando as variáveis
    await irPara(page, 'contrato', 0.9);
    await expect.poll(async () => Math.max(...await visivel())).toBe(0); // cada campo se escreve no tempo
    const data = /^\d{2}\/\d{2}\/\d{4}$/;
    await expect(dados).toHaveText(['', '', '', '', 'Repositor de mercadorias', '5x2', 'não possui', 'R$ 1.850,00', 'mil oitocentos e cinquenta reais', data, data, '45', data]);
    // começa hoje: 45 dias contando o primeiro, prorrogados até completar 90
    const dias = await dados.evaluateAll((els) => els.map((e) => e.textContent.split('/').reverse()).filter((d) => d.length === 3).map(([a, m, d]) => Date.UTC(a, m - 1, d) / 864e5));
    expect(dias.map((d) => d - dias[0])).toEqual([0, 44, 89]);
    // o texto cabe na marca, e a vazia é preta
    expect(await dados.evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))).toEqual([]);
    await expect(dados.first()).toHaveCSS('background-color', 'rgb(11, 11, 12)');
  });

  for (const [onde, tamanho] of TELAS) {
    test(`${onde}, quem para de rolar no meio do contrato nunca encontra um campo pela metade`, async ({ page }) => {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      const paradas = await page.evaluate(async (celular) => {
        const alto = (e) => e.getBoundingClientRect().top + scrollY, cena = document.querySelector('.cena--contrato'), folha = cena.querySelector('.contrato__folha'), achados = [];
        for (let n = 0; n <= 8; n++) {
          // no computador, a cena presa; no celular, a folha que atravessa a janela
          const y = celular ? alto(folha) - innerHeight + (0.42 + n * 0.02) * (innerHeight + folha.offsetHeight) : alto(cena) + (0.5 + n * 0.05) * (cena.offsetHeight - innerHeight);
          scrollTo({ top: y, behavior: 'instant' });
          // espera o desenho parar de mudar: campo preso à rolagem ficaria pela metade parado
          const ler = () => [...cena.querySelectorAll('.contrato__variaveis b')].map((b) => parseFloat(getComputedStyle(b).clipPath.split(' ')[1]) || 0);
          let antes, agora = ler();
          do { antes = agora.join(); await new Promise((ok) => setTimeout(ok, 200)); agora = ler(); } while (agora.join() !== antes || cena.querySelector('.contrato__folha').getAnimations({ subtree: true }).some((a) => a instanceof CSSTransition && a.playState === 'running'));
          achados.push(agora);
        }
        return achados;
      }, tamanho === CELULAR);
      expect(paradas.flat().filter((falta) => falta > 0 && falta < 100)).toEqual([]);
      expect(paradas.filter((campos) => new Set(campos).size === 2).length, 'com uns cheios e outros por encher').toBeGreaterThan(1);
    });
  }

  for (const reducedMotion of ['no-preference', 'reduce']) for (const [width, height] of [[1440, 900], [390, 664]]) {
    test(`nome comprido não perde letra: encolhe e, se não couber, fica só o primeiro (${width} px${reducedMotion === 'reduce' ? ', movimento reduzido' : ''})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      // um nome depois do outro, sem recarregar: a medida não pode partir do tamanho que o anterior deixou
      for (const nome of ['Ana Beatriz Souza', 'Luiz Henrique Santana', 'João Pedro Almeida', 'Maria Fernanda de Oliveira Cavalcanti', 'Ana Lima', 'Rodrigo Nascimento']) {
        await page.locator('#seu-nome').fill(nome);
        // em frações de pixel: scrollWidth arredonda e esconde a sobra que traz as reticências
        const cortados = await page.locator('main .tarja [data-nome]').evaluateAll((els) => els.filter((e) => {
          const texto = document.createRange(), estilo = getComputedStyle(e); texto.selectNodeContents(e);
          const cabe = e.getBoundingClientRect().width - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
          return cabe > 0 && texto.getBoundingClientRect().width > cabe + 0.1;
        }).map((e) => e.closest('[class*="cena--"], section')?.className + ': ' + e.textContent));
        expect(cortados, nome).toEqual([]);
      }
    });
  }

  test('em janela larga e baixa, o nome termina de entrar na camisa antes de o saldo zerar', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 540 });
    await page.goto('/index.html');
    await campoDoNome(page).fill(NOME);
    const falta = await page.evaluate(async () => {
      const cena = document.querySelector('.cena--epi'), alto = (e) => e.getBoundingClientRect().top + scrollY;
      const fim = alto(cena.querySelector('.cena__nota')) - innerHeight * 0.6, prazo = performance.now() + 8000;
      for (let y = alto(cena) - innerHeight; performance.now() < prazo; y = Math.min(y + 12, fim)) { // para onde a nota se lê
        scrollTo({ top: y, behavior: 'instant' });
        await new Promise(requestAnimationFrame);
        if (getComputedStyle(cena.querySelector('.corrida__saldo b:last-child')).opacity > 0.5) return getComputedStyle(cena.querySelector('.corrida__chegada')).clipPath;
      }
      return 'o saldo não zerou';
    });
    expect(falta).toMatch(/^none$|^inset\(0(px|%)?( 0(px|%)?){0,3}\)$/);
  });

  test('com o pedido efetivado, o nome segue viagem uma vez só', async ({ page }) => {
    await page.goto('/index.html');
    await irPara(page, 'ferias', 0.8);
    for (const nome of ['Religar o ERP', 'Efetivar o pedido']) await passoDoErp(page, nome);
    await irPara(page, 'ferias', 1.7);
    await expect(page.locator('.viajante')).toHaveAttribute('data-visivel', '');
    await expect(page.locator('.cena .etapas li:last-child .tarja')).toHaveCSS('visibility', 'hidden');
  });

  test('efetivar com a cena já saindo da janela também leva o nome ao ERP', async ({ page }) => {
    for (const tamanho of [COMPUTADOR, { width: 1366, height: 640 }]) {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await campoDoNome(page).fill(NOME);
      await irPara(page, 'ferias', 1);
      await page.evaluate(() => scrollBy({ top: 150, behavior: 'instant' }));
      for (const nome of ['Religar o ERP', 'Efetivar o pedido']) await passoDoErp(page, nome); // sem rolar mais
      const onde = () => page.evaluate(() => {
        const coluna = document.querySelector('.cena .etapas li:last-child').getBoundingClientRect();
        return [...document.querySelectorAll('.viajante, .cena--ferias .tarja')].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
          .map((e) => { const r = e.getBoundingClientRect(); return r.left >= coluna.left && r.right <= coluna.right ? 'no ERP' : 'fora dele'; });
      });
      await expect.poll(onde, `${tamanho.width} × ${tamanho.height}`).toEqual(['no ERP']);
    }
  });

  test('o nome fica com a camisa que levou, e o pedido de férias já chega com ele', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    await campoDoNome(page).fill(NOME);
    const camisa = page.locator('.corrida__chegada'), solicitacao = page.locator('.etapas [data-parada="7"]'), viajante = page.locator('.viajante');
    for (const p of [1.2, 1.6, 2, 2.4]) {
      await irPara(page, 'epi', p);
      await expect(camisa, `em ${p}`).toHaveCSS('visibility', 'visible');
      await expect(viajante, `em ${p}`).not.toHaveAttribute('data-visivel');
    }
    await expect(solicitacao).toHaveCSS('visibility', 'visible');
    await expect(solicitacao).toBeInViewport({ ratio: 1 });
  });

  test('quem responde à denúncia e sobe ainda encontra o nome no pedido', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    await campoDoNome(page).fill(NOME);
    await irPara(page, 'denuncia', 0.95);
    await page.getByRole('radio', { name: 'Sim' }).check();
    await irPara(page, 'ferias', 1);
    for (const parada of ['9', '10']) await expect(page.locator(`.cena [data-parada="${parada}"]`)).toHaveCSS('visibility', 'visible');
  });

  test('no celular, responder à denúncia não anda a página nem chama o cabeçalho', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/index.html');
    const pergunta = page.locator('.identidade'), cabecalho = page.locator('.site-header');
    const alvo = await pergunta.evaluate((e) => e.getBoundingClientRect().top + scrollY - 200);
    for (let falta = 240; falta >= 0; falta -= 40) { // desce como o dedo: o cabeçalho sai
      await page.evaluate((y) => new Promise((ok) => { scrollTo({ top: y, behavior: 'instant' }); requestAnimationFrame(() => requestAnimationFrame(ok)); }), alvo - falta);
    }
    await expect(cabecalho).toHaveAttribute('data-oculto', '');
    const antes = await pergunta.evaluate((e) => [Math.round(e.getBoundingClientRect().top), Math.round(scrollY)]);
    await page.getByRole('radio', { name: 'Sim' }).check();
    await page.waitForTimeout(200);
    expect(await pergunta.evaluate((e) => [Math.round(e.getBoundingClientRect().top), Math.round(scrollY)])).toEqual(antes);
    await expect(cabecalho).toHaveAttribute('data-oculto', '');
  });

  test('no celular, os valores do contrato que cabem na tela aparecem inteiros', async ({ page }) => {
    for (const width of [320, 360, 390, 430, 540]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/index.html');
      const cortados = await page.locator('.contrato__variaveis b').evaluateAll((els) => els.filter((e) => e.textContent).map((e) => {
        e.closest('.contrato__folha').style.animation = 'none'; // a folha já perto
        const texto = document.createRange(); texto.selectNodeContents(e);
        const r = texto.getBoundingClientRect();
        return [e.textContent, r.left, r.right];
      }).filter(([, a, b]) => b > 0 && (a < 0 || b > innerWidth)).map(([t, a, b]) => `${t} (de ${Math.round(a)} a ${Math.round(b)})`));
      expect(cortados, `${width} px`).toEqual([]);
    }
  });

  for (const [width, height] of [[1280, 600], [1366, 650], [1440, 545], [1440, 900]]) test(`assinar não tira a folha do lugar, a ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const nome of ['', NOME]) {
      await page.goto('/index.html');
      await campoDoNome(page).fill(nome);
      await irPara(page, 'contrato', 0.95);
      const quadro = page.locator('.contrato [data-assinatura]'), dica = page.locator('.contrato [data-assinar-texto]'), antes = await quadro.boundingBox(), onde = nome || 'sem nome';
      await page.mouse.move(antes.x + antes.width * 0.2, antes.y + antes.height * 0.6);
      await page.mouse.down();
      for (const [x, y] of [[0.4, 0.3], [0.6, 0.7], [0.8, 0.4]]) await page.mouse.move(antes.x + antes.width * x, antes.y + antes.height * y, { steps: 5 });
      await page.mouse.up();
      await expect(dica.locator('code')).toHaveText(/^SHA-256 [0-9a-f]{12}…$/);
      expect(Math.abs((await quadro.boundingBox()).y - antes.y), onde).toBeLessThan(1);
      // a frase inteira, entre a folha e o fim da janela
      const [acima, abaixo] = await dica.evaluate((e) => { const t = document.createRange(); t.selectNodeContents(e); const r = t.getBoundingClientRect(); return [r.top - document.querySelector('.contrato__folha').getBoundingClientRect().bottom, innerHeight - r.bottom]; });
      expect(acima, onde).toBeGreaterThan(0);
      expect(abaixo, onde).toBeGreaterThan(0);
      await page.evaluate(() => sessionStorage.clear());
    }
  });

  test('girar o celular não estica a assinatura, e o traço seguinte sai embaixo do ponteiro', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/cadastro-assinatura.html');
    const quadro = page.locator('[data-assinatura]');
    const riscar = async (de, ate) => {
      await quadro.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const c = await quadro.boundingBox();
      await page.mouse.move(c.x + c.width * de[0], c.y + c.height * de[1]);
      await page.mouse.down();
      await page.mouse.move(c.x + c.width * ate[0], c.y + c.height * ate[1], { steps: 8 });
      await page.mouse.up();
      await expect(page.locator('[data-assinar-texto]')).toContainText('Assinado às');
    };
    await riscar([0.2, 0.3], [0.8, 0.3]);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(quadro).toHaveCSS('object-fit', 'contain');
    await riscar([0.2, 0.7], [0.8, 0.7]);
    // há tinta no meio do traço novo, na mesma fração do desenho e do quadro
    expect(await quadro.evaluate((t) => { const d = t.getContext('2d').getImageData(t.width / 2 - 2, t.height * 0.7 - 6, 4, 12).data; return Math.max(...d.filter((_, i) => i % 4 === 3)); })).toBeGreaterThan(200);
  });

  test('o teclado para no botão do ERP e leva a cena até a queda', async ({ page }) => {
    await page.goto('/index.html');
    await irPara(page, 'epi', 1);
    await page.locator('.cena--epi a.link').focus();
    await page.keyboard.press('Tab');
    const botao = page.getByRole('button', { name: 'Religar o ERP' });
    await expect(botao).toBeFocused();
    await expect(botao).toHaveCSS('opacity', '1');
    await expect(botao).toBeInViewport();
  });

  test('cada cena diz de que projeto é, também a quem só ouve', async ({ page }) => {
    const projetos = { vaga: 'Recrutamento e seleção', contrato: 'Modelos de documentos', epi: 'Estoque e EPI', ferias: 'Integração com ERP Senior', denuncia: 'Canal de denúncias' };
    for (const [width, height] of [[1440, 900], [1024, 700]]) { // na janela baixa o nome não aparece, mas segue no título
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      for (const [cena, projeto] of Object.entries(projetos)) await expect(page.getByRole('article', { name: new RegExp(`^${projeto} ?: `) }), `${cena}, ${width} × ${height}`).toHaveAttribute('data-cena', cena);
    }
  });

  test('o nome do projeto aparece inteiro abaixo do cabeçalho, ou não aparece quando falta altura', async ({ page }) => {
    for (const [width, height, aVista] of [[1440, 900, true], [1366, 607, true], [1180, 746, true], [390, 664, true], [1024, 700, false], [1280, 585, false], [2560, 720, false]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
      const livres = await page.evaluate(async (presas) => {
        await document.fonts.load('400 16px "Special Gothic"');
        const medidas = [];
        for (const cena of document.querySelectorAll('.cena[data-cena]')) {
          // no meio da cena presa; empilhada, com o começo dela logo abaixo do cabeçalho
          scrollTo({ top: cena.getBoundingClientRect().top + scrollY + (presas ? (cena.offsetHeight - innerHeight) / 2 : -60), behavior: 'instant' });
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
          const nome = cena.querySelector('.cena__projeto'), r = document.createRange();
          r.selectNodeContents(nome);
          medidas.push(getComputedStyle(nome).clipPath === 'none' ? r.getBoundingClientRect().top - Math.max(0, document.querySelector('.site-header').getBoundingClientRect().bottom) : null);
        }
        return medidas;
      }, width >= 1024);
      expect(livres, `${width} × ${height}`).toHaveLength(5);
      for (const livre of livres) if (aVista) expect(livre, `${width} × ${height}: distância até o cabeçalho`).toBeGreaterThan(8); else expect(livre, `${width} × ${height}`).toBeNull();
    }
  });

  test('a nota de cada cena não encosta no texto', async ({ page }) => {
    await page.goto('/index.html');
    for (const [width, height] of [[1024, 600], [1024, 640], [1024, 768], [1024, 840], [1112, 834], [1254, 545], [1280, 570], [1280, 600], [1280, 720], [1366, 593], [1366, 640], [1366, 768], [1440, 900], [1536, 545], [1536, 730]]) {
      await page.setViewportSize({ width, height });
      const encostos = await page.locator('[data-cena]').evaluateAll((cenas) => cenas.flatMap((cena) => {
        const letras = (e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].filter((q) => q.width > 1); };
        const nota = cena.querySelector('.cena__nota'), folha = cena.querySelector('.contrato__folha');
        if (!nota) return [];
        if (folha && letras(nota).some((a) => a.right > folha.getBoundingClientRect().left)) return ['a nota do contrato entra embaixo da folha'];
        return [...cena.querySelectorAll('.cena__texto h3, .cena__texto p, .cena__mais p')].filter((t) => letras(nota).some((a) => letras(t).some((b) =>
          Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1)))
          .map((t) => cena.dataset.cena + ': ' + t.textContent.trim().slice(0, 40));
      }));
      expect(encostos, `${width} × ${height}`).toEqual([]);
    }
  });

  test('no celular, a frase da virada já está no escuro, com a mesma letra da que acende', async ({ page }) => {
    for (const [width, height] of [[390, 664], [820, 1180]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      const [apagada, acesa] = await page.evaluate(() => {
        const letra = (e) => ['fontSize', 'fontWeight', 'fontStretch', 'lineHeight', 'letterSpacing', 'wordSpacing', 'textWrap', 'paddingTop', 'paddingLeft', 'maxWidth', 'width'].map((k) => k + ' ' + e[k]);
        const noite = document.querySelector('.virada__noite'), h2 = document.querySelector('.virada h2');
        return [[noite.dataset.frase, ...letra(getComputedStyle(noite, '::before'))], [h2.textContent, ...letra(getComputedStyle(h2))]];
      });
      expect(apagada, `${width} × ${height}`).toEqual(acesa);
    }
  });

  for (const [width, height] of [[360, 640], [375, 553], [390, 664], [390, 844], [768, 1024], [820, 1180], [1080, 1920], [1024, 640], [1440, 900]]) {
    test(`na virada há um rosto só, e a frase aparece inteira, a ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      await irPara(page, 'virada', 1);
      const v = await page.locator('.virada').evaluate((secao) => {
        const caixa = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); };
        const alcance = document.createRange(); alcance.selectNodeContents(secao.querySelector('h2'));
        const letras = [...alcance.getClientRects()];
        return { fotos: [...secao.querySelectorAll('img')].map(caixa), pe: Math.max(...letras.map((r) => r.bottom)), topo: Math.min(...letras.map((r) => r.top)), lado: Math.max(...letras.map((r) => r.right)) };
      });
      const desvio = Math.max(...v.fotos[0].map((n, i) => Math.abs(n - v.fotos[1][i])));
      expect(desvio, 'a foto escura e a clara no mesmo lugar').toBeLessThanOrEqual(2);
      expect(v.topo).toBeGreaterThanOrEqual(0);
      expect(Math.max(v.pe - height, v.lado - width)).toBeLessThanOrEqual(0);
      if (width < 900) expect(v.pe, 'a cabeça começa abaixo da frase').toBeLessThanOrEqual(v.fotos[1][1] + 8);
    });
  }

  test('no toque, a fachada diz o nome do projeto antes de abrir o case', async ({ browser, baseURL }) => {
    const contexto = await browser.newContext({ baseURL, viewport: CELULAR, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await contexto.newPage();
    await page.goto('/index.html');
    const janela = page.locator('.fachada__janelas a').nth(5), tarja = page.locator('.fachada__abrir');
    const destino = (await janela.getAttribute('href')).split('/').pop();
    const projeto = await page.locator(`.indice th a[href="${destino}"]`).textContent();
    await expect(tarja).toBeVisible();
    // de início, oferece um projeto que a pessoa não viu nas cenas nem vai ver nas capas logo abaixo
    const oferta = (await tarja.getAttribute('href')).split('/').pop();
    await expect(page.locator(`.indice th a[href="${oferta}"]`)).toHaveCount(1);
    await expect(page.locator(`.cena__mais a[href="${oferta}"], .indice tr:has(.indice__capa) a[href="${oferta}"]`)).toHaveCount(0);
    await janela.tap();
    await expect(tarja).toContainText(projeto);
    await expect(page).toHaveURL(/index\.html$/);
    // o nome aparece onde a pessoa está olhando: dentro da janela e acima da barra fixa
    const [nome, barra] = [await tarja.boundingBox(), await page.locator('[data-barra]').boundingBox()];
    expect(nome.y).toBeGreaterThan(0);
    expect(nome.y + nome.height).toBeLessThanOrEqual(barra.y + 1);
    await tarja.tap();
    await expect(page).toHaveURL(new RegExp(`/${destino}$`));
    await contexto.close();
  });

  test('o texto que ainda espera a luz já se lê, em cada superfície', async ({ page }) => {
    await page.goto('/index.html');
    const razoes = await page.evaluate(() => {
      const lum = (cor) => {
        const [r, v, b] = cor.match(/\w\w/g).map((h) => parseInt(h, 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * v + 0.0722 * b;
      };
      const razao = (el) => {
        const s = getComputedStyle(el), [a, b] = ['--apagado', '--bg'].map((n) => lum(s.getPropertyValue(n))).sort((m, n) => n - m);
        return (a + 0.05) / (b + 0.05);
      };
      return ['light', 'dark'].flatMap((tema) => { document.documentElement.dataset.theme = tema; return [razao(document.documentElement), razao(document.querySelector('.palco'))]; });
    });
    for (const r of razoes) expect(r).toBeGreaterThanOrEqual(3); // o mínimo para letra grande
  });

  test('a virada tem contraste do começo ao fim, nos dois temas', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    for (const tema of ['light', 'dark']) {
      await page.addInitScript((t) => localStorage.setItem('theme', t), tema);
      await page.goto('/index.html');
      for (const p of [0.3, 0.5, 0.7, 1]) {
        await irPara(page, 'virada', p);
        const razao = await page.locator('#virada-titulo').evaluate((h) => {
          const lum = (cor) => { // qualquer formato de cor vira pixel
            const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
            g.fillStyle = cor; g.fillRect(0, 0, 1, 1);
            const [r, v, b] = [...g.getImageData(0, 0, 1, 1).data].map((c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
            return 0.2126 * r + 0.7152 * v + 0.0722 * b;
          };
          const [a, b] = [lum(getComputedStyle(h).color), lum(getComputedStyle(h.closest('.virada__dia')).backgroundColor)].sort((m, n) => n - m);
          return (a + 0.05) / (b + 0.05);
        });
        expect(razao, `${tema}, ${p}`).toBeGreaterThan(7);
      }
    }
  });

  test('a fachada chega apagada e acende quando entra na tela', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    const apagadas = page.locator('.fachada__janelas a[data-apagada]');
    await expect(apagadas).toHaveCount(TOTAL);
    await page.locator('.fachada').scrollIntoViewIfNeeded();
    await expect(apagadas).toHaveCount(0);
    // com movimento reduzido, já chega acesa
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await expect(page.locator('.fachada__janelas a')).toHaveCount(TOTAL);
    await expect(apagadas).toHaveCount(0);
  });

  test('a tabela começa com nove projetos, e um perfil abre todos os dele', async ({ page }) => {
    const linhas = page.locator('tr[data-previa]'), perfis = page.getByRole('group', { name: 'Perfil de uso' });
    const visiveis = () => linhas.evaluateAll((trs) => trs.filter((tr) => tr.offsetHeight > 0).length);
    for (const tamanho of [CELULAR, COMPUTADOR]) {
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      expect(await visiveis()).toBe(9);
      await perfis.getByRole('button', { name: 'Colaborador' }).click();
      const doPerfil = await linhas.evaluateAll((trs) => trs.filter((tr) => tr.querySelector('td').textContent.trim() !== 'Não').length);
      expect(await visiveis()).toBe(tamanho === CELULAR ? doPerfil : TOTAL); // no computador, as outras ficam esmaecidas
      await perfis.getByRole('button', { name: 'Todos' }).click();
      expect(await visiveis()).toBe(9);
    }
  });

  test('as janelas acesas de cada perfil são as da tabela', async ({ page }) => {
    await page.goto('/index.html');
    const linhas = await page.locator('tr[data-previa]').evaluateAll((trs) => trs.map((tr) => ({
      href: tr.querySelector('a').getAttribute('href'),
      usa: [...tr.querySelectorAll('td')].map((td) => td.textContent.trim() !== 'Não'),
    })));
    const janelas = page.locator('.fachada__janelas a');
    expect(await janelas.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(linhas.map((l) => l.href));
    const perfis = page.getByRole('group', { name: 'Perfil de uso' });
    for (const [nome, coluna] of [['Colaborador', 0], ['Gestão', 1], ['RH', 2], ['Outros perfis', 3], ['Todos', -1]]) {
      const botao = perfis.getByRole('button', { name: nome });
      await botao.click();
      const esperado = linhas.map((l) => coluna < 0 || l.usa[coluna]);
      await expect.poll(() => janelas.evaluateAll((as) => as.map((a) => !a.hasAttribute('data-apagada')))).toEqual(esperado);
      await expect(botao).toHaveAccessibleName(`${nome} ${esperado.filter(Boolean).length}`);
      await expect(botao).toHaveAttribute('aria-pressed', 'true');
    }
  });
});

test('no celular, a barra da fachada guarda a janela escolhida enquanto a página rola', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
  await page.goto('/index.html');
  const janela = page.locator('.fachada__janelas a[href="arquitetura-multicliente.html"]'), barra = page.locator('.fachada__abrir');
  await page.locator('.fachada').evaluate((f) => f.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await janela.tap();
  await expect(barra).toContainText('Arquitetura multi-tenant');
  // a tabela embaixo passa pelo meio da tela, linha por linha
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => new Promise((ok) => { scrollBy({ top: 90, behavior: 'instant' }); requestAnimationFrame(() => requestAnimationFrame(ok)); }));
    await expect(barra).toHaveAttribute('href', /arquitetura-multicliente\.html$/);
  }
  await ctx.close();
});

test.describe('quem chega pelo menu', () => {
  // o que cobre um dado abre por tempo; ligado à rolagem, ficava pela metade para quem parava ali
  for (const [onde, tamanho] of TELAS) {
    test(`${onde}, encontra os fatos e as marcas da stack já descobertos`, async ({ page }) => {
      const erros = ouvirErros(page);
      const cobertos = (naTela) => page.locator('[data-coberto]').evaluateAll((els, sim) => els.filter((e) => {
        const r = e.getBoundingClientRect();
        return (r.top < innerHeight && r.bottom > 0) === sim;
      }).length, naTela);
      await page.setViewportSize(tamanho);
      // no celular, Sobre chega com o retrato em cima, na luz
      const limite = (id) => (tamanho === CELULAR && id === 'sobre' ? 420 : 90);
      for (const origem of ['/index.html', '/estoque-epi.html']) {
        for (const [secao, id] of [['Sobre', 'sobre'], ['Stack', 'stack']]) {
          await page.goto(origem);
          if (origem === '/index.html') await expect.poll(() => cobertos(false)).toBeGreaterThan(10); // longe da janela, esperam
          if (tamanho === CELULAR) await page.getByRole('button', { name: 'Abrir menu' }).click();
          await page.getByRole(tamanho === CELULAR ? 'dialog' : 'banner').getByRole('link', { name: secao, exact: true }).click();
          await expect.poll(() => page.evaluate((i) => Math.round(document.getElementById(i)?.getBoundingClientRect().top ?? 9999), id)).toBeLessThan(limite(id));
          await expect(page.locator('html')).not.toHaveAttribute('data-salto');
          await expect.poll(() => cobertos(true), { message: `${origem}, ${secao}` }).toBe(0);
        }
      }
      expect(erros).toEqual([]);
    });
  }
});

test('no notebook, o menu mostra logo o telefone, os três números e o começo da stack', async ({ page }) => {
  const inteiros = { Contato: ['contato', '(61) 99184-8154', 'Enviar e-mail'], Experiência: ['experiencia', '608', /^até 500$/, '200+'], Stack: ['stack', /^MVC/, /^Google Gemini/] };
  for (const [width, height] of [[1280, 720], [1440, 900], [1920, 950]]) {
    await page.goto('about:blank');
    await page.setViewportSize({ width, height });
    await page.goto('/index.html');
    for (const [secao, [id, ...textos]] of Object.entries(inteiros)) {
      await page.getByRole('banner').getByRole('link', { name: secao, exact: true }).click();
      await expect(page.locator('html')).not.toHaveAttribute('data-salto');
      for (const texto of textos) await expect(page.locator(`#${id}`).getByText(texto, { exact: true }).last(), `${secao}, ${texto}, ${width} × ${height}`).toBeInViewport({ ratio: 1 });
    }
  }
});

test('no notebook, quem vem pelo menu chega ao contato com os botões inteiros', async ({ page }) => {
  for (const [width, height] of [[1280, 600], [1366, 607], [1366, 641], [1536, 730]]) {
    await page.goto('about:blank'); // com a página aberta, mudar a janela devolve a pessoa ao ponto que ela lia
    await page.setViewportSize({ width, height });
    await page.goto('/index.html#contato');
    await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('#contato').getBoundingClientRect().top)), `${width} × ${height}`).toBeLessThan(100);
    expect(await page.locator('#contato .btn--primary').evaluate((b) => innerHeight - b.getBoundingClientRect().bottom), `${width} × ${height}`).toBeGreaterThan(12);
  }
});

test.describe('a abertura', () => {
  // com a máquina ocupada o navegador estima a rede como 3g, e aí o site não pede a luz do retrato
  const fixarRede = (page, rede) => page.addInitScript((r) => Object.defineProperty(Navigator.prototype, 'connection', { get: () => r }), rede);
  test.beforeEach(({ page }) => fixarRede(page, { effectiveType: '4g', saveData: false }));

  test('no celular, nome, função e ações cabem na primeira tela', async ({ page }) => {
    // alturas que sobram entre as barras do navegador
    for (const [width, height] of [[390, 664], [375, 553], [360, 640], [360, 560], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      const abertura = page.locator('.abertura');
      for (const alvo of [
        abertura.getByRole('heading', { level: 1 }),
        abertura.getByRole('definition').first(),
        abertura.getByRole('link', { name: `Ver os ${TOTAL} projetos` }),
        abertura.getByRole('link', { name: 'Fale comigo' }),
      ]) await expect(alvo, `${width} × ${height}`).toBeInViewport({ ratio: 1 });
      await expect(abertura.getByRole('link', { name: `Ver os ${TOTAL} projetos` })).toHaveAttribute('href', 'projects.html');
    }
  });

  test('em tablet em pé e em meia janela de notebook, função, botões e campo cabem na primeira tela', async ({ page }) => {
    for (const [width, height] of [[768, 1024], [820, 1180], [683, 600], [683, 728], [640, 600]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      const abertura = page.locator('.abertura');
      for (const alvo of [abertura.getByRole('definition').first(), abertura.getByRole('link', { name: `Ver os ${TOTAL} projetos` }), page.locator('.convite__campo')]) await expect(alvo, `${width} × ${height}`).toBeInViewport({ ratio: 1 });
    }
  });

  // o desenho corre em um worker: o arquivo é servido com a placa de vídeo trocada só lá dentro
  const trocarPlaca = (page, codigo) => page.route('**/retrato.js', async (rota) => {
    const resposta = await rota.fetch();
    await rota.fulfill({ response: resposta, body: `if (typeof document === 'undefined') { ${codigo} }\n${await resposta.text()}` });
  });

  test('sem WebGL, fica a foto já iluminada', async ({ page }) => {
    const erros = ouvirErros(page);
    await trocarPlaca(page, 'OffscreenCanvas.prototype.getContext = () => null;');
    const chegou = page.waitForEvent('worker');
    await page.goto('/index.html');
    const worker = await chegou;
    await worker.waitForEvent('close'); // desistiu e foi embora
    await expect(page.locator('[data-retrato]')).not.toHaveAttribute('data-vivo');
    await expect(page.locator('[data-retrato] canvas')).toHaveCount(0);
    await expect(page.locator('.retrato__luz')).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('retrato-ligando'))).toBeNull();
    expect(erros).toEqual([]);
  });

  test('recarregar assim que a luz liga não conta como queda', async ({ page }) => {
    await trocarPlaca(page, `const pedir = OffscreenCanvas.prototype.getContext;
      OffscreenCanvas.prototype.getContext = function (tipo, opcoes) { return pedir.call(this, tipo, { ...opcoes, failIfMajorPerformanceCaveat: false }); };`);
    await page.goto('/index.html');
    test.skip(!(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))), 'navegador sem WebGL2');
    for (let vez = 0; vez < 3; vez++) {
      await expect(page.locator('[data-retrato]')).toHaveAttribute('data-vivo', '', { timeout: 10_000 });
      await page.reload();
    }
  });

  test('a luz do retrato segue o ponteiro só em cima do rosto: no menu, no nome e nos botões, fica nos olhos', async ({ page }) => {
    await trocarPlaca(page, `const pedir = OffscreenCanvas.prototype.getContext;
      OffscreenCanvas.prototype.getContext = function (tipo, opcoes) { return pedir.call(this, tipo, { ...opcoes, failIfMajorPerformanceCaveat: false }); };
      addEventListener('message', (ev) => { if (ev.data.ponteiro) self.recado = ev.data; });`);
    await page.setViewportSize(COMPUTADOR);
    await page.goto('/index.html');
    test.skip(!(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))), 'navegador sem WebGL2');
    const caixa = page.locator('[data-retrato]'), abertura = page.locator('.abertura');
    await expect(caixa).toHaveAttribute('data-vivo', '', { timeout: 10_000 });
    const [worker] = page.workers(), rosto = await caixa.boundingBox();
    const longeDosOlhos = () => worker.evaluate(() => Math.abs(self.recado.ponteiro.y - self.recado.repouso));
    for (const alvo of [abertura.getByRole('link', { name: `Ver os ${TOTAL} projetos` }), abertura.getByRole('heading', { level: 1 }), page.getByRole('banner').getByRole('link', { name: 'Projetos' })]) {
      await page.mouse.move(rosto.x + rosto.width * 0.3, rosto.y + rosto.height * 0.42); // a boca
      await expect.poll(longeDosOlhos).toBeGreaterThan(0.05);
      await alvo.hover();
      await expect.poll(longeDosOlhos, await alvo.textContent()).toBe(0);
    }
  });

  test('com economia de dados ou rede lenta, a luz do retrato nem é pedida', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => { if (/retrato(-mapas)?\.js$/.test(r.url())) pedidos.push(r.url()); });
    for (const rede of [{ effectiveType: '4g', saveData: true }, { effectiveType: '3g', saveData: false }]) {
      await fixarRede(page, rede);
      await page.goto('/index.html', { waitUntil: 'load' });
      await page.evaluate(() => new Promise((ok) => requestIdleCallback(() => setTimeout(ok, 100))));
      await expect(page.locator('.retrato__luz')).toBeVisible();
    }
    expect(pedidos).toEqual([]);
  });

  test('se a placa de vídeo cair, volta a foto; na segunda queda, não insiste', async ({ page }) => {
    // em máquina sem placa, aceita o desenho por software só para testar a queda
    await trocarPlaca(page, `const pedir = OffscreenCanvas.prototype.getContext;
      OffscreenCanvas.prototype.getContext = function (tipo, opcoes) { return (self.placa = pedir.call(this, tipo, { ...opcoes, failIfMajorPerformanceCaveat: false })); };`);
    await page.goto('/index.html');
    test.skip(!(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))), 'navegador sem WebGL2');
    const caixa = page.locator('[data-retrato]'), foto = page.locator('.retrato__luz');
    await expect(caixa).toHaveAttribute('data-vivo', '', { timeout: 10_000 });
    const [worker] = page.workers();
    const derrubar = () => worker.evaluate(() => { self.queda ??= self.placa.getExtension('WEBGL_lose_context'); self.queda.loseContext(); });
    await derrubar();
    await expect(caixa).not.toHaveAttribute('data-vivo');
    await expect(foto).toBeVisible();
    await worker.evaluate(() => self.queda.restoreContext());
    await expect(caixa).toHaveAttribute('data-vivo', '');
    await derrubar();
    await expect(caixa.locator('canvas')).toHaveCount(0);
    await expect(caixa).not.toHaveAttribute('data-vivo');
    await expect(foto).toBeVisible();
  });

  for (const cena of ['vaga', 'contrato', 'epi', 'ferias', 'denuncia']) {
    test(`quem para no meio da cena ${cena} lê tudo: nenhum texto fica abaixo do contraste mínimo`, async ({ page }) => {
      await page.setViewportSize(COMPUTADOR);
      await page.goto('/index.html');
      await campoDoNome(page).fill(NOME);
      for (const ponto of [0.15, 0.5, 0.85]) {
        await irPara(page, cena, ponto);
        await page.waitForTimeout(400); // o que muda no tempo termina de mudar
        const { violations } = await new AxeBuilder({ page }).include(`[data-cena="${cena}"]`).withRules(['color-contrast']).analyze();
        expect(violations.flatMap((v) => v.nodes.map((n) => n.target + ': ' + n.any[0]?.message)), `em ${ponto} da cena`).toEqual([]);
      }
    });
  }

  /* o axe não mede texto sobre imagem: aqui as letras somem e se mede o que está atrás delas */
  for (const [width, height] of [[320, 568], [390, 664], [683, 600], [768, 1024], [800, 600], [1024, 768], [1440, 900], [1920, 950]]) {
    test(`em ${width} × ${height}, todo texto sobre a foto tem contraste`, async ({ page }) => {
      test.setTimeout(40_000); // sem placa de vídeo, cada captura da luz demora
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      await page.locator('[data-retrato][data-vivo]').waitFor({ timeout: 4000 }).catch(() => {}); // sem WebGL, mede a foto
      const textos = await page.evaluate(() => {
        const lista = [];
        const letras = document.createTreeWalker(document.querySelector('.abertura__quadro'), NodeFilter.SHOW_TEXT);
        for (let no; (no = letras.nextNode());) {
          const pai = no.parentElement;
          if (!no.data.trim() || pai.closest('.parede, .visually-hidden, .btn--primary') || !pai.checkVisibility()) continue;
          const alcance = document.createRange(); alcance.selectNodeContents(no);
          const s = getComputedStyle(pai), corpo = parseFloat(s.fontSize), caixa = pai.getBoundingClientRect();
          for (const r of alcance.getClientRects()) {
            const topo = Math.max(r.top, caixa.top); // a linha do nome é mais alta que as letras e alcança o botão branco
            lista.push({ texto: no.data.trim().slice(0, 30), cor: s.color, minimo: corpo >= 24 ? 3 : 4.5, x: r.x, y: topo + scrollY, w: r.width, h: Math.min(r.bottom, caixa.bottom) - topo });
          }
        }
        return lista;
      });
      expect(textos.length).toBeGreaterThan(5);
      // some também o aviso, que espera logo abaixo da janela e a foto alcança
      await page.addStyleTag({ content: '.toast{display:none}.abertura__quadro :not(.btn--primary){color:transparent!important;text-decoration-color:transparent!important}' });
      const medir = async () => {
        await page.waitForTimeout(700); // a luz tem inércia
        const foto = (await page.screenshot({ clip: { x: 0, y: 0, width, height: Math.ceil(Math.max(...textos.map((t) => t.y + t.h))) }, fullPage: true })).toString('base64');
        return page.evaluate(async ([png, lista]) => {
          const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
          const g = new OffscreenCanvas(img.width, img.height).getContext('2d', { willReadFrequently: true });
          g.drawImage(img, 0, 0);
          const canal = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          const lum = (r, v, b) => 0.2126 * canal(r) + 0.7152 * canal(v) + 0.0722 * canal(b);
          return lista.map((t) => {
            const x = Math.max(0, Math.floor(t.x)), y = Math.max(0, Math.floor(t.y));
            const d = g.getImageData(x, y, Math.max(1, Math.min(img.width - x, Math.ceil(t.w))), Math.max(1, Math.min(img.height - y, Math.ceil(t.h)))).data;
            const fundo = [];
            for (let i = 0; i < d.length; i += 4) fundo.push(lum(d[i], d[i + 1], d[i + 2]));
            fundo.sort((a, b) => a - b);
            const pior = fundo[Math.floor(fundo.length * 0.99)], letra = lum(...t.cor.match(/[\d.]+/g).slice(0, 3).map(Number));
            const razao = (Math.max(letra, pior) + 0.05) / (Math.min(letra, pior) + 0.05);
            return razao >= t.minimo ? null : `"${t.texto}" ${razao.toFixed(2)}:1`;
          }).filter(Boolean);
        }, [foto, textos]);
      };
      expect(await medir(), 'luz nos olhos').toEqual([]);
      const nome = await page.locator('#titulo').boundingBox();
      for (const [x, y] of [[0.4, 0.3], [0.8, 0.6]]) { // no segundo ponto a faixa acende o pescoço
        for (let i = 0; i < 4; i++) { await page.mouse.move(nome.x + nome.width * x + i, nome.y + nome.height * y); await page.waitForTimeout(250); }
        expect(await medir(), `luz sobre o nome, em ${x} × ${y}`).toEqual([]);
      }
    });
  }
});

test.describe('sem enfeite, a home continua inteira', () => {
  for (const [modo, opcoes] of [['sem JavaScript', { javaScriptEnabled: false }], ['com movimento reduzido', { reducedMotion: 'reduce' }]]) {
    test(`${modo}, cada cena já aparece pronta`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: COMPUTADOR, ...opcoes });
      const page = await ctx.newPage();
      await page.goto('/index.html');
      await expect(page.locator('.retrato__luz')).toBeVisible();
      for (const cena of await page.locator('.cena').all()) {
        await expect(cena.locator('.cena__quadro')).toHaveCSS('position', 'relative'); // nada fica preso na rolagem
        await expect(cena.locator('h3')).toBeVisible();
        await expect(cena.locator('.tarja:visible').first()).toHaveText(/^Você$/i);
        await expect(cena.getByRole('link').first()).toBeVisible();
      }
      await expect(page.locator('.corrida__saldo')).toHaveText(/0/);
      await expect(page.getByRole('heading', { name: 'A única pessoa sem tarja aqui sou eu.' })).toBeVisible();
      await expect(page.getByRole('table')).toBeVisible();
      await ctx.close();
    });
  }

  test('na impressão, as áreas escuras viram papel', async ({ page }) => {
    await page.emulateMedia({ media: 'print' });
    await page.goto('/index.html');
    const escuras = await page.locator('main section, main article, .site-footer').evaluateAll((els) => {
      const soma = (cor) => { const [r, v, b, a = 1] = cor.match(/[\d.]+/g).map(Number); return a ? (r + v + b) / 3 : 255; };
      return els.filter((e) => e.checkVisibility()).filter((e) => { const s = getComputedStyle(e); return soma(s.backgroundColor) < 230 || soma(s.color) > 90; }).map((e) => e.className);
    });
    expect(escuras).toEqual([]);
    // um número só no saldo, a camisa vazia, e o ERP caído em tinta, sem o painel preto nem o botão
    await expect(page.locator('.corrida__saldo b:visible')).toHaveText(['0']);
    await expect(page.locator('.corrida .camisa__cheia')).toBeHidden();
    const estado = page.locator('.etapas__estado span:visible');
    await expect(estado).toHaveText(['fora do ar']);
    expect(await estado.evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e.closest('li'), '::after').display])).toEqual(['rgb(11, 11, 12)', 'none']);
    await expect(page.locator('[data-erp-botao]')).toBeHidden();
    // na largura de uma A4 com margem de 1 cm, cada cena, cada emprego e o contato cabem em uma folha
    await page.setViewportSize({ width: 718, height: 1047 });
    const altas = await page.locator('.cena, .job, .contato').evaluateAll((l) => l.filter((e) => e.offsetHeight > 1047).map((e) => e.dataset.cena || e.className));
    expect(altas).toEqual([]);
    // os títulos da tabela, presos ao topo na tela, saem em cima dela também para quem imprime com a página rolada
    await page.setViewportSize({ width: 794, height: 1123 }); // a folha A4
    await page.locator('#sobre').evaluate((e) => e.scrollIntoView({ behavior: 'instant' }));
    expect(await page.locator('.indice table').evaluate((t) => Math.round(t.querySelector('thead th').getBoundingClientRect().top - t.getBoundingClientRect().top))).toBe(0);
  });

  for (const [onde, tamanho] of TELAS) {
    test(`${onde}, o foco do teclado nunca fica encoberto`, async ({ page }) => {
      test.setTimeout(40_000);
      await page.setViewportSize(tamanho);
      await page.goto('/index.html');
      await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' }); // sem esperar a rolagem suave
      const cobertos = [], vistos = [];
      for (let i = 0; i < 220; i++) {
        await page.keyboard.press('Tab');
        const foco = await page.evaluate(async () => {
          const espera = (ms) => new Promise((ok) => { setTimeout(() => requestAnimationFrame(ok), ms); });
          const e = document.activeElement;
          if (!e || e === document.body) return null;
          let pontos = 0;
          for (const ms of [20, 400]) { // a segunda chance é para o que ainda estava entrando ou saindo
            await espera(ms);
            const r = e.getBoundingClientRect();
            for (const x of [0.05, 0.25, 0.5, 0.75, 0.95]) for (const y of [0.2, 0.5, 0.8]) {
              const alvo = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
              if (alvo && (alvo === e || e.contains(alvo) || alvo.contains(e) || alvo.closest('label')?.contains(e))) pontos++;
            }
            if (pontos) break;
          }
          return { nome: (e.getAttribute('aria-label') || e.textContent.trim() || e.id || e.value).slice(0, 40), pontos };
        });
        if (!foco) break;
        vistos.push(foco.nome);
        if (!foco.pontos) cobertos.push(foco.nome);
      }
      expect(vistos.length).toBeGreaterThan(70);
      expect(cobertos).toEqual([]);
    });
  }
});

test('quem aumenta o espaço do texto não perde nada: o nome quebra e as cenas se soltam', async ({ page }) => {
  // os valores são os da WCAG 1.4.12
  const espaco = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }';
  for (const [width, height] of [[1440, 900], [1024, 768], [844, 390], [390, 664]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/index.html');
    const folha = await page.addStyleTag({ content: espaco });
    await expect(page.locator('html')).toHaveAttribute('data-espacado', '');
    // texto que passa do quadro que o corta
    await expect.poll(() => page.evaluate(() => {
      const passa = [];
      for (const quadro of document.querySelectorAll('.abertura__quadro, .cena__quadro, .virada__quadro')) {
        const q = quadro.getBoundingClientRect();
        for (const e of quadro.querySelectorAll('h1, h2, h3, p, a, button, dt, dd, label')) {
          if (e.closest('[aria-hidden="true"], .visually-hidden')) continue;
          const sobra = parseFloat(getComputedStyle(e).letterSpacing) || 0; // o espaço depois da última letra não é texto
          for (const no of e.childNodes) {
            if (no.nodeType !== 3 || !no.data.trim()) continue;
            const f = document.createRange();
            f.selectNode(no);
            const r = f.getBoundingClientRect();
            if (r.width && (r.left < q.left - 1 || r.right - sobra > q.right + 1 || r.top < q.top - 1 || r.bottom > q.bottom + 1)) passa.push(no.data.trim());
          }
        }
      }
      return passa;
    }), { message: `${width} × ${height}` }).toEqual([]);
    // com a cena solta, o foco no botão do ERP não leva a página para outro lugar
    const religar = page.getByRole('button', { name: 'Religar o ERP' });
    await religar.focus();
    await expect(religar, `${width} × ${height}`).toBeInViewport();
    await folha.evaluate((e) => e.remove());
    await expect(page.locator('html')).not.toHaveAttribute('data-espacado', '');
  }
});
