/** Read-only entry point for an existing release. Use --seal once after
 * the candidate tests and the player guide have been published locally.
 * Recheck the archives, extracted file lists and all test provenance.
 * Runtime save directories are private and must never be indexed here. */
import {readFileSync,readdirSync,existsSync,writeFileSync,lstatSync} from 'node:fs'
import {normalize,resolve,dirname,relative} from 'node:path'
import {strict as ok} from 'node:assert'
import {createHash} from 'node:crypto'
import {extractFile,listPackage} from '@electron/asar'
import {execFileSync} from 'node:child_process'
import {verifyMilestones} from './milestone-check.mjs'
const r='reports/v1.0/',v='releases/v1.0/',seal=process.argv.includes('--seal')
const target=r+'release.json'
const evidence={},groups=[],seen=new Map()
const digest=data=>createHash('sha256').update(data).digest('hex')
function bytes(p){
 const f=resolve(p)
 ok.ok(f.startsWith(resolve('.')+(process.platform==='win32'?'\\':'/')),p)
 ok.ok(!lstatSync(f).isSymbolicLink(),p)
 return readFileSync(f)
}
function add(p,expected){
 if(!seen.has(p)){
   const data=bytes(p)
   const info={size:data.length,sha256:digest(data)}
   seen.set(p,info);evidence[p]=info
 }
 const now=seen.get(p)
 if(expected)ok.equal(now.sha256,expected.toLowerCase(),p)
 return now
}
function json(p){
 const buf=bytes(p)
 ok.equal(digest(buf),add(p).sha256,p)
 return JSON.parse(buf.toString('utf8').replace(/^\uFEFF/,''))
}
const read=f=>json(r+f+'.json')
function passed(f){const a=read(f);ok.equal(a.passed,true,f);return a}
function fine(o){ok.deepEqual(o.errors,[]);ok.deepEqual(o.outside,[])}
function say(k,verified){groups.push({k,verified});console.log('PASS',k,JSON.stringify(verified).slice(0,190))}
function files(dir){
 return readdirSync(dir,{withFileTypes:true,recursive:true}).filter(t=>t.isFile()).map(t=>(t.parentPath+'/'+t.name).replaceAll('\\','/')).sort()
}
function ensureDevice(z){
 ok.match(z.webgl,/WebGL 2/);ok.deepEqual(z.images,[]);ok.ok(z.fonts.every(Boolean))
}
const pkg=json('package.json')
ok.equal(pkg.version,'1.0.0')
const pub=passed('archives')
const manifest=passed('assets')
const asar=v+'WickboundSkies-win32-x64/resources/app.asar'
ok.equal(pub.version,pkg.version)
ok.equal(pub.packages.length,2)
add(v+'SHA256SUMS.txt')
const hashes=readFileSync(v+'SHA256SUMS.txt','utf8').trim().split(/\r?\n/).map(x=>{
 const parts=x.split('  ');ok.equal(parts.length,2)
 const [h,p]=parts;ok.match(h,/^[A-F0-9]{64}$/);ok.equal(h,pub.checksums[p])
 add(v+p,h);return [p,h]
})
ok.deepEqual(Object.fromEntries(hashes),pub.checksums)
ok.equal(hashes.length,3)
for(const z of pub.packages){
 ok.equal(z.verifiedFiles,z.manifest.length)
 const prefix=v+z.product+'/'
 ok.equal(add(v+z.archive,z.sha256).size,z.compressedBytes)
 const unique=new Set()
 let total=0
 for(const x of z.manifest){
   ok.ok(!unique.has(x.file));unique.add(x.file)
   ok.doesNotMatch(x.file,/WickboundData|node_modules|\.tmp|\.log$|Local Storage|^[/.]|\.\.\//i)
   ok.equal(add(prefix+x.file,x.sha256).size,x.bytes)
   total+=x.bytes
 }
 ok.equal(total,z.unpackedBytes)
}
ok.equal(add(asar,manifest.asar).size,manifest.asarBytes)
ok.equal(add(v+'WickboundSkies-win32-x64/WickboundSkies.exe',manifest.exe).size,manifest.exeBytes)
ok.equal(pub.packages.find(t=>t.product==='WickboundSkies-Web').manifest.length,manifest.webFiles)
ok.equal(manifest.assetCount,manifest.assets.length);ok.equal(manifest.sourceCount,manifest.originals.length)
for(const row of [...manifest.assets,...manifest.originals])ok.equal(add(row.path,row.sha256).size,row.bytes)
for(const [kind,n] of Object.entries({card:84,relic:42,medal:32,units:23,art:24,music:25,replays:6})){
 const series=manifest.assets.filter(row=>row.path.startsWith('assets/'+kind+'/'))
 ok.equal(series.length,n);ok.equal(new Set(series.map(t=>t.sha256)).size,n)
}
const embedded=listPackage(asar).map(p=>p.replaceAll('\\','/').replace(/^\//,'')).sort()
const packed=embedded.filter(p=>!embedded.some(q=>q.startsWith(p+'/')))
ok.equal(packed.length,manifest.embedded)
ok.deepEqual(packed,[...files('dist'),...files('desktop'),'package.json'].sort())
for(const p of packed){
 const payload=extractFile(asar,normalize(p))
 if(p==='package.json')ok.equal(JSON.parse(payload).version,pkg.version)
 else{
   const h=digest(payload)
   add(p,h);if(p.startsWith('dist/'))add(v+'WickboundSkies-Web/'+p,h)
 }
}
for(const x of manifest.assets)add('dist/'+x.path.slice(7),x.sha256)
for(const z of pub.packages){
 const f=v+z.product+'/'
 add(f+'开始游戏.txt',add('docs/QUICKSTART.txt').sha256)
 add(f+'THIRD_PARTY_LICENSES.md',add('dist/THIRD_PARTY_LICENSES.md').sha256)
}
const playNote='先读我-游玩说明.txt'
const folder='WickboundSkies-win32-x64'
const distribution=passed('friends-clean')
ok.equal(distribution.packages.length,2)
for(const part of distribution.packages){
 const group=pub.packages.find(p=>p.product===part.product)
 ok.equal(group.archive,part.zip)
 ok.equal(group.sha256,part.hash)
 ok.equal(group.compressedBytes,part.bytes)
 ok.equal(group.verifiedFiles,part.files)
 ok.equal(group.manifest.some(x=>x.file===playNote),part.product===folder)
}
ok.equal(add(v+folder+'/'+playNote).sha256,add('docs/'+playNote).sha256)
ok.ok(readFileSync('docs/'+playNote,'utf8').includes('更多信息 → 仍要运行'))
say('payload',{verifiedZipFiles:pub.packages.map(q=>q.verifiedFiles),asar:packed.length,assets:manifest.assetCount,masters:manifest.sourceCount})
const built=passed('rebuild')
ok.equal(built.lock,add('package-lock.json').sha256)
ok.equal(built.asar,manifest.asar)
ok.equal(built.assets,manifest.assetCount);ok.equal(built.generated.length+built.assets,built.files)
ok.equal(built.files,files('dist').length)
for(const [k,c] of Object.entries(built.bundle)){
 ok.equal(add('dist/'+k,c.sha256).size,c.bytes)
 ok.equal(add(v+'WickboundSkies-Web/dist/'+k,c.sha256).size,c.bytes)
}
say('clean renderer rebuild',{node:built.node,vite:built.vite,sources:built.sources,generated:built.generated.length,files:built.files})
const portable=passed('portable'),unzip=passed('extraction')
ok.equal(unzip.ticket,pub.ticket);ok.equal(portable.ticket,pub.ticket)
ok.deepEqual(portable.checksums,pub.checksums)
ok.ok(unzip.aclRestored&&unzip.denied.length===2&&unzip.files===pub.packages.reduce((s,t)=>s+t.verifiedFiles,0))
ok.deepEqual(portable.profiles.map(t=>t.label),['primary','alternate','alternate','alternate'])
ok.ok(portable.checks.length===3&&portable.checks.every(t=>t.actual===t.expected))
ok.equal(portable.checks.at(-1).actual,portable.exported)
ok.notEqual(portable.checks[0].actual,portable.exported)
ok.equal(portable.web.seals,1);ok.equal(portable.web.resumes,2)
fine(portable.web.o);ensureDevice(portable.web.device);ensureDevice(portable.device)
say('extracted runtime and write denial',portable.steps)
const transport=passed('native-transport'),mix=passed('native-sound')
ok.equal(transport.asar,manifest.asar);ok.equal(mix.source,manifest.asar)
fine(transport.o);fine(mix.o);ensureDevice(transport.device)
ok.equal(transport.files,261);ok.equal(transport.ranges,100)
ok.equal(transport.assets.length,transport.files)
ok.equal(new Set(transport.assets.map(x=>x.file)).size,transport.files)
let mediaBytes=0,ranges=0
for(const item of transport.assets){
  const raw=bytes(item.file)
  mediaBytes+=raw.length;ranges+=item.slices.length
  ok.equal(add(item.file).sha256,item.all.sha256)
  ok.equal(item.all.status,200);ok.equal(item.all.count,raw.length)
  ok.equal(item.slices.length,item.file.endsWith('.mp3')?4:0)
  for(const x of item.slices){
     const m=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(x.at)
     ok.ok(m);ok.equal(x.status,206)
     ok.equal(+m[3],raw.length);ok.equal(x.count,+m[2]-+m[1]+1)
     ok.equal(x.sha256,digest(raw.subarray(+m[1],+m[2]+1)))
  }
}
ok.equal(ranges,transport.ranges);ok.equal(mediaBytes,transport.bytes)
for(const a of [mix,passed('sound-check')]){
 ok.equal(a.audio.length,25);ok.equal(new Set(a.allTracks).size,14)
 ok.ok(a.audio.every(f=>f.clip===0&&f.rms>.0005))
 ok.deepEqual(a.rows.map(t=>t.peak>.00005),[false,true,true,false,true,false,true])
 for(const t of a.mix)for(const key of t.tracks)ok.ok(t.music.some(q=>q.name===key&&q.peak>.00001&&!q.paused&&!q.error))
}
add(r+'native-sound-replay.json')
say('local media and sound',{files:transport.files,bytes:transport.bytes,ranges,stems:mix.allTracks.length})
say('milestones and all three raw matrices',verifyMilestones({json,add,files}))
const core=passed('core-gates')
ok.equal(core.version,pkg.version)
for(const [f,z] of Object.entries(core.evidence))ok.equal(add(f,z.sha256).size,z.bytes)
const stress=passed('stress')
ok.equal(stress.states,100000)
ok.equal(stress.states,stress.endPredictions);ok.equal(stress.errors,0)
ok.equal(stress.playPredictions,stress.afterPlayProjections);ok.equal(stress.energyChecks,stress.playPredictions)
const rerun=passed('reproduced')
const allGames=dir=>files(dir).filter(p=>p.endsWith('.jsonl')).flatMap(p=>{add(p);return readFileSync(p,'utf8').trim().split('\n')}).sort().join('\n')
for(const key of ['matrix','pressure']){
 const c=rerun[key]
 ok.match(c.label,/^replica-\d+$/)
 ok.equal(c.type,key);ok.equal(c.passed,true)
 ok.equal(c.rulesHash,add(r+'final-rules.json').sha256)
 ok.equal(c.expected,c.observed)
 ok.deepEqual(c,passed(c.label+'-agreement'))
 if(key==='matrix'){
   ok.equal(c.entries,49152);ok.equal(c.seeds,2048)
   ok.equal(c.seedHash,read('final-rules').sha256)
   ok.equal(c.expected,digest(allGames(r+'certified')))
   ok.equal(c.observed,digest(allGames(r+c.label)))
 }else{
   const again=passed(c.label)
   ok.equal(c.states,100000)
   const {actualMs:t1,...a}=stress,{actualMs:t2,...b}=again
   ok.deepEqual(a,b)
   ok.equal(c.observed,digest(JSON.stringify(b)))
 }
}
say('recomputed from original seeds',{games:rerun.matrix.entries,states:rerun.pressure.states})
ok.equal(stress.maxChain,49);ok.ok(stress.triggers>100000&&stress.actualHits>500000)
const matrix=read('certified/audit'),pair=passed('certified/margins')
const rows=read('certified/defeats').rows
ok.equal(matrix.seedCount,pair.seedCount);ok.equal(matrix.seedCount,2048)
ok.equal(matrix.controls.wins,0);ok.equal(matrix.controls.n,24576)
ok.equal(matrix.entries,49152);ok.deepEqual(matrix.shared,[])
for(const t of matrix.spread){
 const fractions=t.byRole.map(z=>z.w/z.n)
 const gap=+(100*(Math.max(...fractions)-Math.min(...fractions))).toFixed(2)
 ok.equal(t.gap,gap)
 const title={paired:'等权',tactician:'战术',navigator:'预演'}[t.style]
 const onRoute=pair.disagreements.filter(x=>x.hard===t.hard&&x.title===title)
 ok.equal(onRoute.length,3)
 ok.equal(gap,Math.max(...onRoute.map(x=>Math.abs(x.estimate))))
}
ok.equal(pair.disagreements.length,18);ok.equal(rows.length,pair.losses)
ok.equal(rows.length,matrix.groups.filter(x=>['navigator','tactician'].includes(x.style)).reduce((t,z)=>t+z.n-z.wins,0))
const tests=['active','legacy','m2'].map(n=>read('verified-'+n).numPassedTests)
ok.ok(tests[0]>=501&&tests[1]===182&&tests[2]===428)
say('simulation',{tests,states:stress.states,groups:matrix.groups.length,seeds:matrix.seedCount,losses:pair.losses,items:core.items.length})
const tactics=read('no-thunder/outcomes'),sources=read('no-thunder/inputs')
ok.equal(add('scripts/v1/no-thunder.ts',sources.policy).sha256,sources.policy)
ok.equal(tactics.results.length,8)
const raw=files(r+'no-thunder').filter(f=>f.endsWith('.jsonl')).flatMap(f=>{add(f);return readFileSync(f,'utf8').trim().split('\n').map(x=>JSON.parse(x))})
ok.equal(raw.length,tactics.games);ok.equal(raw.length,4096)
const disjoint=new Set(files(r+'certified').filter(f=>f.endsWith('.jsonl')).flatMap(f=>readFileSync(f,'utf8').trim().split('\n').map(t=>JSON.parse(t).seed)))
ok.ok(raw.every(x=>x.thunder===0&&!disjoint.has(x.seed)))
for(const x of tactics.results){
 const group=raw.filter(t=>t.hard===x.hard&&t.key===x.key)
 ok.equal(group.length,512);ok.equal(new Set(group.map(t=>t.seed)).size,512)
 ok.equal(x.wins,group.filter(t=>t.win).length)
 ok.deepEqual(x.clears,[1,2,3].map(a=>group.filter(t=>t.bosses>=a).length))
 ok.ok(x.wins>0&&x.best.elemental===0&&x.best.onBoss.every(n=>n>0))
 add(r+'no-thunder/'+x.detail.file,x.detail.sha256)
}
say('legal non-thunder runs',tactics.results.map(t=>t.clears))
const storage=passed('storage'),shell=passed('shell'),migration=passed('migration')
ok.equal(storage.o.length,3);storage.o.forEach(fine);ok.equal(storage.quota.quota,'QuotaExceededError')
ok.equal(storage.cases.length,6)
ok.ok(shell.prod&&migration.packaged&&migration.sourceReadOnly&&migration.classicStep)
shell.observations.forEach(fine)
for(const n of ['backup','window','midrun','suspend-event','webgl-restore','single-instance','fullscreen','clamp'])ok.ok(shell.passes.includes(n))
const preserved=passed('legacy-readonly')
ok.ok(preserved.filenameCount>0&&preserved.filenameCount===preserved.matched&&!preserved.saveContentsIncluded)
const retire=read('retired'),oldExtraction=read('legacy-extractions')
ok.equal(retire.removed+oldExtraction.total,5309951457)
ok.equal(retire.delta+oldExtraction.delta,5283745792)
const retiredMedia=read('retired-media'),sourceTree=read('media-stage')
ok.equal(sourceTree.asar,manifest.asar)
ok.equal(sourceTree.set.length,packed.length)
for(const x of sourceTree.set){
  const entry=extractFile(asar,normalize(x.path))
  ok.equal(digest(entry),x.embedded)
  if(x.path==='package.json'){
    ok.equal(add(r+'media-stage-package.json').sha256,x.sha256)
    ok.deepEqual(JSON.parse(entry),read('media-stage-package'))
  }else ok.equal(x.sha256,x.embedded)
}
ok.equal(retiredMedia.removed,retiredMedia.paths.reduce((n,x)=>n+x.bytes,0))
ok.equal(retiredMedia.removed,972808748)
ok.equal(retiredMedia.delta,retiredMedia.freeAfter-retiredMedia.freeBefore)
ok.equal(retiredMedia.paths.length,4)
const caches=passed('device-caches')
ok.equal(caches.scope,'.tmp/v1')
ok.equal(caches.cache.length,caches.folders)
ok.equal(caches.files,caches.cache.reduce((n,t)=>n+t.files,0))
ok.equal(caches.bytes,caches.cache.reduce((n,t)=>n+t.bytes,0))
ok.equal(caches.delta,caches.freeAfter-caches.freeBefore)
ok.equal(caches.preserved,1334)
for(const row of caches.cache){
 ok.doesNotMatch(row.folder,/\.\.|^[\\/]|:/)
 ok.match(row.folder,/\\(GPUCache|GrShaderCache|DawnGraphiteCache|DawnWebGPUCache|ShaderCache|Cache_Data)$/)
}
const retiredTotal=retire.removed+oldExtraction.total+retiredMedia.removed+caches.bytes
const retiredSpace=retire.delta+oldExtraction.delta+retiredMedia.delta+caches.delta
ok.equal(retiredTotal,7940729866);ok.equal(retiredSpace,7927078912)
say('temporary copies and test caches',{bytes:retiredTotal,freeSpaceDelta:retiredSpace,cacheFiles:caches.files})
const references=read('pilot/photos')
for(const snap of references)add(r+'pilot/screenshots/'+snap.file,snap.sha256)
say('save and restore',shell.passes)
const inns=passed('inns/overview'),matrixInput=read('inns/input')
ok.equal(inns.pairs,512);ok.equal(matrixInput.seeds.length,inns.pairs)
ok.equal(new Set(matrixInput.seeds).size,inns.pairs)
const previous=new Set([...disjoint,...raw.map(x=>x.seed)])
ok.ok(matrixInput.seeds.every(x=>!previous.has(x)))
ok.equal(inns.study,add('scripts/v1/inns.ts').sha256)
ok.equal(inns.rules,add(r+'final-rules.json').sha256)
ok.equal(inns.guide,add('docs/v1/choices.js').sha256)
ok.equal(inns.groups.length,6);ok.equal(inns.examples.length,12)
ok.equal(inns.files.length,48);ok.equal(inns.actions,12195)
const samples=files(r+'inns').filter(f=>f.endsWith('.jsonl')).flatMap(f=>{
 add(f)
 return readFileSync(f,'utf8').trim().split('\n').map(x=>JSON.parse(x))
})
ok.equal(samples.length,3072)
ok.equal(inns.turns.roots,samples.length)
const totals={stops:0,leaves:0,segments:0,paid:0,illegal:0}
for(const t of samples){
 const forks=Object.keys(t.stops).length
 ok.equal(t.segments,1+2*forks)
 ok.equal(Object.keys(t.leaves).length,1+forks)
 totals.stops+=forks;totals.leaves+=1+forks;totals.segments+=t.segments;totals.paid+=t.paid;totals.illegal+=t.illegal
}
ok.deepEqual({...totals,roots:samples.length},inns.turns)
ok.equal(totals.segments,19906);ok.equal(totals.leaves,11489)
const chosen=read('inns/selection')
ok.equal(chosen.length,12)
for(const y of chosen)ok.deepEqual(y,samples.find(x=>x.seed===y.seed&&x.role===y.role&&x.hard===y.hard))
for(const panel of inns.groups){
 const rs=samples.filter(p=>p.role===panel.role&&p.hard===panel.hard)
 const reached=rs.filter(p=>p.stops[''])
 ok.equal(rs.length,512);ok.equal(panel.entered,reached.length)
 ok.equal(new Set(rs.map(p=>p.seed)).size,512)
 ok.ok(rs.every(p=>matrixInput.seeds.includes(p.seed)))
 for(const k of ['SS','SG','GS','GG']){
   for(const [key,observed] of [['table',reached],['all',rs]]){
     const z=panel[key].find(t=>t.k===k)
     const arr=observed.map(t=>t.leaves[k]??t.leaves[k[0]]??t.leaves[''])
     ok.equal(z.n,arr.length)
     ok.equal(z.wins,arr.filter(s=>s.win).length)
     ok.equal(z.gold,arr.reduce((a,t)=>a+t.gold,0))
     ok.equal(z.marks,arr.reduce((a,t)=>a+t.marks,0))
     ok.equal(z.empty,arr.filter(t=>t.gold===0).length)
   }
 }
}
for(const f of inns.files){
 const path=r+'inns/'+f.file
 add(path,f.digest)
 const s=json(path)
 ok.equal(s.actions.length,f.steps)
 ok.equal(f.digest,chosen[f.id].leaves[f.k].digest)
 ok.deepEqual(s.actions.filter(c=>c[0]==='cross'),[...f.k].map(c=>['cross',Number(c==='G')]))
}
for(const host of ['web','native']){
  const p=passed(host+'-inns')
  ok.equal(p.source,add(r+'inns/overview.json').sha256)
  ok.equal(p.fingerprint,host==='native'?manifest.asar:add('dist/index.html').sha256)
  fine(p.o);ensureDevice(p.device)
  ok.equal(p.before,p.after);ok.equal(p.steps,inns.actions)
  ok.equal(p.inns,96);ok.equal(p.photos.length,7)
  for(const image of p.photos)add(image.path,image.sha256)
  ok.deepEqual(p.tapes.map(t=>t.digest),inns.files.map(f=>f.digest))
  for(const [i,t] of p.tapes.entries()){
     const f=inns.files[i],branch=chosen[f.id],end=branch.leaves[f.k]
     ok.equal(t.gold,end.gold);ok.equal(t.lost,end.lost);ok.equal(t.win,end.win)
     ok.equal(t.logged.length,2)
     for(const [j,x] of t.logged.entries()){
       const st=branch.stops[f.k.slice(0,j)]
       ok.equal(x.step,st.step);ok.equal(x.now,st.due);ok.equal(x.pot,st.pot)
       ok.equal(x.rate,st.bonus);ok.equal(x.next,st.bonus*(j?3:2))
     }
  }
}
say('matched inn decisions',{seeds:inns.pairs,departures:samples.length,inns:totals.stops,leaves:totals.leaves,invalid:totals.illegal,replays:inns.files.length})
const choices=passed('lessons/review')
ok.equal(choices.lessons.length,6);ok.equal(choices.tapes,12);ok.equal(choices.verifiedActions,1622)
for(const c of choices.lessons){
  ok.equal(c.variants.length,2)
  const original=r+c.origin+'.json'
  add(original,c.sourceSha256)
  const start=json(original)
  for(const v of c.variants){
    const trace=r+'lessons/'+v.file
    add(trace,v.sha256)
    const t=json(trace)
    ok.equal(t.code,c.code);ok.equal(t.code,start.code)
    ok.equal(t.actions.length,v.at);ok.equal(t.actions.length-c.step,v.captions.length)
    ok.deepEqual(t.actions.slice(0,c.step),start.actions.slice(0,c.step))
  }
}
for(const kind of ['web','native']){
 const player=passed(kind+'-lessons')
 fine(player.o);ensureDevice(player.device)
 ok.equal(player.fingerprint,kind==='native'?manifest.asar:add('dist/index.html').sha256)
 ok.equal(player.states,1622)
 ok.deepEqual(player.rows.map(x=>x.sha256),choices.lessons.flatMap(c=>c.variants.map(a=>a.sha256)))
 ok.equal(player.shots.length,18)
 for(const shot of player.shots)add(shot.path,shot.sha256)
}
say('branching replay cases',{lessons:choices.lessons.length,alternatives:choices.tapes,actions:choices.verifiedActions})
for(const host of ['web','native']){
 const h=passed(host),hand=passed(host+'-handoff'),input=passed(host+'-keyboard'),pad=passed(host+'-gamepad')
 const layout=passed(host+'-display'),extra=passed(host+'-postgame'),impacts=passed(host+'-impacts'),paths=passed(host+'-paths')
 const recovery=passed(host+'-recovery')
 const fresh=passed(host+'-onboarding')
 ok.equal(fresh.fingerprint,host==='native'?manifest.asar:add('dist/index.html').sha256)
 ok.deepEqual(fresh.rows.map(t=>t.role),[0,1,2])
 for(const t of fresh.rows){
   fine(t.o);ensureDevice(t.device)
   ok.ok(t.instruction.includes(t.opened.card)&&t.instruction===t.restore)
   ok.deepEqual(t.levels,{volume:.72,music:.31,sfx:.65,ambience:.17})
   ok.equal(t.checks.length,5)
   ok.equal(t.initial.navigation,'navigate')
   ok.equal(t.initial.ready,'ready')
   add(t.picture,t.digest)
 }
 say(host+' fresh profiles',{launchMs:fresh.rows.map(t=>t.launchToHubMs),cards:fresh.rows.map(t=>t.opened.card)})
 for(const t of [h,hand,input,pad,layout,extra,impacts,paths])fine(t.o)
 ensureDevice(h.device);ensureDevice(input.device);ensureDevice(pad.device)
 ok.equal(h.rows.length,3)
 ok.equal(h.rows.reduce((n,x)=>n+x.plan.length,0),839)
 for(const x of h.rows){
   ok.deepEqual(x.victories,[1,2,3]);ok.equal(x.reloads.length,16);ok.equal(x.bosses,3)
   const rec=read('replays/story-'+x.role)
   ok.deepEqual([...x.plan,['bank']],rec.actions)
   ok.equal(rec.code,x.share)
 }
 ok.ok(!input.virtual&&pad.virtual&&pad.hotplug&&pad.remap&&pad.rumbles.length>0)
 for(const a of [input,pad]){
   ok.ok(a.keys>500&&a.actions.length>220&&a.evidence.includes('ending'))
   for(const stage of [1,2,3])ok.ok(a.stages.includes(stage+'-battle')&&a.evidence.includes('target-'+stage))
 }
 ok.equal(extra.top,10);ok.equal(extra.badges,28);ok.equal(extra.daily.leader.won,true)
 ok.deepEqual(extra.daily.before,extra.daily.after);ok.equal(extra.endless.history.survived,3)
 ok.ok(extra.actions===extra.daily.steps+extra.endless.steps&&extra.reloads>=10)
 ok.ok(paths.rows.length===8&&paths.rows.every(t=>t.hits===0&&t.broken===3&&t.visits.length===3&&t.win))
 ok.equal(impacts.rows.length,6);ok.deepEqual(impacts.rows.filter(q=>q.displayed).map(q=>[q.displayed,q.removed]),[[1597,564],[960,571],[102,102],[195,262],[626,629]])
 ok.ok(recovery.ms.length===24&&recovery.max<1000&&recovery.runs.every(t=>t.reloadExact))
 ok.ok(hand.once===1&&hand.bytes>0&&hand.code.startsWith('WKS-100-'))
 say(host+' playthrough',{actions:h.rows.map(t=>t.plan.length),presses:[input.keys,pad.keys],rumbleCalls:pad.rumbles.length,postgame:extra.actions,restart95:recovery.p95})
 const total=layout.samples
 ok.deepEqual(layout.failures,[]);ok.equal(layout.views,total.length)
 ok.ok(layout.views>=(host==='web'?813:1473))
 ok.equal(layout.controls,total.reduce((s,t)=>s+t.hits,0));ok.equal(layout.cards,total.reduce((s,t)=>s+t.cards,0))
 for(const t of total){ok.deepEqual(t.viewport,layout.shapes[t.index]);ok.deepEqual(t.failures,[])}
 for(const name of Object.keys(layout.fixtures))for(const i of layout.shapes.keys())for(const font of [0,1,2]){
   ok.ok(total.some(t=>t.index===i&&t.label===name&&t.font===font))
 }
 if(host==='native'){
   ok.equal(layout.asar,manifest.asar)
   for(const d of [100,125,150,175,200]){
     const run=passed(host+'-display-'+d);ok.equal(run.device.dpr,d/100)
     ok.equal(run.asar,manifest.asar)
   }
 }
 say(host+' displays',{views:layout.views,controls:layout.controls,cards:layout.cards})
 const load=passed(host+'-load')
 if(host==='native')ok.equal(load.asar,manifest.asar)
 else ok.equal(load.releaseHash,add('dist/index.html').sha256)
 const rows=load.samples.filter(t=>t.name!=='prior')
 ok.equal(rows.length,host==='native'?9:12)
 // Derive every published timing directly from individual traces. The first
 // interval starts in the preceding scene, so retain it as well as its index.
 for(const name of host==='native'?['desktop']:['release','prior']){
   const batch=load.samples.filter(t=>t.name===name),summary=load[name]
   ok.equal(batch.length,load.count)
   for(const x of batch){
     const a=x.raw
     ok.equal(a.times.length,28)
     const frames=a.times.map((v,i)=>+(v-(i===0?a.prior:a.times[i-1])).toFixed(2))
     ok.deepEqual(frames,x.gaps)
     ok.equal(x.timing.toNextFrame,a.second-a.click)
     ok.equal(x.timing.toFirstGL,a.first-a.click)
     ok.equal(x.timing.longFrames,frames.filter(d=>d>33).length)
     ok.equal(x.timing.longTasks,a.tasks.filter(e=>e.start>=a.click-2).length)
     ok.equal(x.timing.maxFrame,Math.max(...frames))
   }
   for(const field of Object.keys(batch[0].timing)){
     const sample=batch.map(t=>t.timing[field])
     const total=+sample.reduce((a,b)=>a+b,0).toFixed(2)
     sample.sort((a,b)=>a-b)
     const pct=q=>+sample[Math.ceil(q*sample.length)-1].toFixed(2)
     ok.deepEqual(summary[field],{median:pct(.5),p95:pct(.95),max:pct(1),total})
   }
   for(const [field,key] of [['links','programs'],['uploads','assets']]){
     ok.equal(summary[field],batch.reduce((n,x)=>n+x.raw.battle[key],0))
   }
   if(name!=='prior'){
     ok.equal(summary.longTasks.total,0)
     ok.ok(batch.every(x=>x.raw.setup.assets===46&&x.raw.setup.programs===6))
   }
 }
 for(const x of rows){
   fine(x.o);ok.equal(x.canvas.fence,'ready');ok.ok(+x.canvas.warm>=40)
   ok.equal(x.raw.battle.assets,0);ok.equal(x.raw.battle.programs,0)
 }
 const stats=host==='native'?load.desktop:load.release
 say(host+' first battle',{n:rows.length,first:stats.toFirstGL,framesOver33:stats.longFrames.total,links:stats.links,uploads:stats.uploads})
}
const desktop=read('native'),web=read('web')
for(const row of desktop.rows){
 const peer=web.rows.find(y=>row.role===y.role)
 for(const field of ['plan','share','hp','gold','reloads'])ok.deepEqual(row[field],peer[field])
}
const overview=read('sessions/overview')
ok.ok(overview.arcDesktop&&overview.arcWeb)
for(const k of ['arcDesktop','arcWeb']){
 const s=read('sessions/'+k)
 ok.ok(s.complete&&s.elapsed>=1800&&s.gl.fps>=60)
 ok.equal(s.sha256,k==='arcDesktop'?manifest.asar:add('dist/index.html').sha256)
 ok.equal(s.host.renderer,overview[k].engine)
 ok.equal(overview[k].sha256,s.sha256)
 ok.equal(overview[k].rooms,s.rooms.length)
 ok.deepEqual(overview[k].gl,s.gl)
 if(k==='arcDesktop')ok.equal(overview[k].desktop.readings,s.memory.length)
 ok.ok(s.memory.every(t=>t.visible==='visible'))
 ok.equal(s.actions,s.runs.reduce((n,t)=>n+t.actions,0))
 for(const role of [0,1,2]){
   const wins=s.runs.filter(x=>x.role===role&&x.finalStage==='victory')
   ok.ok(wins.length>0)
   for(const win of wins){
     const battles=s.rooms.filter(x=>x.role===role&&x.seed===win.seed)
     ok.equal(battles.length,18)
     for(const act of [1,2,3])ok.equal(battles.filter(x=>x.chapter===act&&x.type==='boss'&&x.endHP>0).length,1)
   }
 }
 for(const field of ['over33','over50','samples'])ok.equal(s.gl[field],s.rooms.reduce((n,x)=>n+x.gl[field],0))
 ok.equal(s.gl.max,Math.max(...s.rooms.map(x=>x.gl.max)))
 ok.ok(Math.abs((s.gl.samples/s.gl.seconds)-s.gl.fps)<.006)
 ok.ok(s.gl.p50<=s.gl.p95&&s.gl.p95<=s.gl.p99&&s.gl.p99<=s.gl.max)
 for(const chapter of [1,2,3])ok.ok(s.rooms.some(t=>t.chapter===chapter))
 say(k,{wall:s.elapsed,fps:s.gl.fps,p95:s.gl.p95,p99:s.gl.p99,long:s.gl.over33})
}
const repeated=passed('sessions/repeated')
const profile=passed('sessions/memory')
ok.equal(profile.sha256,add(r+'sessions/repeated.json').sha256)
ok.equal(profile.journal.length,repeated.repeat+1)
ok.equal(profile.segments,18*repeated.repeat)
ok.equal(profile.steps,repeated.steps)
ok.ok(add(r+'sessions/MEMORY.md').size>1000)
fine(repeated.observation);ensureDevice(repeated.device)
ok.equal(repeated.asar,manifest.asar);ok.equal(repeated.tape,add('assets/replays/duel.json').sha256)
ok.equal(repeated.initial,repeated.final)
ok.ok(repeated.repeat>=12&&repeated.repeated===repeated.repeat)
ok.equal(repeated.steps,repeated.repeat*293)
for(const label of ['victory','room-1','room-18'])ok.equal(repeated.samples.filter(t=>t.label===label).length,repeated.repeat)
ok.equal(repeated.samples.filter(t=>t.label==='journal').length,repeated.repeat+1)
say('repeated identical 18-battle demo',{cycles:repeated.repeat,steps:repeated.steps,samples:repeated.samples.length})
const comparison=passed('sessions/media-comparison')
const baseMedia=passed('pilot/before-media/archives')
const candidate=baseMedia.packages.find(z=>z.product==='WickboundSkies-win32-x64')
ok.equal(add(r+'pilot/before-media/'+candidate.archive,candidate.sha256).size,candidate.compressedBytes)
ok.notEqual(baseMedia.checksums[candidate.archive],pub.checksums[candidate.archive])
ok.equal(comparison.current.asar,manifest.asar)
ok.notEqual(comparison.earlier.asar,comparison.current.asar)
ok.equal(comparison.earlier.tape,comparison.current.tape)
for(const [p,d] of Object.entries(comparison.sums))add(p,d)
for(const [k,s] of [['',comparison.current],['pilot/before-media/',comparison.earlier]]){
 const d=passed(k+'sessions/detached'),batch=passed(k+'sessions/residency')
 ok.equal(d.asar,s.asar);ok.equal(batch.asar,s.asar)
 ok.equal(d.tape,repeated.tape);ok.equal(batch.tape,repeated.tape)
 fine(batch.observation);ensureDevice(batch.device)
 ok.deepEqual(d.trace.errors,[])
 ok.equal(d.trace.unchanged,true);ok.equal(batch.initial,batch.final)
 ok.equal(d.trace.steps,7032);ok.equal(batch.steps,7032)
 ok.equal(d.samples.length,26);ok.equal(batch.samples.length,27)
 ok.equal(s.sample.length,24)
 for(const [index,x] of s.sample.entries()){
   ok.equal(x.main,batch.samples[index+1].list.find(q=>q.type==='Browser').mb)
   ok.equal(x.detached,d.samples[index+1].private)
   ok.equal(x.round,index+1)
 }
 ok.equal(s.detached.browser.peak,Math.max(...s.sample.map(x=>x.detached)))
 ok.equal(s.batch.browser.peak,Math.max(...s.sample.map(x=>x.main)))
}
ok.ok(add(r+'sessions/MEDIA.md').size>1000)
say('main-process private memory (MiB)',[comparison.earlier,comparison.current].map(s=>[s.ordinary.browser.peak,s.batch.browser.peak,s.detached.browser.peak]))
const av=passed('films')
const subtitles=read('captions')
const originals=passed('camera/stream-match')
ok.equal(av.results.length,2)
for(const f of av.results){
 const info=passed('film-'+f.name)
 ok.equal(info.sha256,f.sha256)
 ok.equal(originals.data.find(a=>a.name===f.name)?.sha256,f.sha256)
 const vtt=f.mp4.replace(/\.mp4$/,'.zh-CN.vtt')
 add(vtt)
 const cues=subtitles[f.name]
 ok.equal(cues.length,f.name==='FullRun'?33:22)
 const lines=readFileSync(vtt,'utf8')
 ok.equal(lines.split('-->').length-1,cues.length)
 for(const [i,[from,to,caption]] of cues.entries()){
   ok.ok(from>=0&&to>from&&to<=f.seconds+.05&&(!i||from>=cues[i-1][1]))
   ok.ok(lines.includes(caption))
 }
 ok.equal(add(f.mp4,f.sha256).size,f.bytes)
 ok.ok(f.decoded===f.frames&&!f.dark&&!f.quiet&&f.peak<0&&f.drift<.2)
 add(f.sheet);ok.equal(f.chapters.length,f.name==='Highlights'?8:10)
}
say('films',av.results.map(t=>[t.name,t.seconds,t.decoded,t.chapters.length]))
const guide=passed('guide')
ok.ok(guide.cards===84&&guide.relics===42&&guide.badges===28&&guide.units===18&&guide.issues.length===0)
ok.deepEqual(guide.exercises.map(o=>o.id),choices.lessons.map(c=>c.id))
ok.equal(guide.inns.rows,24);ok.equal(guide.inns.branches,48);ok.equal(guide.inns.examples.length,12)
ok.equal(guide.chapters.length,18);ok.equal(guide.styles,10);ok.equal(guide.tracks.length,9)
ok.ok(guide.faces.length===16&&guide.faces.every(z=>z.count===84&&!z.bad.length))
for(const shot of guide.shots)add(shot.path,shot.sha256)
say('interactive report and atlas',{links:guide.links,tracks:guide.tracks.length,chapters:guide.chapters.length,cardSamples:guide.faces.length*84})
for(const p of ['reports/v1.0/sessions/PERFORMANCE.md','reports/v1.0/certified/BALANCE.md','reports/v1.0/certified/PAIRED.md','reports/v1.0/final-rules.json','README.md','package-lock.json','index.html','tsconfig.json','vite.config.ts'])add(p)
for(const p of ['.gitignore','.gitattributes','.npmrc'])add(p)
for(const d of ['docs','scripts','tests','test-support','screenshots/v1.0'])for(const p of files(d))add(p)
for(const q of ['QA','RELEASE','ROADMAP','NO-THUNDER','M1','M2','INNS','COMPENDIUM','REPLAYS','MECHANICS','VISUAL_REVIEW'])ok.ok(add('docs/'+q+'.md').size>1000)
ok.ok(add('docs/v1/index.html').size>1000)
ok.equal(files('screenshots/v1.0').filter(x=>x.endsWith('.jpg')).length,330)
ok.equal(files('screenshots/v1.0/native').filter(x=>x.endsWith('.jpg')).length,162)
const paths=new Set()
let links=0
for(const md of ['README.md',...files('docs').filter(p=>p.endsWith('.md'))]){
 const content=readFileSync(md,'utf8')
 ok.doesNotMatch(content,/@(?:LONG_|REPEATED|ACT_ROWS|FRESH_LAUNCH|PENDING)|NaN(?:%|ms)|\[object Object\]/)
 for(const match of content.matchAll(/\]\(([^)]+)\)/g)){
   const path=match[1].split('#')[0]
   if(!path||/^[a-z]+:/i.test(path))continue
   const file=relative('.',resolve(dirname(md),decodeURI(path))).replaceAll('\\','/')
   ok.ok(!file.startsWith('../'),md+' -> '+file)
   if(!seal||file!==target)ok.ok(existsSync(file),md+' -> '+file)
   paths.add(file);links++
 }
}
ok.ok(links>=500)
say('local documentation',{references:links,unique:paths.size})
for(const p of ['screenshots/v0.8/10-mirror.jpg','screenshots/v0.8/08-boss-2.jpg','reports/v0.8/core-gates.json','reports/v0.5/diagnose.json'])add(p)
for(const p of files(r+'portable-fixtures'))add(p)
const snapshots=['v0.5','v0.8','v1.0']
for(const x of snapshots)add('archive/'+x+'/source.json')
const out=execFileSync(process.execPath,['scripts/v1/snapshot-check.mjs',...snapshots],{encoding:'utf8',windowsHide:true})
say('source snapshots',out.trim().split(/\r?\n/))
const now={version:pkg.version,passed:true,groups,files:seen.size,evidence:Object.fromEntries(Object.entries(evidence).sort(([a],[b])=>a<b?-1:a>b?1:0))}
if(seal){
 ok.ok(!existsSync(target),'Retain the original seal before creating a new one')
 writeFileSync(target,JSON.stringify(now,null,2))
}else{
 const stored=JSON.parse(readFileSync(target,'utf8'))
 ok.deepEqual(Object.keys(now.evidence),Object.keys(stored.evidence))
 for(const p of Object.keys(now.evidence))ok.deepEqual(now.evidence[p],stored.evidence[p],p)
 ok.deepEqual(now.groups,stored.groups)
 ok.equal(stored.files,now.files);ok.equal(stored.passed,true)
}
console.log('PASS Wickbound Skies 1.0.0',groups.length,'groups',seen.size,'files')
