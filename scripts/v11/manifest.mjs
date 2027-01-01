/** Compare the EXE's ASAR, Web release and the exact local production build. */
import {listPackage,extractFile} from '@electron/asar'
import {normalize} from 'node:path'
import {mkdirSync,readdirSync,readFileSync,statSync,writeFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {execFileSync} from 'node:child_process'
import sharp from 'sharp'
const version=JSON.parse(readFileSync('package.json','utf8')).version
assert.match(version,/^1\.[12]\.0$/)
const series='v'+version.slice(0,3)
const release='releases/'+series+'/',root='reports/'+series+'/'
mkdirSync(root,{recursive:true})
const web=release+'WickboundSkies-Web/',desktop=release+'WickboundSkies-win32-x64/'
const asar=desktop+'resources/app.asar'
const hash=b=>createHash('sha256').update(b).digest('hex')
const ls=dir=>readdirSync(dir,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>(f.parentPath+'/'+f.name).replaceAll('\\','/')).sort()
const index=async dir=>{
 const items=[]
 for(const f of ls(dir)){
   const raw=readFileSync(f)
   const e={path:f,bytes:raw.byteLength,sha256:hash(raw)}
   if(/\.(webp|png|jpg)$/.test(f)){
     const meta=await sharp(raw).metadata()
     Object.assign(e,{w:meta.width,h:meta.height,alpha:meta.hasAlpha})
     assert.ok(e.w&&e.h)
     if(dir==='assets'){
        const check=await sharp(raw).stats()
        assert.ok(check.entropy>0.1,f)
     }
   }
   if(f.endsWith('.mp3')){
     const data=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_name,sample_rate,channels','-of','json',f],{encoding:'utf8',windowsHide:true}))
     const a=data.streams[0]
     assert.equal(a.channels,2)
     assert.ok(+a.sample_rate>=32000)
     const original='source-art/music/'+f.split('/').pop().slice(0,-4)+'.wav'
     e.original=existsSync(original)?original:original.replace('music/','music/expansion/')
     if(/\/(tempest|thunder)\.mp3$/.test(f))e.original='source-art/thunder/audio/'+(f.includes('tempest')?'surge':'thunder')+'.wav'
     e.masterIncluded=existsSync(e.original)
     if(process.argv.includes('--masters'))assert.ok(e.masterIncluded,f)
     Object.assign(e,{...a,seconds:+data.format.duration})
   }
   items.push(e)
 }
 return items
}
const assets=await index('assets'),originals=await index('source-art')
const components=ls('desktop'),paths=[...ls('dist'),...components]
const embedded=listPackage(asar).map(x=>x.replaceAll('\\','/').replace(/^\//,'')).sort()
const files=embedded.filter(x=>!embedded.some(y=>y.startsWith(x+'/')))
assert.deepEqual(files,['package.json',...paths].sort())
const pkg=JSON.parse(extractFile(asar,'package.json').toString('utf8'))
assert.equal(pkg.version,version)
const match=(a,b)=>assert.equal(hash(readFileSync(a)),hash(readFileSync(b)),a)
const webFiles=ls(web.slice(0,-1)).map(x=>x.slice(web.length))
assert.deepEqual(webFiles.sort(),[...ls('dist'),'serve.mjs','Play-Web.cmd','开始游戏.txt','THIRD_PARTY_LICENSES.md'].sort())
for(const f of paths){
 const payload=readFileSync(f)
 assert.equal(hash(extractFile(asar,normalize(f))),hash(payload),f)
 if(f.startsWith('dist/'))match(web+f,f)
}
const audio=new Set()
const families={}
for(const e of assets){
 const key=e.path.split('/')[1]
 families[key]=(families[key]||0)+1
 match(e.path,e.path.replace(/^assets\//,'dist/'))
 if(e.original)audio.add(e.original)
}
for(const dir of [desktop,web]){
 match(dir+'开始游戏.txt','docs/QUICKSTART.txt')
 match(dir+'THIRD_PARTY_LICENSES.md','dist/THIRD_PARTY_LICENSES.md')
}
for(const f of ['serve.mjs','Play-Web.cmd'])match('scripts/'+f,web+f)
assert.equal(families.relic,48)
assert.equal(families.card,93)
assert.equal(families.music,27)
assert.equal(families.medal,36)
assert.equal(families.units,26)
assert.equal(audio.size,27)
const unique=a=>new Set(assets.filter(e=>e.path.startsWith('assets/'+a+'/')).map(e=>e.sha256)).size
for(const t of ['card','relic','music','art','units','medal'])assert.equal(unique(t),families[t],t)
for(const entry of [...ls(desktop.slice(0,-1)),...ls(web.slice(0,-1))]){
 assert.ok(!/(WickboundData|WickboundSkies-Data|Exports|\.log$|\.map$|node_modules|\.tmp|^.*\/(?:Local Storage|reports|source-art|screenshots|tests|logs|archive)\/)/i.test(entry),entry)
}
match(desktop+'先读我-游玩说明.txt','docs/先读我-游玩说明.txt')
for(const p of [desktop+'先读我-游玩说明.txt',desktop+'开始游戏.txt']){
 const t=readFileSync(p,'utf8')
 assert.ok(t.startsWith('\uFEFF')&&!/([^\r])\n/.test(t)&&t.includes('v'+version))
}
const clips=assets.filter(e=>e.path.startsWith('assets/replays/thunder/'))
assert.equal(clips.length,43)
assert.equal(new Set(clips.map(t=>t.sha256)).size,43)
assert.equal(assets.filter(e=>e.path.startsWith('assets/art/tale-')).length,8)
assert.equal(assets.filter(e=>e.path.startsWith('assets/art/surge-')).length,3)
if(version==='1.2.0'){
 const names=['wen-zhong','yu-jie','gui-xu','chen-zhong']
 for(const name of names){
   const f=assets.find(v=>v.path==='assets/art/'+name+'.webp')
   assert.ok(f?.alpha&&f.w===1586&&f.h===992,name)
   if(process.argv.includes('--masters'))assert.ok(originals.some(v=>v.path==='source-art/reforge/'+name+'.png'))
 }
}
const exe=desktop+'WickboundSkies.exe'
const info={passed:true,pkg,sourceCount:originals.length,assetCount:assets.length,families,webFiles:webFiles.length,embedded:files.length,asarBytes:statSync(asar).size,asar:hash(readFileSync(asar)),exe:hash(readFileSync(exe)),exeBytes:statSync(exe).size,assets,originals}
writeFileSync(root+'assets.json',JSON.stringify(info,null,2))
console.log('PASS',info.assetCount,info.sourceCount,info.webFiles,info.embedded,families)
