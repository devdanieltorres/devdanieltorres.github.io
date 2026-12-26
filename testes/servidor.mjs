/* Servidor estático mínimo para prévia e testes: node testes/servidor.mjs [porta] */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const porta = Number(process.argv[2] ?? 4173);
const tipos = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.vcf': 'text/vcard; charset=utf-8',
};

createServer((req, res) => {
  let caminho = req.url; // o que não se decodifica, como /%, fica assim e dá em 404
  try { caminho = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch {}
  const arquivo = join(raiz, caminho.endsWith('/') ? caminho + 'index.html' : caminho);
  const ok = arquivo.startsWith(raiz + sep) && existsSync(arquivo) && statSync(arquivo).isFile();
  // como no GitHub Pages, endereço inexistente devolve a 404.html
  res.writeHead(ok ? 200 : 404, { 'content-type': ok ? tipos[extname(arquivo)] ?? 'application/octet-stream' : tipos['.html'] });
  res.end(readFileSync(ok ? arquivo : join(raiz, '404.html')));
}).listen(porta, '127.0.0.1', () => console.log(`http://127.0.0.1:${porta}/`));
