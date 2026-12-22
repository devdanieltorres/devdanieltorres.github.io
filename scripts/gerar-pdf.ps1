<#
.SYNOPSIS
  Gera assets/docs/curriculumDaniel.pdf a partir de curriculo.html.

.DESCRIPTION
  Imprime a página com o Microsoft Edge headless, usando o CSS de impressão.
  No fim do arquivo grava um comentário com o hash do trecho entre
  <!-- cv:inicio --> e <!-- cv:fim -->; testes/verificar.mjs compara esse hash
  e acusa quando a página mudou e o PDF não foi gerado de novo.
  O nome do arquivo é mantido porque o link já circula.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\gerar-pdf.ps1
#>
$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$pagina = Join-Path $raiz 'curriculo.html'
$pdf = Join-Path $raiz 'assets\docs\curriculumDaniel.pdf'
$tmp = Join-Path $env:TEMP 'portfolio-pdf'
New-Item -ItemType Directory -Force $tmp | Out-Null
$novo = Join-Path $tmp 'curriculo.pdf'
if (Test-Path $novo) { Remove-Item $novo }

$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge não encontrado.' }

$eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'   # o Edge escreve logs no stderr
& $edge --headless=new --disable-gpu --user-data-dir="$tmp\perfil" --no-pdf-header-footer --virtual-time-budget=5000 `
    --print-to-pdf="$novo" ('file:///' + ($pagina -replace '\\', '/')) 2>$null | Out-Null
$ErrorActionPreference = $eap
if (-not (Test-Path $novo)) { throw 'O Edge não gerou o PDF.' }

$html = [IO.File]::ReadAllText($pagina, [Text.Encoding]::UTF8).Replace("`r`n", "`n")
$trecho = [regex]::Match($html, '<!-- cv:inicio[\s\S]*?<!-- cv:fim -->').Value
if (-not $trecho) { throw 'Marcadores cv:inicio / cv:fim não encontrados em curriculo.html.' }
$sha = [Security.Cryptography.SHA256]::Create()
$hash = -join ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($trecho)) | ForEach-Object { $_.ToString('x2') })
[IO.File]::AppendAllText($novo, "`n%origem:$hash`n", [Text.Encoding]::ASCII)

Copy-Item -Force $novo $pdf
"{0} ({1:N0} KB)" -f $pdf.Substring($raiz.Length + 1), ((Get-Item $pdf).Length / 1KB)
