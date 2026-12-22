---
name: novo-case
description: Adiciona um projeto (case) ao portfólio, das capturas à publicação. Use quando pedirem um case, projeto ou módulo novo no site, ou para remover, renomear ou reordenar um existente.
argument-hint: "[slug] [pasta das capturas]"
---

# Novo case

O verificador (`node testes/verificar.mjs`) acusa quase todo esquecimento abaixo com arquivo e motivo. Rode-o entre os passos.

1. **Reúna os fatos.** Peça ao usuário o que não estiver nas capturas nem no que ele escreveu: contexto, perfis que usam o módulo, papel dele, tecnologias, desafios e resultados. Não deduza tecnologia nem invente número ou resultado.
2. **Tarje e converta as capturas** com a skill `tarjar-capturas`. Nenhuma imagem entra no repositório antes disso.
3. **Crie a página.** Duplique um case parecido (`batidas-ponto.html` é o mais simples) como `<slug>.html` e troque:
   - `<title>`, `description` (50 a 170 caracteres), canonical e todos os `og:*`, inclusive `og:image:alt`;
   - o `BreadcrumbList` em JSON-LD e a trilha visível, que precisam ser iguais;
   - `<h1>` em uma linha só, ficha (`Perfis` separados por ` · `), textos, imagens e `view-transition-name: capa-<slug>`;
   - na Solução, o caminho do processo em `<ol class="fluxo">`, quatro a seis passos curtos (veja `recrutamento-selecao.html`);
   - moldura conforme a captura: `.browser` corta em 1900 × 908, `.browser--inteira` mostra tudo, `.browser--celular` é para telefone (3:4, a partir do topo) e `.browser--estreita` não deixa uma janela pequena esticar;
   - textos alternativos: descreva a tela e termine com "(dados ocultados)" se houve tarja.
4. **Liste em `projects.html`:** card com `data-category` (um dos filtros existentes), `data-tec` com as tecnologias que o case cita na ficha ou na seção Tecnologias, `data-tags` para busca, e o mesmo nome do `<h1>`. Tecnologia ou perfil que o verificador ainda não conhece entra em `CITA` ou `COLUNA`, em `testes/verificar.mjs`.
5. **Ligue o pager:** os links "Anterior" e "Próximo" do case novo e dos dois vizinhos seguem a ordem dos cards, em anel.
6. **Atualize a home:** linha no índice "Uma plataforma" (mesma ordem dos cards, colunas conforme `Perfis`), números nos chips da stack e as contagens de projetos. O verificador lista cada número errado em `index.html`, `projects.html`, `curriculo.html` e `scripts/gerar-og.ps1`.
7. **Feche:**
   ```
   powershell -ExecutionPolicy Bypass -File scripts\sync-layout.ps1
   powershell -ExecutionPolicy Bypass -File scripts\gerar-og.ps1 -Somente <slug>,home
   powershell -ExecutionPolicy Bypass -File scripts\gerar-pdf.ps1
   ```
   O PDF só precisa ser refeito se `curriculo.html` mudou. Acrescente a URL em `sitemap.xml` e atualize o `lastmod` das páginas alteradas (o da home acompanha o `dateModified` do JSON-LD).
8. **Confira** com a skill `conferir-site` e peça ao agente `revisor-privacidade` que olhe as imagens novas.
