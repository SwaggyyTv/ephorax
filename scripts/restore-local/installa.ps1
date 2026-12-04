# D-70 (Andrea 04/12/2026): installa la prova di ripristino mensile sul PC di Andrea. Si lancia UNA volta, da Andrea.
#  - chiave privata age e token Cloudflare (solo lettura su R2) protetti con DPAPI dell'utente Windows
#    (ConvertFrom-SecureString senza chiave = DPAPI): restano solo su questo PC, mai su GitHub, Cloudflare o Supabase;
#  - impostazioni in %LOCALAPPDATA%\Ephorax\restore\config.json (niente segreti);
#  - attività pianificata "Ephorax\Prova di ripristino": il giorno 2 di ogni mese alle 10:00, solo con l'utente collegato
#    (Docker Desktop gira nella sessione dell'utente).
# Uso (PowerShell, dalla cartella del repository):
#   powershell -ExecutionPolicy Bypass -File scripts\restore-local\installa.ps1 -AgeKeyFile C:\percorso\age.key -Bucket <bucket R2> -AccountId <account Cloudflare>
# Il token Cloudflare lo chiede lo script (non si vede mentre lo scrivi). Con -Ora fa subito una prova.
param(
  [Parameter(Mandatory = $true)][string]$AgeKeyFile,
  [Parameter(Mandatory = $true)][string]$Bucket,
  [Parameter(Mandatory = $true)][string]$AccountId,
  [switch]$Ora
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$dir = Join-Path $env:LOCALAPPDATA 'Ephorax\restore'
New-Item -ItemType Directory -Force -Path $dir | Out-Null

# chiave age: si legge la riga AGE-SECRET-KEY e si salva cifrata con DPAPI
$key = (Get-Content -Raw -Path $AgeKeyFile).Trim()
if ($key -notmatch 'AGE-SECRET-KEY-') { throw "Il file $AgeKeyFile non contiene una chiave privata age (AGE-SECRET-KEY-...)." }
ConvertTo-SecureString -String $key -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -Path (Join-Path $dir 'age.key.dpapi') -Encoding ascii
$key = $null

$token = Read-Host -AsSecureString 'Token Cloudflare (solo lettura R2)'
$token | ConvertFrom-SecureString | Set-Content -Path (Join-Path $dir 'cf-token.dpapi') -Encoding ascii

@{ repo = $repo; bucket = $Bucket; account_id = $AccountId } | ConvertTo-Json | Set-Content -Path (Join-Path $dir 'config.json') -Encoding utf8

# pnpm senza installazione globale: piccolo pnpm.cmd che passa da npx (versione del repository)
$pm = ((Get-Content -Raw (Join-Path $repo 'package.json')) | ConvertFrom-Json).packageManager
$bin = Join-Path $dir 'bin'
New-Item -ItemType Directory -Force -Path $bin | Out-Null
Set-Content -Path (Join-Path $bin 'pnpm.cmd') -Encoding ascii -Value "@echo off`r`nnpx -y $pm %*"

$script = Join-Path $repo 'scripts\restore-local\ripristino-mensile.ps1'
$tr = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$script`""
schtasks.exe /Create /F /TN 'Ephorax\Prova di ripristino' /SC MONTHLY /D 2 /ST 10:00 /IT /RL LIMITED /TR $tr | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Attività pianificata non creata.' }

Write-Host "Fatto. Chiavi protette in $dir; attività 'Ephorax\Prova di ripristino' il 2 di ogni mese alle 10:00."
Write-Host "Ora puoi cancellare il file $AgeKeyFile (tienine una copia offline, es. nel gestore delle password)."
if ($Ora) { & $script }
