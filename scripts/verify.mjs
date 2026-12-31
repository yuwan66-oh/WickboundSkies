import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,statSync,readdirSync} from 'node:fs'
import {resolve,relative,join,dirname,normalize} from 'node:path'
import {extractFile,listPackage,statFile} from '@electron/asar'
import sharp from 'sharp'

const list=(base)=>readdirSync(base,{recursive:true,withFileTypes:true}).filter(f=>f.isFile())
 .map(f=>relative(base,join(f.parentPath,f.name)).replaceAll('\\','/')).sort()
const read=f=>readFileSync(f,'utf8').replace(/^\uFEFF/,'')
const json=f=>JSON.parse(read(f))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const digest=f=>sha(readFileSync(f))
const sum=list=>list.reduce((a,b)=>a+b,0)
const pkg=json('package.json'),version=pkg.version,id='v'+version.split('.').slice(0,2).join('.')
const reports='reports/'+id+'/',release='releases/'+id+'/'
const get=f=>json(reports+f+'.json')
const result={version}
assert.equal(id,'v0.2')
assert.deepEqual(json('package-lock.json').packages[''].devDependencies,pkg.devDependencies)
assert.equal(json('package-lock.json').version,version)
const logs=log=>{assert.deepEqual(log.errors,[]);assert.deepEqual(log.outside,[])}
for(const [v,n] of [['v0.1',150],[id,182]]){
 const tests=json('reports/'+v+'/tests.json')
 assert.ok(tests.success&&tests.numTotalTests===tests.numPassedTests&&tests.numPassedTests===n)
 assert.ok(tests.testResults.every(x=>x.status==='passed'))
 const runs=json('reports/'+v+'/play.json')
 for(const key of ['lamp','sword','defeat']){
   const p=runs[key]
   assert.ok(p.passed);logs(p.log)
   assert.equal(p.trace.at(-1).stage,key==='defeat'?'defeat':'victory')
 }
 assert.ok(runs.defeat.retryMs>0&&runs.defeat.retryMs<1000)
 assert.ok(json('reports/'+v+'/desktop.json').passed)
 result[v]={tests:n,retryMs:runs.defeat.retryMs}
}
const play=get('play'),native=get('play-native').lamp,controls=get('controls'),services=get('services')
for(const p of [play.sword,play.lamp,play.defeat,play.blitz,play.fullHand,native]){
 assert.ok(p.passed);logs(p.log)
 assert.match(p.environment.webgl,/WebGL 2/)
 assert.equal(p.environment.images.length,0)
 assert.ok(p.environment.fonts.every(Boolean))
}
assert.deepEqual(play.lamp.trace,native.trace)
assert.deepEqual(play.lamp.stats,native.stats)
assert.ok(play.fullHand.shortcuts==='123456789'&&play.fullHand.nineCards.length===9)
assert.equal(play.blitz.trace.at(-1).turn,1)
assert.equal(play.blitz.trace.at(-1).boss,0)
assert.equal(play.blitz.finish.hp,193)
assert.equal(play.defeat.trace.at(-1).boss,31)
assert.ok(play.sword.resume&&play.sword.stats.bestHit===246)
assert.equal(Object.keys(native.music).length,5)
assert.ok(Object.values(native.music).every(m=>m.peak>0))
assert.ok(controls.passed&&controls.cards.variants===96&&!controls.cards.violations.length)
assert.ok(controls.perfect.shield===18&&controls.miss.shield===6&&controls.timeout.shield===6&&!controls.calm.ringShown)
controls.logs.forEach(logs)
assert.ok(services.passed&&services.permanent.level.length===6&&services.permanent.postHeal-services.permanent.preHeal===3)
for(const k of ['heal','thin','upgrade'])logs(services[k].log)
const fps={}
for(const k of ['desktop','portable','portable-web']){
 const x=get(k)
 assert.equal(x.passed,true)
 logs(x.log)
 if(k!=='portable-web'){
   logs(x.resumeLog)
   assert.ok(x.restart&&x.muted.peak===0&&x.frame.glDrawFrames.fps>=60&&x.busy.glDrawFrames.fps>=60)
 }else assert.equal(x.stats.fire,8)
}
for(const k of ['desktop','web']){
 const r=get('journey-fps-'+k)
 logs(r.log)
 assert.ok(r.passed&&r.records.length===6)
 const all=r.intervalsMs.flat()
 assert.equal(all.length,r.overall.intervals)
 assert.equal(+(1000*all.length/sum(all)).toFixed(2),r.overall.fps)
 assert.equal(Math.max(...all),r.overall.maximum)
 for(const [i,a] of r.intervalsMs.entries()){
   const f=r.records[i]
   assert.ok(f.fps>=60&&f.frames===a.length+1&&f.calls>=f.frames)
   assert.equal(+(a.length*1000/sum(a)).toFixed(2),f.fps)
 }
 fps[k]=r.overall
}
result.fps=fps
const balance=get('balance-summary')
assert.equal(balance.botSha256,digest('scripts/strategy.ts'))
assert.equal(balance.botSha256,digest('archive/v0.1/scripts/strategy.ts'))
assert.deepEqual(balance.overall.map(x=>[x.wins,x.n]),[[0,3712],[0,3712],[2941,3712]])
assert.deepEqual(balance.holdout.map(x=>[x.wins,x.n]),[[0,2048],[0,2048],[1606,2048]])
assert.equal(balance.defenseOnly.wins,0)
assert.equal(balance.defenseOnly.n,get('defense-only').length)
assert.equal(sum(['balance','recheck','holdout'].map(f=>get(f).rows.length)),11136)
result.bots=balance.overall.map(({style,boss,wins,n})=>({style,boss,wins,n}))
const files=list('assets')
const old=read('archive/v0.1/assets.sha256').trim().split(/\r?\n/)
for(const line of old)assert.equal(digest(line.slice(66).replaceAll('\\','/')),line.slice(0,64).toLowerCase())
const content=json('source-art/prompts.json')
const masters=list('source-art').filter(f=>f.endsWith('.png'))
assert.equal(masters.length,23)
assert.equal(content.imagegen.length,masters.length)
for(const item of content.imagegen)assert.ok(masters.some(f=>f===item.name+'.png'||f==='concepts/'+item.name+'.png'))
for(const k of Object.keys(content.sound)){
 const raw=readFileSync('source-art/music/'+k+'.wav')
 assert.ok(raw.subarray(8,12).toString()==='WAVE'&&raw.length>44000)
 assert.ok(statSync('assets/music/'+k+'.mp3').size>5000)
}
for(const [base,count] of [['card',48],['relic',24],['music',11]]){
 const items=list('assets/'+base)
 assert.equal(items.length,count)
 assert.equal(new Set(items.map(f=>digest('assets/'+base+'/'+f))).size,count)
}
const assets=files.filter(f=>/\.(?:png|webp)$/.test(f))
const validateImage=async file=>{
 const {info}=await sharp(file,{failOn:'error'}).raw().toBuffer({resolveWithObject:true})
 assert.ok(info.width>0&&info.height>0&&info.channels>=3)
 return [info.width,info.height]
}
for(const f of assets)await validateImage('assets/'+f)
for(const f of masters)await validateImage('source-art/'+f)
result.assets={runtime:files.length,bytes:sum(files.map(f=>statSync('assets/'+f).size)),archiveUnchanged:old.length,png:masters.length,sounds:Object.keys(content.sound).length,artAndIcon:assets.length}
const images={}
for(const [v,total] of [['v0.1',47],[id,119]]){
 const shots=list('screenshots/'+v).filter(f=>/\.jpg$/i.test(f))
 assert.equal(shots.length,total)
 const dims={}
 for(const f of shots){
   const d=await validateImage('screenshots/'+v+'/'+f)
   assert.ok(d[0]>=1024&&d[1]>=640)
   const key=d.join('x')
   dims[key]=(dims[key]??0)+1
 }
 images[v]={total,dims}
}
assert.ok(get('gallery').passed&&get('gallery').tabs.length===10&&get('gallery').links.length===59)
assert.ok(get('playbook').passed&&get('playbook').steps===183)
result.images=images
const footage=get('footage')
logs(get('capture').log)
result.media=[]
for(const [i,clip] of [footage.full,footage.short].entries()){
 const checked=get('av-check')[i]
 const [v,a]=clip.media.streams
 assert.equal(statSync(clip.file).size,Number(clip.media.format.size))
 assert.equal(clip.file,checked.file)
 assert.deepEqual([v.width,v.height,v.r_frame_rate,v.codec_name,a.codec_name,a.channels],[1600,900,'30/1','h264','aac',2])
 assert.ok(checked.durationErrorMs<100&&checked.peak<0&&checked.loudness>-23)
 assert.ok(checked.timings.every(x=>x.correlation>.65&&Math.abs(x.delayMs)<=80&&x.meanAbsRGB<7))
 result.media.push({name:clip.file,bytes:statSync(clip.file).size,seconds:clip.duration,sha256:digest(clip.file)})
}
const desktop=release+'WickboundSkies-win32-x64',web=release+'WickboundSkies-Web'
const asar=desktop+'/resources/app.asar'
const packed=listPackage(asar).map(f=>f.replaceAll('\\','/').slice(1)).filter(f=>!statFile(asar,normalize(f)).files).sort()
const dist=list('dist')
const expected=[...dist.map(f=>'dist/'+f),...list('desktop').map(f=>'desktop/'+f),'package.json'].sort()
assert.deepEqual(packed,expected)
assert.deepEqual(list(web+'/dist'),dist)
for(const f of files)assert.equal(digest('assets/'+f),digest('dist/'+f))
for(const f of dist)assert.equal(digest('dist/'+f),digest(web+'/dist/'+f))
for(const f of expected)if(f!=='package.json')assert.equal(digest(f),sha(extractFile(asar,normalize(f))),f)
const inner=JSON.parse(extractFile(asar,'package.json').toString())
for(const k of Object.keys(inner))assert.equal(inner[k],pkg[k])
for(const f of ['serve.mjs','Play-Web.cmd'])assert.equal(digest('scripts/'+f),digest(web+'/'+f))
for(const out of [web,desktop])assert.equal(digest('docs/QUICKSTART.txt'),digest(out+'/开始游戏.txt'))
assert.ok(!existsSync(desktop+'/WickboundData'),'Player profiles do not belong in distribution builds')
const archive=get('archives')
assert.ok(archive.passed&&archive.version===version)
const sums=read(release+'SHA256SUMS.txt').toUpperCase()
result.packages=[]
for(const p of archive.packages){
 const zip=release+p.archive
 assert.equal(digest(zip).toUpperCase(),p.sha256)
 assert.ok(sums.includes(p.sha256+'  '+p.archive.toUpperCase()))
 assert.equal(statSync(zip).size,p.compressedBytes)
 const dir=release+p.product
 const manifest=p.manifest.map(f=>f.file.replaceAll('\\','/')).sort()
 assert.deepEqual(list(dir),manifest)
 assert.equal(sum(p.manifest.map(f=>f.bytes)),p.unpackedBytes)
 const copy=relative(resolve('.tmp'),resolve(archive.extracted,p.product))
 const alsoExtracted=!copy.startsWith('..')&&!copy.includes(':')&&existsSync(join(archive.extracted,p.product))
 for(const f of p.manifest){
   const name=f.file.replaceAll('\\','/')
   assert.equal(digest(dir+'/'+name).toUpperCase(),f.sha256)
   if(alsoExtracted)assert.equal(digest(join(archive.extracted,p.product,name)).toUpperCase(),f.sha256)
 }
 result.packages.push({archive:p.archive,files:manifest.length,extractedCopyRetested:alsoExtracted,bytes:p.compressedBytes,sha256:p.sha256})
}
result.parity={asarFiles:packed.length,identicalDistFiles:dist.length}
const seen=new Set()
for(const doc of ['README.md',...list('docs').filter(f=>f.endsWith('.md')).map(f=>'docs/'+f)]){
 const prose=read(doc).replace(/```[\s\S]*?```/g,'')
 for(const [,url] of prose.matchAll(/\]\(([^)]+)\)/g)){
   if(url.startsWith('http://127.0.0.1:'))continue
   const [name,fragment]=url.split('#')
   const path=resolve(dirname(doc),decodeURIComponent(name))
   assert.ok(!relative('.',path).startsWith('..')&&existsSync(path),doc+' -> '+url)
   if(fragment&&name.endsWith('PLAYBOOK.html')){
      const [key,num]=fragment.split('-')
      const guide=JSON.parse(read('docs/playbook-data.js').split('globalThis.WICK_ROUTES=')[1])
      assert.ok(guide.find(r=>r.key===key)?.steps[Number(num)-1])
   }
   seen.add(relative('.',path))
 }
}
result.documentationTargets=seen.size
result.passed=true
writeFileSync(reports+'verified.json',JSON.stringify(result,null,2))
console.log(JSON.stringify(result,null,2))
