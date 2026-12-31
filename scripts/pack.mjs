import {packager} from '@electron/packager'
import {mkdir,cp,writeFile,readFile,stat,mkdtemp,rename,realpath,lstat} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'))
const electronVersion=pkg.devDependencies.electron
const temp=join(root,'.tmp')
await mkdir(temp,{recursive:true})
const dir=await mkdtemp(join(temp,'stage-'))
for(const part of ['dist','desktop'])await cp(join(root,part),join(dir,part),{recursive:true})
const {name,productName,version,main,author,description}=pkg
await writeFile(join(dir,'package.json'),JSON.stringify({name,productName,version,main,author,description}))
const zipRoot=join(root,'.cache','electron')
const zip=join(zipRoot,`electron-v${electronVersion}-win32-x64.zip`)
const out=join(root,'releases','v'+version.slice(0,3))
const target=join(out,'WickboundSkies-win32-x64')
for(const p of ['WickboundData','WickboundData-v0.2','Exports']){
  if(existsSync(join(target,p)))throw Error('已发现真实桌面存档，请先保留该发行版。')
}
const files=await packager({dir,out,arch:'x64',platform:'win32',tmpdir:temp,
  name:'WickboundSkies',executableName:'WickboundSkies',appVersion:version,electronVersion,
  icon:join(root,'desktop','icon.ico'),asar:true,overwrite:true,prune:false,
  ...(existsSync(zip)?{electronZipDir:zipRoot}:{download:{cacheRoot:zipRoot}}),
  win32metadata:{CompanyName:author,FileDescription:description,ProductName:productName,OriginalFilename:'WickboundSkies.exe'}})
for(const f of files){
  await cp(join(root,'docs','QUICKSTART.txt'),join(f,'开始游戏.txt'))
  await cp(join(root,'docs','先读我-游玩说明.txt'),join(f,'先读我-游玩说明.txt'))
  await cp(join(root,'dist','THIRD_PARTY_LICENSES.md'),join(f,'THIRD_PARTY_LICENSES.md'))
  await mkdir(join(f,'fonts'),{recursive:true})
  for(const file of ['brush','title','song'])await cp(join(root,'assets','fonts',file+'-LICENSE.txt'),join(f,'fonts',file+'-LICENSE.txt'))
}
if(!process.argv.includes('--desktop-only')){
const web=join(out,'WickboundSkies-Web')
await mkdir(web,{recursive:true})
// Preserve an existing generated bundle intact. Merging two dist directories
// would accidentally ship obsolete hashed chunks on the second local build.
const previous=join(web,'dist')
if(existsSync(previous)){
 const expected=resolve(root,'releases','v'+version.slice(0,3),'WickboundSkies-Web','dist')
 if(previous!==expected||await realpath(previous)!==expected||(await lstat(previous)).isSymbolicLink())throw Error('网页输出位置与预期不符。')
 const backup=await mkdtemp(join(temp,'previous-web-'))
 if(await realpath(backup)!==backup)throw Error('暂存目录与预期不符。')
 await rename(previous,join(backup,'dist'))
}
await cp(join(root,'dist'),previous,{recursive:true})
for(const file of ['serve.mjs','Play-Web.cmd'])await cp(join(root,'scripts',file),join(web,file))
await cp(join(root,'docs','QUICKSTART.txt'),join(web,'开始游戏.txt'))
await cp(join(root,'dist','THIRD_PARTY_LICENSES.md'),join(web,'THIRD_PARTY_LICENSES.md'))
}
for(const f of files)console.log(f,(await stat(resolve(f,'WickboundSkies.exe'))).size,'bytes exe')
