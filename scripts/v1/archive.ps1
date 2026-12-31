# Create or verify the two v1.0 portable archives. Only use PowerShell for
# the disposable extraction. Both the EXE and ZIP are always hashed independently.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$version = (Get-Content -LiteralPath (Join-Path $project 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
if ($version -ne '1.0.0') { throw "This validator is specific to 1.0.0." }
$report = Join-Path $project 'reports\v1.0'
$release = Join-Path $project 'releases\v1.0'
$root = (Resolve-Path -LiteralPath (Join-Path $project '.tmp\v1')).Path
if ($root -ne [IO.Path]::GetFullPath((Join-Path $project '.tmp\v1'))) {throw 'Unexpected scratch path'}
function Confirm-DirectoryTree([string]$path,[string]$expected){
  $full = (Resolve-Path -LiteralPath $path).Path
  if ($full -ne [IO.Path]::GetFullPath($expected) -or -not $full.StartsWith($project+'\',[StringComparison]::OrdinalIgnoreCase)) {throw "Outside expected path $full"}
  $here = Get-Item -LiteralPath $full -Force
  while ($here -and $here.FullName -ne $project) {
    if (($here.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw "Linked path $($here.FullName)" }
    $here = $here.Parent
  }
  if (Get-ChildItem -Force -Recurse -LiteralPath $full -Attributes ReparsePoint | Select-Object -First 1) {throw "Linked content $full"}
}
function Save-PortableJson([string]$name,[object]$value){
 [IO.File]::WriteAllText((Join-Path $report $name),($value|ConvertTo-Json -Depth 14),[Text.UTF8Encoding]::new($false))
}
function Read-Sha256([string]$file){ (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash }
$ticket = [guid]::NewGuid().ToString('N')
$test = Join-Path $root ('portable-'+$ticket)
$extracted = Join-Path $test 'v1.0'
New-Item -ItemType Directory -Path $extracted |Out-Null
Confirm-DirectoryTree $test (Join-Path $project ('.tmp\v1\portable-'+$ticket))
$products = @()
$executable = 'WickboundSkies-win32-x64/WickboundSkies.exe'
$exeDigest = Read-Sha256 (Join-Path $release $executable)
$checks = @()
$keep = @{}
foreach ($type in @('Windows-x64','Web')){
  $folder = if ($type -eq 'Web') {'WickboundSkies-Web'} else {'WickboundSkies-win32-x64'}
  $src = Join-Path $release $folder
  Confirm-DirectoryTree $src $src
  foreach ($deny in @('WickboundData','WickboundData-v0.2','Exports','Local Storage','Default','node_modules')){
    if(Test-Path -LiteralPath (Join-Path $src $deny)){ throw "Do not archive player data at $src" }
  }
  $name='WickboundSkies-'+$version+'-'+$type+'.zip'
  $zip=Join-Path $release $name
  $pending=Join-Path $test ($name+'.writing')
  if (-not (Test-Path -LiteralPath $zip)){
     [IO.Compression.ZipFile]::CreateFromDirectory($src,$pending,[IO.Compression.CompressionLevel]::Optimal,$true)
     $written=Read-Sha256 $pending
     if(Test-Path -LiteralPath $zip){throw "File appeared during compression $name"}
     Move-Item -LiteralPath $pending -Destination $zip
     if ((Read-Sha256 $zip) -ne $written) { throw "ZIP changed during publication $name" }
  }
  $sha = Read-Sha256 $zip
  $checks += ($sha+'  '+$name)
  $keep[$name]=$sha
  $check = [IO.Compression.ZipFile]::OpenRead($zip)
  try{
    $seen=@{}
    foreach ($item in $check.Entries){
      $path = $item.FullName.Replace('\','/')
      if (-not $path.StartsWith($folder+'/') -or $path -match '(^|/)\.\.(/|$)|:' -or $seen.ContainsKey($path)) {throw "Unexpected member $path"}
      $seen[$path]=1
    }
  }finally{$check.Dispose()}
  [IO.Compression.ZipFile]::ExtractToDirectory($zip,$extracted)
  $copy=Join-Path $extracted $folder
  Confirm-DirectoryTree $copy $copy
  $all=@(Get-ChildItem -File -Force -Recurse -LiteralPath $src)
  $count=@(Get-ChildItem -File -Force -Recurse -LiteralPath $copy).Count
  if ($count -ne $all.Count) {throw "File count mismatch $folder"}
  $manifest=foreach ($file in $all){
    $relative = $file.FullName.Substring($src.Length+1)
    $actual = Read-Sha256 $file.FullName
    if ($actual -ne (Read-Sha256 (Join-Path $copy $relative))) {throw "Differing archive member $relative"}
    [pscustomobject]@{file=$relative.Replace('\','/');bytes=$file.Length;sha256=$actual}
  }
  $products += [pscustomobject]@{archive=$name;product=$folder;sha256=$sha;verifiedFiles=$count;compressedBytes=(Get-Item -LiteralPath $zip).Length;unpackedBytes=($all|Measure-Object Length -Sum).Sum;manifest=$manifest}
}
$checks += ($exeDigest+'  '+$executable)
$keep[$executable]=$exeDigest
$checks |Set-Content -LiteralPath (Join-Path $release 'SHA256SUMS.txt') -Encoding ascii
foreach ($entry in $keep.GetEnumerator()){
  if ((Read-Sha256 (Join-Path $release $entry.Key)) -ne $entry.Value) {throw 'Publication hash mismatch'}
}
Save-PortableJson 'archives.json' ([pscustomobject]@{version=$version;passed=$true;packages=$products;checksums=$keep;ticket=$ticket})
$products | Select-Object product,archive,verifiedFiles,compressedBytes,unpackedBytes | Format-Table
Write-Output "Temporary verification tree $test"
