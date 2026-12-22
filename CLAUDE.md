# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Daniel Torres's portfolio and résumé, published by GitHub Pages as the user site `devdanieltorres.github.io`. Hand-written static HTML, CSS and JS: the site has no build step and no runtime dependencies. `package.json` only installs test tools.

- **Deploy** is a push to `main`. Pages serves the repo root as-is (`.nojekyll`), so every tracked file is public, including `docs/`, `scripts/` and `.claude/`.
- **Preview** by opening the `.html` files straight from disk, or `node testes/servidor.mjs`. Pages use relative URLs and `main.js` avoids modules and `fetch` specifically so `file://` works; keep it that way.
- Site copy, code comments, docs and commit messages are in Brazilian Portuguese. Commits are short, lowercase, no prefix (e.g. `remove a prancha svg do hero`).
- **Never invent professional facts.** Every technology, date, role and result must come from the author. Ask when something is missing.

## Commands

Run from the repo root. PowerShell scripts target Windows PowerShell 5.1 and use the installed Microsoft Edge headless; none needs network access.

```powershell
node testes/verificar.mjs            # static checks, under 1 s, no install. Run after any edit
npx playwright test                  # browser tests (npm ci first); conferir-site shows how to split them
npx playwright test -g "menu"        # a single test, by name
node testes/capturas.mjs index.html  # screenshots for visual review, saved to previas/

powershell -ExecutionPolicy Bypass -File scripts\sync-layout.ps1     # after editing partials/
powershell -ExecutionPolicy Bypass -File scripts\gerar-pdf.ps1       # after editing curriculo.html
powershell -ExecutionPolicy Bypass -File scripts\gerar-og.ps1 -Somente <slug>,home   # share images
powershell -ExecutionPolicy Bypass -File scripts\tarjar-imagens.ps1  # redact raw captures
powershell -ExecutionPolicy Bypass -File scripts\otimizar-imagens.ps1 -Pasta <dir> -Slug <slug>
```

`testes/verificar.mjs` is the source of truth for cross-file consistency (counts, pager ring, slugs, metadata, JSON-LD, share images, PDF, sitemap, CSP hash, encoding). It names the file and the reason; fix the cause rather than loosening the rule. A `Stop` hook in `.claude/settings.json` runs it when a turn ends. CI runs it and the browser tests on every push.

## Skills and reviewers

- Skills: `novo-case` (add, rename or remove a project), `tarjar-capturas` (redact and convert images), `atualizar-curriculo` (résumé facts and PDF), `conferir-site` (full check before calling something done).
- Read-only agents: `revisor-privacidade`, `revisor-visual`, `revisor-conteudo`.

## Architecture

Decisions and their reasons are in `docs/ARQUITETURA.md`; roadmap and history in `docs/EVOLUCAO.md` and `docs/PROGRESSO.md`.

### Layout partials

`sync-layout.ps1` copies `partials/{head,header,footer}.html` between the `<!-- layout:x -->` markers of every page.

- Never edit between the markers in a page: the next sync silently discards it.
- Page-specific head tags live above `<!-- layout:head -->`; JSON-LD lives below the closing marker.
- For `index.html` the script rewrites `href="index.html#secao"` to `href="#secao"`.
- `404.html` is skipped by the sync. It uses absolute URLs and has its own copy of the head: repeat font, CSP and inline-script changes there by hand.
- Icons are an inline SVG sprite (`<symbol id="i-*">`) at the top of `partials/header.html`.
- The CSP `<meta>` allows only same-origin resources plus the sha256 of the inline script. Editing that script means updating the hash in `partials/head.html` and `404.html`; the verifier prints the right one.

### Pages

`index.html` (home), `projects.html` (filterable list), `curriculo.html` (résumé, source of the PDF) and one case per project, `<slug>.html`. `data-page` on `<html>` matches `data-nav` to mark the active menu item.

- The slug ties together the page, `assets/projetos/<slug>/`, `assets/img/og/<slug>.jpg`, the card, `view-transition-name: capa-<slug>` and the sitemap entry.
- Card order in `projects.html` is the reference for the pager ring and for the home's "Uma plataforma" index.
- `data-tec` on a card lists what the case cites in its facts box or `#tecnologias`. Stack chips on the home count and link to it through `projects.html#busca=<termo>`. The active filter is `#cat=<categoria>`.
- `gerar-og.ps1` reads `class="case-hero__cover"`, the first one-line `<h1>`, the first `<span class="eyebrow">` and the first `<img src>` in the cover. Changing that markup breaks the share images.
- The PDF and the case share images end with `%origem:<sha256>` of what they were made from, so the verifier can tell when they are stale.
- `assets/docs/curriculumDaniel.pdf` keeps its name because the link circulates.

### CSS (`assets/css/main.css`)

One file in cascade layers: `@layer reset, tokens, base, layout, components, utilities`, with page-transition, reduced-motion and print rules unlayered at the end. Put new rules in the right layer.

- Dark is the default theme. Any new colour token needs a value in both theme blocks. Use tokens, not literal colours.
- Case screenshots sit in `.browser` (cropped to 1900×908), `.browser--inteira` (whole image) `.browser--celular` (phone) or `.browser--estreita` (small dialog, not stretched). `.fluxo` is an ordered list drawn as a process diagram.
- Scroll-driven animation goes inside `@supports` and `prefers-reduced-motion: no-preference`; the page must be complete without it.
- Fonts are local, in `assets/fontes/`.

### JS (`assets/js/main.js`)

A single classic `defer` script: one IIFE, ES5 style, no dependencies. Every feature attaches through data attributes and does nothing when they are absent. Its last line sets `data-pronto` on `<html>`; if that never happens, the inline script removes the `js` class so `.reveal` content stays visible. Text in `data-years-since`, `data-duration-*` and `data-year` elements is only the no-JS fallback.

### Images and privacy

The screenshots come from a production HR system and the repo is public. Names, IDs, CPF, phone numbers, signatures, amounts, health data and company names must be redacted **before** an image enters the repo; follow `tarjar-capturas`. Never commit raw captures (PNG), the `doc.txt` drafts or anything from `documentos/` (the author's raw material, gitignored), and never write in docs or commits which data was exposed or where.

- `NN.webp` is full size (1900 px wide), `NN-960.webp` the thumbnail. Keep `width`/`height` in the HTML matching the file's ratio. Alt text of a redacted image ends with "(dados ocultados)".
- Older unredacted captures are still in the public git history. `README.md` documents the purge; it is irreversible and rewrites every commit, so only run it when explicitly asked.

### Encoding

- HTML, CSS, JS and Markdown are UTF-8 without BOM, LF. From PowerShell 5.1 write them with `[IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($false)))`; `Set-Content` and `Out-File` corrupt accents or add a BOM.
- `scripts/*.ps1` are UTF-8 **with** BOM, which PowerShell 5.1 needs to read accented literals.
