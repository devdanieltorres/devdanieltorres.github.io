/* Hook Stop: roda o verificador estático (menos de 1 s) quando o Claude termina.
   Saída 2 devolve os problemas ao Claude, que continua e corrige.
   Roda no fim do turno, e não a cada edição, porque mudanças em vários arquivos
   (partials e depois sync, por exemplo) ficam inconsistentes no meio do caminho. */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

let entrada = {};
try { entrada = JSON.parse(readFileSync(0, 'utf8')); } catch { /* sem JSON na entrada: segue */ }
// já está continuando por causa deste hook: não insiste, para não entrar em laço
if (entrada.stop_hook_active) process.exit(0);

const { status, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL('../../testes/verificar.mjs', import.meta.url))], { encoding: 'utf8' });
if (status) {
  console.error(`testes/verificar.mjs falhou. Corrija antes de encerrar, ou explique ao usuário por que fica pendente.\n${stderr}`);
  process.exit(2);
}
