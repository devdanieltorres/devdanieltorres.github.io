---
name: conferir-site
description: Verifica o portfólio depois de uma mudança, com verificador estático, testes de navegador, revisão visual e medição de desempenho. Use antes de dizer que uma alteração em HTML, CSS, JS, imagens ou scripts está pronta, e quando pedirem para testar ou revisar o site.
argument-hint: "[páginas alteradas]"
---

# Conferir o site

Do mais barato ao mais caro. Pare e corrija no primeiro que falhar.

1. **Verificador estático** (menos de 1 s, sem instalar nada):
   ```
   node testes/verificar.mjs
   ```
2. **Testes de navegador** (cerca de 1 min; `npm ci` na primeira vez). Deixe `node testes/servidor.mjs 4174` rodando e rode as partes ao mesmo tempo:
   ```
   npx playwright test paginas --shard=1/2 --workers=3 --output test-results/a
   npx playwright test paginas --shard=2/2 --workers=3 --output test-results/b
   npx playwright test ficha --workers=3 --output test-results/c
   npx playwright test comportamento --workers=2 --output test-results/d
   ```
   Porta ocupada por outra cópia do site? Suba o servidor em outra e defina `PORTA` (no PowerShell, `$env:PORTA = 4180`).
   - `paginas`: toda página nos dois temas (axe, console, rede externa) e em cinco larguras;
   - `ficha`: a home. A primeira tela nas alturas reais de celular (o Safari do iPhone mostra cerca de 664 px, não 844), a ordem das seções, o nome nas simulações, o percurso, os controles das três cenas (com ponteiro, toque e teclado, e sem encostar no texto em 20 janelas), as simulações dos cases, a assinatura com ponteiro e com toque, a virada em vários formatos, o retrato em WebGL e o contraste do texto sobre a foto;
   - `comportamento`: menu, filtros, busca, lightbox, falha do JavaScript, `file://` e movimento reduzido.
3. **Revisão visual.** Teste verde não vê texto cortado, sobreposição nem desalinhamento.
   ```
   node testes/capturas.mjs <páginas alteradas>
   node testes/capturas.mjs --movimento=16 --porta=4176 index.html
   ```
   A primeira forma desliga as animações e fotografa a página inteira. A segunda para em 16 pontos da rolagem com as animações ligadas: é a que mostra as cenas da home. Muitas páginas: divida em partes simultâneas, cada uma com a sua porta.
   Abra as imagens de `previas/`, ou passe os caminhos ao agente `revisor-visual` quando forem muitas.
4. **Desempenho**, só quando mudar `<head>`, fontes, imagens da primeira tela ou JavaScript. Meça com o Lighthouse do navegador (modo anônimo, celular), sem outros testes rodando junto, e compare com a tabela de `docs/PROGRESSO.md`. O GitHub Pages comprime HTML, CSS e JS, e `testes/servidor.mjs` não: medido nele, o tempo sai maior que o real.

Funcionalidade nova pede teste novo: da home, em `testes/ficha.spec.mjs`; do resto, em `testes/comportamento.spec.mjs`. Regra de consistência entre arquivos vai em `testes/verificar.mjs`. Antes de confiar em um teste novo, quebre de propósito o que ele protege e veja se ele acusa.

Relate o que rodou, o resultado e o que não foi verificado.
