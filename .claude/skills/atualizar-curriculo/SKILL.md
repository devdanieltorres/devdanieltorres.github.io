---
name: atualizar-curriculo
description: Altera experiência, competências, formação ou contato no currículo e propaga para a home e o PDF. Use quando pedirem para atualizar o currículo, mudar de emprego ou cargo, incluir curso ou tecnologia, ou regerar o PDF.
---

# Atualizar o currículo

`curriculo.html` é a origem do PDF; o PDF nunca é editado à mão.

1. **Só entram fatos que o usuário informou.** Não complete lacunas, não arredonde tempo de experiência, não promova conhecimento a domínio. Na dúvida, pergunte.
2. Edite `curriculo.html` entre `<!-- cv:inicio -->` e `<!-- cv:fim -->`. É uma coluna só, com títulos comuns, para sistemas de triagem lerem na ordem certa.
3. Leve a mesma mudança para onde o fato se repete:
   - `index.html`: resumo, linha do tempo da experiência, stack, formação, contato e o `ProfilePage` em JSON-LD;
   - tempo de casa na home: `data-years-since` e `data-duration-from`/`data-duration-to` calculam sozinhos; corrija a data e o texto reserva dentro da tag;
   - contato: também `partials/footer.html` (depois rode `sync-layout.ps1`) e `assets/daniel-torres.vcf`.
4. Tecnologia nova na stack: com case que a cita, vira link com contagem; sem case, leva o nome do empregador onde foi usada.
5. Gere e confira:
   ```
   powershell -ExecutionPolicy Bypass -File scripts\gerar-pdf.ps1
   node testes/verificar.mjs
   ```
   O verificador percebe mudança no texto, não no estilo: gere de novo também quando mexer em `.folha`, `.cv-*` ou `@media print` no `main.css`.
   Abra `assets/docs/curriculumDaniel.pdf`: uma página (duas no máximo), sem corte, links ativos. O nome do arquivo não muda, porque o link circula.
6. Atualize `lastmod` em `sitemap.xml` e, se a home mudou, `dateModified` no JSON-LD. Feche com a skill `conferir-site`.
