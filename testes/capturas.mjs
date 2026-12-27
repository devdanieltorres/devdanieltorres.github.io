/* Fotografa páginas para revisão visual, em fatias legíveis.

     node testes/capturas.mjs index.html psicossocial.html
     node testes/capturas.mjs --larguras=390 --temas=light projects.html
     node testes/capturas.mjs --porta=4176 curriculo.html   (para rodar partes ao mesmo tempo)
     node testes/capturas.mjs --movimento=16 index.html     (16 paradas de rolagem, com as animações)

   Salva em previas/<pagina>-<largura>-<tema>-NN.png (pasta fora do git); com
   --movimento, em -mov-NN.png, uma janela por parada. Sem ele as animações ficam
   desligadas para que todo o conteúdo apareça. Até 700 px o navegador simula tela
   de toque. */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { once } from 'node:events';

const FATIA = 1500;
const ALTURA = { 390: 844, 320: 568 };
const opcao = (nome, padrao) => (process.argv.find((a) => a.startsWith(`--${nome}=`))?.split('=')[1] ?? padrao).split(',');
const PORTA = +opcao('porta', '4175')[0];
const PARADAS = +opcao('movimento', '0')[0];
const paginas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!paginas.length) { console.error('Informe ao menos uma página, ex.: node testes/capturas.mjs index.html'); process.exit(1); }

const servidor = spawn(process.execPath, ['testes/servidor.mjs', String(PORTA)], { stdio: ['ignore', 'pipe', 'inherit'] });
const navegador = await chromium.launch({ channel: process.env.CI ? 'chrome' : 'msedge' });
try {
  await Promise.race([once(servidor.stdout, 'data'), once(servidor, 'exit').then(() => { throw new Error(`a porta ${PORTA} está ocupada?`); })]);
  mkdirSync('previas', { recursive: true });
  const tarefas = paginas.flatMap((p) => opcao('larguras', '390,1440').flatMap((l) => opcao('temas', 'light,dark').map((t) => [p, +l, t])));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let tarefa; (tarefa = tarefas.shift());) {
      const [pagina, width, tema] = tarefa;
      const nome = `${pagina.replace(/\.html.*$/, '')}-${width}-${tema}${PARADAS ? '-mov' : ''}`;
      const destas = new RegExp(`^${nome}-\\d+\\.png$`);
      for (const velha of readdirSync('previas').filter((f) => destas.test(f))) rmSync(`previas/${velha}`);
      const arquivo = (n) => `previas/${nome}-${String(n).padStart(2, '0')}.png`;
      const contexto = await navegador.newContext({ viewport: { width, height: PARADAS ? ALTURA[width] ?? 900 : 900 }, reducedMotion: PARADAS ? 'no-preference' : 'reduce', hasTouch: width < 700, isMobile: width < 700 });
      await contexto.addInitScript((t) => localStorage.setItem('theme', t), tema);
      const aba = await contexto.newPage();
      await aba.goto(`http://127.0.0.1:${PORTA}/${pagina}`);
      if (PARADAS) {
        await aba.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
        await aba.waitForTimeout(1500); // a luz do retrato termina de entrar
        for (let n = 0; n < PARADAS; n++) {
          await aba.evaluate((p) => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * p), n / Math.max(1, PARADAS - 1));
          await aba.waitForTimeout(350);
          await aba.screenshot({ path: arquivo(n + 1) });
        }
        console.log(`${nome}: ${PARADAS} parada(s)`);
        await contexto.close();
        continue;
      }
      // na foto da página inteira apareceriam o aviso e a barra, que esperam fora da janela
      await aba.addStyleTag({ content: '.toast,.barra{display:none!important}' });
      await aba.evaluate(async () => {
        const imagens = [...document.images];
        imagens.forEach((i) => { i.loading = 'eager'; });
        await Promise.all([document.fonts.ready, ...imagens.map((i) => i.decode().catch(() => {}))]);
      });
      // altura da própria foto (bytes 20 a 23 do PNG): a da página muda quando a janela cresce para fotografar
      const altura = (await aba.screenshot({ fullPage: true })).readUInt32BE(20);
      for (let n = 0; n * FATIA < altura; n++) {
        await aba.screenshot({
          path: arquivo(n + 1), fullPage: true,
          clip: { x: 0, y: n * FATIA, width, height: Math.min(FATIA, altura - n * FATIA) },
        });
      }
      console.log(`${nome}: ${Math.ceil(altura / FATIA)} imagem(ns)`);
      await contexto.close();
    }
  }));
} finally {
  await navegador.close();
  servidor.kill();
}
