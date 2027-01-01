param(
  [Parameter(Mandatory=$true)][string]$Destination,
  [Parameter(Mandatory=$true)][string]$AssetsDirectory,
  [Parameter(Mandatory=$true)][string]$SampleDirectory
)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$dest=[IO.Path]::GetFullPath($Destination)
$assets=(Resolve-Path -LiteralPath $AssetsDirectory).Path
if ((Test-Path -LiteralPath $dest) -or (Test-Path -LiteralPath ($dest+'.zip')) -or
    (Test-Path -LiteralPath (Join-Path $assets 'engine-package'))) { throw 'مسار التسليم أو التجهيز موجود. لن تُستبدل الملفات.' }
foreach ($asset in @(
  @('llama.zip','c4cc453e438a10185cd2599d47da7823fb86ef52264e41095539d109c12d2510'),
  @('qwen.gguf','74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db'),
  @('LICENSE-llama.txt','94f29bbed6a22c35b992c5c6ebf0e7c92f13b836b90f36f461c9cf2f0f1d010d'),
  @('LICENSE-qwen.txt','832dd9e00a68dd83b3c3fb9f5588dad7dcf337a0db50f7d9483f310cd292e92e'),
  @('node.zip','ca2742695be8de44027d71b3f53a4bdb36009b95575fe1ae6f7f0b5ce091cb88')
)) {
  if ((Get-FileHash -LiteralPath (Join-Path $assets $asset[0]) -Algorithm SHA256).Hash -ne $asset[1]) { throw "بصمة غير مطابقة $($asset[0])" }
}
$manifest=Get-Content -LiteralPath (Join-Path $root 'midad-precache.js') -Raw -Encoding UTF8
$match=[regex]::Match($manifest,'(?s)self\.MIDAD_FILES\s*=\s*(\[.*?\]);')
if(!$match.Success){throw 'قائمة التطبيق غير صالحة'}
$parsed=$match.Groups[1].Value | ConvertFrom-Json
New-Item -ItemType Directory -Path $dest | Out-Null
function Copy-AppFile([string]$relative) {
  $source=[IO.Path]::GetFullPath((Join-Path $root $relative))
  if (!$source.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase) -or !(Test-Path -LiteralPath $source -PathType Leaf)) { throw "ملف غير صالح $relative" }
  $target=Join-Path $dest $relative
  New-Item -ItemType Directory -Force (Split-Path -Parent $target) | Out-Null
  Copy-Item -LiteralPath $source -Destination $target
}
foreach($f in @($parsed)+@('sw.js','START-MIDAD.cmd','scripts/serve-local.ps1',
  'scripts/check-requirements-10.ps1','scripts/install-local-engines-10.ps1','scripts/local-ai-gateway-10.mjs',
  'scripts/verify-delivery-10.ps1',
  'docs/MIDAD-USER-GUIDE-10-AR.md','docs/MIDAD-LOCAL-ENGINES-10-AR.md','docs/MIDAD-FINAL-CLOSURE-10-AR.md',
  'docs/MIDAD-PEDAGOGICAL-REFERENCES-10-AR.md')) { if($f -ne './'){Copy-AppFile $f} }
Get-ChildItem -LiteralPath (Join-Path $root 'docs/evidence/midad-10') -Recurse -File | ForEach-Object {
  Copy-AppFile ($_.FullName.Substring($root.Length+1))
}
Get-ChildItem -LiteralPath (Join-Path $root 'vendor') -Recurse -File | Where-Object {
  $_.Name -match '(LICENSE|NOTICE|COPYING)'
} | ForEach-Object {
  Copy-AppFile ($_.FullName.Substring($root.Length+1))
}
New-Item -ItemType Directory -Force (Join-Path $dest 'samples') | Out-Null
foreach($f in @('listening-guided.docx','listening-guided.pdf','listening-text.pdf','print-test-10.pdf')) {
  Copy-Item -LiteralPath (Join-Path $SampleDirectory $f) -Destination (Join-Path $dest ('samples\'+$f))
}
$appTemp=$dest+'.zip'
& (Join-Path $PSScriptRoot 'zip-delivery-10.ps1') -InputDirectory $dest -OutputZip $appTemp
Move-Item -LiteralPath $appTemp -Destination (Join-Path $dest 'MIDAD-FINAL-10.zip')
$stage=Join-Path $assets 'engine-package'
$llamaDir=Join-Path $stage 'engines\llama'
New-Item -ItemType Directory -Force $llamaDir,(Join-Path $stage 'engines\models') | Out-Null
$expanded=Join-Path $assets 'llama'
Get-ChildItem -LiteralPath $expanded -File | Where-Object {
  $_.Name -match '^(ggml.*\.dll|libomp\.dll|llama\.dll|llama-common\.dll|llama-server-impl\.dll|llama-server\.exe|mtmd\.dll|LICENSE.*)$'
} | Copy-Item -Destination $llamaDir
Copy-Item -LiteralPath (Join-Path $assets 'qwen.gguf') -Destination (Join-Path $stage 'engines\models\qwen2.5-0.5b-instruct-q4_k_m.gguf')
Copy-Item -LiteralPath (Join-Path $assets 'LICENSE-llama.txt'),(Join-Path $assets 'LICENSE-qwen.txt') -Destination (Join-Path $stage 'engines')
$nodeDir=Join-Path $stage 'engines\node'
New-Item -ItemType Directory -Path $nodeDir | Out-Null
$nodeSource=Join-Path $assets 'node-runtime\node-v24.13.0-win-x64'
Copy-Item -LiteralPath (Join-Path $nodeSource 'node.exe'),(Join-Path $nodeSource 'LICENSE') -Destination $nodeDir
Copy-Item -LiteralPath (Join-Path $stage 'engines') -Destination $dest -Recurse
$engineZip=$dest+'.engines.zip'
& (Join-Path $PSScriptRoot 'zip-delivery-10.ps1') -InputDirectory $stage -OutputZip $engineZip
Move-Item -LiteralPath $engineZip -Destination (Join-Path $dest 'MIDAD-LOCAL-ENGINES-10.zip')
$lines=Get-ChildItem -LiteralPath $dest -Recurse -File | Sort-Object FullName | ForEach-Object {
  (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()+'  '+$_.FullName.Substring($dest.Length+1).Replace('\','/')
}
[IO.File]::WriteAllLines((Join-Path $dest 'SHA256SUMS.txt'),[string[]]$lines,[Text.UTF8Encoding]::new($false))
Write-Host "اكتمل التسليم. عدد البصمات $($lines.Count)"
