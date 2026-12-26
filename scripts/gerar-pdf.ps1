<#
.SYNOPSIS
  Gera assets/docs/curriculumDaniel.pdf a partir de curriculo.html.

.DESCRIPTION
  Imprime a página com o Microsoft Edge headless, usando o CSS de impressão.
  No fim do arquivo grava um comentário com o hash do que o define: o trecho
  entre <!-- cv:inicio --> e <!-- cv:fim -->, o CSS entre os marcadores
  folha:inicio e folha:fim de main.css e a fonte. testes/verificar.mjs refaz a
  conta e acusa quando algo mudou e o PDF não foi gerado de novo.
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
$css = [IO.File]::ReadAllText((Join-Path $raiz 'assets\css\main.css'), [Text.Encoding]::UTF8).Replace("`r`n", "`n")
$folha = [regex]::Matches($css, '/\* folha:inicio \*/[\s\S]*?/\* folha:fim \*/')
if ($folha.Count -ne 2) { throw 'Marcadores folha:inicio / folha:fim não encontrados em main.css (currículo e impressão).' }
$texto = $trecho + (-join ($folha | ForEach-Object { $_.Value }))
[byte[]]$bytes = [Text.Encoding]::UTF8.GetBytes($texto) + [IO.File]::ReadAllBytes((Join-Path $raiz 'assets\fontes\special-gothic.woff2'))
$sha = [Security.Cryptography.SHA256]::Create()
$hash = -join ($sha.ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') })
[IO.File]::AppendAllText($novo, "`n%origem:$hash`n", [Text.Encoding]::ASCII)

Copy-Item -Force $novo $pdf
"{0} ({1:N0} KB)" -f $pdf.Substring($raiz.Length + 1), ((Get-Item $pdf).Length / 1KB)
