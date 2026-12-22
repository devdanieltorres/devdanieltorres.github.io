<#
.SYNOPSIS
  Gera as imagens de compartilhamento (og:image, 1200x630 JPG) e o apple-touch-icon.

.DESCRIPTION
  Monta um cartão em HTML para a home, para o currículo e para cada case (título + capa
  em moldura), fotografa com o Microsoft Edge headless e salva em assets/img/og/<slug>.jpg.
  Não usa a rede: as fontes vêm de assets/fontes.
  Rode de novo sempre que adicionar um case ou trocar uma capa. O fim de cada imagem de
  case guarda o hash do título, da categoria e da capa; testes/verificar.mjs compara e
  acusa cartão desatualizado (importante quando uma capa recebe tarja nova).

.PARAMETER Somente
  Gera só os cartões informados (slug, "home", "curriculo" ou "icone"), separados por vírgula.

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
# pasta por processo: dá para rodar partes (-Somente) ao mesmo tempo
$tmp = Join-Path $env:TEMP "portfolio-og-$PID"
New-Item -ItemType Directory -Force $tmp | Out-Null
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
$url = { param($p) 'file:///' + ($p -replace '\\', '/') }
$pedidos = @($Somente -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$feitos = New-Object System.Collections.ArrayList
$quer = { param($nome) (-not $pedidos.Count) -or ($pedidos -contains $nome) }

$css = @'
<style>
@font-face{font-family:Geist;font-weight:100 900;font-display:block;src:url("{fontes}/geist.woff2")}
@font-face{font-family:"Geist Mono";font-weight:100 900;font-display:block;src:url("{fontes}/geist-mono.woff2")}
@font-face{font-family:"Instrument Serif";font-display:block;src:url("{fontes}/instrument-serif.woff2")}
@font-face{font-family:"Instrument Serif";font-style:italic;font-display:block;src:url("{fontes}/instrument-serif-italico.woff2")}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;overflow:hidden;background:#0f0d0a;color:#ece7dc;font-family:Geist,system-ui,sans-serif;position:relative}
.wrap{position:relative;z-index:1;height:100%;padding:60px 72px 56px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:14px;font-size:24px;font-weight:500;padding-bottom:28px;border-bottom:1px solid rgba(236,231,220,.16)}
.mark{width:46px;height:46px;border-radius:3px;display:grid;place-items:center;font-family:"Instrument Serif",Georgia,serif;font-size:22px;color:#1a0e06;background:#ff5c28}
.eyebrow{font-family:"Geist Mono",monospace;color:#ff5c28;font-size:19px;letter-spacing:.14em;text-transform:uppercase;margin-top:auto}
h1{font-family:"Instrument Serif",Georgia,serif;font-size:88px;line-height:.98;letter-spacing:-.01em;font-weight:400;margin-top:18px;max-width:760px}
h1 em{font-style:italic;color:#ff5c28;white-space:nowrap}
.sub{margin-top:20px;font-family:"Geist Mono",monospace;font-size:20px;letter-spacing:.04em;color:#a49d8f}
.shot{position:absolute;right:-70px;bottom:-50px;width:560px;border-radius:4px;border:1px solid rgba(236,231,220,.25);overflow:hidden;background:#171411;box-shadow:0 40px 90px rgba(0,0,0,.7)}
.bar{height:26px;display:flex;gap:7px;align-items:center;padding:0 14px;border-bottom:1px solid rgba(236,231,220,.12)}
.bar i{display:block;height:1px;background:rgba(236,231,220,.35)}
.bar i:nth-child(1){width:9px}.bar i:nth-child(2){width:14px}.bar i:nth-child(3){width:6px;background:#ff5c28}
.shot img{display:block;width:100%}
</style>
'@
$css = $css -replace '\{fontes\}', (& $url (Join-Path $raiz 'assets\fontes'))

function Origem([string]$titulo, [string]$categoria, [string]$capa) {
    $sha = [Security.Cryptography.SHA256]::Create()
    $bytes = [Text.Encoding]::UTF8.GetBytes("$titulo|$categoria|") + [IO.File]::ReadAllBytes($capa)
    -join ($sha.ComputeHash([byte[]]$bytes) | ForEach-Object { $_.ToString('x2') })
}

function Shot([string]$slug, [string]$html, [string]$origem = '') {
    if (-not (& $quer $slug)) { return }
    [void]$feitos.Add($slug)
    $pagina = Join-Path $tmp "$slug.html"
    [IO.File]::WriteAllText($pagina, $html, (New-Object Text.UTF8Encoding($false)))
    $png = Join-Path $tmp "$slug.png"
    if (Test-Path $png) { Remove-Item $png }
    $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    & $edge --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --user-data-dir="$tmp\perfil" `
        --window-size=1200,630 --virtual-time-budget=2000 --screenshot="$png" (& $url $pagina) 2>$null | Out-Null
    $ErrorActionPreference = $eap
    $img = [System.Drawing.Image]::FromFile($png)
    $enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
    $par = New-Object System.Drawing.Imaging.EncoderParameters 1
    $par.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 86L
    $jpg = Join-Path $saida "$slug.jpg"
    $img.Save($jpg, $enc, $par); $img.Dispose()
    if ($origem) { [IO.File]::AppendAllText($jpg, "%origem:$origem", [Text.Encoding]::ASCII) }
    "og: $slug.jpg"
}

$marca = '<div class="brand"><span class="mark">DT</span>Daniel Torres</div>'

# home
$foto = & $url (Join-Path $raiz 'assets\img\daniel-torres-480.webp')
Shot 'home' "<!doctype html><meta charset=utf-8>$css<div class=wrap>$marca<p class=eyebrow>Desenvolvedor full-stack · Brasília</p><h1>Software que resolve, do banco de dados à <em>interface</em>.</h1><p class=sub>SaaS de RH · Integrações · IA — 28 projetos reais</p></div><div class=shot style=`"width:330px;right:70px;bottom:120px;transform:rotate(3deg)`"><img src=`"$foto`"></div>"

Shot 'curriculo' "<!doctype html><meta charset=utf-8>$css<div class=wrap>$marca<p class=eyebrow>Currículo</p><h1 style=`"max-width:700px`">Desenvolvedor <em>full-stack</em> em Brasília</h1><p class=sub>Experiência · Projetos · Competências · PDF</p></div><div class=shot style=`"width:330px;right:70px;bottom:120px;transform:rotate(3deg)`"><img src=`"$foto`"></div>"

# cases: lê título, categoria e capa de cada página
foreach ($arq in Get-ChildItem $raiz -Filter *.html) {
    $h = [IO.File]::ReadAllText($arq.FullName, [Text.Encoding]::UTF8)
    if ($h -notmatch 'class="case-hero__cover"') { continue }
    $slug = $arq.BaseName
    $titulo = [regex]::Match($h, '<h1>(.*?)</h1>').Groups[1].Value
    $cat = [regex]::Match($h, '<span class="eyebrow">(.*?)</span>').Groups[1].Value
    $capa = [regex]::Match($h, 'case-hero__cover[\s\S]*?<img src="([^"]+)"').Groups[1].Value
    $arquivoCapa = Join-Path $raiz ($capa -replace '/', '\')
    $capaUrl = & $url $arquivoCapa
    # módulo ainda não liberado (dito no campo Contexto do case) não pode sair como "em produção"
    $situacao = if ($h -match '<dt>Contexto</dt><dd>[^<]*em liberação') { 'Case · módulo em liberação' } else { 'Case · projeto em produção' }
    Shot $slug "<!doctype html><meta charset=utf-8>$css<div class=wrap>$marca<p class=eyebrow style=`"max-width:600px;line-height:1.4`">$cat</p><h1 style=`"max-width:620px;font-size:68px;text-wrap:balance`">$titulo</h1><p class=sub>$situacao</p></div><div class=shot><div class=bar><i></i><i></i><i></i></div><img src=`"$capaUrl`"></div>" (Origem $titulo $cat $arquivoCapa)
}

# apple-touch-icon (180x180)
if (& $quer 'icone') {
[void]$feitos.Add('icone')
$icone = Join-Path $tmp 'icon.html'
$fonteIcone = & $url (Join-Path $raiz 'assets\fontes\instrument-serif.woff2')
[IO.File]::WriteAllText($icone, '<!doctype html><meta charset=utf-8><style>@font-face{font-family:"Instrument Serif";font-display:block;src:url("' + $fonteIcone + '")}*{margin:0}body{width:180px;height:180px;display:grid;place-items:center;background:#ff5c28;font:400 84px "Instrument Serif",Georgia,serif;color:#1a0e06;letter-spacing:-3px}</style>DT', (New-Object Text.UTF8Encoding($false)))
$eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
& $edge --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --user-data-dir="$tmp\perfil" --window-size=180,180 --virtual-time-budget=2000 --screenshot="$(Join-Path $raiz 'assets\img\apple-touch-icon.png')" (& $url $icone) 2>$null | Out-Null
$ErrorActionPreference = $eap
'apple-touch-icon.png'
}

# o Edge pode demorar um instante para soltar o perfil temporário
foreach ($i in 1..5) { try { Remove-Item $tmp -Recurse -Force -ErrorAction Stop; break } catch { Start-Sleep -Milliseconds 400 } }

$errados = @($pedidos | Where-Object { $feitos -notcontains $_ })
if ($errados.Count) { throw "Cartão desconhecido: $($errados -join ', ')" }
