Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$pkg = Get-Content -LiteralPath (Join-Path $root 'package.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$version = 'v' + $pkg.version.Substring(0,3)
$base = (Resolve-Path -LiteralPath (Join-Path $root "releases\$version")).Path
$report = (Resolve-Path -LiteralPath (Join-Path $root "reports\$version")).Path
$verify = Join-Path $root ('.tmp\portable-check-' + [Guid]::NewGuid().ToString('N').Substring(0,9))
New-Item -ItemType Directory -Path $verify | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
$results = @()
foreach ($product in @(@('WickboundSkies-win32-x64','Windows-x64'),@('WickboundSkies-Web','Web'))) {
  $name = $product[0]
  $src = (Resolve-Path -LiteralPath (Join-Path $base $name)).Path
  if (-not $src.StartsWith($base+'\') -or (Test-Path -LiteralPath (Join-Path $src 'WickboundData'))) {
    throw "Unexpected distribution or player data at $src"
  }
  $archiveName = 'WickboundSkies-' + $pkg.version + '-' + $product[1] + '.zip'
  $temp = Join-Path $verify $archiveName
  $dst = Join-Path $base $archiveName
  [System.IO.Compression.ZipFile]::CreateFromDirectory($src, $temp, [System.IO.Compression.CompressionLevel]::Optimal, $true)
  Copy-Item -LiteralPath $temp -Destination $dst -Force
  if ((Get-FileHash -LiteralPath $temp).Hash -ne (Get-FileHash -LiteralPath $dst).Hash) {throw 'ZIP hash mismatch'}
  [System.IO.Compression.ZipFile]::ExtractToDirectory($dst,$verify)
  $dest = Join-Path $verify $name
  $original = @(Get-ChildItem -LiteralPath $src -Recurse -File -Force)
  $copied = @(Get-ChildItem -LiteralPath $dest -Recurse -File -Force)
  if ($original.Count -ne $copied.Count) {throw "Wrong file count for $name"}
  $list = @()
  foreach($f in $original) {
    $key = $f.FullName.Substring($src.Length+1)
    $sha = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash
    if ((Get-FileHash -LiteralPath (Join-Path $dest $key) -Algorithm SHA256).Hash -ne $sha) {throw "Mismatch in $key"}
    $list += [pscustomobject]@{file=$key;bytes=$f.Length;sha256=$sha}
  }
  $results += [pscustomobject]@{
    product=$name
    archive=$archiveName
    sha256=(Get-FileHash -LiteralPath $dst -Algorithm SHA256).Hash
    compressedBytes=(Get-Item -LiteralPath $dst).Length
    unpackedBytes=($original | Measure-Object -Property Length -Sum).Sum
    verifiedFiles=$original.Count
    manifest=$list
  }
}
$results | ForEach-Object { $_.sha256 + '  ' + $_.archive } | Set-Content -LiteralPath (Join-Path $base 'SHA256SUMS.txt') -Encoding ASCII
$utf8 = [System.Text.UTF8Encoding]::new($false)
$record = [pscustomobject]@{version=$pkg.version;extracted=$verify;packages=$results;passed=$true}
[System.IO.File]::WriteAllText((Join-Path $report 'archives.json'),($record | ConvertTo-Json -Depth 8),$utf8)
$results | Select-Object product,archive,compressedBytes,verifiedFiles | Format-Table -AutoSize
Write-Host "Verified under $verify"
