/* Monta as duas texturas da luz do retrato. Roda no navegador, chamado por
   scripts/gerar-retrato.mjs.

   "cor" é a foto recortada, com alfa. "mapas" traz quatro imagens cinza, uma por
   quadrante: inclinação do rosto na horizontal e na vertical, relevo, e claridade geral
   da foto. Cinza porque o WebP reduz a resolução de cor e borraria mapas em RGB. */
import { desfocar } from './recorte.mjs';

const RELEVO_FORA = 0.3; // relevo do que está longe da pessoa

/* relevo: mapa quadrado de "lado" pontos, maior = mais perto, sem a margem de cima */
export function montarMapas({ l, a, alfa, cor, topo }, relevo, lado, { forca = 1.8, claridade = 14 } = {}) {
  const w = l / 2, h = a / 2, N = w * h, limite = (v, fim) => Math.min(fim, Math.max(0, v));
  let menor = Infinity, maior = -Infinity;
  for (const v of relevo) { menor = Math.min(menor, v); maior = Math.max(maior, v); }
  const amostra = (x, y) => { // bilinear, de 0 a 1
    x = limite(x, lado - 1.001); y = limite(y, lado - 1.001);
    const i = x | 0, j = y | 0, u = x - i, v = y - j, p = j * lado + i;
    const cima = relevo[p] * (1 - u) + relevo[p + 1] * u, baixo = relevo[p + lado] * (1 - u) + relevo[p + lado + 1] * u;
    return (cima * (1 - v) + baixo * v - menor) / (maior - menor);
  };

  // só vale o relevo de dentro da pessoa; para fora ele é estendido, senão a borda vira degrau
  const altura = new Float32Array(N), dentro = new Float32Array(N);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      altura[i] = amostra(((x + 0.5) / w) * lado, ((y + 0.5 - topo / 2) / (h - topo / 2)) * lado);
      let cheio = 1;
      for (let q = -6; q <= 6; q += 2) cheio = Math.min(cheio, alfa[2 * y * l + limite(2 * x + q, l - 1)], alfa[limite(2 * y + q, a - 1) * l + 2 * x]);
      dentro[i] = cheio > 0.97 ? 1 : 0;
    }
  }
  const estendido = Float32Array.from(altura), falta = dentro.map((v) => 1 - v), valido = altura.map((v, i) => v * dentro[i]);
  for (const raio of [3, 8, 20, 50]) {
    const soma = desfocar(valido, w, h, raio), peso = desfocar(dentro, w, h, raio);
    for (let i = 0; i < N; i++) if (falta[i] && peso[i] > 0.02) { estendido[i] = soma[i] / peso[i]; falta[i] = 0; }
  }
  for (let i = 0; i < N; i++) if (falta[i]) estendido[i] = RELEVO_FORA;
  const H = desfocar(estendido, w, h, 1);

  const inclinaX = new Float32Array(N), inclinaY = new Float32Array(N);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const dx = -(H[x < w - 1 ? i + 1 : i] - H[x ? i - 1 : i]) * w * 0.5 * forca, dy = -(H[y < h - 1 ? i + w : i] - H[y ? i - w : i]) * w * 0.5 * forca;
      const n = 1 / Math.hypot(dx, dy, 1);
      inclinaX[i] = dx * n; inclinaY[i] = dy * n;
    }
  }
  const lum = Float32Array.from({ length: N }, (_, i) => { const j = ((i / w) | 0) * 2 * l + (i % w) * 2; return (0.299 * cor[0][j] + 0.587 * cor[1][j] + 0.114 * cor[2][j]) / 255; });
  const geral = desfocar(lum, w, h, claridade);

  const mapas = new OffscreenCanvas(l, a), gm = mapas.getContext('2d'), dm = gm.createImageData(l, a);
  [[0, 0, (i) => inclinaX[i] * 127.5 + 127.5], [1, 0, (i) => inclinaY[i] * 127.5 + 127.5], [0, 1, (i) => H[i] * 255], [1, 1, (i) => geral[i] * 255]].forEach(([qx, qy, valor]) => {
    for (let i = 0; i < N; i++) {
      const j = ((((i / w) | 0) + qy * h) * l + (i % w) + qx * w) * 4;
      dm.data[j] = dm.data[j + 1] = dm.data[j + 2] = limite(valor(i), 255);
      dm.data[j + 3] = 255;
    }
  });
  gm.putImageData(dm, 0, 0);

  const foto = new OffscreenCanvas(l, a), gf = foto.getContext('2d'), df = gf.createImageData(l, a);
  for (let i = 0; i < l * a; i++) {
    for (let c = 0; c < 3; c++) df.data[i * 4 + c] = cor[c][i];
    df.data[i * 4 + 3] = alfa[i] * 255;
  }
  gf.putImageData(df, 0, 0);
  return { cor: foto, mapas };
}
