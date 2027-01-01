param([string]$EvidenceDirectory = 'docs/evidence/midad-06')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
# Remove the personal attribution from screenshots only. Preserve the original brand asset.
$targets = @(
  @{ File = '10-splash.png'; X = 635; Y = 747; W = 170; H = 32 },
  @{ File = 'mobile-dark/splash.png'; X = 125; Y = 672; W = 140; H = 28 }
)
foreach ($item in $targets) {
  $file = Join-Path $EvidenceDirectory $item.File
  $image = [Drawing.Image]::FromFile((Resolve-Path -LiteralPath $file).Path)
  try { $bitmap = [Drawing.Bitmap]::new($image) } finally { $image.Dispose() }
  try {
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $brush = [Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(13,21,37))
    try {
      $graphics.FillRectangle($brush,$item.X,$item.Y,$item.W,$item.H)
    } finally { $brush.Dispose(); $graphics.Dispose() }
    $bitmap.Save((Resolve-Path -LiteralPath $file).Path,[Drawing.Imaging.ImageFormat]::Png)
  } finally { $bitmap.Dispose() }
}
