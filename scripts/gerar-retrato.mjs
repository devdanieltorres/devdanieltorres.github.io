/* Gera as imagens do retrato da home.

     node scripts/gerar-retrato.mjs
        A luz mudou em assets/js/retrato.js: refaz as fotos escura e iluminada com o mesmo
        desenho do site, para a troca da foto pelo WebGL continuar sem salto, e a foto em
        plena luz da virada (CLARO diz quanto ela clareia).

     node scripts/gerar-retrato.mjs --foto <foto.jpg> --ferramentas <pasta>
        Foto nova: recorta, calcula o relevo do rosto, monta as texturas de
        assets/js/retrato-mapas.js e refaz as fotos. Antes, ajuste MEDIDAS em
        scripts/retrato/recorte.mjs, e depois --ret e --oy em home.css e OLHOS em
        retrato.js, que dizem onde ficam os olhos.

     --saida <pasta> grava tudo em outro lugar, para olhar antes de trocar.

   A pasta de ferramentas guarda três arquivos grandes, que ficam fora do repositório. O
   script confere o hash de cada um:
     https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.bundle.min.mjs
     https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm
     https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_fp16.onnx
   (onnxruntime-web é MIT; Depth Anything V2 Small, Apache-2.0) */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const opcao = (nome) => { const i = process.argv.indexOf(`--${nome}`); return i > 0 ? process.argv[i + 1] : undefined; };
const [foto, ferramentas, saida] = ['foto', 'ferramentas', 'saida'].map(opcao);
const FERRAMENTAS = {
  'ort.wasm.bundle.min.mjs': '51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd',
  'ort-wasm-simd-threaded.wasm': '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',
  'model_fp16.onnx': '2df6223f206b5164e21f664ace61dabeb9bb6a49b8b5a3e00510b4807d0f5b04',
};
const RELEVO = 1036; // lado da imagem que o modelo lê; múltiplo de 14
const CLARO = 1.2; // exposição de cor.webp, a foto da virada
const QUALIDADE = { escuro: 0.74, luz: 0.82, cor: 0.84, 'cor-640': 0.82, mapas: 0.9 };

const gravar = (rel, dados) => {
  const destino = saida ? join(resolve(saida), rel.split('/').pop()) : join(raiz, rel);
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, dados);
  console.log(`${destino} ${Math.round(dados.length / 1024)} KB`);
};

/* servidor só desta execução; o isolamento de origem libera as threads do onnxruntime */
const servidas = new Map([['/', ['text/html; charset=utf-8', '<!doctype html><meta charset="utf-8"><title>retrato</title>']]]);
for (const f of ['recorte.mjs', 'mapas.mjs']) servidas.set(`/${f}`, ['text/javascript', readFileSync(join(raiz, 'scripts/retrato', f))]);
if (foto) {
  if (!ferramentas) throw new Error('Informe --ferramentas <pasta> com o onnxruntime e o modelo (endereços no começo deste arquivo).');
  servidas.set('/foto', ['image/jpeg', readFileSync(foto)]);
  for (const [nome, hash] of Object.entries(FERRAMENTAS)) {
    const bytes = readFileSync(join(ferramentas, nome));
    if (createHash('sha256').update(bytes).digest('hex') !== hash) throw new Error(`${nome}: conteúdo diferente do esperado; baixe de novo.`);
    servidas.set(`/${nome}`, [nome.endsWith('.mjs') ? 'text/javascript' : nome.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream', bytes]);
  }
}
const servidor = createServer((pedido, resposta) => {
  const [tipo, corpo] = servidas.get(pedido.url) ?? [];
  resposta.writeHead(tipo ? 200 : 404, { 'content-type': tipo ?? 'text/plain', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' });
  resposta.end(corpo);
});
await new Promise((pronto) => servidor.listen(0, '127.0.0.1', pronto));
const navegador = await chromium.launch({ channel: process.env.CI ? 'chrome' : 'msedge' });

try {
  const aba = await navegador.newPage();
  aba.on('pageerror', (e) => console.error('erro na página:', e.message));
  await aba.goto(`http://127.0.0.1:${servidor.address().port}/`);
  await aba.evaluate(() => {
    window.emWebp = async (tela, qualidade, largura = tela.width) => {
      const c = new OffscreenCanvas(largura, Math.round((tela.height * largura) / tela.width)), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(tela, 0, 0, c.width, c.height);
      const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: qualidade })).arrayBuffer());
      let texto = '';
      for (let i = 0; i < bytes.length; i += 32768) texto += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(texto);
    };
  });

  let texturas;
  if (foto) {
    const feito = await aba.evaluate(async ({ lado, q }) => {
      const { recortar } = await import('/recorte.mjs');
      const { montarMapas } = await import('/mapas.mjs');

      const ort = await import('/ort.wasm.bundle.min.mjs');
      ort.env.wasm.wasmPaths = { wasm: `${location.origin}/ort-wasm-simd-threaded.wasm` };
      ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, navigator.hardwareConcurrency) : 1;
      const img = new Image();
      img.src = '/foto';
      await img.decode();
      const g = new OffscreenCanvas(lado, lado).getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, lado, lado);
      const px = g.getImageData(0, 0, lado, lado).data, entrada = new Float32Array(3 * lado * lado);
      const MEDIA = [0.485, 0.456, 0.406], DESVIO = [0.229, 0.224, 0.225];
      for (let i = 0; i < lado * lado; i++) for (let c = 0; c < 3; c++) entrada[c * lado * lado + i] = (px[i * 4 + c] / 255 - MEDIA[c]) / DESVIO[c];
      const modelo = await ort.InferenceSession.create('/model_fp16.onnx', { executionProviders: ['wasm'] });
      const { predicted_depth: relevo } = await modelo.run({ pixel_values: new ort.Tensor('float32', entrada, [1, 3, lado, lado]) });

      const { cor, mapas } = montarMapas(await recortar('/foto'), relevo.data, relevo.dims.at(-1));
      return { cor: await emWebp(cor, q.cor), mapas: await emWebp(mapas, q.mapas) };
    }, { lado: RELEVO, q: QUALIDADE });
    texturas = feito;
    gravar('assets/js/retrato-mapas.js', Buffer.from(`/* Texturas da luz do retrato (ver retrato.js). Arquivo gerado, não editar à mão. */
self.RETRATO_MAPAS = {
  cor: 'data:image/webp;base64,${texturas.cor}',
  mapas: 'data:image/webp;base64,${texturas.mapas}'
};
`));
  } else {
    const js = readFileSync(join(raiz, 'assets/js/retrato-mapas.js'), 'utf8');
    texturas = Object.fromEntries(['cor', 'mapas'].map((n) => [n, js.match(new RegExp(`${n}: 'data:image/webp;base64,([^']+)'`))[1]]));
  }

  // a foto da virada: a textura sem o desenho da luz, um pouco mais clara, porque ali o rosto está em plena luz
  const dia = await aba.evaluate(async ({ cor, claro, q }) => {
    const foto = await createImageBitmap(await (await fetch(`data:image/webp;base64,${cor}`)).blob());
    const tela = new OffscreenCanvas(foto.width, foto.height), g = tela.getContext('2d');
    g.filter = `brightness(${claro})`;
    g.drawImage(foto, 0, 0);
    return { cor: await emWebp(tela, q.cor), 'cor-640': await emWebp(tela, q['cor-640'], 640) };
  }, { cor: texturas.cor, claro: CLARO, q: QUALIDADE });
  for (const [nome, b64] of Object.entries(dia)) gravar(`assets/img/retrato/${nome}.webp`, Buffer.from(b64, 'base64'));

  // o mesmo desenho do site, parado na altura dos olhos
  const luz = readFileSync(join(raiz, 'assets/js/retrato.js'), 'utf8');
  const fim = luz.indexOf('/* === o desenho', luz.indexOf('var FRAG'));
  if (fim < 0) throw new Error('Em retrato.js, o comentário "/* === o desenho" precisa vir logo depois de FRAG');
  const { VERT, FRAG } = new Function(`${luz.slice(luz.indexOf('var VERT'), fim)}; return { VERT, FRAG };`)();
  const olhos = +luz.match(/OLHOS = ([\d.]+)/)[1];
  const apagado = FRAG.replace(/MEIA=[^,]+/, 'MEIA=-1.').replace(/VAZA=[^;]+/, 'VAZA=0.');
  if (apagado === FRAG) throw new Error('MEIA e VAZA não encontradas no desenho de retrato.js');
  for (const [nome, frag] of [['escuro', apagado], ['luz', FRAG]]) {
    const prontas = await aba.evaluate(async ({ VERT, frag, olhos, texturas, q }) => {
      const abrir = async (b64, alfa) => createImageBitmap(await (await fetch(`data:image/webp;base64,${b64}`)).blob(), { premultiplyAlpha: alfa, colorSpaceConversion: 'none' });
      const fotos = [await abrir(texturas.cor, 'premultiply'), await abrir(texturas.mapas, 'none')];
      const tela = document.createElement('canvas');
      tela.width = fotos[0].width; tela.height = fotos[0].height;
      const gl = tela.getContext('webgl2', { alpha: true, antialias: false, preserveDrawingBuffer: true }), programa = gl.createProgram();
      for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
        const s = gl.createShader(tipo);
        gl.shaderSource(s, fonte); gl.compileShader(s); gl.attachShader(programa, s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      }
      gl.linkProgram(programa); gl.useProgram(programa);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(programa, 'p');
      gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      fotos.forEach((f, n) => {
        gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, f);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(gl.getUniformLocation(programa, ['uCor', 'uMapa'][n]), n);
      });
      gl.uniform1f(gl.getUniformLocation(programa, 'uY'), olhos);
      gl.viewport(0, 0, tela.width, tela.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return { '': await emWebp(tela, q, 1100), '-640': await emWebp(tela, q, 640) };
    }, { VERT, frag, olhos, texturas, q: QUALIDADE[nome] });
    for (const [sufixo, b64] of Object.entries(prontas)) gravar(`assets/img/retrato/${nome}${sufixo}.webp`, Buffer.from(b64, 'base64'));
  }
  if (!saida) console.log('A foto iluminada mudou: refaça os cartões com scripts\\gerar-og.ps1 -Somente home,curriculo.');
} finally {
  await navegador.close();
  servidor.close();
}
