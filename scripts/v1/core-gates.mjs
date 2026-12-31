import {existsSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
const version=JSON.parse(readFileSync('package.json','utf8')).version
const v='v'+version.slice(0,3),m2=v==='v0.8'
const folder='reports/'+v+'/',matrix=m2?'audit08':'certified'
const result={version,observedUTC:new Date().toISOString(),items:[],evidence:{},passed:false}
const hash=x=>createHash('sha256').update(x).digest('hex')
const evidence=f=>{
 const buf=readFileSync(f);result.evidence[f]={bytes:buf.length,sha256:hash(buf)}
 return buf
}
const read=n=>JSON.parse(evidence(folder+n+'.json').toString('utf8').replace(/^\uFEFF/,''))
const test=(check,details)=>result.items.push({check,details})
const requireRows=(a,n)=>assert.equal(a.length,n)
const observed=o=>{assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])}
const titles=m2?['web']:['web','native']
const summaryName=process.argv[2]||'verified'
const active=read(summaryName+'-active'),legacy=read(summaryName+'-legacy')
for(const a of [active,legacy]){
 assert.equal(a.numFailedTests,0);assert.equal(a.numPendingTests,0)
 assert.equal(a.numPassedTests,a.numTotalTests)
}
assert.ok(active.numPassedTests>=428&&legacy.numPassedTests===182)
const log=evidence(folder+summaryName+'-types.log').toString('utf8')
assert.ok(log.includes('tsc --noEmit')&&!log.includes('error TS'))
const frozen=!m2?read(summaryName+'-m2'):null
if(frozen){assert.equal(frozen.numPassedTests,428);assert.equal(frozen.numFailedTests,0);assert.equal(frozen.numPendingTests,0)}
test('类型与单测',{active:active.numPassedTests,legacy:legacy.numPassedTests,frozen08:frozen?.numPassedTests})
const stats=read(matrix+'/audit')
assert.equal(stats.entries,stats.seedCount*24);assert.ok(stats.seedCount>=(m2?512:1024))
assert.deepEqual(stats.shared,[]);assert.equal(stats.controls.wins,0)
if(!m2){
  const before=read('final-rules'),s=read(matrix+'/summary')
  assert.equal(before.offset,s.offset)
  assert.equal(before.n,stats.seedCount)
  assert.equal(before.title,matrix)
  assert.equal(before.sha256,stats.seedListSha256)
  assert.ok(stats.seedCount>=2048)
  assert.ok(stats.previousChecked>50000)
  for(const [name,h] of Object.entries(before.files))assert.equal(hash(evidence(name)),h,name)
  assert.ok(s.groups.length===24&&s.deck==='default'&&s.lamp==='default')
  const calibration=read('holdout/audit')
  assert.ok(calibration.seedCount===1024&&calibration.seedListSha256!==before.sha256)
  for(const dir of ['tuning','tuning-two'])assert.equal(read(dir+'/summary').trainingOnly,true)
  test('预留种子和规则校验',{frozen:before.frozen,ruleFiles:Object.keys(before.files).length,checkedAgainst:stats.previousChecked,digest:before.sha256})
}
for(const g of stats.groups){
 assert.equal(g.n,stats.seedCount)
 if(g.style==='navigator'||g.style==='tactician'){
   assert.ok(g.rate>0)
   assert.ok(g.acts.every(a=>a.layout.every(x=>x.won>0)))
 }
}
for(const f of readdirSync(folder+matrix).filter(x=>x.endsWith('.jsonl')))evidence(folder+matrix+'/'+f)
test('三幕独立种子矩阵',{seedCount:stats.seedCount,groups:stats.groups.length,entries:stats.entries,controls:stats.controls,spread:stats.spread})
const state=read(m2?'stress-audit':'stress')
assert.ok(state.passed&&!state.errors)
assert.ok(state.states>=100000&&state.states===state.endPredictions&&state.energyChecks===state.playPredictions&&state.triggers>0)
assert.ok(state.afterPlayProjections===state.playPredictions&&state.maxChain===49&&state.fullBoards>=1&&state.uniqueCards===168&&state.uniqueRelics===42)
assert.ok(Object.values(state.blocks).every(n=>n>0))
test('战斗状态、触发上限和重复结算',state)
const mirror=read('feather')
assert.ok(mirror.templates.length===100&&mirror.safe===19600&&mirror.safe===mirror.checks&&mirror.relocated===200&&mirror.tax===3)
test('镜影避险',{safe:mirror.safe,templates:mirror.templates.length,relocated:mirror.relocated})
const career=read('lifetime/summary')
assert.ok(career.profile.board.length>=10)
assert.deepEqual(career.missing,[])
assert.equal(career.profile.badges.length,28)
assert.ok(career.profile.endlessBest>=54)
assert.ok(career.rows.some(x=>x.topRate===108&&x.relics===42&&x.empty>0))
assert.ok(career.rows.filter(x=>x.mode==='daily').every(x=>x.earned===0))
test('长阶、每日与成就',{runs:career.rows.length,passes:career.passes,best:career.profile.endlessBest,load:career.loadCount})
for(const row of career.rows){
 const tape=read('lifetime/run-'+row.id)
 assert.equal(tape.code,row.code);assert.equal(tape.actions.length,row.steps)
}
const configs=read('charter/overview')
assert.equal(configs.games,792);assert.equal(configs.masks.length,11)
assert.ok(configs.masks.every(x=>x.n===72&&x.wins>0))
test('契约与备份复演',configs)
const economy=read('course/summary')
assert.ok(economy.rows>=120&&economy.runs>=1000&&economy.summaries.every(s=>s.firstMax<15))
assert.ok(economy.summaries.some(s=>s.full===s.profiles))
test('经济曲线',economy)
const migration=read('migration')
assert.ok(migration.passed&&migration.realProfileUntouched&&migration.sourceReadOnly&&migration.classicStep&&migration.legacyRetained)
assert.equal(migration.packaged,!m2)
test('原版桌面存档路径',migration)
const recovery=read('continuity')
assert.ok(recovery.frames>=20000&&recovery.reruns===recovery.cases&&recovery.corrupt>=5000)
assert.ok(Object.keys(recovery.stages).length===8)
test('旧版往返',{frames:recovery.frames,transitions:recovery.transitions,corrupt:recovery.corrupt})
const trials=read('solutions')
requireRows(trials,15)
for(const a of [1,2,3]){
 const rows=trials.filter(x=>x.actId===a)
 assert.equal(rows.filter(x=>!x.bolt&&x.wins>0).length,4)
 for(const r of rows){requireRows(r.traces,64);assert.equal(r.traces.filter(t=>t.win).length,r.wins)}
}
test('首领解法',trials.map(r=>[r.actId,r.desc,r.wins,r.traces.length]))
const replays=read('replay-audit')
for(const r of replays){
 const data=evidence(folder+'replays/'+r.key+'.json')
 assert.equal(hash(data),r.sha256)
 assert.equal(r.rooms,18);assert.ok(r.hp>0)
}
for(const key of ['signature-0','signature-1','signature-2','high-voltage','duel','breakthrough','story-0','story-1','story-2'])assert.ok(replays.some(r=>r.key===key))
const highlights=read('showcase')
assert.ok(highlights.counts.duel&&highlights.counts.breakthrough&&highlights.best.breakthrough.after===0)
test('结局战录与完整过招',{count:replays.length,duels:highlights.counts.duel,bursts:highlights.counts.breakthrough})
if(!m2){
 const layout=read('legibility')
 assert.ok(layout.passed&&layout.bars>=50000&&!layout.issues.length&&Object.keys(layout.perFile).length>=31)
 test('逐帧标注边界',{steps:layout.steps,combat:layout.combat,bars:layout.bars,pops:layout.pops})
}
const peaks=read('headroom')
assert.equal(peaks.length,25)
assert.ok(peaks.every(p=>p.peak>0&&p.peak<1&&!p.left.beyond&&!p.right.beyond))
test('立体声峰值 192 kHz',{max:Math.max(...peaks.map(p=>p.peak))})
const audio=read('sound-check')
assert.ok(audio.passed&&audio.audio.length===25&&audio.audio.every(x=>x.clip===0&&x.peak>0)&&audio.allTracks.length===14)
observed(audio.o);test('三路音量与音频解码',audio.rows)
for(const key of titles){
 const run=read(key),hand=read(key+'-handoff'),retry=read(key+'-recovery')
 assert.ok(run.passed&&hand.passed&&retry.passed)
 assert.deepEqual(run.rows.map(r=>r.role).sort(),[0,1,2])
 for(const entry of run.rows){
  assert.deepEqual(entry.victories,[1,2,3])
  assert.ok(entry.hp&&entry.plan.length>100&&entry.reloads.length>=14)
 }
 observed(run.o);observed(hand.o)
 assert.ok(hand.once===1)
 assert.equal(retry.runs.length,3)
 assert.ok(retry.ms.length>=24&&retry.p95<1000&&retry.under===retry.ms.length)
 retry.observations.forEach(observed)
 test(key+' 输入、恢复与热重开',{steps:run.rows.map(r=>r.plan.length),seeds:run.rows.map(r=>r.seed),p95:retry.p95,max:retry.max,n:retry.ms.length})
}
const sessions=read('sessions/overview')
const names=Object.keys(sessions)
assert.ok(names.length>=(m2?2:1))
for(const n of names){
 const x=read('sessions/'+n)
 observed(x.observe)
 assert.ok(x.complete&&x.elapsed>=1800&&x.gl.fps>=60&&x.host.renderer===sessions[n].engine)
 test(n+' 连续 30 分钟',{elapsed:x.elapsed,stages:x.rooms.length,actions:x.actions,gl:x.gl,ms:x.initial.ms})
}
for(const f of ['src','desktop','assets']){
 for(const r of readdirSync(f,{recursive:true,withFileTypes:true}).filter(t=>t.isFile()))evidence((r.parentPath+'/'+r.name).replaceAll('\\','/'))
}
result.passed=true
writeFileSync(folder+'core-gates.json',JSON.stringify(result,null,2))
console.log(v,'PASS',result.items.map(t=>t.check),'proof files',Object.keys(result.evidence).length)
