/* Verificador estático do portfólio. Não tem dependências: basta o Node.
   Confere o que é mantido à mão em vários arquivos (contagens, pager, slugs,
   layout, imagens, sitemap) e falha com arquivo e motivo.

     node testes/verificar.mjs
*/
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { htmlDaParede, planejar } from '../scripts/gerar-recortes.mjs';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://devdanieltorres.github.io/';
const ler = (rel) => readFileSync(join(raiz, rel), 'utf8');
const listar = (rel) => readdirSync(join(raiz, rel), { recursive: true }).map((f) => posix.join(rel, String(f).replaceAll('\\', '/')));

const erros = [];
const erro = (onde, msg) => erros.push(`${onde}: ${msg}`);
const todos = (txt, re) => [...txt.matchAll(re)];
const CURTAS = /(?<=^|[\s>(“]|&nbsp;)(a|o|e|é|à|às|ao|aos|as|os|de|do|da|dos|das|em|no|na|nos|nas|um|uma|com|sem|por|que|se|só|já|para|ou|até|seu|sua|não|pelo|pela|cada|sob) (?=\S)/gi;
const texto = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;|\s+/g, ' ').trim();

const todas = readdirSync(raiz).filter((f) => f.endsWith('.html')).sort();
// endereço antigo que só leva ao novo: não é página do site, mas o destino precisa existir
const DESVIO = /<meta http-equiv="refresh" content="0; url=([\w-]+\.html)">/;
for (const f of todas) {
  const para = ler(f).match(DESVIO)?.[1];
  if (para && (!todas.includes(para) || !ler(f).includes(`<link rel="canonical" href="${SITE}${para}">`) || !ler(f).includes(`<a href="${para}">`))) erro(f, `desvio para ${para}: a página precisa existir, ser o canonical e ter um link comum`);
}
const nomes = todas.filter((f) => !DESVIO.test(ler(f)));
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

// o ícone que ninguém usa viaja em todas as páginas
const quemUsa = Object.values(paginas).concat(listar('assets/js').map(ler)).join('\n');
for (const [, id] of todos(ler('partials/header.html'), /<symbol id="i-([\w-]+)"/g))
  if (!quemUsa.includes(`#i-${id}"`) && !quemUsa.includes(`'${id}'`)) erro('partials/header.html', `ícone i-${id} sem uso`);

/* ------------------------------------------------------- cada página --- */
const ids = Object.fromEntries(Object.entries(paginas).map(([p, h]) => [p, todos(h, /\sid="([^"]+)"/g).map((m) => m[1])]));

function dimensoesWebp(arquivo) {
  const b = Buffer.isBuffer(arquivo) ? arquivo : readFileSync(join(raiz, arquivo));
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

// capturas com dados inventados, sem tarja: { "<slug>/NN": sha256 do PNG }. Só elas têm o PNG original no site, na ampliação
const ficticias = JSON.parse(ler('scripts/telas-ficticias.json'));
for (const tela of Object.keys(ficticias)) tarjadas.delete(tela);

const recortes = JSON.parse(ler('scripts/recortes.json'));

const dadosEstruturados = (html) => todos(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g).flatMap((m) => { try { return [JSON.parse(m[1])]; } catch { return []; } });

for (const [pag, html] of Object.entries(paginas)) {
  const repetidos = ids[pag].filter((id, i, a) => a.indexOf(id) !== i);
  if (repetidos.length) erro(pag, `id repetido: ${[...new Set(repetidos)].join(', ')}`);

  // com list-style: none, o Safari só anuncia a lista se o papel estiver escrito (dentro de <nav> ele já anuncia)
  for (const [tag] of todos(html.replace(/<nav\b[\s\S]*?<\/nav>/g, ''), /<[uo]l\b[^>]*>/g)) if (!tag.includes('role="list"')) erro(pag, `lista sem role="list": ${tag}`);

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

  // na tela o CSS separa dois elementos vizinhos; quem lê o HTML (cópia, busca, leitura por IA) emenda "PerfilRH"
  const NA_LINHA = '(?:a|abbr|b|button|code|em|label|small|span|strong|time)';
  const conteudo = (html.match(/<main[\s\S]*<\/main>/)?.[0] ?? '').replace(/<(\w+)[^>]* aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '');
  for (const [, antes, depois] of todos(conteudo, new RegExp(`([^<>]*[\\p{L}\\d][.:)]?)(?:</${NA_LINHA}>)+(?:<${NA_LINHA}\\b[^>]*>)+([\\p{L}\\d][^<>]*)`, 'gu'))) erro(pag, `textos colados no HTML, sem espaço entre as etiquetas: "${antes.trim().slice(-30)}" e "${depois.trim().slice(0, 30)}"`);
  // copiado sem a vírgula, "PHP 8" e "CodeIgniter" parecem um nome só (na home cada uma é um link)
  if (pag !== 'index.html' && /<\/span>\s*<span class="chip">/.test(html)) erro(pag, 'tecnologias (.chip) sem vírgula entre elas no HTML');

  // imagens
  for (const [tag] of todos(html, /<img\s[^>]*>/g)) {
    const at = (n) => tag.match(new RegExp(`\\s${n}="([^"]*)"`))?.[1];
    const src = at('src') ?? '';
    if (at('alt') === undefined) erro(pag, `imagem sem alt: ${src}`);
    const capa = src.match(/assets\/capas\/([\w-]+)\.webp/)?.[1];
    const captura = capa ? `${capa}/${recortes.capas[capa]?.[0]}` : src.match(/assets\/projetos\/([\w-]+\/\d+)/)?.[1];
    if (captura && at('alt') && tarjadas.has(captura) && !at('alt').endsWith('(dados ocultados)')) erro(pag, `alt de imagem tarjada sem "(dados ocultados)": ${src}`);
    if (!at('width') || !at('height')) { erro(pag, `imagem sem width/height: ${src}`); continue; }
    if (src.endsWith('.webp') && existsSync(join(raiz, src.replace(/^\//, '')))) {
      const real = dimensoesWebp(src.replace(/^\//, ''));
      if (real && Math.abs(at('width') / at('height') - real[0] / real[1]) > 0.01) erro(pag, `proporção errada em ${src}: HTML ${at('width')}x${at('height')}, arquivo ${real.join('x')}`);
    }
  }

  for (const [, conjunto, l, a] of todos(html, /<source [^>]*srcset="([^"]+)"[^>]* width="(\d+)" height="(\d+)"[^>]*>/g)) for (const parte of conjunto.split(',')) {
    const arq = parte.trim().split(/\s+/)[0].replace(/^\//, ''), real = existsSync(join(raiz, arq)) && dimensoesWebp(arq);
    if (real && Math.abs(l / a - real[0] / real[1]) > 0.01) erro(pag, `proporção errada em <source> ${arq}: HTML ${l}x${a}, arquivo ${real.join('x')}`);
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

  // a trilha em JSON-LD repete a trilha visível, sem o complemento que só o celular mostra
  const trilha = html.match(/<nav class="breadcrumb"[\s\S]*?<\/nav>/)?.[0].replace(/<span class="so-celular">[^<]*<\/span>/g, '');
  if (!trilha && pag !== 'index.html') erro(pag, 'sem trilha (nav.breadcrumb)');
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
const cards = todos(lista, /<article class="project-card([^"]*)"([^>]*)>([\s\S]*?)<\/article>/g).map(([, classe, at, corpo]) => ({
  destaque: classe.includes('project-card--destaque'),
  slug: corpo.match(/<h3><a href="([^"]+)\.html"/)?.[1],
  nome: texto(corpo.match(/<h3>([\s\S]*?)<\/h3>/)?.[1] ?? ''),
  cat: at.match(/data-category="([^"]+)"/)?.[1],
  tec: (at.match(/data-tec="([^"]*)"/)?.[1] ?? '').split(', '),
  capa: corpo.match(/view-transition-name:\s*([\w-]+)/)?.[1],
  img: corpo.match(/<img src="([^"]+)"/)?.[1],
  frase: texto(corpo.match(/<\/h3>\s*<p>([\s\S]*?)<\/p>/)?.[1] ?? ''),
  corpo,
}));
const total = cases.length;

if (cards.length !== total) erro('projects.html', `${cards.length} cards para ${total} cases`);
for (const s of cases) if (!cards.some((c) => c.slug === s)) erro('projects.html', `case sem card: ${s}`);

const filtros = todos(lista, /data-filter="([^"]+)"[^>]*>[^<]*<small>(\d+)<\/small>/g).map((m) => [m[1], +m[2]]);
// link que já abre a lista filtrada: a categoria precisa existir
for (const [pag, html] of Object.entries(paginas)) for (const [, cat] of todos(html, /projects\.html#cat=([\w-]+)/g)) if (!filtros.some(([f]) => f === cat)) erro(pag, `link para categoria que não existe: ${cat}`);
for (const [cat, n] of filtros) {
  const real = cat === 'todos' ? cards.length : cards.filter((c) => c.cat === cat).length;
  if (real !== n) erro('projects.html', `filtro "${cat}" mostra ${n}, mas há ${real}`);
}
for (const c of cards) if (!filtros.some(([f]) => f === c.cat)) erro('projects.html', `categoria sem filtro: ${c.cat} (${c.slug})`);

// "19 projetos", "19 módulos", "19 cases", "os 19", "Mostrando 19 de 19"
const contagem = /(\d+)(?=(?: |&nbsp;)(?:projetos|módulos|cases))|(?<=Ver todos os )(\d+)|(?<=Mostrando )(\d+)|<strong>(\d+)<\/strong><p>projetos/g;
for (const arq of ['index.html', 'projects.html', 'curriculo.html', 'scripts/gerar-og.ps1']) {
  const corpo = ler(arq), achados = todos(corpo, contagem).map((m) => [+(m[1] ?? m[2] ?? m[3] ?? m[4]), corpo.slice(0, m.index).split('\n').length]);
  if (!achados.length) erro(arq, 'nenhuma contagem de projetos encontrada (o texto mudou?)');
  for (const [n, linha] of achados) if (n !== total) erro(`${arq}:${linha}`, `texto fala em ${n} projetos, mas há ${total}`);
}

// desenho que depende do total: a última fileira da lista
const grandes = ler('assets/css/main.css').match(/\.project-card:nth-child\(n \+ (\d+) of \.project-card\) \{ grid-column: span 4; \}/)?.[1] - 1;
if (!(grandes > 0) || (total - grandes) % 3) erro('assets/css/main.css', `${grandes} cards grandes e ${total - grandes} em três por linha: a última fileira de projects.html fica com ${(total - grandes) % 3}`);
// os dois grupos: o primeiro cartão abre a lista e os outros vêm em pares, então o destaque é ímpar, e vem antes do resto
const destaque = cards.filter((c) => c.destaque).length;
if (cards.findIndex((c) => !c.destaque) !== destaque) erro('projects.html', 'os cards em destaque (project-card--destaque) precisam vir juntos, antes dos outros');
if (destaque % 2 === 0) erro('projects.html', `${destaque} cards em destaque: com número par, a última fileira do grupo fica com um buraco`);
const partes = lista.split(/<h2 class="projects-grid__grupo">[^<]+<\/h2>/).slice(1).map((p) => todos(p, /<article class="project-card/g).length);
if (partes.join() !== [destaque, total - destaque].join()) erro('projects.html', `os subtítulos separam ${partes.join(' e ')} cards, mas há ${destaque} em destaque e ${total - destaque} no resto`);

/* ------------------------------------------ cartões de compartilhamento --- */
// mesma conta de scripts/gerar-og.ps1: os textos, as imagens e o modelo
const modeloOg = ler('scripts/og.html').replaceAll('\r\n', '\n');
function conferirOg(nome, textos, ...fotos) {
  const og = `assets/img/og/${nome}.jpg`;
  if (![og, ...fotos].every((f) => existsSync(join(raiz, f)))) return erro(og, `falta o cartão (rode scripts/gerar-og.ps1 -Somente ${nome}) ou uma imagem de origem (${fotos.join(', ')})`);
  const hash = [`${textos.join('|')}|`, ...fotos.map((f) => readFileSync(join(raiz, f))), modeloOg].reduce((h, parte) => h.update(parte), createHash('sha256')).digest('hex');
  if (!readFileSync(join(raiz, og)).toString('latin1').endsWith(`%origem:${hash}`)) erro(og, `desatualizada (rode scripts/gerar-og.ps1 -Somente ${nome})`);
}
const cartoes = todos(ler('scripts/gerar-og.ps1'), /^Cartao '([\w-]+)' 'pessoa' '([^']*)' '([^']*)' '([^']*)'/gm);
if (cartoes.map((c) => c[1]).join() !== 'home,curriculo,projects') erro('gerar-og.ps1', 'cartões da home, do currículo e da lista não encontrados');
for (const [, nome, ...textos] of cartoes) conferirOg(nome, textos, 'assets/img/retrato/luz.webp', 'assets/cenas/parede.webp');

/* -------------------------------------------------------- cada case --- */
const SECOES = ['contexto', 'solucao', 'desafios', 'telas', 'resultados', 'tecnologias'];
// no celular, o cartão e o próximo projeto trocam a capa por um pedaço legível dela
const comCelular = (trecho, slug) => trecho.includes(`<source media="(max-width: 699px)" srcset="assets/capas/${slug}-celular.webp"`);
cards.forEach((c, i) => {
  const pag = `${c.slug}.html`;
  const html = paginas[pag];
  if (!html) return;
  if (c.img !== `assets/capas/${c.slug}.webp`) erro('projects.html', `card ${c.slug} deveria mostrar assets/capas/${c.slug}.webp`);
  if (!comCelular(c.corpo, c.slug)) erro('projects.html', `card ${c.slug} sem a capa do celular (assets/capas/${c.slug}-celular.webp)`);
  if (c.capa !== `capa-${c.slug}`) erro('projects.html', `card ${c.slug} deveria usar view-transition-name capa-${c.slug}`);
  if (!html.includes(`view-transition-name: capa-${c.slug}"`)) erro(pag, `capa sem view-transition-name capa-${c.slug}`);

  const h1 = html.match(/<h1>(.*?)<\/h1>/)?.[1];
  if (!h1) erro(pag, '<h1> precisa estar em uma linha só (gerar-og.ps1 depende disso)');
  else if (texto(h1) !== c.nome) erro(pag, `<h1> "${texto(h1)}" difere do card "${c.nome}"`);

  const [ant, prox] = [cards.at(i - 1), cards[(i + 1) % cards.length]];
  const pager = html.match(/<nav class="pager[^"]*"[\s\S]*?<\/nav>/)?.[0] ?? '';
  if (!pager.includes(`src="assets/capas/${prox.slug}.webp"`) || !comCelular(pager, prox.slug)) erro(pag, `pager deveria mostrar a capa de ${prox.slug}, com a versão do celular`);
  const links = todos(pager, /<a[^>]*href="([^"]+)\.html"[^>]*>[\s\S]*?<strong>(.*?)<\/strong>/g).map((m) => [m[1], texto(m[2])]);
  for (const [k, viz, rotulo] of [[0, ant, 'Anterior'], [1, prox, 'Próximo']]) {
    if (links[k]?.[0] !== viz.slug) erro(pag, `pager "${rotulo}" deveria apontar para ${viz.slug}`);
    else if (links[k][1] !== viz.nome) erro(pag, `pager "${rotulo}" mostra "${links[k][1]}", o case se chama "${viz.nome}"`);
  }

  if (texto(pager.match(/<p class="pager__frase">([\s\S]*?)<\/p>/)?.[1] ?? '') !== prox.frase) erro(pag, `pager deveria trazer a frase do card de ${prox.slug}: ${prox.frase}`);

  // "Mais em <tema>" leva ao filtro do card, com o nome que ele tem na lista
  const tema = texto(lista.match(new RegExp(`data-filter="${c.cat}"[^>]*>([^<]*)`))?.[1] ?? '');
  if (!pager.includes(`<a class="pager__tema" href="projects.html#cat=${c.cat}"><small>Mais em</small> <strong>${tema}</strong></a>`)) erro(pag, `pager deveria ter "Mais em ${tema}", com link para projects.html#cat=${c.cat}`);
  // quem recebeu o link de um case só fica sabendo aqui de quem é o trabalho
  const autoria = (p) => p?.match(/<p class="cta__lead">(.*)<\/p>/)?.[1];
  if (!autoria(html) || autoria(html) !== autoria(paginas[`${cards[0].slug}.html`])) erro(pag, 'a apresentação do autor (cta__lead) falta ou difere da dos outros cases');
  const rosto = (p) => p?.match(/<div class="cta__retrato">.*<\/div>/)?.[0];
  if (!rosto(html) || rosto(html) !== rosto(paginas['projects.html'])) erro(pag, 'o retrato do fim do case (cta__retrato) falta ou difere do que fecha a lista de projetos');
  if (!html.includes('<a href="projects.html">Projetos<span class="so-celular"> de um SaaS de RH</span></a>')) erro(pag, 'no celular, a trilha precisa dizer de que são os projetos: Projetos<span class="so-celular"> de um SaaS de RH</span>');
  // a luz dos títulos corre linha a linha porque pinta o <span>, e não o bloco
  for (const id of ['solucao', 'resultados']) if (!new RegExp(`id="${id}">\\s*<h2[^>]*>.*</h2>\\s*<p><span>.*</span></p>`).test(html)) erro(pag, `a primeira frase de #${id} precisa ser <p><span>…</span></p>, em uma linha`);
  // no celular a legenda é o começo da inteira; com uma versão para cada tela, elas diziam coisas diferentes
  if (/<figcaption>(?:(?!<\/figcaption>)[\s\S])*so-celular/.test(html)) erro(pag, 'legenda com versão só de celular (.so-celular): deixe a frase curta fora de qualquer classe e o que sobra em .so-largo');
  if (!/<h2 id="conversa"><span>.*<\/span><\/h2>/.test(html)) erro(pag, 'o título da chamada final precisa ser <h2 id="conversa"><span>…</span></h2>');

  // "telas" só existe quando há mais imagens além da capa; o sumário acompanha as seções
  for (const s of SECOES) {
    if (!ids[pag].includes(s) && s !== 'telas') erro(pag, `seção ausente: #${s}`);
  }
  const secoes = todos(html, /<section class="case-section(?: palco)?" id="([\w-]+)">/g).map((m) => m[1]);
  const escuras = todos(html, /<section class="case-section palco" id="([\w-]+)">/g).map((m) => m[1]).join();
  if (escuras !== (secoes.includes('telas') ? 'telas' : 'desafios')) erro(pag, `o palco do meio do case é a galeria ou, sem ela, os desafios; aqui está em: ${escuras || 'nenhuma'}`);
  const [galeria, telas] = html.match(/id="telas">[\s\S]*?<div class="(gallery[^"]*)"[^>]*>([\s\S]*?)<\/section>/)?.slice(1) ?? [];
  if (galeria && galeria.includes('gallery--pares') !== (todos(telas, /<figure/g).length >= 7)) erro(pag, 'a galeria leva gallery--pares quando tem sete telas ou mais, e só nesse caso');
  const sumario = todos(html.match(/<aside class="toc"[\s\S]*?<\/aside>/)?.[0] ?? '', /<a href="#([\w-]+)">/g).map((m) => m[1]);
  if (secoes.join() !== SECOES.filter((s) => secoes.includes(s)).join()) erro(pag, `seções fora da ordem (${SECOES.join(', ')})`);
  if (sumario.join() !== secoes.join()) erro(pag, 'sumário diferente das seções da página');
  // nos textos grandes, artigo e preposição não terminam linha: o espaço depois deles é &nbsp;
  for (const [, corpo] of todos(html, /(?:id="(?:solucao|resultados)">\s*<h2>[^<]*<\/h2>\s*<p>|<div class="result"><h3>[^<]*<\/h3><p>)([\s\S]*?)<\/p>/g)) {
    const certo = corpo.replace(CURTAS, '$1&nbsp;');
    if (certo !== corpo) erro(pag, `palavra curta pode terminar linha em texto grande; use: ${certo}`);
  }
  // onde os desafios abrem com algo para mexer ou ver, o atalho diz o que é
  const atalho = html.match(/<a class="case-hero__atalho" href="#desafios">([^<]+)<svg/)?.[1];
  if (!atalho) erro(pag, 'falta o atalho do topo para os desafios: <a class="case-hero__atalho" href="#desafios">');
  else if (/class="(?:simulacao|molde) palco"/.test(html) && atalho === 'Ir para os desafios técnicos') erro(pag, 'os desafios abrem com uma simulação: o atalho do topo precisa dizer o que há para ver');
  // o segundo atalho leva à galeria e tem o nome dela
  const nome = html.match(/id="telas">\s*<h2>([^<]+)</)?.[1];
  if (nome ? !html.includes(`<a class="case-hero__atalho" href="#telas">${nome}<svg`) : html.includes('href="#telas"')) erro(pag, `o topo leva a #telas quando há galeria: <a class="case-hero__atalho" href="#telas">${nome}<svg…>, ao lado do atalho dos desafios`);
  const og = `assets/img/og/${c.slug}.jpg`;
  if (!html.includes(og)) erro(pag, `og:image deveria ser ${og}`);
  const cat = html.match(/<span class="eyebrow">(.*?)<\/span>/)?.[1];
  if (!cat?.startsWith(`${tema} · `)) erro(pag, `a linha acima do título (eyebrow) diz "${cat}"; ela começa com o filtro do card: "${tema} · …"`);
  // quem recebe o link lê a frase do card; a description, mais completa, é a dos buscadores
  if (texto(html.match(/<meta property="og:description" content="([^"]*)"/)?.[1] ?? '') !== c.frase) erro(pag, `og:description deveria ser a frase do card: ${c.frase}`);
  if (!/<dt>Contexto<\/dt><dd>(?:(?!<\/dd>)[\s\S])*SaaS de RH/.test(html)) erro(pag, 'o campo Contexto não diz "SaaS de RH", que é o que a imagem de compartilhamento afirma');
  conferirOg(c.slug, [h1.replace(/&nbsp;/g, ' '), cat, 'Case de um SaaS de RH em produção'], `assets/capas/${c.slug}-celular.webp`);
  // a capa do topo e o recorte dos cards saem da mesma tela
  const [topo] = html.match(/case-hero__cover[\s\S]*?<img src="([^"]+)"/)?.slice(1) ?? [];
  if (topo !== `assets/projetos/${c.slug}/${recortes.capas[c.slug]?.[0]}.webp`) erro(pag, `capa do topo é ${topo ?? 'ausente'}, mas scripts/recortes.json usa a tela ${recortes.capas[c.slug]?.[0]}`);
});

// case novo nasce de outro duplicado: texto que é de um case só e aparece em dois é sobra do modelo
const PROPRIOS = { eyebrow: /<span class="eyebrow">(.*?)<\/span>/g, description: /<meta name="description" content="([^"]*)"/g, 'og:image:alt': /<meta property="og:image:alt" content="([^"]*)"/g, 'data-caption': /data-caption="([^"]*)"/g, lead: /<p class="case-hero__lead">([\s\S]*?)<\/p>/g, alt: /<img src="assets\/projetos\/[^>]*alt="([^"]+)"/g };
const donos = {};
for (const c of cards) for (const [campo, re] of Object.entries(PROPRIOS)) for (const [, t] of todos(paginas[`${c.slug}.html`] ?? '', re)) {
  const dono = (donos[`${campo}|${texto(t)}`] ??= c.slug);
  if (dono !== c.slug) erro(`${c.slug}.html`, `${campo} igual ao de ${dono} (sobra da página duplicada?): "${texto(t)}"`);
}

// sizes diz ao navegador que largura a captura inteira teria: a da moldura em cada faixa de tela, dividida
// pela parte que o recorte mostra (--W, --mw, --w). Menor que o certo, ele baixa a miniatura e a tela sai borrada
for (const c of cards) {
  let figuras = 0;
  for (const [figura, classe = ''] of todos(paginas[`${c.slug}.html`] ?? '', /<figure(?: class="([^"]*)")?[^>]*>[\s\S]*?<\/figure>/g)) {
    const capa = classe.includes('case-hero__cover'), primeira = !capa && !figuras++;
    const moldura = figura.match(/<div class="browser(?! browser--estreita)[^"]*"(?: style="([^"]*)")?>/), sizes = figura.match(/ sizes="([^"]*)"/)?.[1];
    if (!moldura || !sizes) continue;
    const parte = (v, sem = 1) => +(moldura[1]?.match(new RegExp(`--${v}: ([\\d.]+)`))?.[1] ?? sem);
    const [larga, tablet, celular] = capa ? [78, 100, 96] : [classe.includes('sangra') ? 98 : primeira || classe.includes('is-wide') ? 72 : 48, 94, 92];
    const certo = [larga / parte('W'), tablet / parte('mw', parte('W')), celular / parte('w')].map(Math.round), ha = todos(sizes, /([\d.]+)vw/g).map((m) => +m[1]);
    if (ha.length !== 3 || certo.some((v, i) => Math.abs(v - ha[i]) > Math.max(2, v * 0.02))) erro(`${c.slug}.html`, `sizes de ${figura.match(/ src="([^"]*)"/)?.[1]} não segue o recorte; o certo é sizes="(min-width: 1024px) ${certo[0]}vw, (min-width: 700px) ${certo[1]}vw, ${certo[2]}vw"`);
  }
}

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
const inicio = paginas['index.html'];
// a base da plataforma, escrita por extenso no começo da stack da home
const base = todos(inicio.match(/<p class="pilha__base">.*<\/p>/)?.[0] ?? '', /<a (?:class="inteiro" )?href="projects\.html#busca=([^"]+)">([^<]+)<\/a>/g);
for (const c of cards) {
  const html = paginas[`${c.slug}.html`] ?? '';
  // só vale o que está na ficha do case ou na seção Tecnologias; o Contexto diz em que a plataforma
  // roda, o que vale para todos e já está em data-base
  const texto = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const ficha = html.match(/<dl class="facts">[\s\S]*?<\/dl>/)?.[0] ?? '';
  const fonte = texto(`${ficha.replace(/<div><dt>Contexto<\/dt>.*<\/div>/, '')} ${html.match(/id="tecnologias">[\s\S]*?<\/section>/)?.[0] ?? ''}`);
  for (const nome of base.map((b) => b[2])) if (!texto(ficha).includes(nome)) erro(`${c.slug}.html`, `a ficha não diz "${nome}", e a home diz que a plataforma inteira roda nele: complete o campo Contexto`);
  for (const [nome, re] of Object.entries(CITA)) {
    if (base.some((b) => b[2] === nome)) { if (c.tec.includes(nome)) erro('projects.html', `data-tec de ${c.slug}: "${nome}" é da base (data-base), que já vale para todos os cards`); continue; }
    if (re.test(fonte) !== c.tec.includes(nome)) erro('projects.html', `data-tec de ${c.slug}: "${nome}" ${c.tec.includes(nome) ? 'não é citada no case' : 'está no case e falta no card'}`);
  }
}
// "SOAP" leva à busca, sem contagem; tecnologia de um case só leva direto a ele, com o nome do case
const chips = todos(inicio, /<a class="chip" href="([\w-]+)\.html(?:#busca=([^"]+))?">([^<]+?)(?: <small>em ([^<]+)<\/small>)?<\/a>/g);
// link escrito de outro jeito escaparia das contas abaixo
const naStack = todos(inicio.match(/id="stack"[\s\S]*?<\/section>/)?.[0] ?? '', /<a\b/g).length;
if (!base.length || chips.length + base.length !== naStack) erro('index.html', `stack: ${naStack} links, mas só ${chips.length + base.length} no formato esperado`);
for (const [, busca, rotulo] of base) if (decodeURIComponent(busca) !== rotulo) erro('index.html', `stack: o link de "${rotulo}", da base, busca outro termo`);
// a busca da lista acha a base em todos os cards, porque a plataforma inteira roda nela; lá, o PHP leva a versão
const naLista = lista.match(/data-projects data-base="([^"]+)"/)?.[1];
if (naLista?.replace(/ \d[\d.]*/g, '') !== base.map((b) => b[2]).join(', ')) erro('projects.html', `data-base é "${naLista}", e a stack da home diz que a plataforma roda em "${base.map((b) => b[2]).join(', ')}"`);
for (const [, pagina, busca, rotulo, nota] of chips) {
  const citam = cards.filter((c) => c.tec.includes(rotulo));
  const certo = citam.length === 1
    ? pagina === citam[0].slug && !busca && !!nota && citam[0].nome.startsWith(nota)
    : citam.length > 1 && pagina === 'projects' && decodeURIComponent(busca ?? '') === rotulo && !nota;
  if (!certo) erro('index.html', `stack: "${rotulo}${nota ? ` em ${nota}` : ''}" não confere; ${citam.length === 1 ? `só ${citam[0].slug} usa` : `são ${citam.length} cases`}`);
}

/* ---------------------------------------------------- cenas da home --- */
// em cima do título, a cena diz que problema é; o link embaixo dela diz o projeto, com o nome do card
const cenas = todos(inicio, /<article class="cena [\s\S]*?<\/article>/g).map((m) => m[0]);
if (!cenas.length) erro('index.html', 'nenhuma cena encontrada no percurso');
for (const cena of cenas) {
  const id = cena.match(/data-cena="([^"]+)"/)?.[1], [, slug, link = ''] = cena.match(/class="cena__mais"[\s\S]*?href="([\w-]+)\.html">([^<]*)</) ?? [];
  if (!texto(cena.match(/<span class="cena__tema">([\s\S]*?)<span class="visually-hidden">:<\/span><\/span>/)?.[1] ?? '')) erro('index.html', `cena ${id}: falta dizer, em .cena__tema, que problema ela mostra`);
  const nome = cards.find((c) => c.slug === slug)?.nome;
  if (!nome || !link.includes(nome)) erro('index.html', `cena ${id}: o link diz "${link}", e o card do case se chama "${nome}"`);
}

/* ------------------------------------------------ de quem é a home --- */
// a home apresenta o autor, e não o produto em que ele trabalha: o setor atual aparece no Sobre e na
// Trajetória, como contexto, e nunca no que se lê primeiro. A decisão está em docs/ARQUITETURA.md
const primeiro = [
  ['o <title>', inicio.match(/<title>([^<]*)/)?.[1]],
  ['a descrição', inicio.match(/<meta name="description" content="([^"]*)"/)?.[1]],
  ['og:description', inicio.match(/<meta property="og:description" content="([^"]*)"/)?.[1]],
  ['a abertura', inicio.match(/<section class="abertura[\s\S]*?<\/section>/)?.[0]],
  ...todos(inicio.match(/<main[\s\S]*<\/main>/)?.[0] ?? '', /<(h[1-3])\b[^>]*>([\s\S]*?)<\/\1>/g).map((m) => [`o título "${texto(m[2])}"`, m[2]]),
];
for (const [onde, html] of primeiro) {
  if (!html) erro('index.html', `${onde} não foi encontrado`);
  else if (/\bRH\b|recursos humanos/i.test(texto(html))) erro('index.html', `${onde} fala de RH: a home apresenta o autor, e o setor fica no Sobre e na Trajetória`);
}

/* ----------------------------------------------- currículo e seu PDF --- */
// mesma conta de scripts/gerar-pdf.ps1: a folha, o CSS que a imprime e a fonte
const trecho = paginas['curriculo.html'].match(/<!-- cv:inicio[\s\S]*?<!-- cv:fim -->/)?.[0] ?? '';
const cssFolha = todos(ler('assets/css/main.css'), /\/\* folha:inicio \*\/[\s\S]*?\/\* folha:fim \*\//g).map((m) => m[0]);
if (cssFolha.length !== 2) erro('main.css', 'marcadores folha:inicio / folha:fim ausentes (currículo e impressão)');
// o contato que só aparece no papel, escrito no CSS, é o mesmo do currículo
const noPapel = ler('assets/css/main.css').match(/\.cta__lead::after \{ content: "([^"]+)"/)?.[1] ?? '';
if (!noPapel) erro('main.css', 'os cases impressos ficaram sem o contato por extenso (.cta__lead::after)');
for (const parte of noPapel.split(' · ')) if (!texto(trecho).includes(parte)) erro('main.css', `contato impresso "${parte}" difere do currículo`);
const hashFolha = createHash('sha256').update(trecho + cssFolha.join('')).update(readFileSync(join(raiz, 'assets/fontes/special-gothic.woff2'))).digest('hex');
const pdf = join(raiz, 'assets/docs/curriculumDaniel.pdf');
const origem = existsSync(pdf) && readFileSync(pdf, 'latin1').slice(-120).match(/%origem:([0-9a-f]{64})/)?.[1];
if (!existsSync(pdf)) erro('curriculumDaniel.pdf', 'não existe (rode scripts/gerar-pdf.ps1)');
else if (origem !== hashFolha) erro('curriculumDaniel.pdf', 'desatualizado em relação a curriculo.html ou ao CSS da folha (rode scripts/gerar-pdf.ps1)');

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
const paginasJuntas = nomes.map(ler).join('');
for (const arq of listar('assets/projetos')) {
  if (!statSync(join(raiz, arq)).isFile()) continue;
  if (arq.endsWith('.png')) {
    const tela = arq.slice('assets/projetos/'.length, -4);
    if (!ficticias[tela]) erro(arq, 'só WebP tarjado entra em assets/projetos (captura crua não pode ir para o repositório); PNG, só o das telas com dados inventados, em scripts/telas-ficticias.json');
    else if (createHash('sha256').update(readFileSync(join(raiz, arq))).digest('hex') !== ficticias[tela]) erro(arq, 'mudou depois de registrado em scripts/telas-ficticias.json: confira se os dados são inventados e atualize o hash');
    else if (!paginasJuntas.includes(arq)) erro(arq, 'nenhuma página amplia esta tela, mas ela fica pública: apague ou ponha na galeria');
  } else if (!arq.endsWith('.webp')) erro(arq, 'só WebP tarjado entra em assets/projetos (captura crua não pode ir para o repositório)');
  else if (!arq.endsWith('-960.webp') && !existsSync(join(raiz, arq.replace('.webp', '-960.webp')))) erro(arq, 'falta a versão -960');
  else if (!paginasJuntas.includes(arq)) erro(arq, 'nenhuma página usa esta tela, mas ela fica pública: apague ou ponha na galeria');
}
for (const tela of Object.keys(ficticias)) if (!existsSync(join(raiz, `assets/projetos/${tela}.png`))) erro('scripts/telas-ficticias.json', `sem o PNG de ${tela}`);

// capas, cenas e parede saem de telas tarjadas: tela com tarja nova pede recorte novo
const feitos = JSON.parse(ler('scripts/recortes.lock.json'));
const plano = planejar();
for (const { saida, hash } of plano) {
  if (!existsSync(join(raiz, saida))) erro(saida, 'não existe (rode node scripts/gerar-recortes.mjs)');
  else if (feitos[saida] !== hash) erro(saida, 'desatualizada em relação à tela de origem (rode node scripts/gerar-recortes.mjs)');
}
for (const arq of [...listar('assets/capas'), ...listar('assets/cenas')]) if (!plano.some((p) => p.saida === arq)) erro(arq, 'não está em scripts/recortes.json');
// tarja acesa cai sempre sobre um retângulo de tarjas.json: o trecho é gerado, nunca escrito à mão
if (inicio.match(/<!-- parede:inicio -->([\s\S]*?)<!-- parede:fim -->/)?.[1] !== htmlDaParede()) erro('index.html', 'tarjas da parede diferentes de scripts/tarjas.json (rode node scripts/gerar-recortes.mjs)');

// as texturas do retrato têm o mesmo enquadramento das fotos: a troca não pode dar salto
const proporcao = ([l, a]) => l / a;
const fotos = ['escuro', 'luz', 'cor'].flatMap((n) => [`${n}.webp`, `${n}-640.webp`]).map((n) => `assets/img/retrato/${n}`);
for (const f of fotos) if (!existsSync(join(raiz, f))) erro(f, 'não existe');
if (!/var VERT = [^]+var FRAG = [^]+\/\* === o desenho/.test(ler('assets/js/retrato.js'))) erro('retrato.js', 'scripts/gerar-retrato.mjs lê VERT e FRAG daqui, até o comentário "/* === o desenho"');
const mapas = todos(ler('assets/js/retrato-mapas.js'), /^\s+(cor|mapas): 'data:image\/webp;base64,([\w+/=]+)'/gm);
if (mapas.length !== 2) erro('retrato-mapas.js', 'deveria trazer as texturas cor e mapas em data:');
for (const [, nome, corpo] of mapas) {
  const medida = dimensoesWebp(Buffer.from(corpo, 'base64'));
  if (!medida || Math.abs(proporcao(medida) - proporcao(dimensoesWebp(fotos[0]))) > 0.005) erro('retrato-mapas.js', `textura "${nome}" com proporção diferente das fotos de assets/img/retrato`);
}

/* ------------------------------------------------- tokens de cor e CSS --- */
const css = ler('assets/css/main.css');
const bloco = (sel) => css.match(new RegExp(`(?:^|[,\\n])\\s*${sel.replace(/[[\]]/g, '\\$&')}\\s*(?:,[^{}]*)?\\{([\\s\\S]*?)\\n  \\}`))?.[1] ?? '';
const tokens = (b) => new Set(todos(b, /(--[\w-]+):/g).map((m) => m[1]));
const [escuro, claro, palco] = ['[data-theme="dark"]', '[data-theme="light"]', '.palco'].map((s) => tokens(bloco(s)));
if (!escuro.size || !claro.size || !palco.size) erro('main.css', 'blocos de tema não encontrados');
for (const t of escuro) if (!claro.has(t)) erro('main.css', `${t} sem valor no tema claro`);
for (const t of claro) if (!escuro.has(t)) erro('main.css', `${t} sem valor no tema escuro`);
// o palco é escuro nos dois temas; só as cores do papel vêm de fora
for (const t of claro) if (!palco.has(t) && !t.startsWith('--papel')) erro('main.css', `${t} sem valor no palco`);
const corDoPalco = bloco('.palco').match(/--bg:\s*(#\w+)/)?.[1];
for (const arq of ['partials/head.html', '404.html']) if (!ler(arq).includes(`<meta name="theme-color" content="${corDoPalco}">`)) erro(arq, `theme-color deveria ser o fundo do palco (${corDoPalco})`);

const folhas = listar('assets/css').filter((f) => f.endsWith('.css')), roteiros = listar('assets/js').filter((f) => f.endsWith('.js'));
const citados = new Set();
for (const f of folhas) {
  for (const m of todos(ler(f), /url\("?((?!data:|%23)[^")]+)"?\)/g)) {
    const alvo = posix.join('assets/css', m[1]);
    citados.add(alvo);
    if (!existsSync(join(raiz, alvo))) erro(f, `arquivo inexistente: ${m[1]}`);
  }
}
// o Safari até o 26.1 descarta text-decoration com cor, espessura ou traço no mesmo valor, e o sublinhado some
for (const f of [...folhas, ...nomes])
  for (const [, valor] of todos(ler(f), /text-decoration:\s*([^;}]+)/g)) if (/\s/.test(valor.trim())) erro(f, `"text-decoration: ${valor.trim()}" some no Safari: deixe só "underline" e ponha cor, espessura e traço em text-decoration-color, -thickness e -style`);
// "ch" é o zero da fonte que está na tela: com a reserva a coluna encolhe, e a página pula quando a fonte chega
for (const f of folhas)
  for (const [medida] of todos(ler(f).replace(/\/\*[\s\S]*?\*\//g, ''), /\b[\d.]+ch\b/g)) erro(f, `${medida}: use em, que não muda com a fonte`);
// toda fonte é usada e leva a licença ao lado
const licencas = listar('assets/fontes').filter((f) => /LICENCA-.+\.txt$/.test(f)).map((f) => f.match(/LICENCA-(.+)\.txt$/)[1]);
const fontes = listar('assets/fontes').filter((f) => f.endsWith('.woff2'));
for (const f of fontes) {
  if (!citados.has(f)) erro(f, 'fonte sem uso no CSS');
  if (!licencas.some((l) => posix.basename(f).startsWith(l))) erro(f, 'falta LICENCA-<fonte>.txt');
}
for (const l of licencas) if (!fontes.some((f) => posix.basename(f).startsWith(l))) erro(`LICENCA-${l}.txt`, 'licença de fonte que não está mais no site');

const pesoJs = roteiros.filter((f) => !f.endsWith('retrato-mapas.js')).reduce((n, f) => n + statSync(join(raiz, f)).size, 0);
if (pesoJs > 60 * 1024) erro('assets/js', `${Math.round(pesoJs / 1024)} KB de JavaScript, fora as texturas; o limite é 60`);

/* ----------------------------------------------------------- codificação --- */
const temBom = (rel) => ler(rel).charCodeAt(0) === 0xfeff;
for (const rel of [...nomes, ...listar('partials'), ...folhas, ...roteiros, ...listar('scripts').filter((f) => /\.(mjs|json|html)$/.test(f))]) if (temBom(rel)) erro(rel, 'tem BOM (use UTF-8 sem BOM)');
for (const rel of listar('scripts').filter((f) => f.endsWith('.ps1'))) if (!temBom(rel)) erro(rel, 'sem BOM (o PowerShell 5.1 precisa dele para ler acentos)');

/* ----------------------------------------------------------- resultado --- */
if (erros.length) {
  console.error(`${erros.length} problema(s):\n` + erros.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}
console.log(`Tudo certo: ${nomes.length} páginas, ${total} cases.`);
