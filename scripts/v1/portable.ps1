# Apply a temporary non-inheritable write denial to two directories in the
# new disposable extraction only. Parent ACL and installed game untouched.
param([switch]$Resume)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$project=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
Set-Location -LiteralPath $project
function Load-Report([string]$name){
  Get-Content -Encoding UTF8 -LiteralPath (Join-Path $project ('reports\v1.0\'+$name+'.json')) -Raw|ConvertFrom-Json
}
function Resolve-VerificationFolder([string]$value) {
  $full=(Resolve-Path -LiteralPath $value).Path
  if ($full -ne [IO.Path]::GetFullPath($value) -or -not $full.StartsWith($project+'\.tmp\v1\portable-'+$uid,[StringComparison]::OrdinalIgnoreCase)){throw "Unexpected target $value"}
  $p=Get-Item -Force -LiteralPath $full
  while ($p.FullName -ne $project) {
     if ($p.Attributes -band [IO.FileAttributes]::ReparsePoint) {throw "Linked target $p"}
     $p=$p.Parent
  }
  return $full
}
function Invoke-PortableTest([string]$mode){
  node --import tsx scripts/v1/portable.ts $mode
  if ($LASTEXITCODE) {throw "Archive trial failed at $mode"}
}
$a=Load-Report 'archives'
$uid=$a.ticket
if ($uid -notmatch '^[a-f0-9]{32}$' -or -not $a.passed){throw 'Run scripts/v1/archive.ps1 first'}
$tree=Resolve-VerificationFolder (Join-Path $project ('.tmp\v1\portable-'+$uid))
$desktop=Resolve-VerificationFolder (Join-Path $tree 'v1.0\WickboundSkies-win32-x64')
if (Get-ChildItem -Force -LiteralPath $tree -Recurse -Attributes ReparsePoint |Select-Object -First 1) {throw 'Unexpected linked folder'}
if (-not $Resume) { Invoke-PortableTest 'first' }
$u=Load-Report 'portable'
if ($u.ticket -ne $uid -or $u.steps.Count -ne 1 -or $u.steps[0] -ne 'first') {throw 'First launch has not been checked for the extracted build'}
$data=Resolve-VerificationFolder (Join-Path $desktop 'WickboundData')
$current=[Security.Principal.WindowsIdentity]::GetCurrent().User
$deny=[Security.AccessControl.FileSystemAccessRule]::new($current,[Security.AccessControl.FileSystemRights]'CreateFiles,CreateDirectories',[Security.AccessControl.AccessControlType]::Deny)
$restore=@{}
$checked=@()
try{
 foreach ($f in @($data,$desktop)){
    $acl=Get-Acl -LiteralPath $f
    $restore[$f]=Get-Acl -LiteralPath $f
    $acl.AddAccessRule($deny)
    Set-Acl -LiteralPath $f -AclObject $acl
    $probe=Join-Path $f ('.trial-'+$uid)
    if (Test-Path -LiteralPath $probe) {throw 'Probe already exists'}
    $blocked=$false
    try{[IO.File]::WriteAllText($probe,'test')}
    catch [System.UnauthorizedAccessException] {$blocked=$true}
    if (-not $blocked) {throw "Write not blocked in $f"}
    $checked+=[IO.Path]::GetFileName($f)
 }
 Invoke-PortableTest 'locked'
}finally{
 foreach ($f in @($desktop,$data)){
    if($restore.ContainsKey($f)){
      Set-Acl -LiteralPath $f -AclObject $restore[$f]
    }
 }
}
foreach ($f in @($desktop,$data)){
  $old=$restore[$f].GetSecurityDescriptorSddlForm([Security.AccessControl.AccessControlSections]::Access)
  $now=(Get-Acl -LiteralPath $f).GetSecurityDescriptorSddlForm([Security.AccessControl.AccessControlSections]::Access)
  if ($old -ne $now) {throw "ACL did not restore $f"}
}
Invoke-PortableTest 'restored'
$u=Load-Report 'portable'
if ($u.ticket -ne $uid -or -not $u.passed) {throw 'Incomplete'}
$copy=[pscustomobject]@{ticket=$uid;passed=$true;denied=$checked;aclRestored=$true;preserved=$true;files=($a.packages|Measure-Object verifiedFiles -Sum).Sum}
[IO.File]::WriteAllText((Join-Path $project 'reports\v1.0\extraction.json'),($copy|ConvertTo-Json -Depth 6),[Text.UTF8Encoding]::new($false))
Write-Output 'ZIP launch, offline test, automatic migration and locked install passed'
