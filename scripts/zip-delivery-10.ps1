param([Parameter(Mandatory=$true)][string]$InputDirectory,[Parameter(Mandatory=$true)][string]$OutputZip)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root=(Resolve-Path -LiteralPath $InputDirectory).Path.TrimEnd('\')
$stream=[IO.File]::Open([IO.Path]::GetFullPath($OutputZip),[IO.FileMode]::CreateNew)
try {
  $zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$true)
  try {
    foreach ($f in (Get-ChildItem -LiteralPath $root -Recurse -File | Sort-Object FullName)) {
      $name=$f.FullName.Substring($root.Length+1).Replace('\','/')
      $level=if($f.Extension -eq '.gguf'){[IO.Compression.CompressionLevel]::NoCompression}else{[IO.Compression.CompressionLevel]::Fastest}
      [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$f.FullName,$name,$level)
    }
  } finally { $zip.Dispose() }
} finally { $stream.Dispose() }
