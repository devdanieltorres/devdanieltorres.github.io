/* Toda página, nos dois temas: acessibilidade, console, rede e largura. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readdirSync } from 'node:fs';

const paginas = readdirSync('.').filter((f) => f.endsWith('.html'));
const REGRAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

for (const pag of paginas) {
  test(`${pag}: acessível, sem erro no console e sem rede externa`, async ({ page, baseURL }) => {
    const problemas = [];
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problemas.push(m.text()); });
    page.on('pageerror', (e) => problemas.push(String(e)));
    page.on('request', (r) => { if (!r.url().startsWith(baseURL) && !r.url().startsWith('data:')) problemas.push(`externo: ${r.url()}`); });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    await page.goto(`/${pag}`);
    for (const tema of ['dark', 'light']) {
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
        const rola = '.filters, .marquee, .project-card__media, [data-rola]';
        return [...document.querySelectorAll('body *')]
          .filter((e) => e.getBoundingClientRect().width && e.getBoundingClientRect().right > limite && !e.closest(rola))
          .map((e) => `${e.tagName}.${e.className}`).slice(0, 3);
      });
      expect(sobra, `${width}px`).toEqual([]);
    }
  });
}
