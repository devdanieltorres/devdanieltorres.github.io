---
name: tarjar-capturas
description: Oculta dados pessoais e de clientes em capturas de tela e as converte para WebP. Use sempre que uma imagem de sistema for entrar no site, for trocada, ou quando alguém apontar dado visível em uma imagem publicada.
argument-hint: "[pasta das capturas] [slug]"
---

# Tarjar capturas

As telas são de um sistema de RH em produção. O repositório é público e o histórico do git guarda tudo: uma imagem com dado visível não sai com um commit novo.

## O que ocultar

Nomes de pessoas, matrícula, CPF, telefone, e-mail, assinatura, foto, valores de pagamento, dado de saúde ligado a alguém, razão social, filial e centro de custo de clientes, números de processo, nomes de arquivos anexados. Olhe também o que passa batido: barra lateral, barra de endereço, dicas flutuantes, linhas atrás de janelas modais, legendas e rótulos de gráficos, rodapé de PDF.

## Passos

1. Os originais ficam fora do repositório, em `..\portfolio-originais\projetos\<pasta>\N.png` (outro lugar: `-Origem` e `-Destino`). O nome começa com o número da imagem (`3.png` ou `03_triagem.png` viram `03.webp`); arquivos `00_*` são ignorados. Material entregue em `documentos/` também serve de origem: a pasta está no `.gitignore` e nunca é publicada.
2. Amplie cada captura antes de decidir. Texto ilegível na miniatura costuma ser legível em 1900 px.
3. Registre os retângulos em `scripts\tarjas.json`, com a chave `"<pasta>/<N>.png"` e `[x, y, largura, altura]` em pixels do original. A cor é tirada do fundo em volta; se a tarja ficar clara demais ou deixar o texto transparecer, force com um quinto valor `"#rrggbb"`. Use sempre cor sólida, nunca desfoque ou pixelização, que podem ser revertidos.
4. Se a pasta é nova, acrescente-a ao `$mapa` de `scripts\otimizar-imagens.ps1`. Captura que não vai ao ar entra em `$ignorar`, para não voltar na próxima conversão.
5. Gere:
   ```
   powershell -ExecutionPolicy Bypass -File scripts\tarjar-imagens.ps1 -Somente "<pasta>"
   powershell -ExecutionPolicy Bypass -File scripts\otimizar-imagens.ps1 -Pasta "..\portfolio-originais\tarjadas\<pasta>" -Slug <slug>
   ```
6. **Abra o `NN.webp` final**, não o PNG, e confira cada tarja ampliada. Depois peça uma segunda leitura ao agente `revisor-privacidade`.
7. **Refaça o que nasce da tela.** Em case novo, pule: a página ainda não existe, e a `novo-case` faz isso nos passos 4 e 8. Uma captura publicada reaparece recortada nos cards, na fachada, na parede da abertura e nas cenas da home (`assets/capas`, `assets/cenas`), e o recorte antigo continua mostrando o que a tarja nova cobriu:
   ```
   node scripts/gerar-recortes.mjs
   powershell -ExecutionPolicy Bypass -File scripts\gerar-og.ps1 -Somente <slug>
   ```
   O primeiro refaz só o que mudou e realinha as tarjas acesas da abertura. O segundo é para quando a tela é a capa do case. O verificador acusa os dois esquecimentos.
8. O texto alternativo termina com "(dados ocultados)".

Se o original não existir mais, tarje o WebP publicado, regrave as duas larguras e registre os mesmos retângulos em `tarjas.json`. As cenas da home saem direto da captura original em `documentos/`: em outra máquina, sem essa pasta, elas ficam como estão.

Não descreva em documentação, commit ou comentário qual dado estava exposto nem em qual imagem: o repositório é público. Conte só ao usuário. Reescrever o histórico do git, só com pedido explícito dele.
