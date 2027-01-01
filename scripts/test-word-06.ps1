param(
  [Parameter(Mandatory=$true)][string]$Docx,
  [Parameter(Mandatory=$true)][string]$Report
)
$ErrorActionPreference = 'Stop'
$source = (Resolve-Path -LiteralPath $Docx).Path
$word = $null
$document = $null
$readOnly = $false
$no = $false
$saveChanges = 0
try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $word.AutomationSecurity = 3
  $document = $word.Documents.Open([ref]$source, [ref]$no, [ref]$readOnly, [ref]$no)
  $document.Repaginate()
  $text = $document.Content.Text
  $pages = $document.ComputeStatistics(2)
  $tables = $document.Tables.Count
  if ($text.Length -lt 30 -or $tables -lt 1 -or $text -notmatch '[\u0600-\u06FF]') {
    throw 'Word did not find the expected Arabic text and table.'
  }
  if ($document.ReadOnly -or $document.ProtectionType -ne -1) {
    throw 'The sample opened read-only or protected.'
  }
  $result = [ordered]@{
    status = 'PASS'
    application = 'Microsoft Word'
    version = [string]$word.Version
    pages = [int]$pages
    tables = [int]$tables
    arabicText = $true
    editable = $true
    physicalPrint = 'BLOCKED'
  }
  $result | ConvertTo-Json | Set-Content -LiteralPath $Report -Encoding UTF8
  $result | ConvertTo-Json
} finally {
  if ($document) { try { $document.Close([ref]$saveChanges) } catch { Write-Warning 'Word document close failed.' } }
  if ($word) { try { $word.Quit([ref]$saveChanges) } catch { Write-Warning 'Word shutdown failed.' } }
  if ($document) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($document) }
  if ($word) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($word) }
}
