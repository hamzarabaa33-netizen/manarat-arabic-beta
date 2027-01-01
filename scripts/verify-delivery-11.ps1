param([Parameter(Mandatory=$true)][string]$Directory)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root=(Resolve-Path -LiteralPath $Directory).Path
$hashes=@{}
foreach($line in Get-Content -LiteralPath (Join-Path $root 'SHA256SUMS.txt') -Encoding UTF8){
  if($line -notmatch '^([0-9a-f]{64})  (.+)$'){throw 'Invalid checksum'}
  $hash=$Matches[1];$name=$Matches[2];$file=[IO.Path]::GetFullPath((Join-Path $root $name))
  if(!$file.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase) -or $hashes.ContainsKey($name)){throw 'Invalid path'}
  if((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $hash){throw "Disk mismatch $name"}
  $hashes[$name]=$hash
}
$seen=@{}
$zip=[IO.Compression.ZipFile]::OpenRead((Join-Path $root 'MIDAD-FINAL-11.zip'))
try{
  foreach($entry in $zip.Entries){
    $name=$entry.FullName.Replace('\','/')
    if(!$hashes.ContainsKey($name) -or $seen.ContainsKey($name)){throw "Unexpected entry $name"}
    $stream=$entry.Open();$sha=[Security.Cryptography.SHA256]::Create()
    try{$hash=[BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','').ToLowerInvariant()}
    finally{$sha.Dispose();$stream.Dispose()}
    if($hash -ne $hashes[$name]){throw "ZIP mismatch $name"}
    $seen[$name]=$true
  }
}finally{$zip.Dispose()}
foreach($name in $hashes.Keys){if($name -ne 'MIDAD-FINAL-11.zip' -and !$seen.ContainsKey($name)){throw "Missing entry $name"}}
Write-Host "PASS $($hashes.Count) disk hashes and $($seen.Count) ZIP entries"
