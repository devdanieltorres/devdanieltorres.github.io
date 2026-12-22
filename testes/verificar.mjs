/* Verificador estático do portfólio. Não tem dependências: basta o Node.
   Confere o que é mantido à mão em vários arquivos (contagens, pager, slugs,
   layout, imagens, sitemap) e falha com arquivo e motivo.

     node testes/verificar.mjs
*/
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://devdanieltorres.github.io/';
const ler = (rel) => readFileSync(join(raiz, rel), 'utf8');
const listar = (rel) => readdirSync(join(raiz, rel), { recursive: true }).map((f) => posix.join(rel, String(f).replaceAll('\\', '/')));

const erros = [];
const erro = (onde, msg) => erros.push(`${onde}: ${msg}`);
const todos = (txt, re) => [...txt.matchAll(re)];
const texto = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

const nomes = readdirSync(raiz).filter((f) => f.endsWith('.html')).sort();
const paginas = Object.fromEntries(nomes.map((n) => [n, ler(n)]));
const cases = nomes.filter((n) => paginas[n].includes('class="case-hero__cover"')).map((n) => n.slice(0, -5));

/* ------------------------------------------------------ layout replicado --- */
for (const nome of ['head', 'header', 'footer']) {
  const parcial = ler(`partials/${nome}.html`).trimEnd();
  for (const [pag, html] of Object.entries(paginas)) {
    if (pag === '404.html') continue;
    const esperado = pag === 'index.html' ? parcial.replaceAll('href="index.html#', 'href="#') : parcial;
    const m = html.match(new RegExp(`<!-- layout:${nome} -->\\n    ([\\s\\S]*?)\\n    <!-- /layout:${nome} -->`));
    if (!m) erro(pag, `marcadores layout:${nome} ausentes`);
    else if (m[1] !== esperado) erro(pag, `layout:${nome} diferente de partials/${nome}.html (rode scripts/sync-layout.ps1)`);
  }
}

/* ------------------------------------------------------- cada página --- */
const ids = Object.fromEntries(Object.entries(paginas).map(([p, h]) => [p, todos(h, /\sid="([^"]+)"/g).map((m) => m[1])]));

function dimensoesWebp(arquivo) {
  const b = readFileSync(join(raiz, arquivo));
  const tipo = b.toString('latin1', 12, 16);
  if (tipo === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (tipo === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  if (tipo === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  return null;
}

function dimensoesJpeg(b) {
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) return null;
    const tipo = b[i + 1];
    if (tipo >= 0xc0 && tipo <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(tipo)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

// capturas com tarja: scripts/tarjas.json diz quais são; o mapa de pastas está em otimizar-imagens.ps1
const pastas = Object.fromEntries(todos(ler('scripts/otimizar-imagens.ps1'), /^\s+'([^']+)'\s*=\s*'([\w-]+)'/gm).map((m) => [m[1], m[2]]));
const tarjadas = new Set();
for (const [chave, v] of Object.entries(JSON.parse(ler('scripts/tarjas.json').replace(/^\uFEFF/, '')))) {
  const [pasta, arquivo] = chave.split('/');
  if (!pastas[pasta]) erro('tarjas.json', `pasta sem slug em otimizar-imagens.ps1: ${pasta}`);
  else if ((Array.isArray(v) ? v : v.rects ?? []).length) tarjadas.add(`${pastas[pasta]}/${(arquivo.match(/^\d+/)?.[0] ?? '1').padStart(2, '0')}`);
}

const dadosEstruturados = (html) => todos(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g).flatMap((m) => { try { return [JSON.parse(m[1])]; } catch { return []; } });

for (const [pag, html] of Object.entries(paginas)) {
  const repetidos = ids[pag].filter((id, i, a) => a.indexOf(id) !== i);
  if (repetidos.length) erro(pag, `id repetido: ${[...new Set(repetidos)].join(', ')}`);

  const h1 = todos(html, /<h1[\s>]/g).length;
  if (h1 !== 1) erro(pag, `esperado 1 <h1>, encontrado ${h1}`);

  // referências locais
  const refs = [
    ...todos(html, /\s(?:href|src)="([^"]+)"/g).map((m) => m[1]),
    ...todos(html, /\ssrcset="([^"]+)"/g).flatMap((m) => m[1].split(',').map((s) => s.trim().split(/\s+/)[0])),
  ];
  for (const ref of new Set(refs)) {
    if (/^(https?:|mailto:|tel:|data:)/.test(ref)) continue;
    const [caminho, ancora] = ref.split('#');
    const alvo = decodeURIComponent(caminho.split('?')[0].replace(/^\//, '')) || (caminho === '/' ? 'index.html' : pag);
    if (!existsSync(join(raiz, alvo))) { erro(pag, `referência quebrada: ${ref}`); continue; }
    if (ancora && paginas[alvo] && !/[=]/.test(ancora) && !ids[alvo].includes(ancora)) erro(pag, `âncora inexistente: ${ref}`);
  }

  // nada carregado de terceiros
  for (const m of todos(html, /<(?:script|img|iframe|source)[^>]*\ssrc="(https?:[^"]+)"/g)) erro(pag, `recurso externo: ${m[1]}`);
  for (const m of todos(html, /<link[^>]*>/g)) {
    if (/rel="(?:stylesheet|preload|preconnect|icon)"/.test(m[0]) && /href="https?:/.test(m[0])) erro(pag, `recurso externo: ${m[0]}`);
  }

  // imagens
  for (const [tag] of todos(html, /<img\s[^>]*>/g)) {
    const at = (n) => tag.match(new RegExp(`\\s${n}="([^"]*)"`))?.[1];
    const src = at('src') ?? '';
    if (at('alt') === undefined) erro(pag, `imagem sem alt: ${src}`);
    const captura = src.match(/assets\/projetos\/([\w-]+\/\d+)/)?.[1];
    if (captura && at('alt') && tarjadas.has(captura) && !/ocultad[oa]s?\b/.test(at('alt'))) erro(pag, `alt de imagem tarjada sem "(dados ocultados)": ${src}`);
    if (!at('width') || !at('height')) { erro(pag, `imagem sem width/height: ${src}`); continue; }
    if (src.endsWith('.webp') && existsSync(join(raiz, src.replace(/^\//, '')))) {
      const real = dimensoesWebp(src.replace(/^\//, ''));
      if (real && Math.abs(at('width') / at('height') - real[0] / real[1]) > 0.01) erro(pag, `proporção errada em ${src}: HTML ${at('width')}x${at('height')}, arquivo ${real.join('x')}`);
    }
  }

  // transições: o nome precisa ser único na página
  const vt = todos(html, /view-transition-name:\s*([\w-]+)/g).map((m) => m[1]);
  for (const n of new Set(vt.filter((x, i) => vt.indexOf(x) !== i))) erro(pag, `view-transition-name repetido: ${n}`);

  // política de segurança: o hash precisa bater com o script inline
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  if (!csp) erro(pag, 'sem Content-Security-Policy');
  for (const [, atributos, corpo] of todos(html, /<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\ssrc=/.test(atributos)) continue;
    if (/application\/ld\+json/.test(atributos)) {
      try { JSON.parse(corpo); } catch (e) { erro(pag, `JSON-LD inválido: ${e.message}`); }
      continue;
    }
    const hash = `'sha256-${createHash('sha256').update(corpo).digest('base64')}'`;
    if (csp && !csp.includes(hash)) erro(pag, `script inline fora da CSP; use ${hash}`);
  }

  if (pag === '404.html') continue;

  // metadados
  const meta = (attr, nome) => html.match(new RegExp(`<meta ${attr}="${nome}" content="([^"]*)"`))?.[1];
  const url = SITE + (pag === 'index.html' ? '' : pag);
  if (html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] !== url) erro(pag, 'canonical não corresponde ao arquivo');
  if (meta('property', 'og:url') !== url) erro(pag, 'og:url não corresponde ao arquivo');
  const desc = meta('name', 'description') ?? '';
  if (desc.length < 50 || desc.length > 170) erro(pag, `description com ${desc.length} caracteres (use de 50 a 170)`);
  for (const p of ['og:title', 'og:description', 'og:image']) if (!meta('property', p)) erro(pag, `${p} ausente`);
  const og = (meta('property', 'og:image') ?? '').replace(SITE, '');
  if (og && !existsSync(join(raiz, og))) erro(pag, `og:image inexistente: ${og}`);
  else if (og) {
    const declarado = [+meta('property', 'og:image:width'), +meta('property', 'og:image:height')].join('x');
    const real = (dimensoesJpeg(readFileSync(join(raiz, og))) ?? []).join('x');
    if (declarado !== real) erro(pag, `og:image declarada como ${declarado}, mas ${og} tem ${real}`);
    if (!meta('property', 'og:image:alt')) erro(pag, 'og:image:alt ausente');
  }

  // a trilha em JSON-LD repete a trilha visível
  const trilha = html.match(/<nav class="breadcrumb"[\s\S]*?<\/nav>/)?.[0];
  if (trilha) {
    const visivel = todos(trilha, /<li[^>]*>([\s\S]*?)<\/li>/g).map(([, c]) => {
      const href = c.match(/href="([^"]+)"/)?.[1] ?? pag;
      return `${texto(c)} ${SITE}${href === 'index.html' ? '' : href}`;
    });
    const ld = dadosEstruturados(html).find((d) => d['@type'] === 'BreadcrumbList');
    const declarada = (ld?.itemListElement ?? []).map((i, k) => (i.position === k + 1 ? `${i.name} ${i.item}` : 'posição errada'));
    if (declarada.join('|') !== visivel.join('|')) erro(pag, 'BreadcrumbList difere da trilha visível');
  }
}

/* ------------------------------------------------- projetos e contagens --- */
const lista = paginas['projects.html'];
const cards = todos(lista, /<article class="project-card[^"]*"([^>]*)>([\s\S]*?)<\/article>/g).map(([, at, corpo]) => ({
  slug: corpo.match(/<h3><a href="([^"]+)\.html"/)?.[1],
  nome: texto(corpo.match(/<h3>([\s\S]*?)<\/h3>/)?.[1] ?? ''),
  cat: at.match(/data-category="([^"]+)"/)?.[1],
  tec: (at.match(/data-tec="([^"]*)"/)?.[1] ?? '').split(', '),
  capa: corpo.match(/view-transition-name:\s*([\w-]+)/)?.[1],
}));
const total = cases.length;

if (cards.length !== total) erro('projects.html', `${cards.length} cards para ${total} cases`);
for (const s of cases) if (!cards.some((c) => c.slug === s)) erro('projects.html', `case sem card: ${s}`);

const filtros = todos(lista, /data-filter="([^"]+)"[^>]*>[^<]*<small>(\d+)<\/small>/g).map((m) => [m[1], +m[2]]);
for (const [cat, n] of filtros) {
  const real = cat === 'todos' ? cards.length : cards.filter((c) => c.cat === cat).length;
  if (real !== n) erro('projects.html', `filtro "${cat}" mostra ${n}, mas há ${real}`);
}
for (const c of cards) if (!filtros.some(([f]) => f === c.cat)) erro('projects.html', `categoria sem filtro: ${c.cat} (${c.slug})`);

// "19 projetos", "19 módulos", "os 19", "Mostrando 19 de 19"
const contagem = /(\d+)(?= (?:projetos|módulos))|(?<=Ver todos os )(\d+)|(?<=Mostrando )(\d+)|<strong>(\d+)<\/strong><p>projetos/g;
for (const arq of ['index.html', 'projects.html', 'curriculo.html', 'scripts/gerar-og.ps1']) {
  const achados = todos(ler(arq), contagem).map((m) => +(m[1] ?? m[2] ?? m[3] ?? m[4]));
  if (!achados.length) erro(arq, 'nenhuma contagem de projetos encontrada (o texto mudou?)');
  for (const n of achados) if (n !== total) erro(arq, `texto fala em ${n} projetos, mas há ${total}`);
}

/* -------------------------------------------------------- cada case --- */
const SECOES = ['contexto', 'solucao', 'telas', 'tecnologias', 'desafios', 'resultados'];
cards.forEach((c, i) => {
  const pag = `${c.slug}.html`;
  const html = paginas[pag];
  if (!html) return;
  if (c.capa !== `capa-${c.slug}`) erro('projects.html', `card ${c.slug} deveria usar view-transition-name capa-${c.slug}`);
  if (!html.includes(`view-transition-name: capa-${c.slug}"`)) erro(pag, `capa sem view-transition-name capa-${c.slug}`);

  const h1 = html.match(/<h1>(.*?)<\/h1>/)?.[1];
  if (!h1) erro(pag, '<h1> precisa estar em uma linha só (gerar-og.ps1 depende disso)');
  else if (texto(h1) !== c.nome) erro(pag, `<h1> "${texto(h1)}" difere do card "${c.nome}"`);

  const [ant, prox] = [cards.at(i - 1), cards[(i + 1) % cards.length]];
  const pager = html.match(/<nav class="pager"[\s\S]*?<\/nav>/)?.[0] ?? '';
  const links = todos(pager, /<a[^>]*href="([^"]+)\.html"[^>]*>[\s\S]*?<strong>(.*?)<\/strong>/g).map((m) => [m[1], texto(m[2])]);
  for (const [k, viz, rotulo] of [[0, ant, 'Anterior'], [1, prox, 'Próximo']]) {
    if (links[k]?.[0] !== viz.slug) erro(pag, `pager "${rotulo}" deveria apontar para ${viz.slug}`);
    else if (links[k][1] !== viz.nome) erro(pag, `pager "${rotulo}" mostra "${links[k][1]}", o case se chama "${viz.nome}"`);
  }

  // "telas" só existe quando há mais imagens além da capa; o sumário acompanha as seções
  for (const s of SECOES) {
    if (!ids[pag].includes(s) && s !== 'telas') erro(pag, `seção ausente: #${s}`);
    if (ids[pag].includes(s) && !html.includes(`<li><a href="#${s}">`)) erro(pag, `seção fora do sumário: #${s}`);
  }
  const og = `assets/img/og/${c.slug}.jpg`;
  if (!html.includes(og)) erro(pag, `og:image deveria ser ${og}`);
  else if (existsSync(join(raiz, og))) {
    // mesma conta de scripts/gerar-og.ps1: título, categoria e bytes da capa
    const cat = html.match(/<span class="eyebrow">(.*?)<\/span>/)?.[1];
    const capa = html.match(/case-hero__cover[\s\S]*?<img src="([^"]+)"/)?.[1];
    if (!capa || !existsSync(join(raiz, capa))) {
      erro(pag, `capa ausente: ${capa ?? 'sem <img> em case-hero__cover'}`);
      return;
    }
    const hash = createHash('sha256').update(`${h1}|${cat}|`).update(readFileSync(join(raiz, capa))).digest('hex');
    if (!readFileSync(join(raiz, og)).toString('latin1').endsWith(`%origem:${hash}`)) erro(og, `desatualizada em relação ao case (rode scripts/gerar-og.ps1 -Somente ${c.slug})`);
  }
});

/* ---------------------------- tecnologias: o que se afirma x o que se cita --- */
const CITA = {
  PHP: /\bPHP\b/, MVC: /\bMVC\b/, SQL: /\bSQL\b/, SOAP: /\bSOAP\b/, JavaScript: /\bJavaScript\b/, jQuery: /\bjQuery\b/,
  AJAX: /\bAJAX\b/, 'HTML/CSS': /\bHTML(?:\/|,?\s+)(?:e\s+)?CSS\b/, Bootstrap: /\bBootstrap\b/, DataTables: /\bDataTables\b/,
  Select2: /\bSelect2\b/, 'Chart.js': /\bChart\.js\b/, 'Google Charts': /\bGoogle Charts\b/,
  'SQL Server': /\bSQL Server\b/, CodeIgniter: /\bCodeIgniter\b/, 'API REST': /\bAPIs? REST\b/, OpenAPI: /\bOpenAPI\b/, WhatsApp: /\bWhatsApp\b/,
  'Google Gemini': /\bGoogle Gemini\b/, 'Claude Code': /\bClaude Code\b/, PWA: /\bPWA\b/, Docker: /\bDocker\b/, 'CI/CD': /\bCI\/CD\b/,
  'Azure DevOps': /\bAzure DevOps\b/, Dompdf: /\bDompdf\b/, FPDI: /\bFPDI\b/, Ghostscript: /\bGhostscript\b/,
  MFA: /\bMFA\b/, 'ERP Senior': /\bERP Senior\b/, 'Testes automatizados': /\btestes automatizados\b/i,
};
for (const c of cards) {
  const html = paginas[`${c.slug}.html`] ?? '';
  // só vale o que está na ficha do case ou na seção Tecnologias
  const fonte = [/<dl class="facts">[\s\S]*?<\/dl>/, /id="tecnologias">[\s\S]*?<\/section>/]
    .map((re) => html.match(re)?.[0] ?? '').join(' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const [nome, re] of Object.entries(CITA)) {
    if (re.test(fonte) !== c.tec.includes(nome)) erro('projects.html', `data-tec de ${c.slug}: "${nome}" ${c.tec.includes(nome) ? 'não é citada no case' : 'está no case e falta no card'}`);
  }
}
const inicio = paginas['index.html'];
const chips = todos(inicio, /<a class="chip[^"]*" href="projects\.html#busca=([^"]+)">([^<]+) <small>(\d+)/g);
// link escrito de outro jeito escaparia das contas abaixo
const naStack = todos(inicio.match(/id="stack"[\s\S]*?<\/section>/)?.[0] ?? '', /<a\b/g).length;
if (!naStack || chips.length !== naStack) erro('index.html', `stack: ${naStack} links, mas só ${chips.length} no formato projects.html#busca=<termo> com contagem`);
for (const [, busca, rotulo, n] of chips) {
  if (decodeURIComponent(busca) !== rotulo) erro('index.html', `stack: "${rotulo}" busca por "${decodeURIComponent(busca)}"`);
  const real = cards.filter((c) => c.tec.includes(rotulo)).length;
  if (real !== +n) erro('index.html', `stack: "${rotulo}" diz ${n} cases, mas são ${real}`);
}

/* --------------------------------------------- índice da plataforma --- */
const COLUNA = { Colaborador: 0, 'Gestão': 1, Gestor: 1, 'Liderança': 1, 'Gestão do atendimento': 1, RH: 2 };
const linhas = todos(inicio, /<tr data-previa="([^"]+)"[^>]*><th scope="row"><a href="([^"]+)\.html">([^<]+)<\/a>[\s\S]*?<\/th>([\s\S]*?)<\/tr>/g);
if (linhas.map((l) => l[2]).join() !== cards.map((c) => c.slug).join()) erro('index.html', 'índice da plataforma fora da ordem dos cards de projects.html');
for (const [tudo, capa, slug, nome, celulas] of linhas) {
  const perfis = (paginas[`${slug}.html`]?.match(/<dt>Perfis<\/dt><dd>([^<]*)/)?.[1] ?? '').replace(/&nbsp;/g, ' ').split(' · ');
  const tds = todos(celulas, /<td>([\s\S]*?)<\/td>/g).map((m) => texto(m[1]));
  // cases da base do produto valem para todo mundo que usa o sistema
  const geral = perfis.join() === 'Todos os perfis';
  const outras = geral ? 'Demais áreas' : perfis.filter((p) => !(p in COLUNA)).join(', ') || 'Não';
  const esperado = [0, 1, 2].map((i) => (geral || perfis.some((p) => COLUNA[p] === i) ? 'Sim' : 'Não')).concat(outras);
  if (tds.join('|') !== esperado.join('|')) erro('index.html', `índice: ${slug} mostra ${tds.join('/')}, o case diz ${esperado.join('/')}`);
  // no celular a última coluna some e a área aparece junto da categoria
  const junto = tudo.match(/<span class="indice__outra">outros perfis: ([^<]+)<\/span>/)?.[1] ?? 'Não';
  if (junto !== outras) erro('index.html', `índice: ${slug} mostra "${junto}" no celular e "${outras}" no computador`);
  if (nome !== cards.find((c) => c.slug === slug)?.nome) erro('index.html', `índice: nome de ${slug} difere do card`);
  if (!existsSync(join(raiz, `assets/projetos/${capa}-960.webp`))) erro('index.html', `índice: prévia inexistente ${capa}`);
}

/* ----------------------------------------------- currículo e seu PDF --- */
const trecho = paginas['curriculo.html'].match(/<!-- cv:inicio[\s\S]*?<!-- cv:fim -->/)?.[0] ?? '';
const pdf = join(raiz, 'assets/docs/curriculumDaniel.pdf');
const origem = existsSync(pdf) && readFileSync(pdf, 'latin1').slice(-120).match(/%origem:([0-9a-f]{64})/)?.[1];
if (!existsSync(pdf)) erro('curriculumDaniel.pdf', 'não existe (rode scripts/gerar-pdf.ps1)');
else if (origem !== createHash('sha256').update(trecho).digest('hex')) erro('curriculumDaniel.pdf', 'desatualizado em relação a curriculo.html (rode scripts/gerar-pdf.ps1)');

/* ------------------------------------------------------------ sitemap --- */
const sitemap = ler('sitemap.xml');
const mapa = todos(sitemap, /<loc>([^<]+)<\/loc>/g).map((m) => m[1]);
for (const p of nomes) if (p !== '404.html' && !mapa.includes(SITE + (p === 'index.html' ? '' : p))) erro('sitemap.xml', `página ausente: ${p}`);
for (const u of mapa) if (!existsSync(join(raiz, u.replace(SITE, '') || 'index.html'))) erro('sitemap.xml', `URL sem arquivo: ${u}`);

/* ----------------------------------------- perfil em dados estruturados --- */
const perfil = dadosEstruturados(inicio).find((d) => d['@type'] === 'ProfilePage');
const pessoa = perfil?.mainEntity;
if (pessoa?.['@type'] !== 'Person' || !pessoa.name) erro('index.html', 'JSON-LD ProfilePage sem mainEntity do tipo Person');
else {
  const corpo = inicio.slice(inicio.indexOf('<main'));
  if (!sitemap.includes(`<loc>${SITE}</loc><lastmod>${perfil.dateModified}</lastmod>`)) erro('index.html', 'dateModified do ProfilePage difere do lastmod da home em sitemap.xml');
  for (const link of [...pessoa.sameAs, pessoa.email]) if (!corpo.includes(`href="${link}"`)) erro('index.html', `ProfilePage cita ${link}, que não está na página`);
  if (!existsSync(join(raiz, pessoa.image.replace(SITE, '')))) erro('index.html', `foto do ProfilePage inexistente: ${pessoa.image}`);
  for (const nome of pessoa.knowsAbout) {
    if (!corpo.toLowerCase().includes(nome.toLowerCase())) erro('index.html', `ProfilePage afirma "${nome}", que não aparece na página`);
  }
}

/* ------------------------------------------------------------ imagens --- */
for (const arq of listar('assets/projetos')) {
  if (!statSync(join(raiz, arq)).isFile()) continue;
  if (!arq.endsWith('.webp')) erro(arq, 'só WebP tarjado entra em assets/projetos (captura crua não pode ir para o repositório)');
  else if (!arq.endsWith('-960.webp') && !existsSync(join(raiz, arq.replace('.webp', '-960.webp')))) erro(arq, 'falta a versão -960');
}

/* ------------------------------------------------- tokens de cor e CSS --- */
const css = ler('assets/css/main.css');
const bloco = (sel) => css.match(new RegExp(`${sel.replace(/[[\]]/g, '\\$&')} \\{([\\s\\S]*?)\\n  \\}`))?.[1] ?? '';
const tokens = (b) => new Set(todos(b, /(--[\w-]+):/g).map((m) => m[1]));
const [escuro, claro] = [tokens(bloco('[data-theme="dark"]')), tokens(bloco('[data-theme="light"]'))];
if (!escuro.size || !claro.size) erro('main.css', 'blocos de tema não encontrados');
for (const t of escuro) if (!claro.has(t)) erro('main.css', `${t} sem valor no tema claro`);
for (const t of claro) if (!escuro.has(t)) erro('main.css', `${t} sem valor no tema escuro`);
for (const m of todos(css, /url\("?((?!data:|%23)[^")]+)"?\)/g)) if (!existsSync(join(raiz, 'assets/css', m[1]))) erro('main.css', `arquivo inexistente: ${m[1]}`);

/* ----------------------------------------------------------- codificação --- */
const temBom = (rel) => ler(rel).charCodeAt(0) === 0xfeff;
for (const rel of [...nomes, ...listar('partials'), 'assets/css/main.css', 'assets/js/main.js']) if (temBom(rel)) erro(rel, 'tem BOM (use UTF-8 sem BOM)');
for (const rel of listar('scripts').filter((f) => f.endsWith('.ps1'))) if (!temBom(rel)) erro(rel, 'sem BOM (o PowerShell 5.1 precisa dele para ler acentos)');

/* ----------------------------------------------------------- resultado --- */
if (erros.length) {
  console.error(`${erros.length} problema(s):\n` + erros.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}
console.log(`Tudo certo: ${nomes.length} páginas, ${total} cases.`);
