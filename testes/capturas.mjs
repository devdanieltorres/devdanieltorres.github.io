/* Fotografa páginas para revisão visual, em fatias legíveis.

     node testes/capturas.mjs index.html psicosocial.html
     node testes/capturas.mjs --larguras=390 --temas=light projects.html
     node testes/capturas.mjs --porta=4176 curriculo.html   (para rodar partes ao mesmo tempo)

   Salva em previas/<pagina>-<largura>-<tema>-NN.png (pasta fora do git).
   As animações ficam desligadas para que todo o conteúdo apareça, e até 700 px
   o navegador simula tela de toque. */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { once } from 'node:events';

const FATIA = 1500;
const opcao = (nome, padrao) => (process.argv.find((a) => a.startsWith(`--${nome}=`))?.split('=')[1] ?? padrao).split(',');
const PORTA = +opcao('porta', '4175')[0];
const paginas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!paginas.length) { console.error('Informe ao menos uma página, ex.: node testes/capturas.mjs index.html'); process.exit(1); }

const servidor = spawn(process.execPath, ['testes/servidor.mjs', String(PORTA)], { stdio: ['ignore', 'pipe', 'inherit'] });
const navegador = await chromium.launch({ channel: process.env.CI ? 'chrome' : 'msedge' });
try {
  await Promise.race([once(servidor.stdout, 'data'), once(servidor, 'exit').then(() => { throw new Error(`a porta ${PORTA} está ocupada?`); })]);
  mkdirSync('previas', { recursive: true });
  const tarefas = paginas.flatMap((p) => opcao('larguras', '390,1440').flatMap((l) => opcao('temas', 'dark,light').map((t) => [p, +l, t])));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let tarefa; (tarefa = tarefas.shift());) {
      const [pagina, width, tema] = tarefa;
      const nome = `${pagina.replace(/\.html.*$/, '')}-${width}-${tema}`;
      for (const velha of readdirSync('previas').filter((f) => f.startsWith(`${nome}-`))) rmSync(`previas/${velha}`);
      const contexto = await navegador.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce', hasTouch: width < 700, isMobile: width < 700 });
      await contexto.addInitScript((t) => localStorage.setItem('theme', t), tema);
      const aba = await contexto.newPage();
      await aba.goto(`http://127.0.0.1:${PORTA}/${pagina}`);
      // na foto da página inteira, o aviso (fora da janela) apareceria e o fundo fixo pararia na primeira tela
      await aba.addStyleTag({ content: '.toast{display:none}body{position:relative}body::before,body::after{position:absolute!important}' });
      await aba.evaluate(async () => {
        const imagens = [...document.images];
        imagens.forEach((i) => { i.loading = 'eager'; });
        await Promise.all([document.fonts.ready, ...imagens.map((i) => i.decode().catch(() => {}))]);
      });
      // altura da própria foto (bytes 20 a 23 do PNG): a da página muda quando a janela cresce para fotografar
      const altura = (await aba.screenshot({ fullPage: true })).readUInt32BE(20);
      for (let n = 0; n * FATIA < altura; n++) {
        await aba.screenshot({
          path: `previas/${nome}-${String(n + 1).padStart(2, '0')}.png`, fullPage: true,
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
