/* Recorta a pessoa da foto. Roda no navegador, chamado por scripts/gerar-retrato.mjs.

   Pessoa é o que é escuro ou tem cor de pele. O alfa sai de quanto o pixel se parece com
   a parede ali perto ou com a pessoa ali perto, e a cor da parede é descontada da borda:
   sem isso sobra um halo claro no cabelo.

   As medidas valem para a foto atual, de 1200 x 1200 com parede clara e lisa. Foto nova
   pede medir de novo e olhar o resultado ampliado, sobre preto e sobre branco. */
export const MEDIDAS = {
  escuro: 70, // luminância abaixo disto é pessoa (cabelo, camisa)
  pele: 40, // vermelho menos azul acima disto é pessoa
  parede: [89, 30], // e a parede segura tem luminância acima e saturação abaixo disto
  furo: 5000, // buraco menor que isto, em pixels, pertence à pessoa
  cabelo: 330, // até esta altura a borda é larga, por causa dos fios
  borda: [46, 7], // largura da borda no cabelo e no resto
  topo: 16, // a foto corta o cabelo: margem em que a curva é completada
  fresta: [440, 505, 60, 95], // vão entre pescoço e colarinho, fechado (x, y, largura, altura)
};

/* média de caixa em duas passadas, na horizontal e na vertical */
function caixa(origem, l, a, raio) {
  const meio = new Float32Array(l * a), saida = new Float32Array(l * a), n = 2 * raio + 1;
  const dentro = (v, fim) => Math.min(fim - 1, Math.max(0, v));
  for (let y = 0; y < a; y++) {
    let soma = 0;
    for (let x = -raio; x <= raio; x++) soma += origem[y * l + dentro(x, l)];
    for (let x = 0; x < l; x++) { meio[y * l + x] = soma / n; soma += origem[y * l + dentro(x + raio + 1, l)] - origem[y * l + dentro(x - raio, l)]; }
  }
  for (let x = 0; x < l; x++) {
    let soma = 0;
    for (let y = -raio; y <= raio; y++) soma += meio[dentro(y, a) * l + x];
    for (let y = 0; y < a; y++) { saida[y * l + x] = soma / n; soma += meio[dentro(y + raio + 1, a) * l + x] - meio[dentro(y - raio, a) * l + x]; }
  }
  return saida;
}
/* três caixas seguidas ficam muito perto de um desfoque gaussiano */
export function desfocar(v, l, a, raio, vezes = 3) {
  for (let i = 0; i < vezes; i++) v = caixa(v, l, a, raio);
  return v;
}

/* distância de cada pixel ao marcado mais próximo, e qual é ele (Felzenszwalb) */
function distancia(marcado, l, a) {
  const INFINITO = 1e12, custo = new Float64Array(l * a), indice = new Int32Array(l * a);
  for (let i = 0; i < l * a; i++) { custo[i] = marcado[i] ? 0 : INFINITO; indice[i] = i; }
  const linha = (n, pegar, por) => {
    const v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n), de = new Int32Array(n);
    for (let q = 0; q < n; q++) [g[q], de[q]] = pegar(q);
    let k = 0;
    v[0] = 0; z[0] = -INFINITO; z[1] = INFINITO;
    for (let q = 1; q < n; q++) {
      let s;
      do {
        const p = v[k];
        s = ((g[q] + q * q) - (g[p] + p * p)) / (2 * q - 2 * p);
        if (s <= z[k]) k--; else break;
      } while (k >= 0);
      k++; v[k] = q; z[k] = s; z[k + 1] = INFINITO;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; por(q, (q - v[k]) ** 2 + g[v[k]], de[v[k]]); }
  };
  for (let x = 0; x < l; x++) linha(a, (q) => [custo[q * l + x], indice[q * l + x]], (q, c, i) => { custo[q * l + x] = c; indice[q * l + x] = i; });
  for (let y = 0; y < a; y++) linha(l, (q) => [custo[y * l + q], indice[y * l + q]], (q, c, i) => { custo[y * l + q] = c; indice[y * l + q] = i; });
  return { d: Float32Array.from(custo, Math.sqrt), indice };
}

/* numera as manchas de um valor e diz o tamanho de cada uma */
function manchas(mapa, l, a, valor) {
  const rotulo = new Int32Array(l * a), tamanho = [0], pilha = new Int32Array(l * a);
  for (let i = 0; i < l * a; i++) {
    if (mapa[i] !== valor || rotulo[i]) continue;
    const n = tamanho.length;
    let conta = 0, topo = 0;
    pilha[topo++] = i; rotulo[i] = n;
    while (topo) {
      const p = pilha[--topo], x = p % l;
      conta++;
      for (const q of [x ? p - 1 : -1, x < l - 1 ? p + 1 : -1, p - l, p + l]) {
        if (q >= 0 && q < l * a && mapa[q] === valor && !rotulo[q]) { rotulo[q] = n; pilha[topo++] = q; }
      }
    }
    tamanho.push(conta);
  }
  return { rotulo, tamanho };
}

export const degrau = (de, ate, v) => { const t = Math.min(1, Math.max(0, (v - de) / (ate - de))); return t * t * (3 - 2 * t); };

/* devolve { l, a, alfa, cor: [r, g, b] }, com a margem de cima já somada à altura */
export async function recortar(url, M = MEDIDAS) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const l = img.naturalWidth, a = img.naturalHeight, N = l * a;
  const g = new OffscreenCanvas(l, a).getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, l, a).data;
  const foto = [0, 1, 2].map((c) => Float32Array.from({ length: N }, (_, i) => px[i * 4 + c]));
  const lum = Float32Array.from({ length: N }, (_, i) => 0.299 * foto[0][i] + 0.587 * foto[1][i] + 0.114 * foto[2][i]);
  const saturacao = (i) => foto[0][i] - foto[2][i];

  // a pessoa é a maior mancha escura ou de pele, sem os buracos pequenos
  let pessoa = Uint8Array.from({ length: N }, (_, i) => +(lum[i] < M.escuro || saturacao(i) > M.pele));
  const cheias = manchas(pessoa, l, a, 1), maior = cheias.tamanho.indexOf(Math.max(...cheias.tamanho));
  pessoa = pessoa.map((_, i) => +(cheias.rotulo[i] === maior));
  const vazias = manchas(pessoa, l, a, 0);
  pessoa = pessoa.map((v, i) => +(v || vazias.tamanho[vazias.rotulo[i]] < M.furo));
  const fora = distancia(pessoa, l, a).d, dentro = distancia(pessoa.map((v) => 1 - v), l, a).d;

  // cor da parede e da pessoa perto de cada ponto, só com pixels seguros
  const vizinhanca = (seguro, raio, minimo) => {
    const peso = desfocar(seguro, l, a, raio);
    const cor = foto.map((c) => desfocar(c.map((v, i) => v * seguro[i]), l, a, raio).map((v, i) => (peso[i] > 1e-3 ? v / peso[i] : 0)));
    return { cor, perto: distancia(Uint8Array.from(peso, (v) => +(v > minimo)), l, a).indice };
  };
  const parede = vizinhanca(Float32Array.from({ length: N }, (_, i) => +(fora[i] > 9 && lum[i] > M.parede[0] && saturacao(i) <= M.parede[1])), 14, 1e-3);
  const miolo = vizinhanca(Float32Array.from({ length: N }, (_, i) => +(pessoa[i] && dentro[i] > 3)), 4, 0.02);

  const alto = a + M.topo, alfa = new Float32Array(l * alto), cor = [0, 1, 2].map(() => new Float32Array(l * alto));
  for (let i = 0; i < N; i++) {
    const largura = M.borda[(i / l | 0) < M.cabelo ? 0 : 1], j = i + M.topo * l, b = parede.perto[i], f = miolo.perto[i];
    let v = 0;
    if (pessoa[i] || fora[i] <= largura) {
      let parecido = 0, total = 0;
      for (let c = 0; c < 3; c++) { const d = miolo.cor[c][f] - parede.cor[c][b]; parecido += (foto[c][i] - parede.cor[c][b]) * d; total += d * d; }
      v = Math.min(1, Math.max(0, parecido / Math.max(total, 1)));
      v = Math.min(1, Math.max(0, (v - 0.04) / 0.93));
      if (!pessoa[i]) v *= 1 - degrau(largura * 0.72, largura, fora[i]);
      v = Math.max(v, pessoa[i] ? degrau(1, 4, dentro[i]) : 0);
    }
    alfa[j] = v;
    for (let c = 0; c < 3; c++) cor[c][j] = v > 0.02 ? Math.min(255, Math.max(0, (foto[c][i] - (1 - v) * parede.cor[c][b]) / v)) : miolo.cor[c][f];
  }

  // completa a curva do cabelo na margem de cima: espelha a textura e fecha com um arco
  let x0 = l, x1 = 0;
  for (let x = 0; x < l; x++) if (alfa[M.topo * l + x] > 0.5) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  const meio = (x0 + x1) / 2, meia = (x1 - x0) / 2, flecha = Math.min(M.topo - 4, Math.max(3, meia * 0.06));
  for (let y = 0; y < M.topo; y++) {
    for (let x = Math.max(0, x0 - 2); x <= Math.min(l - 1, x1 + 2); x++) {
      const arco = M.topo - flecha * Math.sqrt(Math.max(0, 1 - ((x - meio) / (meia + 1)) ** 2)), espelho = (2 * M.topo - y) * l + x;
      alfa[y * l + x] = degrau(-0.8, 0.8, y - arco) * alfa[espelho];
      for (let c = 0; c < 3; c++) cor[c][y * l + x] = cor[c][espelho];
    }
  }

  const [fx, fy, fl, fa] = M.fresta;
  for (let y = fy; y < fy + fa; y++) {
    for (let x = fx; x < fx + fl; x++) {
      let esquerda = 0, direita = 0;
      for (let q = 1; q <= 9; q++) { esquerda = Math.max(esquerda, alfa[y * l + x - q]); direita = Math.max(direita, alfa[y * l + x + q]); }
      if (esquerda > 0.98 && direita > 0.98) alfa[y * l + x] = 1;
    }
  }
  return { l, a: alto, alfa, cor, topo: M.topo };
}
