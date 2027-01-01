param(
  [Parameter(Mandatory=$true)][string]$Previous,
  [Parameter(Mandatory=$true)][string]$Destination
)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$previous=(Resolve-Path -LiteralPath $Previous).Path
$dest=[IO.Path]::GetFullPath($Destination).TrimEnd('\')
if((Test-Path -LiteralPath $dest) -or (Test-Path -LiteralPath ($dest+'.zip'))){throw 'Destination already exists'}
if($dest.StartsWith($previous+'\',[StringComparison]::OrdinalIgnoreCase) -or $dest.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Invalid destination'}
& (Join-Path $PSScriptRoot 'verify-delivery-10.ps1') -Directory $previous
New-Item -ItemType Directory -Path $dest | Out-Null
Get-ChildItem -LiteralPath $previous -Force | Where-Object {
  $_.Name -notin @('MIDAD-FINAL-10.zip','MIDAD-LOCAL-ENGINES-10.zip','SHA256SUMS.txt')
} | Copy-Item -Destination $dest -Recurse
$manifest=Get-Content -LiteralPath (Join-Path $root 'midad-precache.js') -Raw -Encoding UTF8
$match=[regex]::Match($manifest,'(?s)self\.MIDAD_FILES\s*=\s*(\[.*?\]);')
if(!$match.Success){throw 'Invalid application manifest'}
$files=$match.Groups[1].Value | ConvertFrom-Json
function Copy-LocalFile([string]$relative){
  $source=[IO.Path]::GetFullPath((Join-Path $root $relative))
  if(!$source.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase) -or !(Test-Path -LiteralPath $source -PathType Leaf)){throw "Invalid file $relative"}
  $target=Join-Path $dest $relative
  New-Item -ItemType Directory -Force (Split-Path -Parent $target) | Out-Null
  Copy-Item -LiteralPath $source -Destination $target -Force
}
foreach($file in @($files)+@('sw.js','START-MIDAD.cmd','scripts/serve-local.ps1',
  'scripts/check-requirements-10.ps1','scripts/package-local-11.ps1','scripts/zip-delivery-10.ps1','scripts/verify-delivery-10.ps1','scripts/verify-delivery-11.ps1',
  'docs/MIDAD-11-WORLD-4AM-AR.md','docs/MIDAD-USER-GUIDE-11-AR.md','docs/MIDAD-FINAL-UPDATE-11-AR.md')){
  if($file -ne './'){Copy-LocalFile $file}
}
Get-ChildItem -LiteralPath (Join-Path $root 'docs/evidence/midad-11') -Recurse -File | ForEach-Object {
  Copy-LocalFile ($_.FullName.Substring($root.Length+1))
}
& (Join-Path $PSScriptRoot 'zip-delivery-10.ps1') -InputDirectory $dest -OutputZip ($dest+'.zip')
Move-Item -LiteralPath ($dest+'.zip') -Destination (Join-Path $dest 'MIDAD-FINAL-11.zip')
$lines=Get-ChildItem -LiteralPath $dest -Recurse -File | Sort-Object FullName | ForEach-Object {
  (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()+'  '+$_.FullName.Substring($dest.Length+1).Replace('\','/')
}
[IO.File]::WriteAllLines((Join-Path $dest 'SHA256SUMS.txt'),[string[]]$lines,[Text.UTF8Encoding]::new($false))
Write-Host "PASS packaged $($lines.Count) files"
