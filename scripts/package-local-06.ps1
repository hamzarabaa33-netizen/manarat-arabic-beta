param(
  [Parameter(Mandatory=$true)][string]$Destination,
  [Parameter(Mandatory=$true)][string]$SampleDirectory
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$destinationPath = [IO.Path]::GetFullPath($Destination)
$zipTemp = $destinationPath.TrimEnd('\') + '.zip'
if ((Test-Path -LiteralPath $destinationPath) -or (Test-Path -LiteralPath $zipTemp)) {
  throw 'Delivery path or archive already exists. Existing files will not be overwritten.'
}
$manifest = Get-Content -LiteralPath (Join-Path $root 'midad-precache.js') -Raw -Encoding UTF8
$match = [regex]::Match($manifest, '(?s)self\.MIDAD_FILES\s*=\s*(\[.*?\]);')
if (!$match.Success) { throw 'Invalid application manifest.' }
$parsed = $match.Groups[1].Value | ConvertFrom-Json
$files = @($parsed) + @('sw.js','START-MIDAD.cmd','scripts/serve-local.ps1','scripts/worker-local-06.mjs','api/worker.mjs')
New-Item -ItemType Directory -Path $destinationPath | Out-Null
function Copy-DeliveryFile([string]$Relative, [string]$SourceRoot, [string]$TargetRoot) {
  $source = [IO.Path]::GetFullPath((Join-Path $SourceRoot $Relative))
  $prefix = [IO.Path]::GetFullPath($SourceRoot).TrimEnd('\') + '\'
  if (!$source.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase) -or !(Test-Path -LiteralPath $source -PathType Leaf)) {
    throw "Invalid or missing file $Relative"
  }
  $target = Join-Path $TargetRoot $Relative
  $parent = Split-Path -Parent $target
  if (!(Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
  Copy-Item -LiteralPath $source -Destination $target
}
foreach ($file in $files) {
  if ($file -eq './') { continue }
  Copy-DeliveryFile $file $root $destinationPath
}
foreach ($file in @('docs/MIDAD-USER-GUIDE-AR.md','docs/MIDAD-FINAL-CLOSURE-06-AR.md')) {
  Copy-DeliveryFile $file $root $destinationPath
}
Get-ChildItem -LiteralPath (Join-Path $root 'docs/evidence/midad-06') -Recurse -File | ForEach-Object {
  $relative = $_.FullName.Substring($root.Length + 1)
  Copy-DeliveryFile $relative $root $destinationPath
}
foreach ($name in @('lesson-synthetic.docx','lesson-long-synthetic.docx','lesson-synthetic.pdf')) {
  $target = Join-Path $destinationPath ('samples\' + $name)
  if (!(Test-Path -LiteralPath (Split-Path -Parent $target))) {
    New-Item -ItemType Directory -Path (Split-Path -Parent $target) | Out-Null
  }
  Copy-Item -LiteralPath (Join-Path $SampleDirectory $name) -Destination $target
}
foreach ($license in (Get-ChildItem -LiteralPath (Join-Path $root 'vendor') -Recurse -File |
    Where-Object { $_.Name -match '^(LICENSE|NOTICE|COPYING)(\.|$)' })) {
  Copy-DeliveryFile ($license.FullName.Substring($root.Length + 1)) $root $destinationPath
}
$lines = Get-ChildItem -LiteralPath $destinationPath -Recurse -File | Sort-Object FullName | ForEach-Object {
  $relative = $_.FullName.Substring($destinationPath.Length + 1).Replace('\','/')
  (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant() + '  ' + $relative
}
[IO.File]::WriteAllLines((Join-Path $destinationPath 'SHA256SUMS.txt'), [string[]]$lines, [Text.UTF8Encoding]::new($false))
Add-Type -AssemblyName System.IO.Compression.FileSystem
& (Join-Path $PSScriptRoot 'zip-delivery-06.ps1') -InputDirectory $destinationPath -OutputZip $zipTemp
$archive = Join-Path $destinationPath 'MIDAD-FINAL-06.zip'
Move-Item -LiteralPath $zipTemp -Destination $archive
$zipHash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText((Join-Path $destinationPath 'ZIP-SHA256.txt'), $zipHash + '  MIDAD-FINAL-06.zip' + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
Write-Output "Delivery created. Files: $($lines.Count). ZIP SHA256: $zipHash"
