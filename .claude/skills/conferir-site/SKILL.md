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
2. **Testes de navegador** (cerca de 40 s; `npm ci` na primeira vez). Rode as duas partes ao mesmo tempo:
   ```
   npx playwright test paginas --workers=5 --output test-results/a
   npx playwright test comportamento --workers=3 --output test-results/b
   ```
   `paginas` cobre toda página nos dois temas (axe, console, rede externa) e em cinco larguras. `comportamento` cobre interações, falha do JavaScript, `file://` e movimento reduzido. Deixe `node testes/servidor.mjs 4174` rodando para as duas partes dividirem o servidor.
3. **Revisão visual.** Teste verde não vê texto cortado, sobreposição nem desalinhamento.
   ```
   node testes/capturas.mjs <páginas alteradas>
   ```
   Muitas páginas: divida em partes simultâneas, cada uma com a sua porta (`--porta=4176`, `--porta=4177`).
   Abra as imagens de `previas/`, ou passe os caminhos ao agente `revisor-visual` quando forem muitas. Mudou animação? As capturas são feitas com movimento reduzido: confira também no navegador.
4. **Desempenho**, só quando mudar `<head>`, fontes, imagens da primeira tela ou `main.js`. Meça com o Lighthouse do navegador (modo anônimo, celular) na página servida, sem outros testes rodando junto, e compare com a tabela de `docs/PROGRESSO.md`.

Funcionalidade nova pede teste novo em `testes/comportamento.spec.mjs`. Regra de consistência entre arquivos vai em `testes/verificar.mjs`. Antes de confiar em um teste novo, quebre de propósito o que ele protege e veja se ele acusa.

Relate o que rodou, o resultado e o que não foi verificado.
