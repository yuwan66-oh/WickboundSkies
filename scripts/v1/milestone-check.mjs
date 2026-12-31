/** Recount the three published matrices from the raw individual outcomes.
 * Resolve an earlier gate's runtime hashes against its exact source snapshot,
 * never against the newer simulation. The only shared files are immutable
 * assets with an identical digest. This module does not open player data. */
import {strict as check} from 'node:assert'
import {readFileSync,existsSync} from 'node:fs'

const groupKey=t=>[t.role,t.hard,t.style].join('/')
const freshLayout=()=>({entered:0,arrived:0,won:0})
const freshAct=()=>({...freshLayout(),layouts:Array.from({length:3},freshLayout)})
const actStats=t=>[t.entered,t.arrived,t.won]
function tally(q,arrived,won){
 q.entered++
 if(arrived)q.arrived++
 if(won)q.won++
}
const styles=['tactician','navigator','random','armor']

export function verifyMilestones({json,add,files}){
 const validated=[],used=new Set()
 for(const [version,label,offset,n,roles,acts] of [
  ['v0.5','isolated',41001,640,2,1],
  ['v0.8','audit08',114001,512,3,3],
  ['v1.0','certified',419001,2048,3,3]
 ]){
  const dir='reports/'+version+'/'+label+'/'
  const s=json(dir+'summary.json')
  check.equal('v'+s.version,version)
  check.equal(s.offset,offset);check.equal(s.label,label);check.equal(s.count,n)
  const seeds=new Set(Array.from({length:n},(_,i)=>(Math.imul(offset+i,0x9e3779b1)+0x5f356495)>>>0))
  check.equal(seeds.size,n)
  for(const seed of seeds){check.ok(!used.has(seed),'cross-version sample repeated');used.add(seed)}
  const groups=new Map()
  for(let role=0;role<roles;role++)for(const hard of [false,true])for(const style of styles){
    groups.set(groupKey({role,hard,style}),{seeds:new Set(),wins:0,maps:[0,0,0],clears:[0,0,0],acts:Array.from({length:acts},freshAct)})
  }
  check.equal(s.groups.length,groups.size)
  let total=0,controls=0,controlledWins=0
  const partitions=files(dir.slice(0,-1)).filter(p=>p.endsWith('.jsonl'))
  for(const file of partitions){
   add(file)
   const lines=readFileSync(file,'utf8').trim().split(/\r?\n/)
   for(const line of lines){
     const r=JSON.parse(line)
     const g=groups.get(groupKey(r))
     check.ok(g&&seeds.has(r.seed)&&!g.seeds.has(r.seed),file+' '+r.seed)
     check.ok(Number.isInteger(r.role)&&Number.isInteger(r.act)&&r.act>=1&&r.act<=acts)
     check.equal(typeof r.hard,'boolean');check.equal(typeof r.win,'boolean')
     check.ok([0,1,2].includes(r.layout))
     total++;g.seeds.add(r.seed);g.maps[r.layout]++
     if(r.win){g.wins++;g.clears[r.layout]++}
     if(['random','armor'].includes(r.style)){controls++;if(r.win)controlledWins++}
     if(acts===1)continue
     check.equal(r.maps[0],r.layout)
     check.equal(r.victories.length,r.win?3:r.act-1)
     for(let stage=1;stage<=r.act;stage++){
       const layout=r.maps[stage-1]
       check.ok([0,1,2].includes(layout))
       const a=g.acts[stage-1],boss=r.reached.includes(stage),clear=r.victories.includes(stage)
       check.ok(!clear||boss)
       tally(a,boss,clear);tally(a.layouts[layout],boss,clear)
     }
   }
  }
  check.equal(controls,n*roles*4);check.equal(controlledWins,0)
  check.equal(total,s.total);check.equal(total,n*groups.size)
  const remaining=new Set(groups.keys())
  const audited=acts===3?json(dir+'audit.json'):null
  if(audited){check.equal(audited.groups.length,groups.size);check.deepEqual(audited.shared,[])}
  let wins=0
  for(const row of s.groups){
   const key=groupKey(row),g=groups.get(key)
   check.ok(remaining.delete(key));check.equal(g.seeds.size,n)
   check.equal(row.n,n);check.equal(row.w,g.wins)
   wins+=g.wins
   check.deepEqual(row.byMap.map(t=>t.n),g.maps)
   check.deepEqual(row.byMap.map(t=>t.w),g.clears)
   if(!audited)continue
   const other=audited.groups.find(b=>groupKey(b)===key)
   check.equal(other.n,n);check.equal(other.wins,g.wins)
   check.equal(row.acts.length,acts);check.equal(other.acts.length,acts)
   for(const [i,chapter] of g.acts.entries()){
     const a=row.acts[i],b=other.acts[i]
     check.deepEqual(actStats(a),actStats(chapter))
     check.deepEqual(actStats(b),actStats(chapter))
     for(const [map,z] of chapter.layouts.entries()){
       const x=a.layouts.find(v=>v.layout===map),y=b.layout.find(v=>v.id===map)
       check.deepEqual(actStats(x),actStats(z))
       check.deepEqual([y.entered,y.boss,y.won],actStats(z))
     }
   }
  }
  check.equal(remaining.size,0)
  validated.push({version,n,groups:groups.size,partitions:partitions.length,total,wins,controls,controlledWins})
 }
 const all=validated.reduce((t,row)=>t+row.total,0)
 check.equal(all,71680);check.equal(used.size,3200)
 const test=(v,label,n)=>{
   const t=json('reports/'+v+'/'+label+'.json')
   check.ok(t.success);check.equal(t.numFailedTests,0);check.equal(t.numPendingTests,0)
   check.equal(t.numTotalTests,n);check.equal(t.numPassedTests,n)
   return {count:n,start:t.startTime,end:Math.max(...t.testResults.map(x=>x.endTime))}
 }
 const m1=test('v0.5','unit',221),i=test('v0.5','frozen-final',182)
 const m2=test('v0.8','verified-active',428),j=test('v0.8','verified-legacy',182)
 const m3=test('v1.0','verified-active',501)
 const frozen=json('reports/v1.0/final-rules.json').frozen
 const before=json('reports/v0.8/core-gates.json')
 const when=Date.parse(before.observedUTC)
 check.ok(Math.max(m1.end,i.end)<Math.min(m2.start,j.start))
 check.ok(Math.max(m2.end,j.end)<when&&when<Date.parse(frozen)&&Date.parse(frozen)<m3.start)
 const build='reports/v0.5/build.log'
 add(build)
 const log=readFileSync(build,'utf8')
 check.match(log,/tsc --noEmit/);check.match(log,/built in/);check.doesNotMatch(log,/error TS\d/)
 const web=json('reports/v0.5/web.json')
 check.ok(web.passed);check.deepEqual(web.o.errors,[]);check.deepEqual(web.o.outside,[])
 check.deepEqual(web.rows.map(z=>[z.role,z.seed,z.plan.length]),[[0,173,82],[1,179,74]])
 check.ok(web.rows.every(t=>t.saved&&t.payout>0&&t.hp>0))
 const legacy=json('reports/v0.5/migration.json')
 check.ok(legacy.sourceReadOnly&&legacy.legacyRetained&&legacy.realProfileUntouched&&legacy.passed&&legacy.classicStep)
 check.ok(before.passed);check.equal(before.version,'0.8.0');check.equal(before.items.length,16)
 const prefix='archive/v0.8/'
 const historical=json(prefix+'source.json')
 const count=Object.keys(before.evidence).length
 check.equal(count,377)
 for(const [name,item] of Object.entries(before.evidence)){
    let path=name
    if(!name.startsWith('reports/v0.8/')){
      check.equal(historical[name],item.sha256,name)
      if(!name.startsWith('assets/')||existsSync(prefix+name))path=prefix+name
    }
    check.equal(add(path,item.sha256).size,item.bytes,path)
 }
 const m2stress=json('reports/v0.8/stress-audit.json')
 check.ok(m2stress.passed);check.equal(m2stress.states,100000);check.equal(m2stress.errors,0)
 check.equal(m2stress.endPredictions,m2stress.states);check.equal(m2stress.energyChecks,m2stress.playPredictions)
 return {groups:validated,rawRows:all,seeds:used.size,verifiedM2:count,tests:[m1,m2,m3],m2Gate:before.observedUTC,rules:frozen}
}
