param([string]$Root = (Split-Path -Parent $PSScriptRoot))
$ErrorActionPreference='Stop'
try {
  foreach ($file in @('index.html','midad-precache.js','sw.js','scripts\serve-local.ps1','local-studio.html','vendor\ocr\ara.traineddata')) {
    if (!(Test-Path -LiteralPath (Join-Path $Root $file) -PathType Leaf)) { throw "ملف مطلوب مفقود $file" }
  }
  $probe=[Net.Sockets.TcpClient]::new()
  try { $probe.Connect('127.0.0.1',8765); throw 'المنفذ 8765 مستخدم. تحقق من نافذة مداد المفتوحة.' }
  catch [Net.Sockets.SocketException] { }
  finally { $probe.Dispose() }
  if (!(Test-Path -LiteralPath (Join-Path $Root 'engines\node\node.exe')) -and !(Get-Command node.exe -ErrorAction SilentlyContinue)) {
    Write-Host 'Node.js غير متاح. يبقى التطبيق وOCR متاحين، ويتطلب الذكاء المحلي Node.js.'
  }
  Write-Host 'اكتمل فحص ملفات التشغيل المحلية.'
  exit 0
} catch { Write-Host $_.Exception.Message; exit 1 }
