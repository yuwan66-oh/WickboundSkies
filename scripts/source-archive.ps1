# PowerShell 7+. Only the listed source trees enter the archive. Electron profiles,
# caches, raw capture frames, transient downloads and binary clients stay out.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$pkg=Get-Content -LiteralPath (Join-Path $root 'package.json') -Encoding UTF8 -Raw|ConvertFrom-Json
$version='v'+$pkg.version.Substring(0,3)
$out=Join-Path $root "releases\$version"
$null=New-Item -ItemType Directory -Path $out -Force
$null=New-Item -ItemType Directory -Path (Join-Path $root '.tmp') -Force
$stage=Join-Path $root ('.tmp\source-check-'+[Guid]::NewGuid().ToString('N').Substring(0,10))
$null=New-Item -ItemType Directory -Path $stage
$name='WickboundSkies-'+$pkg.version+'-Source'
$temp=Join-Path $stage ($name+'.zip')
$zip=Join-Path $out ($name+'.zip')
$contents=Join-Path $stage $name
$items=@(
  foreach ($f in @('.gitignore','.npmrc','index.html','package.json','package-lock.json','README.md','tsconfig.json','vite.config.ts')) {
    Get-Item -LiteralPath (Join-Path $root $f) -Force
  }
  foreach ($dir in @('src','assets','desktop','tests','scripts','docs','screenshots','archive','media','reports','source-art')){
    Get-ChildItem -File -Recurse -Force -LiteralPath (Join-Path $root $dir) |
      Where-Object { $_.Extension -notin @('.dat','.log','.tmp') }
  }
)
$arc=[IO.Compression.ZipFile]::Open($temp,[IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($f in $items) {
    $rel=[IO.Path]::GetRelativePath($root,$f.FullName).Replace('\','/')
    if ($rel.StartsWith('../') -or ($f.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) {
      throw "Invalid source path $rel"
    }
    $level=if($f.Extension -in @('.png','.mp4','.jpg','.mp3','.webp','.woff2')){[IO.Compression.CompressionLevel]::NoCompression}else{[IO.Compression.CompressionLevel]::Optimal}
    $null=[IO.Compression.ZipFileExtensions]::CreateEntryFromFile($arc,$f.FullName,$name+'/'+$rel,$level)
  }
}finally{$arc.Dispose()}
[IO.Compression.ZipFile]::ExtractToDirectory($temp,$stage)
$copied=@(Get-ChildItem -LiteralPath $contents -Force -File -Recurse)
if ($copied.Count -ne $items.Count){throw 'Source file count differs'}
$manifest=@()
foreach ($f in $items) {
  $rel=[IO.Path]::GetRelativePath($root,$f.FullName)
  $orig=(Get-FileHash -LiteralPath $f.FullName).Hash
  if ($orig -ne (Get-FileHash -LiteralPath (Join-Path $contents $rel)).Hash) {throw "Changed file $rel"}
  $manifest+=[pscustomobject]@{file=$rel.Replace('\','/');bytes=$f.Length;sha256=$orig}
}
Copy-Item -LiteralPath $temp -Destination $zip -Force
$sha=(Get-FileHash -LiteralPath $zip).Hash
if($sha -ne (Get-FileHash -LiteralPath $temp).Hash){throw 'Source zip copy differs'}
$info=[pscustomobject]@{
  product=$name
  archive=($name+'.zip')
  compressedBytes=(Get-Item -LiteralPath $zip).Length
  unpackedBytes=($items|Measure-Object -Sum -Property Length).Sum
  verifiedFiles=$manifest.Count
  sha256=$sha
  passed=$true
  manifest=$manifest
}
$info|ConvertTo-Json -Depth 7|Set-Content -LiteralPath (Join-Path $out 'source-manifest.json') -Encoding utf8NoBOM
Get-ChildItem -LiteralPath $out -Filter "WickboundSkies-$($pkg.version)-*.zip" -File |
 Sort-Object Name | ForEach-Object {(Get-FileHash -LiteralPath $_.FullName).Hash+'  '+$_.Name} |
 Set-Content -LiteralPath (Join-Path $out 'SHA256SUMS.txt') -Encoding ASCII
$info|Select-Object product,compressedBytes,unpackedBytes,verifiedFiles,sha256|Format-List
Write-Host "Checked extraction $contents"
