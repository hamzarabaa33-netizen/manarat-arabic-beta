# مداد — استرجاع المرجع والتدقيق الأول

المستودع manarat-arabic-beta على main. اقرأ README.md وdocs/MIDAD-2027-BRAND-IDENTITY-AR.md. راجع محرر المذكرات index.html ومختبر الفروض exam-lab.html. حافظ على المسودات ومفاتيح الحفظ. استخدم بيانات اختبار معزولة، ولا تغيّر الشيفرة في هذه الجولة.

## استرجاع ملفات التصميم

المسارات التالية من جذر المستودع. حُفظت الصور الإحدى عشرة كما وردت في docs/brand-2027/originals مع سجل البصمات. يوجد أرشيف Stitch الأصلي داخل الحزمة المجزأة في docs/brand-2027/archive. أعد التجميع خارج المستودع في مجلد مؤقت جديد بهذه الأوامر، وتحقق من سلامة المسارات قبل استخراج ملفات Stitch. لا تشغّل HTML المرجعي مباشرة.

```powershell
$ErrorActionPreference = 'Stop'
$dir = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $dir | Out-Null
$zip = Join-Path $dir 'MIDAD-2027-original-reference.zip'
$out = [IO.File]::Open($zip, [IO.FileMode]::CreateNew)
try {
  foreach ($i in 0..12) {
    $part = 'docs/brand-2027/archive/MIDAD.zip.part{0:D2}' -f $i
    $src = [IO.File]::OpenRead((Resolve-Path -LiteralPath $part).Path)
    try { $src.CopyTo($out) } finally { $src.Dispose() }
  }
} finally { $out.Dispose() }
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne '721f214d80d174c0cc4d4eada386075cea6626ecdf50d41275870772293dcf85') { throw 'Archive mismatch' }
$dest = Join-Path $dir 'originals'
Expand-Archive -LiteralPath $zip -DestinationPath $dest
foreach ($entry in Get-Content -LiteralPath 'docs/brand-2027/originals/SHA256SUMS.txt') {
  if ($entry -notmatch '^([0-9a-f]{64})  (.+)$') { throw 'Invalid entry' }
  $expected = $Matches[1]
  $name = $Matches[2]
  if ((Get-FileHash -LiteralPath (Join-Path $dest $name) -Algorithm SHA256).Hash -ne $expected) { throw $name }
}
Write-Output $dest
```

## نتيجة التدقيق المطلوبة

قارن كل شاشة من شاشات Stitch العشر بالوظائف القائمة. اختبر فتح المحرر والمختبر والحفظ والاستعادة ومعاينة A4 والعربية والتعامل مع انقطاع الاتصال. سجّل ما نُفذ وما يحتاج إلى تطوير، وحدد أي صور تحتاج إلى تنظيف الحواف دون إعادة رسم. لا تعتبر التصميم إثباتاً لوظيفة أو قبولاً تربوياً. لا تدخل بيانات حقيقية أو تتصل بالهاتف أو تنشر التطبيق. أرسل تقريراً قبل التعديل.
