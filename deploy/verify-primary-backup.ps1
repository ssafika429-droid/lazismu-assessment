<#
  Simulasi pemutakhiran database utama pada SALINAN disposable. Tidak menyentuh lazismu_assessment.

  Jalankan dari folder repo (PowerShell, MySQL lokal 8.4.3 harus hidup):
    powershell -ExecutionPolicy Bypass -File .\deploy\verify-primary-backup.ps1 -User <akun_mysql_yang_boleh_CREATE_DATABASE>

  Yang dilakukan: baca + validasi backup -> buat database baru lz_verify_<tanggal>_<jam> (berhenti bila sudah ada)
  -> restore -> hitung baris -> migrations:reconcile (dry-run lalu --apply) -> migrate -> periksa hasil -> PASS/FAIL.
  Password hanya diminta lewat prompt, hanya hidup di variabel lingkungan proses ini, tidak disimpan/ditampilkan.
  .env tidak dibaca maupun diubah: koneksi artisan dipaksa lewat variabel lingkungan proses.
#>
param(
  [string]$User = '',
  [string]$BackupPath = 'D:\lazismu-backups\lazismu_assessment-20261211-125538.sql',
  [string]$HostName = '127.0.0.1',
  [int]$Port = 3306,
  [string]$MysqlExe = '',
  [string]$PhpExe = '',
  [string]$BackendDir = (Join-Path $PSScriptRoot '..\lazismu-backend'),
  [string]$DbName = '',
  [string]$UseExistingDb = '',
  [switch]$Apply,
  [switch]$DropAfter,
  [switch]$AllowOtherVersion,
  [switch]$AllowRemoteHost
)
$ErrorActionPreference = 'Continue'
$ProdDb = 'lazismu_assessment'
$script:EnvTmp = $null
$results = New-Object System.Collections.Generic.List[object]
function Add-Check([string]$Name, [bool]$Ok, [string]$Detail = '', [string]$Level = 'FAIL') {
  $status = if ($Ok) { 'PASS' } elseif ($Level -eq 'WARN') { 'WARN' } else { 'FAIL' }
  $results.Add([pscustomobject]@{ Status = $status; Check = $Name; Detail = $Detail })
  $color = @{ PASS = 'Green'; WARN = 'Yellow'; FAIL = 'Red' }[$status]
  Write-Host ("[{0}] {1} {2}" -f $status, $Name, $Detail) -ForegroundColor $color
}
function Remove-TempEnv { if ($script:EnvTmp -and (Test-Path -LiteralPath $script:EnvTmp)) { Remove-Item -LiteralPath $script:EnvTmp -Force -ErrorAction SilentlyContinue } }
function Stop-Run([string]$Msg) {
  Remove-TempEnv
  Write-Host "`nBERHENTI: $Msg" -ForegroundColor Red
  Write-Host 'Database asli tidak disentuh.' -ForegroundColor Red
  exit 1
}

# ---------- 0. Persiapan & keamanan target ----------
if (-not $User) { $User = Read-Host 'Akun MySQL (harus boleh CREATE DATABASE)' }
if (-not $User) { Stop-Run 'Akun MySQL kosong.' }
if (-not $AllowRemoteHost -and $HostName -notin @('127.0.0.1', 'localhost', '::1')) {
  Stop-Run "Host '$HostName' bukan lokal. Skrip ini hanya untuk MySQL lokal (pakai -AllowRemoteHost bila memang disengaja)."
}
if (-not $MysqlExe) {
  $MysqlExe = (Get-ChildItem 'C:\laragon\bin\mysql' -Recurse -Filter mysql.exe -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
}
if (-not $MysqlExe -or -not (Test-Path $MysqlExe)) { Stop-Run 'mysql.exe tidak ditemukan. Isi -MysqlExe dengan path lengkapnya.' }
if (-not $PhpExe) {
  $cmd = Get-Command php -ErrorAction SilentlyContinue
  if ($cmd) { $PhpExe = $cmd.Source } else {
    $PhpExe = (Get-ChildItem 'C:\laragon\bin\php' -Recurse -Filter php.exe -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
  }
}
if (-not $PhpExe -or -not (Test-Path $PhpExe)) { Stop-Run 'php.exe tidak ditemukan. Isi -PhpExe dengan path lengkapnya.' }
$BackendDir = (Resolve-Path $BackendDir -ErrorAction SilentlyContinue).Path
if (-not $BackendDir -or -not (Test-Path (Join-Path $BackendDir 'artisan'))) { Stop-Run 'Folder backend (berisi artisan) tidak ditemukan. Isi -BackendDir.' }
if (Test-Path (Join-Path $BackendDir 'bootstrap\cache\config.php')) {
  Stop-Run 'bootstrap\cache\config.php ada (config ter-cache) sehingga pengaturan koneksi sementara akan diabaikan. Jalankan "php artisan config:clear" lalu ulangi.'
}

if ($UseExistingDb) { $DbName = $UseExistingDb } elseif (-not $DbName) { $DbName = 'lz_verify_' + (Get-Date -Format 'yyyyMMdd_HHmmss') }
if ($DbName -ieq $ProdDb -or $DbName -notmatch '^lz_verify_\d{8}_\d{6}$') {
  Stop-Run "Nama database disposable harus berpola lz_verify_YYYYMMDD_HHMMSS dan bukan $ProdDb."
}

$secure = Read-Host "Password akun '$User' (tidak ditampilkan)" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
$env:MYSQL_PWD = $plain

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("lz-verify-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)
$created = $false
$envNames = 'DB_CONNECTION', 'DB_HOST', 'DB_PORT', 'DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD', 'DB_URL', 'CACHE_STORE', 'SESSION_DRIVER', 'QUEUE_CONNECTION'

function Q([string]$Sql, [string]$Db = '') {
  $a = @("--host=$HostName", "--port=$Port", "--user=$User", '--batch', '--skip-column-names', '--default-character-set=utf8mb4')
  if ($Db) { $a += "--database=$Db" }
  $a += @('-e', $Sql)
  $o = & $MysqlExe @a 2>&1
  if ($LASTEXITCODE -ne 0) { throw ("MySQL gagal: " + (($o | ForEach-Object { "$_" }) -join ' ')) }
  # Koma di depan WAJIB: tanpa itu hasil satu baris "diratakan" menjadi string, dan (Q ...)[0] hanya mengambil karakter pertamanya.
  return ,@($o | ForEach-Object { "$_" })
}
function Artisan([string[]]$ArgList) {
  Push-Location $BackendDir
  try {
    $o = & $PhpExe artisan @ArgList '--env=lzverify' 2>&1
    $code = $LASTEXITCODE
  } finally { Pop-Location }
  return [pscustomobject]@{ Code = $code; Output = @($o | ForEach-Object { "$_" }) }
}
function Snapshot([string]$Db) {
  $snap = [ordered]@{}
  $tables = Q "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA='$Db' AND TABLE_TYPE='BASE TABLE' ORDER BY 1"
  foreach ($t in $tables) {
    $hasId = (Q "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='$Db' AND TABLE_NAME='$t' AND COLUMN_NAME='id' AND DATA_TYPE IN ('int','bigint','smallint','mediumint','tinyint')" )[0] -eq '1'
    if ($hasId) {
      $r = (Q ('SELECT COUNT(*), COALESCE(SUM(id),0), COALESCE(MAX(id),0) FROM `' + $t + '`') $Db)[0] -split "`t"
      $snap[$t] = @{ Count = [int64]$r[0]; SumId = [decimal]$r[1]; MaxId = [decimal]$r[2]; HasId = $true }
    } else {
      $snap[$t] = @{ Count = [int64](Q ('SELECT COUNT(*) FROM `' + $t + '`') $Db)[0]; HasId = $false }
    }
  }
  return $snap
}

try {
  Write-Host "Target: ${HostName}:$Port | akun: $User | database disposable: $DbName (database asli '$ProdDb' tidak akan disentuh)`n"

  # ---------- 1-2. Backup: ada, tidak kosong, aman, lengkap (dilewati bila memakai salinan yang sudah ada) ----------
  if (-not $UseExistingDb) {
  if (-not (Test-Path -LiteralPath $BackupPath -PathType Leaf)) { Stop-Run "File backup tidak ditemukan: $BackupPath" }
  $fi = Get-Item -LiteralPath $BackupPath
  Add-Check 'Backup ada dan tidak kosong' ($fi.Length -gt 0) ("{0:N0} byte" -f $fi.Length)
  if ($fi.Length -le 0) { Stop-Run 'File backup kosong.' }

  $san = Join-Path $tmp 'restore.sql'
  $sr = New-Object IO.StreamReader($BackupPath, [Text.Encoding]::UTF8, $true)
  $sw = New-Object IO.StreamWriter($san, $false, $utf8)
  $enc = $null; $nCreate = 0; $nInsert = 0; $footer = $false; $dropped = 0; $qualified = 0; $privStmt = 0; $first = $true
  $reSkip = '(?i)^\s*(/\*!\d+\s+)?((DROP|CREATE|ALTER)\s+DATABASE\b|USE\s+`?[A-Za-z0-9_]+`?\s*;)'
  $rePriv = '(?i)^\s*(GRANT\b|REVOKE\b|CREATE\s+USER\b|ALTER\s+USER\b|DROP\s+USER\b|SET\s+PASSWORD\b)'
  $reQual = '(?i)`' + $ProdDb + '`\s*\.'
  try {
    while ($null -ne ($line = $sr.ReadLine())) {
      if ($first) { $enc = $sr.CurrentEncoding.WebName; $first = $false }
      if ($line -match $reSkip) { $dropped++; continue }
      if ($line -match $rePriv) { $privStmt++ }
      if ($line -match $reQual) { $qualified++ }
      if ($line -match '^\s*CREATE TABLE\b') { $nCreate++ }
      elseif ($line -match '^\s*INSERT INTO\b') { $nInsert++ }
      elseif ($line -match 'Dump completed') { $footer = $true }
      $sw.Write($line); $sw.Write("`n")
    }
  } finally { $sr.Dispose(); $sw.Dispose() }
  Add-Check 'Backup terbaca sebagai teks (encoding)' ($null -ne $enc) "encoding=$enc"
  Add-Check 'Backup memuat CREATE TABLE' ($nCreate -gt 0) "$nCreate tabel, $nInsert perintah INSERT"
  Add-Check 'Backup lengkap (footer "Dump completed")' $footer 'file mungkin terpotong bila tidak ada' 'FAIL'
  Add-Check 'Tidak ada GRANT/CREATE USER dalam backup' ($privStmt -eq 0) "$privStmt baris"
  Add-Check 'Tidak ada nama database asli tersisa (`lazismu_assessment`.)' ($qualified -eq 0) "$qualified baris"
  Write-Host "  Baris USE/CREATE|DROP DATABASE yang dibuang dari salinan restore: $dropped (agar restore tidak mengarah ke database asli)"
  if (($nCreate -eq 0) -or ($privStmt -gt 0) -or ($qualified -gt 0) -or (-not $footer)) { Stop-Run 'Backup tidak lolos pemeriksaan keamanan/kelengkapan; restore tidak dijalankan.' }

  }

  # ---------- 3. Server & database disposable ----------
  $ver = (Q 'SELECT VERSION()')[0]
  if ($ver -isnot [string] -or $ver -notmatch '^\d+\.\d+\.\d+') { Stop-Run "Versi MySQL tidak terbaca sebagai string utuh (didapat: '$ver')." }
  $verOk = $ver -like '8.4.*'
  Add-Check 'Versi MySQL 8.4.x' ($verOk -or $AllowOtherVersion) "versi=$ver" 'FAIL'
  if (-not $verOk -and -not $AllowOtherVersion) { Stop-Run "MySQL bukan 8.4.x ($ver). Gunakan -AllowOtherVersion hanya bila sengaja." }

  $exists = (Q "SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='$DbName'")[0]
  if ($UseExistingDb) {
    if ($exists -ne '1') { Stop-Run "Database disposable $DbName tidak ada; tidak membuat yang baru." }
    Add-Check 'Memakai database disposable yang sudah ada (tidak dibuat/dihapus/ditimpa)' $true $DbName
  } else {
    if ($exists -ne '0') { Stop-Run "Database $DbName sudah ada. Tidak ditimpa." }
    Q ('CREATE DATABASE `' + $DbName + '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci') | Out-Null
    $created = $true
    Add-Check 'Database disposable dibuat' $true $DbName
  }

  # ---------- 4. Restore (dilewati bila memakai salinan yang sudah ada) ----------
  if (-not $UseExistingDb) {
  $errf = Join-Path $tmp 'restore.err'; $outf = Join-Path $tmp 'restore.out'
  $p = Start-Process -FilePath $MysqlExe -ArgumentList @("--host=$HostName", "--port=$Port", "--user=$User", '--default-character-set=utf8mb4', "--database=$DbName") `
        -RedirectStandardInput $san -RedirectStandardError $errf -RedirectStandardOutput $outf -Wait -PassThru -NoNewWindow
  $errTxt = if (Test-Path $errf) { (Get-Content $errf -Raw) } else { '' }
  Add-Check 'Restore berhasil' ($p.ExitCode -eq 0) $(if ($p.ExitCode -ne 0) { "exit=$($p.ExitCode): " + ($errTxt -replace '\s+', ' ').Trim() } else { '' })
  if ($p.ExitCode -ne 0) { Stop-Run 'Restore gagal; pengujian dihentikan (database disposable dibiarkan untuk diperiksa).' }

  }

  # ---------- 5. Jumlah baris sebelum migrasi ----------
  $pre = Snapshot $DbName
  Add-Check 'Jumlah tabel hasil restore = 22 (laporan sumber)' ($pre.Count -eq 22) "ditemukan $($pre.Count)" 'WARN'
  $fk = (Q "SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA='$DbName' AND CONSTRAINT_TYPE='FOREIGN KEY'")[0]
  $ck = (Q "SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA='$DbName' AND CONSTRAINT_TYPE='CHECK'")[0]
  Add-Check 'FK=31 dan CHECK=9 (laporan sumber)' (($fk -eq '31') -and ($ck -eq '9')) "FK=$fk CHECK=$ck" 'WARN'
  $important = 'users', 'roles', 'employees', 'assessments', 'indicators', 'assessment_types'
  $expected = @{ users = 3; employees = 7; assessments = 4; indicators = 14; assessment_types = 3 }
  Write-Host "`nJumlah baris (hanya angka) - hasil restore, sebelum migrasi:"
  foreach ($t in $important) { Write-Host ("  {0,-18} {1}" -f $t, $(if ($pre.Contains($t)) { $pre[$t].Count } else { 'TABEL TIDAK ADA' })) }
  foreach ($k in $expected.Keys) {
    $got = if ($pre.Contains($k)) { $pre[$k].Count } else { -1 }
    Add-Check "Salinan $k = $($expected[$k]) baris (identik dengan database asli, diverifikasi pengguna)" ($got -eq $expected[$k]) "ditemukan $got"
  }

  # ---------- 6. Reconcile + migrate (hanya pada disposable) ----------
  # Isolasi konfigurasi Laravel: .env aktif TIDAK dibaca/diubah. Berkas sementara .env.lzverify dimuat lewat --env=lzverify
  # (Laravel memakainya menggantikan .env), sehingga password kosong, DB_SOCKET kosong, dan tanda kutip tidak bermasalah.
  # Variabel DB_* pada proses dikosongkan agar tidak menimpa berkas itu. Berkas dihapus di akhir (juga saat berhenti/galat).
  $saved = @{}
  foreach ($n in $envNames) { $saved[$n] = [Environment]::GetEnvironmentVariable($n, 'Process'); [Environment]::SetEnvironmentVariable($n, $null, 'Process') }
  $envTmpPath = Join-Path $BackendDir '.env.lzverify'
  if (Test-Path -LiteralPath $envTmpPath) { Stop-Run "$envTmpPath sudah ada (sisa proses lain?). Tidak ditimpa; periksa lalu hapus manual." }
  function ConvertTo-DotenvValue([string]$v) { "'" + (($v -replace '\\', '\\') -replace "'", "\'") + "'" }
  $kb = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($kb)
  $envLines = @(
    'APP_NAME=lzverify', 'APP_ENV=lzverify', 'APP_DEBUG=false', ('APP_KEY=base64:' + [Convert]::ToBase64String($kb)), 'LOG_CHANNEL=null',
    'CACHE_STORE=array', 'SESSION_DRIVER=array', 'QUEUE_CONNECTION=sync',
    'DB_CONNECTION=mysql', ('DB_HOST=' + (ConvertTo-DotenvValue $HostName)), "DB_PORT=$Port", ('DB_DATABASE=' + (ConvertTo-DotenvValue $DbName)),
    ('DB_USERNAME=' + (ConvertTo-DotenvValue $User)), ('DB_PASSWORD=' + (ConvertTo-DotenvValue $plain)), 'DB_SOCKET=', 'DB_URL='
  )
  [IO.File]::WriteAllText($envTmpPath, (($envLines -join "`n") + "`n"), $utf8)
  $script:EnvTmp = $envTmpPath

  # Pemeriksaan konfigurasi lewat berkas PHP (bukan tinker/--execute) agar tidak ada masalah tanda kutip di PowerShell 5.1.
  $chkPhp = Join-Path $tmp 'laravel-check.php'
  $baseFwd = ($BackendDir -replace '\\', '/') -replace "'", "\'"
  $chkCode = @'
<?php
$base = '__BASE__';
require $base . '/vendor/autoload.php';
$app = require $base . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$c = config('database.connections.mysql');
$r = null;
try {
  $r = Illuminate\Support\Facades\DB::connection()->selectOne('select database() as d, version() as v');
  $ok = 'OK';
} catch (Throwable $e) { $ok = 'FAIL ' . get_class($e) . ': ' . $e->getMessage(); }
echo 'CHK|env=' . app()->environment() . '|default=' . config('database.default') . '|host=' . $c['host'] . '|port=' . $c['port'] . '|db=' . $c['database'] . '|user=' . $c['username']
  . '|socket=[' . ($c['unix_socket'] ?? '') . ']|url=[' . ($c['url'] ?? '') . ']|pwlen=' . strlen((string) $c['password'])
  . '|cur_db=' . ($r->d ?? '') . '|ver=' . ($r->v ?? '') . '|conn=' . $ok . "\n";
'@
  [IO.File]::WriteAllText($chkPhp, $chkCode.Replace('__BASE__', $baseFwd), $utf8)
  $chkOut = @(& $PhpExe $chkPhp '--env=lzverify' 2>&1 | ForEach-Object { "$_" })
  $chkLine = ($chkOut | Where-Object { $_ -like 'CHK|*' } | Select-Object -First 1)
  $kv = @{}
  if ($chkLine) { foreach ($part in ($chkLine -split '\|' | Select-Object -Skip 1)) { $ix = $part.IndexOf('='); if ($ix -gt 0) { $kv[$part.Substring(0, $ix)] = $part.Substring($ix + 1) } } }
  $cfgOk = ($kv.Count -gt 0) -and ($kv['env'] -eq 'lzverify') -and ($kv['default'] -eq 'mysql') -and ($kv['host'] -eq $HostName) -and ($kv['port'] -eq "$Port") `
    -and ($kv['db'] -eq $DbName) -and ($kv['user'] -eq $User) -and ($kv['socket'] -eq '[]') -and ($kv['url'] -eq '[]') -and ($kv['pwlen'] -eq "$($plain.Length)") `
    -and ($kv['cur_db'] -eq $DbName) -and ($kv['conn'] -eq 'OK')
  if ($kv.Count -gt 0) {
    Write-Host ("  Laravel: env={0} host={1} port={2} db={3} user={4} socket={5} url={6} panjang-password={7} koneksi={8}" -f $kv['env'], $kv['host'], $kv['port'], $kv['db'], $kv['user'], $kv['socket'], $kv['url'], $kv['pwlen'], $kv['conn'])
  } else { $chkOut | Select-Object -First 4 | ForEach-Object { Write-Host "  $_" } }
  Add-Check 'Laravel memakai host/port/database/user/password/socket disposable (terisolasi dari .env aktif) dan terhubung' $cfgOk ''
  if (-not $cfgOk) { Stop-Run 'Konfigurasi/koneksi Laravel tidak sesuai target disposable; reconcile/migrate TIDAK dijalankan.' }

  # Migrasi pembuat tabel yang BOLEH tetap Pending bila tabelnya memang belum ada (dibuat oleh `migrate`, bukan direkonsiliasi).
  $tableMap = @{
    '0001_01_01_000001_create_cache_table'                              = @('cache', 'cache_locks')
    '0001_01_01_000002_create_jobs_table'                               = @('jobs', 'job_batches', 'failed_jobs')
    '2026_11_19_000001_create_questions_table'                          = @('questions')
    '2026_11_19_000002_create_question_versions_table'                  = @('question_versions')
    '2026_11_19_000003_create_question_bank_configurations_table'       = @('question_bank_configurations')
    '2026_11_19_000004_create_question_bank_configuration_items_table'  = @('question_bank_configuration_items')
    '2026_11_19_000005_create_assessment_question_snapshots_table'      = @('assessment_question_snapshots')
    '2026_11_19_000006_create_assessment_answers_table'                 = @('assessment_answers')
  }
  $dry = Artisan @('migrations:reconcile')
  Write-Host "`n--- migrations:reconcile (dry-run) ---"; $dry.Output | ForEach-Object { Write-Host "  $_" }
  $blockedLines = @($dry.Output | Where-Object { $_ -match 'DIBIARKAN\s*:' })
  $planLines = @($dry.Output | Where-Object { $_ -match 'akan dicatat\s*:' })
  $bad = @(); $clean = @()
  foreach ($l in $blockedLines) {
    $m = [regex]::Match($l, 'DIBIARKAN\s*:\s*(\S+)\s+\(tabel (\S+) tidak ada\)')
    if (-not $m.Success -or -not $tableMap.ContainsKey($m.Groups[1].Value)) { $bad += $l.Trim(); continue }
    $mname = $m.Groups[1].Value
    $present = @($tableMap[$mname] | Where-Object { (Q "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='$DbName' AND TABLE_NAME='$_'")[0] -ne '0' })
    if ($present.Count -gt 0) { $bad += "$mname : sebagian tabel sudah ada ($($present -join ','))" } else { $clean += $mname }
  }
  # exit 1 dari reconcile berarti "ada yang dibiarkan"; itu wajar HANYA bila semuanya murni "tabel belum ada" (dibuat oleh migrate).
  $dryOk = ($bad.Count -eq 0) -and (($dry.Code -eq 0) -or (($dry.Code -eq 1) -and ($blockedLines.Count -gt 0)))
  Add-Check 'migrations:reconcile dry-run: yang dibiarkan hanya migrasi pembuat tabel yang tabelnya memang belum ada' $dryOk ("exit=$($dry.Code); dibiarkan Pending=$($clean.Count); akan dicatat=$($planLines.Count); bermasalah=$($bad.Count)")
  if ($bad.Count -gt 0) { $bad | ForEach-Object { Write-Host "  MASALAH: $_" -ForegroundColor Red } }
  if (-not $dryOk) { Stop-Run 'Dry-run reconcile menemukan ketidaksesuaian skema nyata (bukan sekadar tabel belum ada); migrate tidak dijalankan.' }

  $parentOk = $true; $parentInfo = @()
  foreach ($pt in 'users', 'assessment_types', 'indicators', 'assessments') {
    $ty = (Q "SELECT COALESCE(MAX(COLUMN_TYPE),'-') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='$DbName' AND TABLE_NAME='$pt' AND COLUMN_NAME='id'")[0]
    $parentInfo += "$pt.id=$ty"; if ($ty -notlike 'bigint*unsigned*') { $parentOk = $false }
  }
  Add-Check 'Tabel induk FK ada dan id bertipe bigint unsigned (cocok dengan FK migrasi)' $parentOk ($parentInfo -join ', ')
  if (-not $parentOk) { Stop-Run 'Tabel induk FK tidak cocok; migrate tidak dijalankan.' }

  # migrate --pretend: rencana DDL tanpa mengubah apa pun.
  $pr = Artisan @('migrate', '--pretend', '--force')
  $prText = ($pr.Output -join "`n")
  $names = @($pr.Output | ForEach-Object { [regex]::Match($_, '^\s*(\d{4}_\d{2}_\d{2}_\d{6}_[A-Za-z0-9_]+)') } | Where-Object { $_.Success } | ForEach-Object { $_.Groups[1].Value })
  $sorted = [string[]]@($names); [Array]::Sort($sorted, [StringComparer]::Ordinal)
  $orderOk = (($names.Count -eq 0) -and ($prText -match 'Nothing to migrate')) -or (($names.Count -gt 0) -and (($names -join ',') -eq ($sorted -join ',')))
  $notPlanned = @($clean | Where-Object { $names -notcontains $_ })
  $destr = @($pr.Output | Where-Object { $_ -match '(?i)\b(drop\s+(table|column|database|index|foreign|primary)|truncate|delete\s+from|rename\s+table|update\s+`)' })
  # Batas pretend: migrasi koreksi CHECK membaca tabel yang baru dibuat migrasi sebelumnya; pada pretend tabel itu belum ada.
  $pretendLimit = ($pr.Code -ne 0) -and ($prText -match 'correct_question_bank_check_constraints') -and ($prText -match 'is missing')
  $pretendOk = (($pr.Code -eq 0) -or $pretendLimit) -and $orderOk -and ($notPlanned.Count -eq 0) -and ($destr.Count -eq 0)
  Write-Host "`n--- migrate --pretend: urutan migrasi ---"; $names | ForEach-Object { Write-Host "  $_" }
  $stmt = @($pr.Output | Where-Object { $_ -match '(?i)\b(create table|alter table)\b' }).Count
  Add-Check 'migrate --pretend: urutan benar, 8 migrasi pembuat tabel terjadwal, tidak ada DROP/TRUNCATE/DELETE/UPDATE' $pretendOk "migrasi=$($names.Count) DDL=$stmt tidakTerjadwal=$($notPlanned.Count) destruktif=$($destr.Count) exit=$($pr.Code)"
  if ($pretendLimit) { Add-Check 'Batas pretend: 3 migrasi terakhir (koreksi CHECK, sda_conclusion, Promosi Manager) tidak bisa dipratinjau' $false 'butuh tabel yang dibuat migrasi sebelumnya; divalidasi lewat -Apply pada disposable' 'WARN' }
  if (-not $pretendOk) { Stop-Run 'Rencana migrate --pretend tidak aman/tidak sesuai; migrate tidak dijalankan.' }

  if (-not $Apply) {
    Write-Host "`nTahap dry-run + pretend selesai. migrate TIDAK dijalankan (tambahkan -Apply untuk menjalankannya pada disposable)." -ForegroundColor Yellow
  } else {
  if ($planLines.Count -gt 0) { Stop-Run 'Ada migrasi yang perlu dicatat lewat reconcile --apply (butuh konfirmasi interaktif); itu bukan skenario yang diharapkan di sini. Periksa dulu, migrate tidak dijalankan.' }
  Write-Host "`nTidak ada migrasi yang perlu dicatat oleh reconcile (hanya 3 yang sudah tercatat). Langsung migrate pada disposable." -ForegroundColor Cyan

  $mig = Artisan @('migrate', '--force')
  Write-Host "`n--- migrate ---"; $mig.Output | ForEach-Object { Write-Host "  $_" }
  Add-Check 'php artisan migrate' ($mig.Code -eq 0) "exit=$($mig.Code)"
  $st = Artisan @('migrate:status')
  $pending = @($st.Output | Where-Object { $_ -match 'Pending' }).Count
  $ran = @($st.Output | Where-Object { $_ -match '\bRan\b' }).Count
  Add-Check 'Seluruh 16 migrasi Ran, tidak ada Pending' (($pending -eq 0) -and ($ran -eq 16)) "Ran=$ran Pending=$pending"
  foreach ($n in $envNames) { [Environment]::SetEnvironmentVariable($n, $saved[$n], 'Process') }

  # ---------- 7. Pemeriksaan hasil ----------
  $post = Snapshot $DbName
  $lost = @()
  foreach ($tb in $pre.Keys) {
    if (-not $post.Contains($tb)) { $lost += "$tb (tabel hilang)"; continue }
    if ($post[$tb].Count -lt $pre[$tb].Count) { $lost += "$tb (baris $($pre[$tb].Count) -> $($post[$tb].Count))"; continue }
    if ($pre[$tb].HasId -and $post[$tb].HasId -and $pre[$tb].Count -gt 0) {
      $r = (Q ('SELECT COUNT(*), COALESCE(SUM(id),0) FROM `' + $tb + '` WHERE id <= ' + $pre[$tb].MaxId) $DbName)[0] -split "`t"
      if (([int64]$r[0] -ne $pre[$tb].Count) -or ([decimal]$r[1] -ne $pre[$tb].SumId)) { $lost += "$tb (kumpulan id berubah)" }
    }
  }
  Add-Check 'Data lama tidak hilang (jumlah baris dan kumpulan id per tabel)' ($lost.Count -eq 0) ($lost -join '; ')
  Write-Host "`nJumlah baris sebelum -> sesudah migrasi:"
  foreach ($tb in $important) {
    if ($pre.Contains($tb) -and $post.Contains($tb)) { Write-Host ("  {0,-18} {1} -> {2}" -f $tb, $pre[$tb].Count, $post[$tb].Count) }
  }

  $types = Q 'SELECT code FROM assessment_types ORDER BY code' $DbName
  $want = 'PROMOSI_KADIV', 'PROMOSI_MANAGER', 'REKRUTMEN', 'STUDI_KONTRAK'
  $typesOk = ($types.Count -eq 4) -and (@($want | Where-Object { $types -notcontains $_ }).Count -eq 0)
  Add-Check 'Empat jenis asesmen tersedia (termasuk PROMOSI_MANAGER)' $typesOk ($types -join ', ')

  # Skema vs acuan: memakai queries.json + compare-schema.mjs yang sudah ada
  $insp = Join-Path $PSScriptRoot 'db-inspect'
  $node = Get-Command node -ErrorAction SilentlyContinue
  if ((Test-Path (Join-Path $insp 'queries.json')) -and $node) {
    $outDir = Join-Path $tmp 'inspect'; New-Item -ItemType Directory -Path $outDir | Out-Null
    $queries = Get-Content (Join-Path $insp 'queries.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($q in $queries.PSObject.Properties) {
      $lines = Q $q.Value $DbName
      [IO.File]::WriteAllLines((Join-Path $outDir "$($q.Name).tsv"), [string[]]$lines, $utf8)
    }
    $tl = [IO.File]::ReadAllLines((Join-Path $outDir 'tables.tsv')) | ForEach-Object { ($_ -split "`t")[0] } | Where-Object { $_ }
    $rc = foreach ($tb in $tl) { "$tb`t$((Q ('SELECT COUNT(*) FROM `' + $tb + '`') $DbName)[0])" }
    [IO.File]::WriteAllLines((Join-Path $outDir 'rowcounts.tsv'), [string[]]$rc, $utf8)
    $cmp = & $node.Source (Join-Path $insp 'compare-schema.mjs') $outDir 2>&1
    $cmpCode = $LASTEXITCODE
    Write-Host "`n--- compare-schema ---"; $cmp | ForEach-Object { Write-Host "  $_" }
    Add-Check 'Skema sesuai acuan (KURANG/BEDA = 0)' ($cmpCode -eq 0) "exit=$cmpCode"
  } else {
    Add-Check 'Skema sesuai acuan' $false 'node atau deploy\db-inspect tidak ditemukan; periksa manual' 'FAIL'
  }
  }
}
catch {
  Add-Check 'Skrip berjalan tanpa galat' $false ($_.Exception.Message -replace '\s+', ' ')
}
finally {
  Remove-TempEnv
  foreach ($n in $envNames) { [Environment]::SetEnvironmentVariable($n, $null, 'Process') }
  $env:MYSQL_PWD = $null
  if ($DropAfter -and $created -and $DbName -match '^lz_verify_\d{8}_\d{6}$' -and $DbName -ne $ProdDb) {
    $env:MYSQL_PWD = $plain
    try { Q ('DROP DATABASE `' + $DbName + '`') | Out-Null; Write-Host "Database disposable $DbName dihapus (-DropAfter)." } catch { Write-Host "Gagal menghapus ${DbName}: $($_.Exception.Message)" -ForegroundColor Yellow }
    $env:MYSQL_PWD = $null
  }
  $plain = $null
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

# ---------- 8. Ringkasan ----------
Write-Host "`n================ RINGKASAN ================"
$results | ForEach-Object { Write-Host ("{0,-5} {1}" -f $_.Status, $_.Check) -ForegroundColor $(@{ PASS = 'Green'; WARN = 'Yellow'; FAIL = 'Red' }[$_.Status]) }
$fails = @($results | Where-Object { $_.Status -eq 'FAIL' }).Count
$warns = @($results | Where-Object { $_.Status -eq 'WARN' }).Count
if ($fails -eq 0) { Write-Host "`nHASIL: PASS ($warns peringatan)" -ForegroundColor Green } else { Write-Host "`nHASIL: FAIL ($fails gagal, $warns peringatan)" -ForegroundColor Red }
Write-Host "Database disposable: $DbName $(if ($DropAfter) { '(dihapus)' } else { '(dibiarkan; hapus manual bila sudah selesai: DROP DATABASE `' + $DbName + '`;)' })"
Write-Host "Database asli '$ProdDb' tidak disentuh. Tidak ada commit/push, .env tidak diubah."
exit $(if ($fails -eq 0) { 0 } else { 1 })
