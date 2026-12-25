<#
.SYNOPSIS
  Gera as imagens de compartilhamento (og:image, 1200x630 JPG), o apple-touch-icon e o favicon.ico.

.DESCRIPTION
  Preenche scripts\og.html com os dados de cada case (e monta os cartões da home, da lista e
  do currículo), fotografa com o Microsoft Edge headless e salva em assets\img\og\<slug>.jpg.
  Não usa a rede. Rode de novo sempre que adicionar um case, trocar uma capa ou mudar o
  modelo. O fim de cada imagem guarda o hash dos textos, da foto e do modelo;
  testes/verificar.mjs refaz a conta e acusa cartão desatualizado (importante quando uma
  capa recebe tarja nova).

.PARAMETER Somente
  Gera só os cartões informados (slug, "home", "projects", "curriculo" ou "icone"), separados por vírgula.
  Dá para rodar partes ao mesmo tempo: cada processo usa a própria pasta temporária.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\gerar-og.ps1

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\gerar-og.ps1 -Somente banco-horas,home
#>
param([string]$Somente = '')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$saida = Join-Path $raiz 'assets\img\og'
New-Item -ItemType Directory -Force $saida | Out-Null
$tmp = Join-Path $env:TEMP "portfolio-og-$PID"
New-Item -ItemType Directory -Force $tmp | Out-Null
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge não encontrado.' }
$utf8 = New-Object Text.UTF8Encoding($false)
$raizUrl = 'file:///' + ($raiz -replace '\\', '/')
# sem CR: o hash precisa ser igual em qualquer clone do repositório
$modelo = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'og.html'), $utf8).Replace("`r`n", "`n")
$pedidos = @($Somente -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$feitos = New-Object System.Collections.ArrayList

function Quer([string]$nome) {
    if ($pedidos.Count -and $pedidos -notcontains $nome) { return $false }
    [void]$feitos.Add($nome)
    $true
}

function Fotografar([string]$html, [int]$largura, [int]$altura, [string]$fundo = 'ffffffff') {
    $pagina = Join-Path $tmp 'cartao.html'
    $png = Join-Path $tmp 'cartao.png'
    [IO.File]::WriteAllText($pagina, $html, $utf8)
    if (Test-Path $png) { Remove-Item $png }
    $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'   # o Edge escreve logs no stderr
    & $edge --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --default-background-color=$fundo --user-data-dir="$tmp\perfil" `
        --window-size="$largura,$altura" --virtual-time-budget=2000 --screenshot="$png" ('file:///' + ($pagina -replace '\\', '/')) 2>$null | Out-Null
    $ErrorActionPreference = $eap
    $png
}

# mesma conta de testes/verificar.mjs: os textos, as imagens e o modelo
function Origem([string[]]$textos, [string[]]$fotos) {
    $sha = [Security.Cryptography.SHA256]::Create()
    $bytes = $utf8.GetBytes(($textos -join '|') + '|')
    foreach ($foto in $fotos) { $bytes += [IO.File]::ReadAllBytes((Join-Path $raiz ($foto -replace '/', '\'))) }
    $bytes += $utf8.GetBytes($modelo)
    -join ($sha.ComputeHash([byte[]]$bytes) | ForEach-Object { $_.ToString('x2') })
}

function Cartao([string]$nome, [string]$tipo, [string]$titulo, [string]$categoria, [string]$situacao, [string]$imagem) {
    if (-not (Quer $nome)) { return }
    $html = $modelo.Replace('{{raiz}}', $raizUrl).Replace('{{cartao}}', $tipo).Replace('{{imagem}}', $imagem).Replace('{{titulo}}', $titulo).Replace('{{categoria}}', $categoria).Replace('{{situacao}}', $situacao)
    $img = [Drawing.Image]::FromFile((Fotografar $html 1200 630))
    $enc = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
    $par = New-Object Drawing.Imaging.EncoderParameters 1
    $par.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality), 88L
    $jpg = Join-Path $saida "$nome.jpg"
    $img.Save($jpg, $enc, $par); $img.Dispose()
    $fotos = @($imagem) + @(if ($tipo -eq 'pessoa') { 'assets/cenas/parede.webp' })
    $origem = Origem @($titulo.Replace('&nbsp;', ' '), $categoria, $situacao) $fotos
    [IO.File]::AppendAllText($jpg, "%origem:$origem", [Text.Encoding]::ASCII)
    "og: $nome.jpg"
}

$retrato = 'assets/img/retrato/luz.webp'
Cartao 'home' 'pessoa' 'Desenvolvedor full-stack PHP' '' '28 projetos reais de um SaaS de RH: integrações com ERP, APIs REST e IA' $retrato
Cartao 'curriculo' 'pessoa' 'Currículo' '' 'Desenvolvedor full-stack em Brasília, DF' $retrato
Cartao 'projects' 'pessoa' '28 projetos reais' '' 'Recrutamento com IA, integração com ERP, ponto e assinatura eletrônica' $retrato

# cases: título e categoria vêm da página; a imagem é a capa do celular, recortada no assunto
foreach ($arq in Get-ChildItem $raiz -Filter *.html) {
    $h = [IO.File]::ReadAllText($arq.FullName, $utf8)
    if ($h -notmatch 'class="case-hero__cover"') { continue }
    $titulo = [regex]::Match($h, '<h1>(.*?)</h1>').Groups[1].Value   # com o &nbsp;: "com" e "do" não ficam no fim da linha
    $categoria = [regex]::Match($h, '<span class="eyebrow">(.*?)</span>').Groups[1].Value
    Cartao $arq.BaseName 'case' $titulo $categoria 'Case de um SaaS de RH em produção' "assets/capas/$($arq.BaseName)-celular.webp"
}

# apple-touch-icon (180x180): a tarja do cabeçalho; o iOS arredonda os cantos
if (Quer 'icone') {
    $icone = '<!doctype html><meta charset="utf-8"><base href="' + $raizUrl + '/"><style>@font-face{font-family:"Special Gothic";src:url("assets/fontes/special-gothic.woff2");font-weight:400 700;font-stretch:75% 125%;font-display:block}*{margin:0}body{width:180px;height:180px;display:grid;place-items:center;background:#0b0b0c}b{display:grid;place-items:center;width:136px;height:84px;border-radius:14px;background:#ffe45c;color:#0b0b0c;font:600 62px/1 "Special Gothic";letter-spacing:-.02em}</style><b>DT</b>'
    Copy-Item -Force (Fotografar $icone 180 180) (Join-Path $raiz 'assets\img\apple-touch-icon.png')
    'apple-touch-icon.png'

    # favicon.ico (32 e 16 px): o Safari anterior ao 26 não lê o ícone em SVG
    $folhas = foreach ($lado in 32, 16) {
        $folha = '<!doctype html><base href="' + $raizUrl + '/"><style>*{margin:0}img{display:block}</style><img src="assets/img/favicon.svg" width="' + $lado + '" height="' + $lado + '">'
        $inteira = [Drawing.Image]::FromFile((Fotografar $folha 200 200 '00000000'))
        $corte = $inteira.Clone((New-Object Drawing.Rectangle 0, 0, $lado, $lado), [Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $memoria = New-Object IO.MemoryStream
        $corte.Save($memoria, [Drawing.Imaging.ImageFormat]::Png); $corte.Dispose(); $inteira.Dispose()
        , $memoria.ToArray()
    }
    $ico = New-Object IO.MemoryStream; $grava = New-Object IO.BinaryWriter $ico
    $grava.Write([uint16]0); $grava.Write([uint16]1); $grava.Write([uint16]$folhas.Count)
    $inicio = 6 + 16 * $folhas.Count; $i = 0
    foreach ($lado in 32, 16) {
        $grava.Write([byte]$lado); $grava.Write([byte]$lado); $grava.Write([uint16]0); $grava.Write([uint16]1); $grava.Write([uint16]32)
        $grava.Write([uint32]$folhas[$i].Length); $grava.Write([uint32]$inicio)
        $inicio += $folhas[$i].Length; $i++
    }
    foreach ($folha in $folhas) { $grava.Write([byte[]]$folha) }
    [IO.File]::WriteAllBytes((Join-Path $raiz 'favicon.ico'), $ico.ToArray())
    'favicon.ico'
}

# o Edge pode demorar um instante para soltar o perfil temporário
foreach ($i in 1..5) { try { Remove-Item $tmp -Recurse -Force -ErrorAction Stop; break } catch { Start-Sleep -Milliseconds 400 } }

$errados = @($pedidos | Where-Object { $feitos -notcontains $_ })
if ($errados.Count) { throw "Cartão desconhecido: $($errados -join ', ')" }
