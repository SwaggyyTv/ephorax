# D-70 (Andrea 04/12/2026): prova di ripristino mensile del backup di produzione sul PC di Andrea.
# La lancia l'attività pianificata creata da installa.ps1 (il 2 del mese). Passi:
#  1. sblocca con DPAPI la chiave age e il token Cloudflare (solo lettura) salvati da installa.ps1;
#  2. scarica da R2 il backup del primo del mese (db/monthly/AAAA-MM-01) e lo decifra con age;
#  3. scarica e decifra i file (restore-storage.ts --to-dir);
#  4. ripristina su uno stack Supabase locale vuoto, accanto a quello di sviluppo, e confronta conteggi e file
#     (scripts/backup/restore-check.sh, la stessa prova di TC-281 in CI);
#  5. scrive il report in %LOCALAPPDATA%\Ephorax\restore\report\AAAA-MM.txt (ultimi 13) e cancella i file in chiaro.
# Uscita 0 = ripristino riuscito; altrimenti 1 (Utilità di pianificazione mostra l'esito dell'ultima esecuzione).
# Con -Giorno AAAA-MM-GG prova un altro backup (es. db/daily del giorno, con -Cartella daily).
param(
  [string]$Giorno = (Get-Date -Format 'yyyy-MM-01'),
  [ValidateSet('monthly', 'daily')][string]$Cartella = 'monthly'
)
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'Ephorax\restore'
$reports = Join-Path $dir 'report'
New-Item -ItemType Directory -Force -Path $reports | Out-Null
$report = Join-Path $reports ((Get-Date -Format 'yyyy-MM') + '.txt')
$log = New-Object System.Collections.Generic.List[string]
function Note([string]$s) { $line = (Get-Date -Format 'HH:mm:ss') + ' ' + $s; $log.Add($line); Write-Host $line }
function Plain([string]$file) {
  $sec = Get-Content -Raw -Path $file | ConvertTo-SecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
function Gunzip([string]$src, [string]$dst) {
  $in = [IO.File]::OpenRead($src); $out = [IO.File]::Create($dst)
  try { $gz = New-Object IO.Compression.GZipStream($in, [IO.Compression.CompressionMode]::Decompress); $gz.CopyTo($out); $gz.Dispose() }
  finally { $out.Dispose(); $in.Dispose() }
}
function Run([string]$exe, [string[]]$a) {
  # PowerShell 5.1: lo stderr dei programmi con 2>&1 diventa un errore; qui conta solo il codice d'uscita
  $ErrorActionPreference = 'Continue'
  $o = & $exe @a 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { throw ("$exe uscito con " + $LASTEXITCODE + ": " + (($o | Select-Object -Last 15) -join "`n")) }
  return $o
}

$ok = $false
$tmp = Join-Path $env:TEMP ('ephorax-restore-' + [guid]::NewGuid().ToString('N'))
$started = Get-Date
try {
  $cfg = Get-Content -Raw (Join-Path $dir 'config.json') | ConvertFrom-Json
  $prefix = "db/$Cartella/$Giorno"
  Note "Prova di ripristino del backup $prefix (bucket $($cfg.bucket))"
  $null = Run 'docker' @('info', '--format', '{{.ServerVersion}}')
  Note 'Docker attivo'

  New-Item -ItemType Directory -Force -Path (Join-Path $tmp 'db'), (Join-Path $tmp 'files') | Out-Null
  $keyFile = Join-Path $tmp 'age.key'
  Set-Content -Path $keyFile -Value (Plain (Join-Path $dir 'age.key.dpapi')) -Encoding ascii -NoNewline
  $env:CLOUDFLARE_API_TOKEN = Plain (Join-Path $dir 'cf-token.dpapi')
  $env:CLOUDFLARE_ACCOUNT_ID = $cfg.account_id
  $env:R2_BACKUP_BUCKET = $cfg.bucket
  $env:AGE_IDENTITY_FILE = $keyFile
  $env:PATH = (Join-Path $dir 'bin') + ';' + $env:PATH
  Set-Location $cfg.repo

  foreach ($f in 'roles.sql', 'schema.sql', 'data.sql', 'counts.json') {
    $enc = Join-Path $tmp "$f.gz.age"; $gz = Join-Path $tmp "$f.gz"
    $null = Run 'pnpm' @('--filter', '@ephorax/admin', 'exec', 'wrangler', 'r2', 'object', 'get', "$($cfg.bucket)/$prefix/$f.gz.age", '--file', $enc, '--remote')
    $null = Run 'age' @('-d', '-i', $keyFile, '-o', $gz, $enc)
    $dst = if ($f -eq 'counts.json') { Join-Path $tmp $f } else { Join-Path $tmp "db\$f" }
    Gunzip $gz $dst
    Remove-Item $enc, $gz -Force
  }
  Note 'Database scaricato e decifrato'
  $null = Run 'node' @('supabase/scripts/restore-storage.ts', '--to-dir', (Join-Path $tmp 'files'))
  Note 'File scaricati e decifrati'

  $bash = Join-Path $env:ProgramFiles 'Git\bin\bash.exe'
  $env:RESTORE_PORT_SHIFT = '2000'
  $out = Run $bash @('scripts/backup/restore-check.sh', $tmp.Replace([string][char]92, '/'))
  foreach ($l in $out) { Note $l }
  $ok = $true
  Note 'ESITO: ripristino riuscito'
} catch {
  Note ('ESITO: ripristino NON riuscito. ' + $_.Exception.Message)
} finally {
  # niente in chiaro resta sul disco
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
  Remove-Item Env:CLOUDFLARE_API_TOKEN, Env:AGE_IDENTITY_FILE -ErrorAction SilentlyContinue
  $mins = [math]::Round(((Get-Date) - $started).TotalMinutes, 1)
  Note "Durata: $mins min"
  Set-Content -Path $report -Value $log -Encoding utf8
  Get-ChildItem $reports -Filter '*.txt' | Sort-Object Name -Descending | Select-Object -Skip 13 | Remove-Item -Force
}
if ($ok) { exit 0 } else { exit 1 }
