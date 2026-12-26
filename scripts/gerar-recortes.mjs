/* Gera as imagens usadas fora das galerias, sempre a partir de telas já tarjadas.

     node scripts/gerar-recortes.mjs             (só o que mudou)
     node scripts/gerar-recortes.mjs --tudo      (refaz tudo)

   scripts/recortes.json diz o que recortar:
     capas    "<slug>": [tela, x, y, largura] -> assets/capas/<slug>.webp, em 16:10
              (cartões de projects.html, próximo projeto e fachada da home)
              No celular esse recorte ficaria ilegível: assets/capas/<slug>-celular.webp
              repete o pedaço que a capa do case mostra lá (--x --y --w da página)
     cenas    "<nome>": { de, x, y, l, a, larg } -> assets/cenas/<nome>.webp
              sai da captura original do autor (documentos/, fora do git), com as
              tarjas e o corte de scripts/tarjas.json aplicados antes do recorte
     parede   colunas de telas do fundo da abertura -> assets/cenas/parede*.webp
              e o trecho parede:inicio...parede:fim do index.html, com cada tarja
              acesa na posição exata do retângulo de tarjas.json
   A fachada (assets/cenas/fachada*.webp) junta as capas na ordem de projects.html.
   Parede e fachada saem em tons de cinza.

   scripts/recortes.lock.json guarda o hash de cada receita com a sua origem;
   testes/verificar.mjs compara e acusa imagem velha, por exemplo quando uma tela
   ganha tarja nova. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LOCK = 'scripts/recortes.lock.json';
const ORIGINAIS = 'documentos/projetos_linkedin';
const CAPA = { proporcao: 1.6, maior: 1120, q: 0.8 };
const CELULAR = { proporcao: 1.6, maior: 720, q: 0.78 };
// parede e fachada são cenário: ficam em um tom só, para a única cor ali ser a da luz
const TOM = { parede: 'grayscale(1)', fachada: 'grayscale(1) contrast(1.15)' };
export const FACHADA = { fachada: { colunas: 7, linhas: 4, larg: 300, q: 0.72, filtro: TOM.fachada }, 'fachada-celular': { colunas: 4, linhas: 7, larg: 200, q: 0.7, filtro: TOM.fachada } };
const PAREDE = { parede: 1720, 'parede-900': 900 };

const lerDaRaiz = (rel) => readFileSync(join(raiz, rel));
const json = (ler, rel) => JSON.parse(ler(rel));
const slugs = (ler) => [...ler('projects.html').toString('utf8').matchAll(/<h3><a href="([^"]+)\.html"/g)].map((m) => m[1]);

function medidas(b) {
  const t = b.toString('latin1', 12, 16);
  if (t === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (t === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

/* tarjas de cada tela publicada, em pixels do arquivo grande: { "<slug>/NN": [[x, y, l, a]] } */
export function tarjasPublicadas(ler = lerDaRaiz) {
  const pastas = Object.fromEntries([...ler('scripts/otimizar-imagens.ps1').toString('utf8').matchAll(/^\s*'([^']+)'\s*=\s*'([a-z0-9-]+)'/gm)].map((m) => [m[1], m[2]]));
  const saida = {};
  for (const [chave, { rects = [], crop }] of Object.entries(json(ler, 'scripts/tarjas.json'))) {
    const [pasta, arquivo] = chave.split('/');
    const tela = `${pastas[pasta]}/${String(+(arquivo.match(/^\d+/)?.[0] ?? 1)).padStart(2, '0')}`;
    let largura;
    try { [largura] = medidas(ler(`assets/projetos/${tela}.webp`)); } catch { continue; } // tela fora do site
    const [cx, cy, cl] = crop ?? [0, 0, largura];
    saida[tela] = rects.map(([x, y, l, a]) => [x - cx, y - cy, l, a].map((n) => (n * largura) / cl));
  }
  return saida;
}

/* composição da parede: telas e tarjas, em pixels do plano. Tarja muito alta cobre uma
   coluna de nomes: vira uma tarja por linha, sempre dentro do retângulo original */
export function montarParede(ler = lerDaRaiz) {
  const { larg, vao, colunas } = json(ler, 'scripts/recortes.json').parede;
  const publicadas = tarjasPublicadas(ler), telas = [], tarjas = [];
  let altura = 0;
  colunas.forEach((coluna, c) => {
    let y = coluna.y;
    for (const [tela, [cx, cy, cl, ca], nomes] of coluna.itens) {
      const e = larg / cl, x = c * (larg + vao), a = Math.round(ca * e);
      telas.push({ tela, corte: [cx, cy, cl, ca], x, y, l: larg, a });
      publicadas[tela].forEach((r, i) => {
        const [x0, y0, x1, y1] = [Math.max(r[0], cx), Math.max(r[1], cy), Math.min(r[0] + r[2], cx + cl), Math.min(r[1] + r[3], cy + ca)];
        if (x1 - x0 < 12 || y1 - y0 < 8) return;
        const nome = nomes.includes(i);
        const poe = (topo, alto, parte = 1) => tarjas.push({ de: tela, i, nome, x: x + (x0 - cx) * e, y: y + (topo - cy) * e, l: (x1 - x0) * e * parte, a: alto * e });
        if (nome && y1 - y0 > 70) for (let n = 0; n < Math.floor((y1 - y0) / 42); n++) poe(y0 + n * 42 + 6, 28, [0.82, 0.66, 0.9, 0.74, 0.6, 0.86, 0.7, 0.94, 0.64, 0.8, 0.72, 0.88][n % 12]);
        else poe(y0, y1 - y0);
      });
      y += a + vao;
    }
    altura = Math.max(altura, y);
  });
  return { largura: colunas.length * larg + (colunas.length - 1) * vao, altura, telas, tarjas };
}

/* o que vai no index.html entre <!-- parede:inicio --> e <!-- parede:fim --> */
export function htmlDaParede(ler = lerDaRaiz) {
  const { largura, altura, tarjas } = montarParede(ler);
  const pc = (v, t) => `${+((v / t) * 100).toFixed(2)}%`;
  return tarjas.map(({ nome, x, y, l, a }) => `<i${nome ? ' class="n"' : ''} style="left:${pc(x, largura)};top:${pc(y, altura)};width:${pc(l, largura)};height:${pc(a, altura)}"></i>`).join('');
}

/* lista de saídas com a receita e o hash esperado; o verificador usa a mesma função */
export function planejar(ler = lerDaRaiz) {
  const cfg = json(ler, 'scripts/recortes.json'), tarjas = json(ler, 'scripts/tarjas.json');
  const hash = (receita, ...origens) => origens.reduce((h, o) => h.update(ler(o)), createHash('sha256').update(JSON.stringify(receita))).digest('hex');
  const publicada = (tela) => `assets/projetos/${tela}.webp`;
  const capas = Object.entries(cfg.capas).map(([slug, [tela, x, y, largura]]) => {
    const receita = { ...CAPA, x, y, largura };
    return { tipo: 'capa', saida: `assets/capas/${slug}.webp`, origem: publicada(`${slug}/${tela}`), receita, hash: hash(receita, publicada(`${slug}/${tela}`)) };
  });
  const celulares = Object.entries(cfg.capas).map(([slug, [tela]]) => {
    const origem = publicada(`${slug}/${tela}`), [l, a] = medidas(ler(origem));
    const estilo = ler(`${slug}.html`).toString('utf8').match(/class="case-hero__cover"[\s\S]*?<div class="browser" style="([^"]+)"/)?.[1] ?? '';
    const [fx, fy, fw] = ['x', 'y', 'w'].map((n) => +(estilo.match(new RegExp(`--${n}: ([.\\d]+);`))?.[1] ?? NaN));
    const largura = Math.round(Math.min(fw * l, a * CELULAR.proporcao)), alto = Math.round(largura / CELULAR.proporcao);
    const receita = { ...CELULAR, x: Math.round(fx * l), y: Math.max(0, Math.min(Math.round(fy * a), a - alto)), largura };
    return { tipo: 'capa', saida: `assets/capas/${slug}-celular.webp`, origem, receita, hash: hash(receita, origem) };
  });
  const cenas = Object.entries(cfg.cenas).map(([nome, cena]) => {
    const receita = { ...cena, tarjas: tarjas[cena.de] ?? {} };
    return { tipo: 'cena', saida: `assets/cenas/${nome}.webp`, origem: `${ORIGINAIS}/${cena.de}`, receita, hash: hash(receita) };
  });
  const { largura, altura, telas } = montarParede(ler);
  const parede = Object.entries(PAREDE).map(([nome, larg]) => {
    const receita = { largura, altura, telas, larg, q: 0.6, filtro: TOM.parede };
    return { tipo: 'parede', saida: `assets/cenas/${nome}.webp`, receita, hash: hash(receita, ...telas.map((t) => publicada(t.tela))) };
  });
  const ordem = slugs(ler);
  const fachada = Object.entries(FACHADA).map(([nome, f]) => {
    const receita = { ...f, ordem };
    return { tipo: 'fachada', saida: `assets/cenas/${nome}.webp`, receita, hash: createHash('sha256').update(JSON.stringify([receita, capas.map((c) => c.hash)])).digest('hex') };
  });
  return [...capas, ...celulares, ...cenas, ...parede, ...fachada];
}

/* roda dentro do navegador: recebe as imagens em data: e devolve o WebP em base64 */
async function pintar({ tipo, receita: r, imagens }) {
  const abrir = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; };
  const tela = (l, a) => { const c = document.createElement('canvas'); c.width = Math.round(l); c.height = Math.round(a); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return [c, g]; };
  const fotos = Object.fromEntries(await Promise.all(Object.entries(imagens).map(async ([k, u]) => [k, await abrir(u)])));
  const reduzir = (origem, x, y, l, a, larg) => { // no máximo 2x por passo, para não serrilhar
    let [c, g] = tela(l, a); g.drawImage(origem, x, y, l, a, 0, 0, c.width, c.height);
    while (c.width / 2 > larg) { const [d, h] = tela(c.width / 2, c.height / 2); h.drawImage(c, 0, 0, d.width, d.height); c = d; }
    if (c.width !== larg) { const [d, h] = tela(larg, (a * larg) / l); h.drawImage(c, 0, 0, d.width, d.height); c = d; }
    return c;
  };
  const dentro = (img, x, y, l, a) => { if (x < 0 || y < 0 || x + l > img.width + 0.5 || y + a > img.height + 0.5) throw new Error(`recorte fora da tela: ${[x, y, l, a]} em ${img.width}x${img.height}`); };
  let fim, q = r.q;
  if (tipo === 'capa') {
    const a = Math.round(r.largura / r.proporcao);
    dentro(fotos.origem, r.x, r.y, r.largura, a);
    fim = reduzir(fotos.origem, r.x, r.y, r.largura, a, Math.min(r.largura, r.maior));
  } else if (tipo === 'cena') {
    const [cx, cy, cl, ca] = r.tarjas.crop ?? [0, 0, fotos.origem.width, fotos.origem.height];
    const [c, g] = tela(fotos.origem.width, fotos.origem.height);
    g.drawImage(fotos.origem, 0, 0);
    // mesma cor automática do tarjar-imagens.ps1: mediana do entorno, 13% mais escura
    const cores = (r.tarjas.rects ?? []).map(([x, y, l, a, cor]) => {
      if (cor) return cor;
      const pontos = [[x - 4, y - 4], [x + l + 4, y - 4], [x - 4, y + a + 4], [x + l + 4, y + a + 4], [x + l / 2, y - 4], [x + l / 2, y + a + 4], [x - 4, y + a / 2], [x + l + 4, y + a / 2]];
      const amostras = pontos.map(([px, py]) => g.getImageData(Math.min(Math.max(px | 0, 0), c.width - 1), Math.min(Math.max(py | 0, 0), c.height - 1), 1, 1).data).sort((m, n) => m[0] + m[1] + m[2] - n[0] - n[1] - n[2]);
      return `rgb(${[...amostras[4]].slice(0, 3).map((v) => Math.round(v * 0.87))})`;
    });
    (r.tarjas.rects ?? []).forEach(([x, y, l, a], i) => { g.fillStyle = cores[i]; g.beginPath(); g.roundRect(x, y, l, a, Math.min(6, l / 2, a / 2)); g.fill(); });
    dentro({ width: cl, height: ca }, r.x, r.y, r.l, r.a);
    fim = reduzir(c, cx + r.x, cy + r.y, r.l, r.a, r.larg);
    q ??= 0.84;
  } else if (tipo === 'parede') {
    const [c, g] = tela(r.largura, r.altura);
    g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, c.width, c.height);
    for (const t of r.telas) { g.save(); g.beginPath(); g.roundRect(t.x, t.y, t.l, t.a, 8); g.clip(); g.drawImage(fotos[t.tela], ...t.corte, t.x, t.y, t.l, t.a); g.restore(); }
    fim = reduzir(c, 0, 0, r.largura, r.altura, r.larg);
  } else {
    const a = (r.larg * 10) / 16, [c, g] = tela(r.larg * r.colunas, a * r.linhas);
    r.ordem.forEach((slug, i) => { const f = fotos[slug]; g.drawImage(reduzir(f, 0, 0, f.width, f.height, r.larg), (i % r.colunas) * r.larg, Math.floor(i / r.colunas) * a, r.larg, a); });
    fim = c;
  }
  if (r.filtro) { const [c, g] = tela(fim.width, fim.height); g.filter = r.filtro; g.drawImage(fim, 0, 0); fim = c; }
  return [fim.toDataURL('image/webp', q).split(',')[1], fim.width, fim.height];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  // só aqui: o verificador importa este arquivo e roda sem dependências instaladas
  const { chromium } = await import('@playwright/test');
  const tudo = process.argv.includes('--tudo');
  const lock = existsSync(join(raiz, LOCK)) ? JSON.parse(readFileSync(join(raiz, LOCK), 'utf8')) : {};
  const plano = planejar();
  const fila = plano.filter((p) => tudo || lock[p.saida] !== p.hash || !existsSync(join(raiz, p.saida)));
  const emDados = (rel) => `data:image/${rel.endsWith('.png') ? 'png' : 'webp'};base64,${readFileSync(join(raiz, rel)).toString('base64')}`;
  const navegador = await chromium.launch({ channel: process.env.CI ? 'chrome' : 'msedge' });
  const aba = await navegador.newPage();
  await aba.setContent('<!doctype html><meta charset="utf-8">');
  let feitos = 0;
  for (const item of fila) {
    if (item.tipo === 'cena' && !existsSync(join(raiz, item.origem))) { console.log(`${item.saida}: a captura original não está nesta máquina, ficou como estava.`); continue; }
    const imagens = item.origem ? { origem: emDados(item.origem) }
      : item.tipo === 'parede' ? Object.fromEntries(item.receita.telas.map((t) => [t.tela, emDados(`assets/projetos/${t.tela}.webp`)]))
        : Object.fromEntries(item.receita.ordem.map((s) => [s, emDados(`assets/capas/${s}.webp`)]));
    const [corpo, w, h] = await aba.evaluate(pintar, { tipo: item.tipo, receita: item.receita, imagens });
    mkdirSync(dirname(join(raiz, item.saida)), { recursive: true });
    const bytes = Buffer.from(corpo, 'base64');
    writeFileSync(join(raiz, item.saida), bytes);
    lock[item.saida] = item.hash;
    feitos++;
    console.log(`${item.saida} ${w}x${h} ${Math.round(bytes.length / 1024)} KB`);
  }
  await navegador.close();
  // sai do registro o que não existe mais no plano
  writeFileSync(join(raiz, LOCK), `${JSON.stringify(Object.fromEntries(plano.map((p) => [p.saida, lock[p.saida]])), null, 2)}\n`);

  const pagina = readFileSync(join(raiz, 'index.html'), 'utf8');
  const nova = pagina.replace(/(<!-- parede:inicio -->)[\s\S]*?(<!-- parede:fim -->)/, (_, a, b) => a + htmlDaParede() + b);
  if (nova !== pagina) { writeFileSync(join(raiz, 'index.html'), nova); console.log('index.html: tarjas da parede atualizadas.'); }
  console.log(`${feitos} de ${plano.length} imagem(ns) refeita(s).`);
}
