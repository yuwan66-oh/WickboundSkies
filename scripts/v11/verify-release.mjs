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
import {inspectSound} from './loudness.mjs'
const root='reports/v1.1/',release='releases/v1.1/',shots='screenshots/v1.1/'
const win='WickboundSkies-win32-x64',web='WickboundSkies-Web'
const asar=release+win+'/resources/app.asar',exe=win+'/WickboundSkies.exe'
const cleanName=/^((?!\.\.).)+$/
const hash=buf=>createHash('sha256').update(buf).digest('hex')
const sha=p=>hash(readFileSync(p))
const read=p=>readFileSync(p,'utf8')
const json=p=>JSON.parse(read(p))
const version=json('package.json').version
ok.equal(version,'1.1.0')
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
 const counts=[182,428,501,690]
 for(const path of ['tests.log','checkout-test.log']){
   const input=read(root+path)
   const found=[...input.matchAll(/Tests\s+(\d+) passed \((\d+)\)/g)].map(m=>{ok.equal(m[1],m[2]);return +m[1]})
   ok.deepEqual(found,counts)
   journal.evidence[path]=hash(input)
 }
 const originalVersion='2f80f33a69c391d7e92f2988857579833513dcff'
 const tree=git('ls-tree','-rz',originalVersion,'src/sim','tests').split('\0').filter(l=>l.endsWith('.ts'))
 ok.equal(tree.length,46)
 for(const row of tree){
    const [meta,name]=row.split('\t')
    const expected=meta.split(' ').at(-1),raw=readFileSync('archive/v1.0/'+name)
    const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')
    ok.ok([blob(raw),blob(Buffer.from(raw.toString().replaceAll('\r\n','\n')))].includes(expected),name+' changed from v1.0.0')
 }
 const originals=json('test-support/inputs.json')
 ok.equal(c.inputs,originals.length);ok.ok(originals.length>=197)
 for(const [f,source,digest] of originals){
   ok.equal(sha('archive/'+f),digest,f)
   ok.equal(sha(source),digest,source)
 }
 ok.equal(originals.filter(([n])=>n.startsWith('v1.0/tests/')&&n.endsWith('.test.ts')).length,18)
 step('历史测试、全新安装、类型与源码清单',{files:c.files,largest:c.largest,counts,tree:c.treeHash,baseline:originalVersion,originalFiles:tree.length})
}
function checkAssets(){
 const build=result('rebuild'),a=result('assets')
 ok.equal(build.version,version);ok.equal(build.asar,fingerprint.native)
 ok.equal(a.asar,build.asar);ok.equal(a.exe,sha(release+exe));ok.equal(build.lock,sha('package-lock.json'))
 ok.equal(a.pkg.version,version);ok.equal(a.assetCount,352)
 ok.equal(a.families.card,93);ok.equal(a.families.relic,48);ok.equal(a.families.music,27)
 ok.equal(a.families.medal,36);ok.equal(a.families.units,26);ok.equal(a.families.replays,49)
 const clips=a.assets.filter(v=>v.path.startsWith('assets/replays/thunder/'))
 ok.equal(new Set(clips.map(v=>v.sha256)).size,43)
 ok.ok(clips.every(z=>sha(root+'sequences/'+z.path.split('/').at(-1))===z.sha256))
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
 for(const text of ['再赌一把','赌暗匣','带走还是加注']){
   for(const k of [...files('src/ui').filter(k=>k.endsWith('.ts')).map(k=>'src/ui/'+k),'src/sim/playback.ts','docs/COMPENDIUM.md','docs/QUICKSTART.txt'])
     ok.ok(!read(k).includes(text),k+' '+text)
 }
 for(const [k,label] of [['src/ui/views.ts','携金前往'],['src/sim/playback.ts','启暗匣'],['src/ui/overlays.ts','落袋与携金']])ok.ok(read(k).includes(label),k+' '+label)
 step('运行资产与两个发行目录',{assets:a.assetCount,masters:a.sourceCount,files:listed.length,embedded:plain.length,asar:a.asar})
}
function checkRules(){
 const proof=readdirSync(root).filter(k=>/^replica-\d+-agreement\.json$/.test(k)).map(k=>result(k.slice(0,-5)))
 for(const type of ['pressure','matrix']){
   const seal=result('rules-'+type,false)
   for(const [path,key] of Object.entries(seal.files))ok.equal(sha(path),key,path)
   ok.deepEqual(Object.keys(seal.files).filter(k=>k.startsWith('src/sim/')).sort(),files('src/sim').filter(k=>k.endsWith('.ts')).map(k=>'src/sim/'+k))
   const rerun=proof.filter(v=>v.type===type&&v.rulesHash===hash(JSON.stringify(seal.files))).at(-1)
   ok.ok(rerun&&rerun.expected===rerun.observed,type+' did not reproduce')
   if(type==='matrix')ok.equal(rerun.entries,98304)
   else ok.equal(rerun.states,250000)
 }
 const c=result('compatibility')
 ok.equal(c.series,576);ok.equal(c.imported,c.series);ok.equal(c.tapes,c.series);ok.equal(c.first,c.series)
 ok.ok(c.states>=145000&&c.validBackups>3000&&c.seekPairs>=360&&c.forges>500&&c.endlessContinuation>0)
 ok.equal(c.old,c.now)
 step('v1.0 旧档与逐步战录',{series:c.series,steps:c.steps,states:c.states,hash:c.old})
 const z=result('stress')
 ok.equal(z.target,250000);ok.equal(z.states,z.target);ok.equal(z.errors,0)
 ok.equal(z.energyChecks,z.playPredictions);ok.equal(z.endPredictions,z.states);ok.equal(z.afterPlayProjections,z.playPredictions)
 ok.equal(z.uniqueCards,186);ok.equal(z.uniqueRelics,48);ok.equal(z.maxChain,49)
 ok.ok(z.maxVanes>1&&z.maxVanes<=49&&z.fullVanes>0&&z.fullBoards>0&&z.roundTrips>40000)
 ok.ok([...z.tiers,...z.tales,...Object.values(z.devices),...Object.values(z.blocks)].every(n=>n>0))
 step('实扣、出牌、回合末、能量、奖励和机关队列',{states:z.states,checks:z.playPredictions+z.afterPlayProjections+z.endPredictions,hits:z.actualHits,roundtrips:z.roundTrips})
}


function checkBalance(){
 const h=result('final-4096/audit',false)
 ok.equal(h.entries,98304);ok.equal(h.seedCount,4096);ok.equal(h.shared.length,0)
 ok.equal(h.controls.n,49152);ok.equal(h.controls.wins,0);ok.equal(h.groups.length,24)
 const outcomes=dir=>files(root+dir).filter(k=>/\.jsonl$/.test(k)).flatMap(k=>read(root+dir+'/'+k).trim().split('\n')).sort()
 const orig=outcomes('final-4096'),seal=readdirSync(root).filter(k=>/^replica-\d+-agreement\.json$/.test(k))
   .map(k=>json(root+k)).find(q=>q.type==='matrix'&&q.seedHash===h.seedListSha256)
 ok.equal(orig.length,h.entries)
 ok.ok(seal);ok.equal(hash(orig.join('\n')),seal.expected)
 ok.equal(hash(outcomes(seal.label).join('\n')),seal.observed)
 ok.ok(h.groups.every(r=>r.n===4096&&(r.style==='armor'||r.style==='random'?r.wins===0:r.acts.every(a=>a.layout.every(m=>m.won>0)))))
 for(const v of h.spread){
   ok.equal(v.byRole.length,3)
   ok.ok(v.byRole.every(r=>r.n===(v.style==='paired'?8192:4096)))
 }
 const side=result('detours/outcomes'),tiers=result('tiers-final/results'),top=result('pen-10/ten')
 ok.equal(side.entries,24576);ok.equal(side.controls,12288);ok.equal(side.controlWins,0)
 ok.equal(tiers.n,16896);ok.equal(top.battles,4608)
 const last=result('ten-512/ten')
 ok.equal(last.offset,16387031);ok.equal(last.n,512);ok.equal(last.battles,12288)
 ok.equal(last.summary.length,12)
 const high=outcomes('ten-512').map(s=>JSON.parse(s))
 ok.equal(high.length,last.battles)
 ok.equal(new Set(high.map(x=>[x.seed,x.role,x.style,x.forged,x.hard].join('/'))).size,high.length)
 const seeds=new Set(high.map(x=>x.seed))
 ok.equal(seeds.size,last.n)
 ok.ok(orig.every(row=>!seeds.has(JSON.parse(row).seed)))
 for(const pack of last.summary){
   ok.equal(pack.groups.length,3)
   for(const [role,g] of pack.groups.entries()){
     const rows=high.filter(x=>x.role===role&&x.hard===pack.hard&&x.forged===pack.full&&(pack.style==='both'||pack.style===x.style))
     ok.equal(g.n,pack.style==='both'?1024:512)
     ok.equal(rows.length,g.n);ok.equal(rows.filter(x=>x.win).length,g.w)
     ok.ok(g.w>0&&g.w<g.n)
   }
 }
 ok.equal(tiers.levels.length,11)
 ok.ok(tiers.levels.every((l,i)=>l.tier===i&&l.multiplier===(10+i)/10&&l.routes.every(a=>a.groups.every(g=>g.n===256&&g.w>0))))
 for(const d of [tiers,side]){
   ok.equal(d.visits.length,8);ok.equal(d.gifts.length,16);ok.equal(d.cards.length,9)
   ok.ok([...d.visits,...d.gifts,...d.cards,...(d.devices||d.fixtures)].every(x=>x>0))
 }
 step('独立矩阵、两种对照、支路、十阶与锻造',{entries:h.entries,seedHash:h.seedListSha256,controls:h.controls,spread:h.spread,detours:side.entries,tiers:tiers.n,extra:top.battles,ten:last.battles})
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
   const choices=linked('choices-'+host,host);empty(choices.checks)
   ok.equal(new Set(choices.rows.map(x=>[x.id,x.opt].join('-'))).size,24)
   ok.equal(new Set(choices.inns.map(x=>[x.role,x.act,x.carry].join('-'))).size,12)
   for(const v of choices.rows.filter(v=>v.opt!==2))await photo(prefix+'choices/tale-'+v.id+'-'+v.opt+'.jpg')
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
   }
   controls.push({host,keyboard:kbd.keys,gamepad:pad.keys,rumbleRequests:pad.rumbles.length,maxRestart:rec.max,p95Restart:rec.p95,
     journeyCommands:summary(campaign.rows,'steps'),restores:campaign.rows.reduce((a,r)=>a+r.reloads.length,0),
     scenes:display.views,controls:display.controls,cards:display.cards})
 }
 ok.deepEqual(campaigns[0],campaigns[1])
 const shell=linked('shell','native')
 ok.equal(shell.passes.length,8)
 shell.observations.forEach(empty)
 step('双端三职业与十阶、八段奇遇、驿站、读档、操控、桌面壳与缩放',{controls})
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
       ok.ok(+x.frame.warm>=64)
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
     ok.equal(t.fence,'ready');ok.ok(+t.warm>=64)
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
 ok.equal(existsSync('.tmp/v11/portable-'+z.ticket),false)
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
 const m=result('migration-zip')
 ok.ok(m.fromZip);ok.equal(m.newExe,sha(release+exe))
 ok.equal(m.newAsar,fingerprint.native)
 ok.equal(m.oldExe,sha('releases/v1.0/'+exe))
 ok.equal(m.unchangedSourceFiles>0,true)
 ok.equal(m.native.replayed,m.slots[0].actions);ok.equal(m.native.next,m.web.next)
 ok.equal(m.web.replayed,m.native.replayed)
 ok.deepEqual(m.slots.map(s=>s.phase),['hub','map','battle'])
 ok.ok(m.slots.every(s=>s.code.startsWith('WKS-100-')&&s.history&&s.forge.length&&s.badges.length&&s.previous&&s.hash&&s.actions>200))
 ok.equal(m.sessions.length,4)
 for(const s of m.sessions)empty(s.journal)
 step('解压副本上的旧卷接续、备份、读档和续战',{unchangedSource:m.unchangedSourceFiles,actions:m.slots.map(s=>s.actions),slots:m.slots.map(s=>s.phase)})
}
async function checkComparison(){
 const p=linked('comparison-web','web')
 ok.deepEqual(p.builds.map(x=>x.button),['再赌一把','携金前往'])
 ok.equal(p.builds[0].web,sha('releases/v1.0/'+web+'/dist/index.html'))
 ok.equal(p.builds[1].web,fingerprint.web)
 ok.deepEqual(p.entries.map(z=>z.key),['map','cast-35','cast-22','cast-6','cast-47','surge-0','surge-1','surge-2'])
 for(const [i,b] of p.builds.entries()){
   empty(b.checks)
   for(const z of p.entries){
    const file='contrast/'+(i?'after':'before')+'-'+z.key+'.jpg'
    ok.equal(b.files[z.key],sha(shots+file))
    ok.notEqual(p.builds[0].files[z.key],p.builds[1].files[z.key])
    await photo(file,1920)
   }
 }
 step('同一灯卷与同一指令的前后对照',{pairs:p.entries.length})
}
function checkReview(){
 const page=result('review')
 ok.equal(page.pairs,8);ok.equal(page.tables,20);ok.equal(page.tiers,11);ok.equal(page.series,80)
 ok.deepEqual(page.errors,[]);ok.ok(page.widths.includes(1280))
 const html=read(shots+'review.html')
 ok.doesNotMatch(html,/__REVIEW__|__BASE__|\.tmp\//)
 ok.ok(read(shots+'index.html').includes('href="review.html"'))
 const data=JSON.parse(html.split('const d=')[1].split('\n')[0])
 ok.deepEqual(data.counts,[4096,1024]);ok.equal(data.matrix.length,60)
 ok.deepEqual(data.tiers,result('tiers-final/results').levels)
 for(const [i,host] of ['native','web'].entries()){
   const p=linked('burst-'+host,host)
   ok.deepEqual(data.measure[i].all,p.during)
   ok.deepEqual(data.measure[i].shots.map(s=>s.frames),p.sessions.map(v=>v.burst))
 }
 step('离线对比、通关和逐帧交互页面',{album:sha(shots+'index.html'),review:sha(shots+'review.html')})
}
async function checkMovie(){
 const album=result('album')
 ok.equal(album.tabs.reduce((s,n)=>s+n,0),61);ok.equal(album.before,12);ok.equal(album.alternatives,8)
 ok.equal(album.chapters,43);ok.equal(album.highlights,13);ok.equal(album.modes,320);ok.deepEqual(album.errors,[])
 const html=read(shots+'index.html')
 ok.doesNotMatch(html,/sample-film|\.tmp\/|__GALLERY__/)
 const clips=[]
 for(const [key,title,count] of [['film','Ultimates',43],['highlights','Highlights',13]]){
   const m=result(key),path='media/v1.1/WickboundSkies-'+title+'.mp4'
   if(key==='film'){
     ok.equal(m.entry,fingerprint.web);empty(m.checks)
     ok.ok(m.unique/m.frames>.8)
     ok.ok(m.shots.every(v=>v.framesDuring450>=8&&v.metrics.unique/v.metrics.frames>.64))
   }
   ok.equal(new Set(m.shots.map(z=>z.key)).size,count)
   ok.equal(m.media.chapters.length,count)
   ok.equal(sha(path),m.sha256);ok.equal(statSync(path).size,m.bytes)
   ok.ok(html.includes(path))
   const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_chapters','-show_format','-of','json',path],{windowsHide:true,encoding:'utf8'}))
   ok.equal(probe.chapters.length,count)
   ok.deepEqual(probe.chapters.map(c=>c.tags.title),m.shots.map(s=>s.name))
   const video=probe.streams.find(s=>s.codec_type==='video'),audio=probe.streams.find(s=>s.codec_type==='audio')
   ok.equal(video.width,1920);ok.equal(video.height,1080);ok.equal(video.codec_name,'h264')
   ok.equal(video.r_frame_rate,'30/1')
   ok.equal(audio.codec_name,'aac');ok.equal(+audio.sample_rate,48000)
   ok.equal(m.media.format.duration,probe.format.duration)
   execFileSync('ffmpeg',['-nostdin','-xerror','-v','error','-i',path,'-map','0:v','-map','0:a','-f','null','-'],{windowsHide:true})
   // Inspect the actual muxed soundtrack, not just the presence of an audio track.
   const pcm=execFileSync('ffmpeg',['-nostdin','-xerror','-v','error','-i',path,'-map','0:a:0','-vn','-ac','2','-ar','48000','-f','f32le','-'],{maxBuffer:96*1024**2,windowsHide:true})
   const floats=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.byteLength/4)
   ok.ok(Math.abs(floats.length/96000-(+video.duration))<.15,'Sound duration differs '+path)
   const db=v=>+(20*Math.log10(Math.max(1e-10,v))).toFixed(2)
   const chapters=probe.chapters.map(ch=>{
     const start=Math.round(+ch.start_time*48000)*2,last=Math.min(floats.length,Math.round(+ch.end_time*48000)*2)
     let peak=0,sum=0
     ok.ok(last-start>96000)
     for(let i=start;i<last;i++){
       const x=floats[i]
       peak=Math.max(peak,Math.abs(x));sum+=x*x
     }
     const rms=Math.sqrt(sum/(last-start))
     ok.ok(peak>.001&&peak<1&&rms>.0001,'Audio peak or silence in '+ch.tags.title)
     return {chapter:ch.tags.title,peakDb:db(peak),rmsDb:db(rms)}
   })
   const loudness=inspectSound(path)
   ok.ok(loudness.truePeakDbtp<=-1,'Reserve true peak headroom '+path)
   ok.ok(m.shots.every(x=>x.metrics.audioMode==='alac'))
   clips.push({path,count,seconds:+probe.format.duration,bytes:m.bytes,sha256:m.sha256,loudness,chapters})
 }
 ok.ok(album.native>=59&&album.samples>=140)
 const pictures=files(shots).filter(k=>k.endsWith('.jpg'))
 for(const k of ['camp/theatre.jpg','story/carry-1.jpg','trials/unlocked.jpg','trials/ending.jpg','trials/badges.jpg','migration/native-slots.jpg','migration/native-replay.jpg'])await photo(k)
 const images=pictures.map(k=>[k,sha(shots+k)])
 step('原声双片、相册与截图',{clips,album:album.samples,allPhotos:pictures.length,digests:hash(JSON.stringify(images))})
}
const groups={
  source:checkSource,assets:checkAssets,rules:checkRules,balance:checkBalance,
  effects:checkEffects,interfaces:checkUI,timing:checkTiming,packages:checkPackages,
  migration:checkMigration,comparison:checkComparison,film:checkMovie,review:checkReview
}
const choose=process.argv.slice(2)
for(const k of choose.length?choose:Object.keys(groups)){
 ok.ok(Object.hasOwn(groups,k),k)
 await groups[k]()
}
if(!choose.length){
 journal.passed=true
 journal.finished=new Date().toISOString()
 writeFileSync(root+'release.json',JSON.stringify(journal,null,2))
 console.log('PASS v'+version,journal.checks.length,'checks',Object.keys(journal.evidence).length,'reports',root+'release.json')
}
