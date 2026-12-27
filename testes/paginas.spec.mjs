/* Toda página, nos dois temas: acessibilidade, console, rede e largura. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';

// o endereço antigo só leva ao novo, que já está na lista
const paginas = readdirSync('.').filter((f) => f.endsWith('.html') && !readFileSync(f, 'utf8').includes('http-equiv="refresh"'));
const REGRAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

for (const pag of paginas) {
  test(`${pag}: acessível, sem erro no console e sem rede externa`, async ({ page, baseURL }) => {
    const problemas = [];
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problemas.push(m.text()); });
    page.on('pageerror', (e) => problemas.push(String(e)));
    page.on('request', (r) => { if (!r.url().startsWith(baseURL) && !r.url().startsWith('data:')) problemas.push(`externo: ${r.url()}`); });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    await page.goto(`/${pag}`);
    for (const tema of ['light', 'dark']) {
      // espera a troca de cor terminar: medir contraste no meio da transição dá falso positivo
      await page.evaluate(async (t) => {
        document.documentElement.setAttribute('data-theme', t);
        await new Promise(requestAnimationFrame);
        await Promise.allSettled(document.getAnimations().filter((a) => a.timeline === document.timeline).map((a) => a.finished));
      }, tema);
      // modo legado: não abre uma aba extra por análise (ela só serve para iframes, que o site não tem)
      const { violations } = await new AxeBuilder({ page }).setLegacyMode().options({ resultTypes: ['violations'] }).withTags(REGRAS).analyze();
      expect(violations.map((v) => `${tema} ${v.id}: ${v.nodes[0].target}`)).toEqual([]);
    }
    expect(problemas).toEqual([]);
  });

  test(`${pag}: sem rolagem horizontal`, async ({ page }) => {
    await page.goto(`/${pag}`);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const sobra = await page.evaluate(() => {
        const limite = document.documentElement.clientWidth + 1;
        const passa = (e) => e.getBoundingClientRect().width && e.getBoundingClientRect().right > limite;
        // a parede, o Kanban e a folha saem de propósito, cortados por uma caixa que cabe na tela
        const cortado = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible' && !passa(p)) return true; return false; };
        const fora = [...document.querySelectorAll('body *')].filter((e) => passa(e) && !cortado(e)).map((e) => `${e.tagName}.${e.className}`).slice(0, 3);
        return document.documentElement.scrollWidth > limite ? [`página com ${document.documentElement.scrollWidth}px`, ...fora] : fora;
      });
      expect(sobra, `${width}px`).toEqual([]);
    }
  });
}
