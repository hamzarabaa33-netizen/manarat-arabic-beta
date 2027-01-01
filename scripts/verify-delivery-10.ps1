param([Parameter(Mandatory=$true)][string]$Directory)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root=(Resolve-Path -LiteralPath $Directory).Path
$hashes=@{}
foreach($line in Get-Content -LiteralPath (Join-Path $root 'SHA256SUMS.txt') -Encoding UTF8){
  if($line -notmatch '^([0-9a-f]{64})  (.+)$'){throw 'Invalid checksum record'}
  $hash=$Matches[1];$name=$Matches[2]
  $full=[IO.Path]::GetFullPath((Join-Path $root $name))
  if(!$full.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Invalid path'}
  if((Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash -ne $hash){throw "Disk mismatch $name"}
  $hashes[$name]=$hash
}
$seen=@{}
foreach($archive in @('MIDAD-FINAL-10.zip','MIDAD-LOCAL-ENGINES-10.zip')){
  $zip=[IO.Compression.ZipFile]::OpenRead((Join-Path $root $archive))
  try{
    foreach($entry in $zip.Entries){
      $name=$entry.FullName.Replace('\','/')
      if(!$hashes.ContainsKey($name) -or $seen.ContainsKey($name)){throw "Unexpected ZIP entry $name"}
      $stream=$entry.Open();$sha=[Security.Cryptography.SHA256]::Create()
      try{$hash=[BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','').ToLowerInvariant()}
      finally{$sha.Dispose();$stream.Dispose()}
      if($hash -ne $hashes[$name]){throw "ZIP mismatch $name"}
      $seen[$name]=$true
    }
  }finally{$zip.Dispose()}
}
foreach($name in $hashes.Keys){
  if($name -notin @('MIDAD-FINAL-10.zip','MIDAD-LOCAL-ENGINES-10.zip') -and !$seen.ContainsKey($name)){
    throw "File missing from archives $name"
  }
}
Write-Host "PASS $($hashes.Count) disk hashes and $($seen.Count) archive entries"
