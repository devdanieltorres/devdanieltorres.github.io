# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Daniel Torres's portfolio and résumé, published by GitHub Pages as the user site `devdanieltorres.github.io`. Hand-written static HTML, CSS and JS: the site has no build step and no runtime dependencies. `package.json` only installs test tools.

- **Deploy** is a push to `main`. Pages serves the repo root as-is (`.nojekyll`), so every tracked file is public, including `docs/`, `scripts/` and `.claude/`.
- **Preview** by opening the `.html` files straight from disk, or `node testes/servidor.mjs`. Pages use relative URLs and the scripts avoid modules and `fetch` specifically so `file://` works; keep it that way.
- Site copy, code comments, docs and commit messages are in Brazilian Portuguese. Commits are short, lowercase, no prefix (e.g. `remove a prancha svg do hero`).
- **Never invent professional facts.** Every technology, date, role and result must come from the author. Ask when something is missing.

## Commands

Run from the repo root. PowerShell scripts target Windows PowerShell 5.1 and use the installed Microsoft Edge headless; none needs network access.

```powershell
node testes/verificar.mjs            # static checks, under 1 s, no install. Run after any edit
npx playwright test                  # browser tests (npm ci first); conferir-site shows how to split them
npx playwright test -g "menu"        # a single test, by name
node testes/capturas.mjs index.html  # screenshots for visual review, saved to previas/
node testes/capturas.mjs --movimento=16 index.html   # 16 scroll stops with animations on
node scripts/gerar-recortes.mjs      # after changing a screenshot, tarjas.json or recortes.json
node scripts/gerar-retrato.mjs       # after changing the light in retrato.js or the exposure of the last photo; its header covers a new photo

powershell -ExecutionPolicy Bypass -File scripts\sync-layout.ps1     # after editing partials/
powershell -ExecutionPolicy Bypass -File scripts\gerar-pdf.ps1       # after editing curriculo.html, its CSS or the font
powershell -ExecutionPolicy Bypass -File scripts\gerar-og.ps1 -Somente <slug>,home   # share images
powershell -ExecutionPolicy Bypass -File scripts\tarjar-imagens.ps1  # redact raw captures
powershell -ExecutionPolicy Bypass -File scripts\otimizar-imagens.ps1 -Pasta <dir> -Slug <slug>
```

`testes/verificar.mjs` is the source of truth for cross-file consistency (counts, pager ring, slugs, metadata, JSON-LD, crops, share images, PDF, sitemap, CSP hash, fonts, JS weight, encoding). It names the file and the reason; fix the cause rather than loosening the rule. A `Stop` hook in `.claude/settings.json` runs it when a turn ends. CI runs it and the browser tests on every push.

## Skills and reviewers

- Skills: `novo-case` (add, rename or remove a project), `tarjar-capturas` (redact and convert images), `atualizar-curriculo` (résumé facts and PDF), `conferir-site` (full check before calling something done).
- Read-only agents: `revisor-privacidade`, `revisor-visual`, `revisor-conteudo`.

## Architecture

The visual concept, "Ficha", and the reasons behind each decision are in `docs/ARQUITETURA.md`; roadmap and history in `docs/EVOLUCAO.md` and `docs/PROGRESSO.md`. In one line: the rounded redaction box (`.tarja`) of the real screenshots is the only graphic element, and lit yellow it becomes button, highlight and the mark of the current item. On the home the visitor's name travels through those boxes.

### Layout partials

`sync-layout.ps1` copies `partials/{head,header,footer}.html` between the `<!-- layout:x -->` markers of every page.

- Never edit between the markers in a page: the next sync silently discards it.
- Page-specific head tags live above `<!-- layout:head -->`; JSON-LD and the `ficha.js` tag live below the closing marker, because `ficha.js` must run after `main.js`.
- For `index.html` the script rewrites `href="index.html#secao"` to `href="#secao"`.
- `404.html` is skipped by the sync. It uses absolute URLs and has its own copy of the head: repeat font, CSP and inline-script changes there by hand.
- Icons are an inline SVG sprite (`<symbol id="i-*">`) at the top of `partials/header.html`. The font has no arrows: use the sprite.
- The CSP `<meta>` allows only same-origin resources plus the sha256 of the inline script. Editing that script means updating the hash in `partials/head.html` and `404.html`; the verifier prints the right one.

### Pages

`index.html` (home), `projects.html` (filterable list), `curriculo.html` (résumé, source of the PDF) and one case per project, `<slug>.html`. Case sections come in a fixed order: `contexto`, `solucao`, `desafios`, `telas`, `resultados`, `tecnologias`. `data-page` on `<html>` matches `data-nav` to mark the active menu item.

- The slug ties together the page, `assets/projetos/<slug>/`, `assets/capas/<slug>.webp` and `<slug>-celular.webp`, `assets/img/og/<slug>.jpg`, the card, `view-transition-name: capa-<slug>` and the sitemap entry.
- Card order in `projects.html` is the reference for the pager ring, the module table and the façade of windows on the home. In that table the link of each row covers the whole row (`a::after`, as wide as `--tabela`), so middle click and Ctrl work anywhere on it, with no script.
- `data-tec` on a card lists what the case cites in its facts box or `#tecnologias`, except PHP, CodeIgniter and SQL Server: the whole platform runs on them, so `data-base` on the grid names the three, with the PHP version, for every card (a case that cites SQL Server still lists `SQL`). `data-tags` holds the words people search for and the site does not use, such as "ouvidoria" or "helpdesk". Stack links on the home count and link to it through `projects.html#busca=<termo>`; a technology cited by a single case links straight to that case. The section goes from the platform base to back-end, integrations and, last, front-end, all with the same kind of row. The "Contexto" field of every case says what the platform runs on, unless its stack already does; it does not count for `data-tec`. The active filter is `#cat=<categoria>`. In the search, every typed word must start a word of the card; cards whose title matches come first, and clearing it restores the order. In cards and facts boxes the `span.chip` are separated by a comma in the HTML, so copied text does not run together. For the same reason, two inline elements side by side in `<main>` always have a space between the tags, even where the CSS sets them apart. The verifier checks both.
- The phrase of a card in `projects.html` is written again in the case's `og:description`, in its row of the module table and in `p.pager__frase` of the previous case; the meta `description` is a different text, for search engines. The verifier compares them.
- `gerar-og.ps1` fills `scripts/og.html` with the first one-line `<h1>` (`&nbsp;` allowed), the first `<span class="eyebrow">` and `assets/capas/<slug>-celular.webp`, for every page containing `class="case-hero__cover"`. Changing that markup breaks the share images. The home, the list and the résumé have their own cards (`home`, `projects`, `curriculo`), and `icone` makes `apple-touch-icon.png` and `favicon.ico`, which Safari before 26 needs because it does not read the SVG.
- The PDF and the share images end with `%origem:<sha256>` of what they were made from; crops are hashed in `scripts/recortes.lock.json`. That is how the verifier can tell when they are stale.
- `assets/docs/curriculumDaniel.pdf` keeps its name because the link circulates.

### CSS

`assets/css/main.css` serves every page; `home.css` only the home; `simulacoes.css` the home and the six cases that use the visitor's name (`cadastro-assinatura`, `canal-denuncias`, `estoque-epi`, `integracao-erp`, `modelos-documentos`, `recrutamento-selecao`). Cascade layers: `@layer reset, tokens, base, layout, components, utilities`, with page-transition, reduced-motion and print rules unlayered at the end. Put new rules in the right layer.

- Order in the page is `simulacoes.css`, `home.css`, `main.css`: on equal specificity in the same layer the last one wins.
- `@media` widths and heights are in `em` (px / 16), so a larger browser font gets the narrower layout sooner; `sizes` and `<source media>` stay in px. The wide layouts of the home scenes are `screen` only: paper gets the stacked, finished version. The scenes are pinned from 1024 × 600 px up and, for notebooks, from 1200 to 1536 px wide with at least 544 px of height; in windows narrower than two thirds of their height (portrait monitors) they are stacked, as on tablets, so every wide condition of the scenes carries `(min-aspect-ratio: 2/3)`. `home.css` alone decides: `ficha.js` only asks whether `.cena__quadro` is `sticky` (`presas()`).
- Light is the default theme and only affects "papel" areas. `.palco`, `.case-hero`, header, footer, mobile menu and lightbox are dark in both. A new colour token needs a value in the light, dark and palco blocks. Use tokens, not literal colours. `color-scheme` is written with `only`: the automatic darkening of some browsers erased the titles, whose letters are a gradient.
- `--luz` is the only accent. Text on it is always `--tinta`; never use it as text colour on paper.
- Safari up to 26.1 drops the whole `text-decoration` when the shorthand carries a colour, thickness or style, and the underline is gone: write `text-decoration: underline` and put the rest in `text-decoration-color`, `-thickness` and `-style`. The verifier refuses the short form.
- Text widths are in `em`, never `ch`: 1ch is the zero of the font on screen, so with the fallback the columns were 22% narrower and the page jumped when Special Gothic arrived. The verifier refuses `ch`. The fallback (`"Reserva"`) has one `@font-face` per weight, each with its own metrics; a new font or weight needs them measured again.
- `.browser` holds a case screenshot; `--x --y --w --r` (fractions of the image and frame ratio) choose the piece shown on phones, `--X --Y --W --R` the piece shown from 700 px up in the smaller gallery figures. `.browser--celular` is for phone captures (on screen it is drawn as a phone rising from the bottom of the frame; `--topo` adds white above a page whose bar would touch the curve), `.browser--estreita` for small dialogs. `sizes` follows the crop: frame width divided by the fraction shown; the verifier prints the right one. In the project list the small cards are about 400 px wide, so their covers are tight crops, 700 to 950 px of the capture. `.fluxo` is an ordered list drawn as a process diagram; the light passes through the steps and stays on the last one only.
- Every case has one dark section below the header: `class="case-section palco"` on `#telas`, or on `#desafios` when the case has no gallery. A single `border-image` paints it from edge to edge (background plus shadow left a hairline on fractional pixels); the background stays under it, clipped to the content box, because contrast checkers such as axe do not see a `border-image`. `figure.sangra` lets the first capture bleed to the right edge; use it only when `--W` is 0.73 or more, otherwise the image is upscaled. Open the gallery with the screen that carries the case; the app's start page, the same in every module, goes last, cropped to its shortcut. A gallery of seven or more figures takes `gallery--pares` (two per row from 1024 px up).
- Controls that stay on screen after a tap (`.btn`, `.icon-button`, `.filter`) take their `:hover` fill inside `@media (hover: hover)`, and `:active` gives touch the same fill. Links keep plain `:hover`.
- `.so-largo` hides text below 700 px and `.so-celular` from there up. Captions use only the first, for what is added at the end: phones read the beginning of the same sentence, never another one. `data-caption` keeps the full text for the lightbox. `.inteiro` keeps a term on one line.
- In `#solucao` and `#resultados` the first paragraph (`<p><span>…</span></p>`) is styled as the heading and the `<h2>` as a small label: keep it to one short sentence. Every case has `<a class="case-hero__atalho" href="#desafios">` after the lead; below 1024 px the lead and this link come before the cover. When `#desafios` has a simulation, the link says what there is to see or try, and on phones it lands on the simulation, with its button above the fixed bar. `#resultados` says only what the page has not said yet: often one sentence, without `.results` blocks. The `.highlights` strip under the cover belongs to the five cases of the home journey; the other cases say those facts in the text.
- `.gallery.compara` (only in `tela-inicial-colab`) puts before and after in one frame with radios and `:has()`, no script; without `:has()` and on paper the two stack.
- Titles lit by the sweep wrap their text in a `<span>`, so the light reads line by line: the home `<h2>`s, the first paragraph of `#solucao` and `#resultados`, and the last `<h2>` of a case.
- In the large texts of a case (first paragraph of `#solucao` and `#resultados`, and `.result p`) short words such as "de", "o" and "em" are followed by `&nbsp;`, so no line ends in one. The verifier prints the right text.
- Every case ends with the same `div.cta__retrato` (the portrait in the light band, lit together with the title), the same `p.cta__lead` (who the author is) and a pager with previous, `a.pager__tema` ("Mais em <theme>", to the card's filter), next and `p.pager__frase`, the card phrase of the next project. On phones the trail reads "Projetos de um SaaS de RH"; that `.so-celular` complement stays out of the `BreadcrumbList`.
- The project filters scroll sideways on phones and on touch; with a mouse they wrap, because there is nothing to drag them with.
- `projects.html` without a filter (`.projects-grid:not([data-filtrada])`) gives the first cards more room (seven; five on phones) and puts the others three per row; the verifier checks that the last row closes. With a filter, all cards weigh the same and the name comes before the cover, so the first window already says what is left.
- The rules between `/* folha:inicio */` and `/* folha:fim */` (résumé and print) are part of the PDF hash. Print rules that do not touch the résumé go in the block after the last `/* folha:fim */`. An A4 sheet counts as 794 px wide, so `.so-largo` applies there, except in galleries, which print the phone crops and the phone captions. The contact line printed under `.cta__lead` lives in the CSS; the verifier compares it with the résumé.
- Page transitions: only one cover travels. `main.js` (`pageswap`) and the inline head script (`pagereveal`) mark it with `data-viaja`; while `<html data-troca>` is on, every other `view-transition-name` is off. On slow networks the cover that travelled stays as the frame's background (`--chegada`, set by the inline script) until the case's own image loads. The same strips run inside a page (`varrer()` in `main.js`, `<html data-salto>`) for the theme switch and for anchors more than two screens away; nearer ones scroll smoothly while `data-suave` is on. For the project filters (`data-filtrando`) only the list is swept (`view-transition-name: lista`), so the rest of the page stays put and clickable.
- Scroll-driven animation goes inside `@supports` and `prefers-reduced-motion: no-preference`; the page must be complete without it. Prefer moving a layer (`transform`) to animating a mask or gradient, which repaints every frame.
- What covers a fact (`.valor`, the visitor's card) opens by time, once, when it reaches the screen: `ficha.js` sets and removes `data-coberto`. The notes under the ERP steps and under the shirt on the home ship with it in the HTML: without the pinned layout, the ERP falls and the shirt leaves the stock when the note reaches the screen. Do not tie any of this to scroll position: whoever stops there, or lands from the menu, would find it half covered.
- Boxes that mean something without text need care where backgrounds vanish: `forced-color-adjust: none` with system colours in the `forced-colors` blocks, `print-color-adjust: exact` on paper.

### JS

Classic `defer` scripts, one IIFE each, `var` and arrow callbacks, no dependencies. Every feature attaches through data attributes and does nothing when they are absent. The three share a budget of 60 KB (portrait textures aside) that is almost used up: new code needs equal savings.

- `main.js` (all pages but `404.html`): shares its helpers with `ficha.js` through `window.apoio`. Its last line sets `data-pronto` on `<html>`; on pages that load `ficha.js`, that script sets it instead, on its own last line. If `data-pronto` never comes, the inline script removes the `js` class and the page falls back to its complete no-JS version. Text in `data-duration-*` and `data-year` elements is only the no-JS fallback; a duration counts both the first and the last month, as LinkedIn does. The lightbox opens at the corner of the crop shown on the page and scrolls only as far as the clicked point needs, never smaller than on the page (`data-perto`), on phones too; a click on the image or "Ver inteira" shows the whole capture, and a click on the whole capture zooms with that point in the middle. It must not close on a click whose target is the dialog itself, because during the opening clip clicks land there. The caption of the open screen names the dialog. Opening it adds a history entry (`history.state` is `'luz'`), so the browser's Back button closes it instead of leaving the case; the anchor leaves the URL first, or going back would scroll to it. Filter rows scroll the chosen button into view on `click` and `keyup`, never on `focus`: the row would move under the finger and the tap would be lost. A finished search goes to the URL (`#busca=`), as the filter does. The breadcrumb goes back to the history entry of that page, with its filter and height (Navigation API), and is a plain link when there is none. Typing in the project search turns the theme filter off, and each word also matches in the singular; the search reads the text on screen (it also works on a page the browser translated), `data-tec`, `data-tags` and the platform base in `data-base` of the grid, which counts for every card.
- `ficha.js` (home and the six cases above; `data-com-nome` on `<html>` while there is a name): the visitor's name, the scroll scenes (CSS variables from 0 to 1, whose defaults describe the finished scene), signature (`data-assinatura="png"`, in the case, tells the file size instead of the hash), ERP steps (`data-erp-confere`, only in the case, adds the write that fails half-way and is checked), stock dispute, façade, module table (`data-atual` marks the row in the preview: under the pointer, focused or, when only scrolling, in the middle of the window), the visitor's card in the contact section (`data-situacao` rows, shown with a name, after an answer in a scene, `data-percorreu`, or once the ERP has fallen on screen; each answer is kept in `sessionStorage` under the row's name, so it survives opening a case; without the card, the contact list takes its place, and whoever comes from the menu sees the phone number). `data-hoje="N"` in the sample contract is today plus N days; only personal data stays covered there. A scene past its turning point gets `data-passou`. Scrolling back before the fall resets the ERP; resizing the window or turning the tablet does not (`girando`). When the reader widens text spacing (WCAG 1.4.12) it sets `data-espacado`, and the rules that pin the scenes in `home.css` only match `.js:not([data-espacado])`, so nothing is cut. The only scroll driven by script is the one-second descent after Enter (`voar()`), which any wheel, press (touch or click) or new key press stops; where the scenes are not pinned, it also carries the box from the field to the title. The name in "Siga <name>" is lit by default and unlit only while the box is on its way to it. In each scene the HTML goes title (with `.cena__projeto`, the project name exactly as in the card, left to screen readers where the window is too low for it), first sentence, simulation, note, then `.cena__mais` (technical paragraph and link): it is what phones show and what Tab and screen readers follow, and on wide screens the grid puts the two texts together. The boxes are `aria-hidden`, so a `.visually-hidden` sentence with `<b data-nome>` tells what happens. The boxes of the first scene are `<label for="seu-nome">` (on touch, only until there is a name), and so is the travelling one, clickable only there (`data-rotulo`); while the box is away the opening field is transparent but focusable, and a click on a label or Tab brings the page back to it. The forms with the name carry `method="dialog"`: before the script arrives the browser submits nothing and keeps loading. The name is written only with `textContent`, kept only in `sessionStorage`, and must never reach a URL, link or request.
- `retrato.js` (home, injected after load): WebGL2 light on the portrait. The same file is page script and worker; its first frame must match `assets/img/retrato/luz.webp`, which `gerar-retrato.mjs` renders with the same shader.
- Read all measurements before writing styles, and none at script start: interleaving them cost half the mobile load once.

### Images and privacy

The screenshots come from a production HR system and the repo is public. Names, IDs, CPF, phone numbers, signatures, amounts, health data and company names must be redacted **before** an image enters the repo; follow `tarjar-capturas`. Never commit raw captures (PNG), the `doc.txt` drafts or anything from `documentos/` (the author's raw material, gitignored), and never write in docs or commits which data was exposed or where.

- `NN.webp` is full size (1900 px wide), `NN-960.webp` the thumbnail. Keep `width`/`height` in the HTML matching the file's ratio. Alt text of a redacted image ends with "(dados ocultados)".
- `assets/capas` and `assets/cenas` are generated from redacted screens, as is the block between `<!-- parede:inicio -->` and `<!-- parede:fim -->` in `index.html`. Never edit them by hand. The wall and the façade are scenery and come out in greys, so the light is the only colour there; colour stays in covers, galleries and the preview of the module table.
- Do not rewrite the git history unless explicitly asked: it is irreversible and changes every commit.

### Encoding

- HTML, CSS, JS and Markdown are UTF-8 without BOM, LF. From PowerShell 5.1 write them with `[IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($false)))`; `Set-Content` and `Out-File` corrupt accents or add a BOM.
- `scripts/*.ps1` are UTF-8 **with** BOM, which PowerShell 5.1 needs to read accented literals.
