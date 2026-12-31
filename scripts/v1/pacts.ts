import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {advancePolicy} from './policy'
import {newSave,validPacts,togglePact,start,share,parseShare,perform,hero,contracts,bank,bankValue,closeRun,upgrades,verifiedBackup,encode,classes,pactNames,type Save} from '../../src/sim'
const version=JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)
const dir='reports/v'+version+'/charter'
mkdirSync(dir,{recursive:true})
const [worker]=process.argv.slice(2),cases=12
const masks=Array.from({length:1<<contracts.length},(_,i)=>i).filter(validPacts)
const at=(which:number)=>{
 const rows=[]
 const role=which%3,hard=which>=3
 for(let i=0;i<cases;i++)for(const mask of masks){
   const seed=(Math.imul((version==='0.8'?153900:154900)+i,2654435761)+1597334677)>>>0
   const s=newSave()
   s.profile.pity=i%2?19:0
   s.profile.upgrades=i%2?upgrades.map((_,n)=>n):[]
   for(let k=0;k<contracts.length;k++)if(mask&(1<<k))assert.ok(togglePact(s,k))
   assert.equal(s.contracts,mask)
   assert.ok(start(s,role,seed))
   const r=s.game!,mode=r.entry!,bot={rng:seed^131}
   assert.deepEqual(parseShare(share(mode)),mode)
   let first=0,peak=0,wager=0
   for(let j=0;j<1200&&!['victory','defeat'].includes(r.stage);j++){
     const c=advancePolicy(r,'tactician',hard,bot,true)
     assert.ok(perform(s,c))
     const b=r.battle
     if(b){
       peak=Math.max(peak,b.hand.length)
       if(!first){
         first=b.hand.length
         assert.equal(first,5+(mask&1)+(i%2))
         assert.equal(b.units[0].max,40+(i%2?10:0)-(mask&1?8:0))
         assert.equal(b.units[1].guard,(mask&2)?1:0)
         assert.equal(r.meter,(mask&4?45:0)+(i%2?30:0))
       }
     }
     if(r.locked)wager++
   }
   assert.ok(['victory','defeat'].includes(r.stage))
   if(r.stage==='victory'){
     const n=bankValue(r)
     assert.equal(bank(s),n);assert.equal(bank(s),0)
   }
   assert.equal(encode(verifiedBackup(encode(s))!),encode(s))
   assert.ok(peak<=9)
   rows.push({role,seed,mask,hard,fullyForged:!!(i%2),first,peak,wager,hp:r.hp,paid:r.saved,won:r.stage==='victory',path:[...r.books!,r.path],steps:r.actions!.length})
 }
 writeFileSync(dir+'/part-'+which+'.json',JSON.stringify(rows))
 return rows
}
if(worker!==undefined)at(Number(worker))
else{
 await Promise.all(Array.from({length:6},(_,i)=>new Promise<void>((resolve,reject)=>{
   const p=spawn(process.execPath,['--import','tsx','scripts/v1/pacts.ts',String(i)],{windowsHide:true,stdio:'inherit'})
   p.on('exit',code=>code?reject(Error('worker '+i)):resolve())
 })))
 const rows:ReturnType<typeof at>=Array.from({length:6},(_,i)=>JSON.parse(readFileSync(dir+'/part-'+i+'.json','utf8'))).flat()
 const data=masks.map(mask=>{
   const list=rows.filter(r=>r.mask===mask)
   return {mask,names:pactNames(mask),n:list.length,wins:list.filter(x=>x.won).length,steps:list.reduce((a,x)=>a+x.steps,0)}
 })
 const summary={masks:data,independentSeeds:cases,games:rows.length,steps:rows.reduce((n,x)=>n+x.steps,0),firstMax:Math.max(...rows.map(x=>x.first)),peak:Math.max(...rows.map(x=>x.peak))}
 assert.equal(rows.length,cases*11*6)
 assert.equal(data.length,11)
 assert.ok(data.every(x=>x.wins&&x.n===cases*6))
 console.log(summary)
 writeFileSync(dir+'/overview.json',JSON.stringify(summary,null,2))
}
