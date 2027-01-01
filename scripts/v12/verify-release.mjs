/** Read evidence from local production QA. Does not launch an unisolated
 * build, access a user's profile, write to Git, or infer a pass from a log
 * filename. Recheck every product byte before issuing the release record. */
import {strict as ok} from 'node:assert'
import {readFileSync,writeFileSync,readdirSync,existsSync,statSync,lstatSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {resolve,relative,join,normalize} from 'node:path'
import {extractFile,listPackage} from '@electron/asar'
import sharp from 'sharp'
import {takes,restore,primary,extras} from './frames.ts'
import {courts} from '../../src/view/field.ts'
const root='reports/v1.2/',release='releases/v1.2/',shots='screenshots/v1.2/'
const win='WickboundSkies-win32-x64',web='WickboundSkies-Web'
const asar=release+win+'/resources/app.asar',exe=win+'/WickboundSkies.exe'
const cleanName=/^((?!\.\.).)+$/
const hash=buf=>createHash('sha256').update(buf).digest('hex')
const sha=p=>hash(readFileSync(p))
const read=p=>readFileSync(p,'utf8')
const json=p=>JSON.parse(read(p))
const version=json('package.json').version
ok.equal(version,'1.2.0')
const journal={version,at:new Date().toISOString(),passed:false,checks:[],evidence:{},products:{}}
const step=(title,data={})=>{journal.checks.push({title,...data});console.log('PASS',title)}
const result=(key,tested=true)=>{
 ok.match(key,/^[\w./-]+$/);ok.match(key,cleanName)
 const file=root+key+'.json'
 const raw=read(file),z=JSON.parse(raw)
 journal.evidence[key]=hash(raw)
 if(tested)ok.equal(z.passed,true,key)
 return z
}
const files=(dir)=>readdirSync(dir,{recursive:true,withFileTypes:true}).filter(x=>x.isFile())
  .map(x=>relative(dir,join(x.parentPath,x.name)).replaceAll('\\','/')).sort()
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true})
const fingerprint={native:sha(asar),web:sha('dist/index.html')}
const empty=o=>{
 ok.deepEqual(o.errors,[])
 ok.deepEqual(o.outside,[])
 if(o.warnings?.length)throw Error('Unexpected console warning '+JSON.stringify(o.warnings.slice(0,4)))
}
const linked=(name,platform)=>{
 const x=result(name)
 ok.equal(x.build,fingerprint[platform],name+' is from a different build')
 return x
}
const names=items=>items.map(v=>v.name).sort()
const summary=(items,k)=>items.reduce((a,z)=>a+z[k],0)
const photoFiles=new Set()
const photo=async(key,width=1250)=>{
 if(photoFiles.has(key))return
 const meta=await sharp(shots+key).metadata()
 ok.ok(meta.width>=width&&meta.height>=700,key)
 photoFiles.add(key)
}

function checkSource(){
 git('diff','--check')
 const c=result('clean-checkout')
 ok.equal(c.cleaned,true);ok.equal(c.matched,files('dist').length)
 const tracked=git('ls-files','--cached','--others','--exclude-standard','-z').split('\0').filter(Boolean).sort()
 ok.deepEqual(tracked,c.source.map(v=>v.path),'Verify a fresh checkout of the current files')
 for(const f of c.source){
   ok.equal(sha(f.path),f.sha256,f.path)
   ok.ok(f.size<=50000000&&lstatSync(f.path).isFile())
 }
 ok.equal(c.treeHash,hash(JSON.stringify(c.source)))
 ok.equal(c.dependencies,Object.keys(json('package.json').devDependencies).length)
 ok.ok(c.log.some(v=>v.step==='build'&&!v.exit)&&c.log.some(v=>v.step==='test'&&!v.exit))
 const counts=[182,428,501,900]
 for(const path of ['tests.log','checkout-test.log']){
   const input=read(root+path)
   const found=[...input.matchAll(/Tests\s+(\d+) passed \((\d+)\)/g)].map(m=>{ok.equal(m[1],m[2]);return +m[1]})
   ok.deepEqual(found,counts)
   journal.evidence[path]=hash(input)
 }
 const check=read(root+'check.log')
 ok.match(check,/tsc --noEmit/);ok.doesNotMatch(check,/error TS\d+/)
 journal.evidence['check.log']=hash(check)
 step('干净构建与四套测试',{files:c.files,largest:c.largest,counts,tree:c.treeHash})
}
function locked(){
 const before=result('baseline',false)
 const guard=json('test-support/v1.1/guard.json')
 const clean=json('reports/v1.1/clean-checkout.json')
 ok.equal(guard.version,'1.1.0')
 ok.equal(clean.treeHash,before.source);ok.equal(guard.source,before.source)
 ok.equal(before.source,hash(JSON.stringify(clean.source)))
 ok.equal(clean.source.length,before.items)
 for(const row of clean.source)ok.equal(sha('archive/v1.1/'+row.path),row.sha256,row.path)
 ok.deepEqual(files('src/sim'),Object.keys(before.sim).map(k=>k.slice(8)).sort())
 ok.equal(Object.keys(before.sim).length,29)
 for(const [file,key] of Object.entries(before.sim))ok.equal(guard.files[file],key)
 ok.equal(Object.keys(guard.files).length,102)
 for(const [file,key] of Object.entries(guard.files)){
   ok.equal(sha(file),key,file)
   ok.equal(sha('archive/v1.1/'+file),key,file)
 }
 for(const [path,e] of Object.entries(before.products)){
   ok.equal(statSync('releases/v1.1/'+path).size,e.bytes)
   ok.equal(sha('releases/v1.1/'+path),e.sha256.toLowerCase())
 }
 ok.equal(sha('releases/v1.1/'+win+'/resources/app.asar'),before.app)
 ok.equal(sha('releases/v1.1/'+web+'/dist/index.html'),before.web)
 step('v1.1 存档基线与冻结文件',{previous:before.source,sim:29,replays:49,tests:24})
}
function checkAssets(){
 const build=result('rebuild'),a=result('assets')
 ok.equal(build.version,version);ok.equal(build.asar,fingerprint.native)
 ok.equal(a.asar,build.asar);ok.equal(a.exe,sha(release+exe));ok.equal(build.lock,sha('package-lock.json'))
 ok.equal(a.pkg.version,version);ok.equal(a.assetCount,356)
 ok.equal(a.families.card,93);ok.equal(a.families.relic,48);ok.equal(a.families.music,27)
 ok.equal(a.families.medal,36);ok.equal(a.families.units,26);ok.equal(a.families.replays,49)
 const clips=a.assets.filter(v=>v.path.startsWith('assets/replays/thunder/'))
 ok.equal(new Set(clips.map(v=>v.sha256)).size,43)
 ok.ok(clips.every(z=>sha('reports/v1.1/sequences/'+z.path.split('/').at(-1))===z.sha256))
 for(const f of [...a.assets,...a.originals])ok.equal(f.sha256,sha(f.path),f.path)
 ok.deepEqual(a.assets.map(v=>v.path).sort(),files('assets').map(f=>'assets/'+f))
 const listed=Object.keys(build.bundle).sort()
 ok.deepEqual(files('dist'),listed);ok.deepEqual(files(release+web+'/dist'),listed)
 for(const f of listed){
   const expected=build.bundle[f].sha256
   ok.equal(sha('dist/'+f),expected,f)
   ok.equal(sha(release+web+'/dist/'+f),expected,f)
   ok.equal(hash(extractFile(asar,normalize('dist/'+f))),expected,f)
 }
 const members=listPackage(asar).map(x=>x.replaceAll('\\','/').replace(/^\//,'')).sort()
 const plain=members.filter(x=>!members.some(y=>y.startsWith(x+'/')))
 const desktop=files('desktop').map(k=>'desktop/'+k)
 ok.deepEqual(plain,['package.json',...desktop,...listed.map(k=>'dist/'+k)].sort())
 for(const file of desktop)ok.equal(hash(extractFile(asar,normalize(file))),sha(file),file)
 ok.equal(sha('docs/先读我-游玩说明.txt'),sha(release+win+'/先读我-游玩说明.txt'))
 ok.equal(sha('docs/QUICKSTART.txt'),sha(release+win+'/开始游戏.txt'))
 ok.equal(sha('docs/QUICKSTART.txt'),sha(release+web+'/开始游戏.txt'))
 for(const {key} of courts){
   for(const path of ['assets/art/'+key+'.webp','source-art/reforge/'+key+'.png']){
     const f=[...a.originals,...a.assets].find(x=>x.path===path)
     ok.deepEqual([f.w,f.h,f.alpha],[1586,992,true])
   }
 }
 ok.ok(a.originals.length>=130)
 step('四套场景母版、资源、Web 与 ASAR',{assets:a.assetCount,masters:a.sourceCount,files:listed.length,embedded:plain.length,asar:a.asar})
}
async function checkUI(){
 const campaigns=[]
 const controls=[]
 for(const host of ['web','native']){
   const native=host==='native',prefix=native?'native/':''
   const campaign=linked('campaign-'+host,host)
   empty(campaign.checks)
   ok.equal(campaign.rows.length,4)
   ok.deepEqual(campaign.rows.map(r=>r.role+'-'+r.tier).sort(),['0-0','1-0','2-0','2-10'])
   ok.equal(new Set(campaign.rows.flatMap(x=>x.events)).size,8)
   for(const r of campaign.rows){
     ok.equal(r.stats.bosses,3);ok.ok(r.hp>0&&r.surges>0&&r.carry>0&&r.reloads.length>9&&r.share.startsWith('WKS-110-'))
     ok.equal(new Set(r.events).size,6)
     ok.equal(new Set(r.rigs).size,3)
     ok.ok(r.spells.some(id=>id>=84))
     ok.ok(r.stages.includes('3-battle')&&r.stages.includes('1-inn')&&r.stages.includes('2-inn'))
   }
   campaigns.push(campaign.rows)
   const pad=linked(host+'-gamepad',host),kbd=linked(host+'-keyboard',host)
   empty(pad.o);empty(kbd.o)
   ok.ok(pad.remap&&pad.virtual&&pad.hotplug&&pad.rumbles.length>0&&!kbd.virtual)
   for(const c of [kbd,pad])ok.ok(c.actions.length>100&&c.keys>c.actions.length)
   const rec=linked(host+'-recovery',host)
   rec.observations.forEach(empty)
   ok.ok(rec.runs.length===3&&rec.runs.every(r=>r.reloadExact))
   ok.equal(rec.ms.length,24);ok.equal(rec.under,rec.ms.length);ok.ok(Math.max(...rec.ms)<1000)
   const first=result(host+'-onboarding')
   ok.equal(first.fingerprint,fingerprint[host]);ok.equal(first.rows.length,3)
   for(const r of first.rows){
      empty(r.o);ok.equal(r.digest,sha(r.picture));ok.equal(r.checks.length,5)
      ok.ok(r.opened.card.length>0)
   }
   const display=result(host+'-display')
   empty(display.o)
   ok.equal(display.failures.length,0)
   ok.ok(display.views>=1000&&display.controls>=13000&&display.cards>=2300)
   if(native){
      ok.equal(display.asar,fingerprint.native)
      ok.deepEqual(display.devices.map(d=>d.dpr),[1,1.25,1.5,1.75,2])
   }else ok.equal(display.web,fingerprint.web)
   controls.push({host,keyboard:kbd.keys,gamepad:pad.keys,rumbleRequests:pad.rumbles.length,maxRestart:rec.max,p95Restart:rec.p95,
     journeyCommands:summary(campaign.rows,'steps'),restores:campaign.rows.reduce((a,r)=>a+r.reloads.length,0),
     scenes:display.views,controls:display.controls,cards:display.cards})
 }
 ok.deepEqual(campaigns[0],campaigns[1])
 const shell=linked('shell','native')
 ok.equal(shell.passes.length,8)
 shell.observations.forEach(empty)
 step('双端三职业与十阶、八段奇遇、初访、读档、操控、桌面壳与缩放',{controls})
}
async function checkEffects(){
 const stateHashes=new Map()
 for(const host of ['native','web']){
   const native=host==='native',prefix=native?'native/':''
   const theatre=linked('theatre-'+host,host)
   empty(theatre.checks)
   ok.equal(theatre.classic.length,6)
   ok.equal(new Set(theatre.study.map(v=>v.key)).size,43)
   const a=linked('effects-'+host,host),b=linked('fast-'+host,host),c=linked('reduced-'+host,host)
   const d=linked('combined-'+host,host)
   ok.deepEqual([a,b,c,d].map(x=>[x.fast,x.reduced]),[[false,false],[true,false],[false,true],[true,true]])
   ok.equal(a.samples.length,44)
   for(const mode of [b,c,d])ok.deepEqual(names(a.samples),names(mode.samples))
   const sig=a.samples.filter(v=>v.name.startsWith('cast-'))
   ok.equal(new Set(sig.map(v=>v.id)).size,33)
   for(const id of [35,11,2,22,17,13,12,6,34,9,0,47,65,26,61,84,85,86,87,88,89,90,91,92])ok.ok(sig.some(m=>m.id===id))
   for(const q of [a,b,c,d]){
     empty(q.checks)
     for(const x of q.samples){
       ok.equal(x.frame.fence,'ready')
       ok.ok(+x.frame.warm>=122)
       await photo(prefix+x.file+'.jpg',native?1250:1920)
       if(x.name.startsWith('aim-'))await photo(prefix+'ultimates/'+x.name+'.jpg')
       if(x.name.startsWith('surge-')){
         ok.equal(+x.frame.duration,q.fast?207:450)
         ok.equal(x.frame.cut,q.reduced?undefined:String(x.role))
       }
       const ref=a.samples.find(t=>t.name===x.name)
       ok.match(x.stateHash,/^[0-9a-f]{64}$/)
       if(!stateHashes.has(x.name))stateHashes.set(x.name,x.stateHash)
       ok.equal(stateHashes.get(x.name),x.stateHash,host+' / '+x.name)
       ok.equal(x.expected,ref.expected)
       if(q.reduced&&ref.frame.duration!=null)ok.equal(+x.frame.stop,0)
       if(ref.frame.duration!=null)ok.equal(+x.frame.duration,q.fast?Math.round(ref.frame.duration*.46):+ref.frame.duration)
       else ok.equal(x.frame.duration,undefined)
       if(q===a){
          if(x.name.startsWith('cast-'))ok.ok(+x.frame.duration>=350&&+x.frame.duration<=650)
          if(x.name.startsWith('seal-'))ok.equal(+x.frame.stop,120)
          if(['cast-0','cast-6','cast-9','cast-34'].includes(x.name))ok.equal(+x.frame.stop,55)
       }
     }
   }
   const lamp=a.samples.find(x=>x.name==='aim-lantern')
   ok.ok(lamp.act===2&&lamp.turn>=3&&lamp.down>=2&&lamp.rigs.includes('lantern')&&lamp.expected.includes('高压雨线'))
   const sound=result(native?'native-sound':'sound-check'),special=linked('special-audio-'+host,host)
   empty(sound.o);empty(special.checks)
   ok.equal(sound.source,fingerprint[host])
   ok.equal(sound.audio.length,27);ok.ok(sound.audio.every(s=>s.clip===0&&s.rms>0))
   ok.equal(new Set(sound.allTracks).size,14);ok.equal(special.samples.length,9)
   for(const s of special.samples){
     ok.equal(s.levels.context,'running')
     if(s.required)ok.ok(s.calls.some(c=>c.id===s.required))
   }
 }
 step('招式、狂潮、金印、机关、模式与原声',{distinct:43,referenceClips:6,full:44,fast:44,reduced:44,combined:44,equalStateHashes:stateHashes.size,audio:27})
}
function checkTiming(){
 const metrics=[]
 for(const host of ['native','web']){
   const p=linked('burst-'+host,host)
   ok.equal(p.sha256,fingerprint[host]);empty(p.checks)
   ok.equal(new Set(p.sessions.map(z=>z.name)).size,40)
   ok.equal(p.compiled,0);ok.equal(p.links,0);ok.equal(p.uploads,0)
   let n=0,elapsed=0,drawCalls=0
   for(const seq of p.sessions){
     const t=seq.trace
     ok.equal(t.fence,'ready');ok.ok(+t.warm>=122)
     ok.equal(t.links+t.compile+t.assets,0)
     ok.ok(t.trigger>0&&t.first>=t.trigger&&t.ended>t.started&&t.first<=t.ended)
     ok.equal(t.list.length-seq.j,seq.burst.n)
     for(let k=seq.j;k<t.list.length;k++){
       ok.ok(t.list[k][2]>0)
       n++;elapsed+=t.list[k][0]-t.list[k-1][0]
     }
     drawCalls+=t.draws
   }
   ok.equal(n,p.during.n);ok.equal(+(1000*n/elapsed).toFixed(2),p.during.fps)
   ok.equal(drawCalls,p.drawCalls)
   if(host==='native'){
      ok.ok(p.during.fps>=115&&p.during.p95<=9,'Check the 120 Hz desktop run and frame timings')
      ok.equal(p.during.over33,0)
   }
   metrics.push({host,burst:p.during,baseline:p.baseline,inputToFirst:p.firstDraw,drawCalls,renderer:p.device.renderer,
     longTasks:p.longTasks,compiled:p.compiled,linked:p.links,imageUploads:p.uploads})
 }
 step('实时绘制与首次响应',{metrics})
}
function checkPackages(){
 const z=result('archives')
 ok.equal(z.version,version);ok.equal(z.packages.length,2)
 const all=['Windows-x64','Web'].map(k=>'WickboundSkies-'+version+'-'+k+'.zip')
 ok.deepEqual(readdirSync(release).sort(),[win,web,...all,'SHA256SUMS.txt'].sort())
 const sums=read(release+'SHA256SUMS.txt').trim().split(/\r?\n/)
 ok.equal(sums.length,3)
 ok.equal(existsSync('.tmp/v12/portable-'+z.ticket),false)
 for(const line of sums){
   const [h,k]=line.split('  ')
   ok.ok([...all,exe].includes(k),k)
   ok.equal(h.toLowerCase(),sha(release+k),k);ok.equal(z.checksums[k],h)
   journal.products[k]={bytes:statSync(release+k).size,sha256:h}
 }
 ok.equal(Object.keys(journal.products).length,3)
 ok.equal(journal.products[exe].sha256.toLowerCase(),result('assets').exe)
 for(const item of z.packages){
   const base=release+item.product+'/'
   ok.ok(item.verifiedFiles>0&&item.manifest.length===item.verifiedFiles)
   ok.equal(item.sha256,z.checksums[item.archive])
   ok.equal(journal.products[item.archive].bytes,item.compressedBytes)
   ok.deepEqual(files(base),item.manifest.map(f=>f.file).sort())
   for(const f of item.manifest){
     ok.doesNotMatch(f.file,/(^|\/)(WickboundData[^/]*|WickboundSkies-Data|Local Storage|Default|Exports|Crashpad|Cache|GPUCache|logs|\.tmp|\.env.*|archive|reports|node_modules)(\/|$)|\.(log|map|ldb|bak|dmp|zip)$/i)
     ok.equal(sha(base+f.file),f.sha256.toLowerCase())
   }
 }
 step('Windows 与 Web ZIP、解压清单、独立 EXE 和 SHA-256',{files:z.packages.map(v=>v.verifiedFiles)})
}
function checkMigration(){
 for(const name of ['migration','migration-zip']){
   const m=result(name)
   ok.equal(m.fromZip,name==='migration-zip')
   ok.equal(m.sourceVersion,'1.1.0');ok.equal(m.targetVersion,version)
   ok.equal(m.rulesVerified,true);ok.equal(m.newExe,sha(release+exe))
   ok.equal(m.newAsar,fingerprint.native)
   ok.equal(m.oldExe,sha('releases/v1.1/'+exe))
   ok.ok(m.unchangedSourceFiles>0)
   ok.equal(m.native.replayed,m.slots[0].actions);ok.equal(m.native.next,m.web.next)
   ok.equal(m.web.replayed,m.native.replayed)
   ok.deepEqual(m.slots.map(s=>s.phase),['hub','map','battle'])
   ok.ok(m.slots.every(s=>s.code.startsWith('WKS-110-')&&s.history&&s.forge.length&&s.badges.length&&s.previous&&s.hash&&s.actions>200))
   ok.equal(m.sessions.length,4)
   for(const s of m.sessions)empty(s.journal)
   step(name==='migration'?'旧版接续':'解压后旧版接续',{unchangedSource:m.unchangedSourceFiles,actions:m.slots.map(s=>s.actions),slots:m.slots.map(s=>s.phase)})
 }
}
async function checkFrames(){
 const compare=result('compare'),gallery=result('viewer'),metrics=result('optical')
 const take=takes(),entries=take.map(t=>JSON.parse(JSON.stringify(restore(t).meta)))
 ok.deepEqual(entries,compare.entries)
 ok.deepEqual(entries.map(x=>x.key),[...primary,...extras])
 ok.deepEqual(compare.viewport,[1920,1080])
 ok.equal(entries.length,36)
 ok.equal(new Set(entries.map(x=>x.before)).size,36)
 ok.equal(new Set(entries.map(x=>x.after)).size,36)
 ok.deepEqual(compare.builds.map(s=>s.version),['v1.1','v1.2'])
 const manifests={}
 for(const v of compare.builds){
   ok.equal(v.draft,false)
   empty(v.checks)
   ok.equal(v.web,sha('releases/'+v.version+'/'+web+'/dist/index.html'))
   ok.equal(Object.keys(v.shots).length,36)
   for(const r of entries){
     const f=v.shots[r.key],path=v.version+'/'+r.key+'.jpg'
     ok.equal(f.before,r.before);ok.equal(f.after,r.after)
     ok.equal(f.error,0);ok.equal(f.info.fence,'ready')
     ok.match(f.info.api,/WebGL 2/)
     ok.equal(f.dragging,['drag','vane','kiln','lantern'].includes(r.mode))
     if(v.version==='v1.2'){
       ok.equal(f.info.scenery,courts[r.court].key);ok.ok(+f.info.warm>=122)
       const other=compare.builds[0].shots[r.key]
       for(const k of ['clock','before','after','tile','dragging','target'])ok.equal(f[k],other[k],r.key+' '+k)
       ok.notEqual(f.sha256,other.sha256)
     }
     ok.equal(sha(shots+path),f.sha256,path)
     const {width,height}=await sharp(shots+path).metadata()
     ok.deepEqual([width,height],compare.viewport)
     manifests[path]=f.sha256
   }
 }
 for(const x of courts){
   const z=entries.filter(t=>t.key.startsWith(x.key+'-'))
   ok.deepEqual(z.map(t=>t.mode),['idle','drag','danger','elements','ultimate'])
   ok.ok(z[2].stats.danger>=14&&z[3].stats.fire&&z[3].stats.oil&&z[3].stats.electric)
   ok.ok(z[4].ms&&z[4].before!==z[4].after)
 }
 ok.equal(gallery.sha256,sha(shots+'compare.html'))
 ok.equal(gallery.pairs,36);ok.equal(gallery.cells,49);ok.equal(gallery.layouts.length,10)
 ok.ok(gallery.layouts.every(g=>!g.clips.length))
 empty(gallery)
 for(const [key,digest] of Object.entries(gallery.images))ok.equal(sha(shots+'viewer/'+key+'.jpg'),digest)
 const {left,right,channels,difference}=gallery.pixels
 ok.ok(channels>=500000&&left===0&&right===0&&difference>10)
 ok.equal(metrics.scenery.length,4)
 for(const m of metrics.scenery){
    ok.equal(m.after.edges,84);ok.equal(m.before.edges,84)
    ok.ok(m.before.median>m.after.median&&m.lower>60)
 }
 ok.ok(metrics.plates>=360&&metrics.plateRange.min>90)
 step('同局截图、分界线、验格与石缝采样',{pairs:entries.length,pixels:gallery.pixels,sceneEdges:metrics.scenery.map(m=>m.lower),images:hash(JSON.stringify(manifests))})
}

function checkSight(){
 const z=result('legibility',false)
 ok.equal(z.tests,300);ok.equal(z.issues,0);ok.deepEqual(z.examples,[])
 ok.ok(z.samples>38000&&z.maxDanger>=29)
 ok.equal(z.samples*49,z.cells);ok.equal(z.samples*6,z.layouts)
 ok.ok(z.labels>1800000&&z.nameplates>750000&&z.inscriptions>3500000)
 ok.equal(z.crosses+z.pictograms+z.words,z.inscriptions)
 ok.equal(z.labels,z.crosses*2)
 const legends=result('legends')
 ok.equal(legends.summary.screens,54)
 ok.ok(legends.summary.numbers>750&&legends.summary.halfRange.min>=90&&legends.summary.correlation.min>=.5)
 ok.ok(legends.summary.markRange.min>=55&&legends.summary.markRange.count>800)
 ok.deepEqual(legends.issues,[])
 const records=[]
 for(const host of ['web','native']){
   const p=linked('pointer-'+host,host)
   ok.equal(p.runs.length,6);ok.equal(p.frames.length,27);ok.equal(p.centres,49*6)
   ok.ok(p.verified>=74000)
   ok.deepEqual(p.runs.map(r=>r.device.dpr).sort(),[1,1,1.25,1.5,1.75,2])
   for(const [i,shot] of p.frames.entries()){
     ok.equal(shot.file,legends.pairs[i].paths[host==='native'?1:0])
     ok.equal(sha(shot.file),shot.sha256)
   }
   for(const t of p.runs){
     empty(t.checks)
     ok.equal(t.centres.length,49);ok.equal(new Set(t.centres).size,49)
     ok.equal(t.edges.length,4)
     for(const e of t.edges)ok.deepEqual(e.trail,t.centres)
     ok.deepEqual(t.step.marked,t.step.steps)
     ok.ok(t.rect.width<=t.device.width+1&&t.rect.height<=t.device.height+1)
     if(host==='native')ok.deepEqual([t.bounds.width,t.bounds.height],[t.device.width,t.device.height])
     for(const d of t.drags){
       ok.equal(d.tip.overlap,0);ok.ok(d.tip.text.includes(String(d.damage)))
       ok.notEqual(d.before,d.after)
     }
   }
   const drops=p.runs.flatMap(t=>t.drags.map(d=>[d.key,d.p,d.damage,d.before,d.after]))
   ok.equal(drops.length,9)
   records.push(drops)
 }
 ok.deepEqual(records[0],records[1])
 step('血条、图记、伤害、落点和显示缩放',{cases:z,readback:legends.summary,centres:588,edges:2352,drops:18})
}

function checkGround(){
 const metrics=[]
 for(const host of ['web','native']){
   const s=linked('surfaces-'+host,host)
   ok.equal(s.checksum,fingerprint[host])
   ok.equal(s.rounds,6);ok.equal(s.boots.length,6);ok.equal(s.samples.length,14)
   ok.deepEqual(s.boots.map(x=>x.seed),[628920,628921,628922,628923,628924,628925])
   ok.equal(s.checks.length,7);s.checks.forEach(empty)
   const g=s.aggregate
   ok.equal(g.compile+g.link+g.pictures,0)
   ok.deepEqual(g.longTasks,[])
   for(const m of [...s.samples,...s.boots]){
      const t=m.timing
      ok.equal(t.error,0)
      ok.equal(t.primed.fence,'ready');ok.equal(t.final.fence,'ready')
      ok.ok(+t.primed.warm>=122&&t.live.draws>0)
      ok.equal(t.live.link+t.live.compile+t.live.pictures,0)
      ok.ok(t.first>=t.at&&t.done>t.first)
      ok.deepEqual(t.tasks,[])
      ok.equal(m.fps.intervals,m.frameToFrame.length)
   }
   for(const [group,track] of [[s.samples,g.board],[s.boots,g.entry]]){
     const dt=group.flatMap(x=>x.frameToFrame)
     ok.equal(track.intervals,dt.length)
     ok.equal(track.fps,+(1000*dt.length/dt.reduce((a,n)=>a+n,0)).toFixed(2))
     ok.equal(track.over50,0)
     ok.ok(track.fps>=110&&track.p95<=9)
   }
   ok.ok(g.board.fps>=115&&g.board.seconds>=34)
   ok.ok(s.samples.some(x=>x.after.gone>=10))
   ok.ok(s.samples.some(x=>x.after.hot>=20&&x.after.fire>=12))
   ok.ok(s.samples.some(x=>x.after.electric>=22&&x.after.fire>=10))
   metrics.push({host,...g})
 }
 step('新进程首战、雨线、火海、断桥与绝技',{metrics})
}

function checkSustained(){
 const rows=[]
 for(const host of ['web','native']){
   const s=linked('sustained-'+host,host)
   ok.equal(s.checksum,fingerprint[host]);ok.equal(s.rounds,0)
   ok.deepEqual(s.samples.map(m=>m.key),['rainfront','edge','storm','gui-xu-danger'])
   ok.equal(s.checks.length,1);s.checks.forEach(empty)
   const g=s.aggregate
   ok.equal(g.compile+g.link+g.pictures,0);ok.deepEqual(g.longTasks,[])
   const every=s.samples.flatMap(m=>m.frameToFrame)
   ok.equal(every.length,g.board.intervals)
   ok.equal(g.board.fps,+(1000*every.length/every.reduce((x,y)=>x+y,0)).toFixed(2))
   ok.ok(g.board.seconds>=76&&g.board.fps>=110&&g.board.p95<=9)
   for(const x of s.samples){
     const t=x.timing
     ok.equal(t.error,0);ok.equal(t.primed.fence,'ready')
     ok.equal(t.live.link+t.live.compile+t.live.pictures,0)
     ok.equal(t.sweep.moves,196);ok.equal(t.sweep.altDown,2);ok.equal(t.sweep.altUp,2)
     ok.ok(t.sweep.elapsed>=14600&&t.sweep.elapsed<17350)
     ok.deepEqual(t.tasks,[])
     ok.equal(x.frameToFrame.length,t.frames.length-1)
     ok.ok(x.fps.seconds>=19&&x.fps.fps>=110)
   }
   rows.push({host,moves:784,switches:8,...g})
 }
 step('连续战场巡查与透视切换',{rows})
}
function checkFilm(){
 const film=linked('reel-web','web')
 const viewer=result('viewer'),scenes=result('compare')
 ok.equal(new Set(viewer.traces.rows).size,64)
 ok.equal(Object.keys(viewer.traces.sources).length,6)
 for(const group of ['burst','surfaces','sustained'])for(const host of ['web','native']){
   const id=group+'-'+host
   ok.equal(viewer.traces.sources[id],sha(root+id+'.json'))
 }
 ok.equal(viewer.reel.sha256,film.sha256)
 ok.equal(viewer.reel.playing,true)
 ok.deepEqual(viewer.reel.decoded,film.shots.map(t=>t.key))
 empty(film.checks)
 ok.equal(film.shots.length,16);ok.equal(film.rate,30);ok.equal(film.checked,true)
 ok.equal(new Set(film.shots.map(x=>x.key)).size,16)
 for(const t of film.shots){
   const scene=scenes.entries.find(e=>e.key===t.key)
   ok.equal(t.fromFrame,scene.before)
   ok.deepEqual([t.seed,t.role,t.act],[scene.seed,scene.role,scene.act])
   ok.ok(t.framesDuring450>=14&&t.maxGapMs<68&&t.metrics.complete)
   ok.ok(t.metrics.unique/t.metrics.frames>=.945&&Math.abs(1-t.metrics.ratio)<.04)
 }
 const path='media/v1.2/WickboundSkies-Reforged.mp4'
 ok.equal(film.sha256,sha(path));ok.equal(film.bytes,statSync(path).size)
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_chapters','-show_streams','-of','json',path],{windowsHide:true}))
 const [video,sound]=probe.streams
 ok.deepEqual([video.codec_name,video.width,video.height,video.r_frame_rate,+video.nb_frames],['h264',1920,1080,'30/1',film.frames])
 ok.deepEqual([sound.codec_name,+sound.sample_rate,sound.channels],['aac',48000,2])
 ok.ok(Math.abs(+video.duration-Number(sound.duration))<.09)
 ok.deepEqual(probe.chapters.map(x=>x.tags.title),film.shots.map(x=>x.title))
 execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-i',path,'-map','0:v','-map','0:a','-f','null','-'],{windowsHide:true})
 const pcm=execFileSync('ffmpeg',['-nostdin','-v','error','-i',path,'-map','0:a','-ar','48000','-ac','1','-f','f32le','pipe:1'],{windowsHide:true,maxBuffer:32*1024*1024})
 const m=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.byteLength/4)
 const levels=probe.chapters.map(c=>{
    const a=Math.round(c.start_time*48000),b=Math.min(m.length,Math.round(c.end_time*48000))
    let sum=0,peak=0
    for(let k=a;k<b;k++){peak=Math.max(peak,Math.abs(m[k]));sum+=m[k]**2}
    const rms=Math.sqrt(sum/(b-a))
    ok.ok(peak<1&&rms>.0001)
    return {title:c.tags.title,peak,rms}
 })
 step('十六段原声实录与解码',{frames:film.frames,unique:film.unique,seconds:video.duration,bytes:film.bytes,sha256:film.sha256,levels})
}

const suites={locked,assets:checkAssets,packages:checkPackages,migration:checkMigration,frames:checkFrames,
 sight:checkSight,ground:checkGround,sustained:checkSustained,timing:checkTiming,ui:checkUI,effects:checkEffects,film:checkFilm,source:checkSource}
const part=process.argv.slice(2)
for(const name of part.length?part:Object.keys(suites)){
  ok.ok(Object.hasOwn(suites,name),name)
  await suites[name]()
}
if(!part.length){
 journal.passed=true
 writeFileSync(root+'release.json',JSON.stringify(journal,null,2))
 console.log('Verified production evidence for v'+version)
}
