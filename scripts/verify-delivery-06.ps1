param(
  [Parameter(Mandatory=$true)][string]$Directory,
  [string]$ArchivePath
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $Directory).Path
if (!$ArchivePath) { $ArchivePath = Join-Path $root 'MIDAD-FINAL-06.zip' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($ArchivePath)
try {
  $count = 0
  foreach ($line in Get-Content -LiteralPath (Join-Path $root 'SHA256SUMS.txt')) {
    if ($line -notmatch '^([0-9a-f]{64})  (.+)$') { throw 'Invalid checksum record.' }
    $hash = $Matches[1]; $name = $Matches[2]
    if ((Get-FileHash -LiteralPath (Join-Path $root $name) -Algorithm SHA256).Hash -ne $hash) {
      throw "Disk hash mismatch $name"
    }
    $entry = $zip.GetEntry($name)
    if (!$entry) { throw "Missing ZIP entry $name" }
    $stream = $entry.Open()
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $actual = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose(); $stream.Dispose() }
    if ($actual -ne $hash) { throw "ZIP hash mismatch $name" }
    $count++
  }
  if ($zip.Entries.Count -ne $count + 1) { throw 'Unexpected ZIP entry count.' }
  Write-Output "PASS $count file hashes in ZIP and on disk"
} finally { $zip.Dispose() }
