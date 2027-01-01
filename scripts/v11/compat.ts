/** Cross-version proof. A live v1.0 generator chooses the commands. The
 * modern simulator must independently reproduce every serialized position,
 * not just the outcome, and a mix of genuine victories and losses. */
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {report} from '../lab'
import * as old from '../../archive/v1.0/src/sim'
import {advancePolicy} from '../../archive/v1.0/scripts/v1/policy'
import * as current from '../../src/sim'
const count=Number(process.argv[2]??64)
const modes=['story','daily','endless'] as const
const result={count,series:0,steps:0,states:0,validBackups:0,tapes:0,finished:0,imported:0,endlessContinuation:0,banks:0,
 winners:0,seekPairs:0,savedNames:0,first:0,ephemeral:0,forges:0,files:0,passed:false,old:'',now:''}
const a=createHash('sha256'),z=createHash('sha256')
const pacts=Array.from({length:16},(_,i)=>i).filter(old.validPacts)
const exact=(x:string,y:string)=>{
 if(x!==y){
   assert.deepEqual(JSON.parse(x),JSON.parse(y),'两个版本生成的状态不同')
   let i=0
   while(i<x.length&&x[i]===y[i])i++
   console.error('首个字节顺序差异',result.series,result.steps,i,x.slice(i-70,i+190),y.slice(i-70,i+190))
   throw Error('导出内容的顺序有变')
 }
 a.update(x);z.update(y);result.states++
}
const verify=(raw:string)=>{
 const m=current.verifiedBackup(raw)
 assert.ok(m,'旧卷无法由 1.1.0 完整导入')
 result.validBackups++;assert.equal(current.encode(m),raw)
 return m
}
for(let j=0;j<count;j++)for(let role=0;role<3;role++)for(const mode of modes){
 const s=old.newSave()
 s.slot=(role+j)%3;s.contracts=pacts[j%pacts.length]
 Object.assign(s.settings,{font:(role+2)%3,fast:j%2===0,reduced:j%4===0,patterns:!!(j%2),hideLesson:j%3===0,volume:.66,music:.81,ambience:.75,sfx:.43,rumble:j%3===2,pad:[2,1,0,3,4,5,6,7,8,9,10,11]})
 const seed=(Math.imul(90010+j,0x9e3779b1)+0x5f356495)>>>0
 Object.assign(s.profile,{gold:old.upgrades.reduce((a,u)=>a+u.cost,5000),clears:2,marks:Math.max(...old.upgrades.map(u=>u.marks)),attempts:6,wins:2,badges:[0,2,5,9,17,25,26,27],pity:j%20})
 for(let i=0;i<j%(old.upgrades.length+1);i++)assert.ok(old.buy(s,i))
 const day=20260101+Math.floor(j/28)%12*100+j%28
 assert.ok(old.expedition(s,mode,role,seed,day))
 const bot={rng:seed^0x11223344}
 let n=verify(old.encode(s))
 const prior=s.game!.entry!,ticket=old.share(prior)
 assert.equal(current.share(n.game!.entry!),ticket)
 assert.deepEqual(current.parseShare(ticket),prior)
 result.imported++
 for(let t=0;t<1000;t++){
   const r=s.game!
   if(['victory','defeat'].includes(r.stage))break
   if(r.lands!>=4){result.endlessContinuation++;break}
   const cmd=advancePolicy(r,j%3?'tactician':'navigator',!!(j%2),bot,!!(j%4))
   assert.ok(old.perform(s,cmd))
   assert.ok(current.perform(n,cmd))
   const bytes=old.encode(s)
   exact(bytes,current.encode(n))
   if(r.battle&&r.stage==='battle'){
      assert.equal(JSON.stringify(r.battle.effects),JSON.stringify(n.game!.battle!.effects))
      result.ephemeral++
   }
   result.steps++
   if(t%83===29){n=verify(bytes);r.battle&&(r.battle.effects=[])}
 }
 if(s.game?.stage==='victory'){
   assert.equal(old.bank(s),current.bank(n))
   result.banks++;result.winners++
 }
 if(s.game?.stage==='defeat'||s.game?.stage==='victory')result.finished++
 const bytes=old.encode(s)
 exact(bytes,current.encode(n));verify(bytes)
 assert.equal(old.closeRun(s),current.closeRun(n))
 exact(old.encode(s),current.encode(n))
 assert.ok(n.last)
 const tape=old.exportReel(s.last!)
 const loaded=current.importReel(tape)!
 assert.ok(loaded);assert.equal(current.exportReel(loaded),tape)
 result.tapes++
 if(j%8===0){
    // The 1.0 daily UI creates {day,seed,role,...}. Its code parser
    // reconstructs {role,seed,...,day}. Compare like inputs byte for byte
    // on BOTH paths, and additionally compare their parsed values.
    const classic=new old.Reel(s.last!),live=new current.Reel(n.last!)
    const imported=new old.Reel(old.importReel(tape)!),reel=new current.Reel(loaded)
    for(const mark of [0,reel.rooms.at(-1)!,reel.length,1,reel.length]){
       const saved=old.encode(classic.seek(mark)),fromFile=old.encode(imported.seek(mark))
       assert.deepEqual(JSON.parse(saved),JSON.parse(fromFile))
       exact(saved,current.encode(live.seek(mark)))
       exact(fromFile,current.encode(reel.seek(mark)))
       result.seekPairs++
    }
    result.savedNames+=reel.rooms.length
 }
 const id=old.upgrades.findIndex((_,i)=>!s.profile.upgrades.includes(i))
 if(id>=0&&old.buy(s,id)){
    assert.ok(current.buy(n,id))
    exact(old.encode(s),current.encode(n));result.forges++
 }
 n=verify(old.encode(s))
 assert.ok(current.start(n,role,seed));assert.equal(n.game!.entry!.tier,0);result.first++
 result.series++
 if(result.series%54===0)console.log(result.series,result.steps,result.ephemeral)
}
for(const row of JSON.parse(readFileSync('test-support/inputs.json','utf8'))){
 const [path,,expected]=row
 if(!path.startsWith('v1.0/'))continue
 const sha=createHash('sha256').update(readFileSync('archive/'+path)).digest('hex')
 assert.equal(sha,expected)
 result.files++
}
result.old=a.digest('hex');result.now=z.digest('hex')
assert.equal(result.old,result.now)
assert.equal(result.series,9*count);assert.equal(result.tapes,result.series);assert.equal(result.first,result.series)
assert.equal(result.endlessContinuation+result.finished,result.series)
assert.ok(result.endlessContinuation>0&&result.banks>0)
result.passed=true
writeFileSync(report+'/compatibility.json',JSON.stringify(result,null,2))
console.log(result)
