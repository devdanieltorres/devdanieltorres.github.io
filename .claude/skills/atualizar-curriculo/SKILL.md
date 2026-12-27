---
name: atualizar-curriculo
description: Altera experiência, competências, formação ou contato no currículo e propaga para a home e o PDF. Use quando pedirem para atualizar o currículo, mudar de emprego ou cargo, incluir curso ou tecnologia, ou regerar o PDF.
---

# Atualizar o currículo

`curriculo.html` é a origem do PDF; o PDF nunca é editado à mão.

1. **Só entram fatos que o usuário informou.** Não complete lacunas, não arredonde tempo de experiência, não promova conhecimento a domínio. Na dúvida, pergunte.
2. Edite `curriculo.html` entre `<!-- cv:inicio -->` e `<!-- cv:fim -->`. É uma coluna só, com títulos comuns, para sistemas de triagem lerem na ordem certa.
3. Leve a mesma mudança para onde o fato se repete:
   - `index.html`: frase da abertura, Sobre (texto e ficha), Competências (cada linha com o link da prova), registro de experiência (os números ficam dentro de cada emprego, em `.marcas`), stack, contato e o `ProfilePage` em JSON-LD. A home apresenta o autor, e não o produto da empresa: comece pelo que ele fez, e deixe o setor como contexto (o verificador recusa "RH" no título, na abertura e nos títulos);
   - se mudar a função: também `partials/header.html`, `assets/daniel-torres.vcf`, a `cta__lead` dos cases e da lista, e os textos `home` e `curriculo` em `scripts/gerar-og.ps1`;
   - tempo de casa na home: `data-duration-from`/`data-duration-to` calculam sozinhos, contando o mês de entrada e o de saída, como o LinkedIn; corrija a data e o texto reserva dentro da tag;
   - contato: também `partials/footer.html` (depois rode `sync-layout.ps1`) e `assets/daniel-torres.vcf`.
4. Tecnologia nova na stack: citada em mais de um case, vira link para a lista filtrada; em um só, link para ele, com o nome; sem case, leva o nome do empregador onde foi usada.
5. Gere e confira:
   ```
   powershell -ExecutionPolicy Bypass -File scripts\gerar-pdf.ps1
   node testes/verificar.mjs
   ```
   O PDF também depende da fonte e de dois trechos do `main.css`, entre `/* folha:inicio */` e `/* folha:fim */`: o visual do currículo e as regras de impressão. O verificador acusa mudança em qualquer um deles.
   Abra `assets/docs/curriculumDaniel.pdf`: duas páginas no máximo, sem corte nem seção partida, links ativos. Copie o texto e veja se as palavras saem separadas, porque é assim que os sistemas de triagem leem. O nome do arquivo não muda, porque o link circula.
6. Atualize `lastmod` em `sitemap.xml` e, se a home mudou, `dateModified` no JSON-LD. Feche com a skill `conferir-site`.
