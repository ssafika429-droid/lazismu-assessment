<#
Pemeriksaan database BACA-SAJA (hanya SELECT). Tidak mengubah apa pun di database.
- Memakai akun aplikasi (BUKAN root). Password diminta saat dijalankan, tidak disimpan di berkas/riwayat.
- Hasil: berkas .tsv berisi struktur tabel dan JUMLAH/ringkasan saja (tanpa nama, email, hash password, atau isi asesmen).
Pemakaian (PowerShell, dari folder deploy\db-inspect):
  .\inspect-db.ps1 -User nama_akun_aplikasi
  # atau ambil akun+password aplikasi dari .env tanpa menampilkannya (hanya DB_HOST/DB_PORT/DB_USERNAME/DB_PASSWORD yang dibaca;
  # nama database TIDAK diambil dari .env, selalu lewat -Database):
  .\inspect-db.ps1 -EnvFile ..\..\lazismu-backend\.env -Database lazismu_assessment
  # opsi: -Database lazismu_assessment -HostName 127.0.0.1 -Port 3306 -MysqlExe "C:\laragon\bin\mysql\...\bin\mysql.exe" -OutDir .\hasil
Lalu: node compare-schema.mjs .\hasil
#>
param(
  [string]$User = '',
  [string]$EnvFile = '',
  [string]$Database = 'lazismu_assessment',
  [string]$HostName = '127.0.0.1',
  [int]$Port = 3306,
  [string]$MysqlExe = '',
  [string]$OutDir = ''
)
$ErrorActionPreference = 'Stop'
$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
if (-not $OutDir) { $OutDir = Join-Path $ScriptDir 'hasil' }
$envPassword = $null
if ($EnvFile) {
  if (-not (Test-Path $EnvFile)) { throw "Berkas env tidak ditemukan: $EnvFile" }
  $map = @{}
  foreach ($line in (Get-Content $EnvFile)) {
    if ($line -match '^\s*(DB_HOST|DB_PORT|DB_USERNAME|DB_PASSWORD)\s*=\s*(.*)$') { $map[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'") }
  }
  if (-not $User -and $map['DB_USERNAME']) { $User = $map['DB_USERNAME'] }
  if (-not $PSBoundParameters.ContainsKey('HostName') -and $map['DB_HOST']) { $HostName = $map['DB_HOST'] }
  if (-not $PSBoundParameters.ContainsKey('Port') -and $map['DB_PORT']) { $Port = [int]$map['DB_PORT'] }
  $envPassword = $map['DB_PASSWORD']
}
if (-not $User) { throw 'Isi -User, atau pakai -EnvFile.' }
if ($User -ieq 'root') { throw 'Jangan memakai root. Pakai akun aplikasi (DB_USERNAME) atau akun baca-saja.' }
if (-not $MysqlExe) {
  $MysqlExe = (Get-ChildItem 'C:\laragon\bin\mysql' -Recurse -Filter mysql.exe -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
}
if (-not $MysqlExe -or -not (Test-Path $MysqlExe)) { throw 'mysql.exe tidak ditemukan. Isi -MysqlExe dengan path lengkapnya.' }

$queries = Get-Content (Join-Path $ScriptDir 'queries.json') -Raw -Encoding UTF8 | ConvertFrom-Json
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
if ($null -ne $envPassword) {
  $env:MYSQL_PWD = $envPassword
} else {
  $secure = Read-Host "Password untuk akun '$User'" -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  $env:MYSQL_PWD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
}
Write-Host "Akun: $User | Server: ${HostName}:$Port | Database: $Database (hanya SELECT, sesi READ ONLY)"
$utf8 = New-Object System.Text.UTF8Encoding($false)

# Tulis baris ke berkas. Aman untuk hasil kosong atau $null: WriteAllLines menolak $null
# ("Value cannot be null"), dan `$x = if (...) { @() }` atau `$x = foreach (...)` tanpa isi menghasilkan $null.
function Write-Lines([string]$Path, $Lines) {
  $list = New-Object 'System.Collections.Generic.List[string]'
  foreach ($line in @($Lines)) {
    if ($null -ne $line) { $list.Add([string]$line) }
  }
  [IO.File]::WriteAllLines($Path, $list.ToArray(), $utf8)
}

# Mengembalikan $null bila perintah GAGAL; array (boleh kosong) bila berhasil.
function Invoke-Sql([string]$sql) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'   # stderr mysql.exe (peringatan) tidak boleh menjadi galat fatal
  try {
    $o = & $MysqlExe "--host=$HostName" "--port=$Port" "--user=$User" '--batch' '--skip-column-names' `
          '--default-character-set=utf8mb4' '--init-command=SET SESSION TRANSACTION READ ONLY' `
          "--database=$Database" '-e' $sql 2>&1
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
  if ($code -ne 0) { return $null }
  $rows = @($o | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] })
  return ,$rows
}

try {
  if ($null -eq (Invoke-Sql 'select 1')) { throw 'Tidak bisa terhubung (periksa akun/password/host/port).' }
  foreach ($p in $queries.PSObject.Properties) {
    $res = Invoke-Sql $p.Value
    $lines = @()
    if ($null -ne $res) { $lines = @($res) }
    Write-Lines (Join-Path $OutDir "$($p.Name).tsv") $lines
    Write-Host ("{0,-24} {1} baris{2}" -f $p.Name, $lines.Count, $(if ($null -eq $res) { '  (gagal/tidak ada tabel)' } else { '' }))
  }
  $tables = @([IO.File]::ReadAllLines((Join-Path $OutDir 'tables.tsv')) | ForEach-Object { ($_ -split "`t")[0] } | Where-Object { $_ })
  $counts = @()
  foreach ($t in $tables) {
    $c = Invoke-Sql ('select count(*) from `' + $t + '`')
    $value = if ($null -eq $c -or @($c).Count -eq 0) { '' } else { @($c)[0] }
    $counts += "$t`t$value"
  }
  Write-Lines (Join-Path $OutDir 'rowcounts.tsv') $counts
  Write-Host "Selesai. Hasil di: $OutDir"
}
finally {
  Remove-Item Env:\MYSQL_PWD -ErrorAction SilentlyContinue
}
