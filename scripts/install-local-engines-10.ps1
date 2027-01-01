param([string]$Root = (Split-Path -Parent $PSScriptRoot))
$ErrorActionPreference = 'Stop'
$base = Join-Path ([IO.Path]::GetFullPath($Root)) 'engines'
if (Test-Path -LiteralPath $base) { throw 'مجلد المحركات موجود. احتفظ به وانقل نسخة منه قبل تثبيت جديد.' }
$stage = Join-Path ([IO.Path]::GetFullPath($Root)) ('engines-download-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
function Get-VerifiedAsset([string]$Url,[string]$Name,[string]$Hash) {
  $file = Join-Path $stage $Name
  & curl.exe -sSL --fail --retry 2 --output $file $Url
  if ($LASTEXITCODE -ne 0) { throw "تعذر التنزيل $Name" }
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $Hash) { throw "بصمة غير مطابقة $Name" }
  return $file
}
$llama = Get-VerifiedAsset 'https://github.com/ggml-org/llama.cpp/releases/download/b13879/llama-b13879-bin-win-cpu-x64.zip' 'llama.zip' 'c4cc453e438a10185cd2599d47da7823fb86ef52264e41095539d109c12d2510'
$model = Get-VerifiedAsset 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf?download=true' 'qwen.gguf' '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db'
$ll = Get-VerifiedAsset 'https://raw.githubusercontent.com/ggml-org/llama.cpp/b13879/LICENSE' 'LICENSE-llama.txt' '94f29bbed6a22c35b992c5c6ebf0e7c92f13b836b90f36f461c9cf2f0f1d010d'
$ql = Get-VerifiedAsset 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/LICENSE' 'LICENSE-qwen.txt' '832dd9e00a68dd83b3c3fb9f5588dad7dcf337a0db50f7d9483f310cd292e92e'
$node = Get-VerifiedAsset 'https://nodejs.org/dist/v24.13.0/node-v24.13.0-win-x64.zip' 'node.zip' 'ca2742695be8de44027d71b3f53a4bdb36009b95575fe1ae6f7f0b5ce091cb88'
New-Item -ItemType Directory -Path (Join-Path $base 'models') -Force | Out-Null
Expand-Archive -LiteralPath $llama -DestinationPath (Join-Path $base 'llama')
Expand-Archive -LiteralPath $node -DestinationPath (Join-Path $stage 'node')
New-Item -ItemType Directory -Path (Join-Path $base 'node') | Out-Null
$nodeRoot=Join-Path $stage 'node\node-v24.13.0-win-x64'
Copy-Item -LiteralPath (Join-Path $nodeRoot 'node.exe'),(Join-Path $nodeRoot 'LICENSE') -Destination (Join-Path $base 'node')
Copy-Item -LiteralPath $model -Destination (Join-Path $base 'models\qwen2.5-0.5b-instruct-q4_k_m.gguf')
Copy-Item -LiteralPath $ll,$ql -Destination $base
Write-Host "اكتمل التثبيت المحلي. احتُفظ بملفات التنزيل في $stage"
