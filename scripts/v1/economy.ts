import {newSave,start,upgrades,buy,closeRun,bank,bankValue,perform,share,encode,decode,projectedRate,classes,chapters,mapOf,multiplier,carryGain,type Command,type Run,type Save} from '../../src/sim'
import {advancePolicy} from './policy'
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {strict as assert} from 'node:assert'

const [target='economy',profiles='10',journeys='20',idx]=process.argv.slice(2)
const dir='reports/v'+JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)+'/'+target
const plan=['tea','innings','last','all']
const entry=(role:number,policy:string,profile:number)=>{
 const s=newSave(),p=s.profile
 const trace=[]
 const upgradesAt:(number|null)[]=upgrades.map(()=>null)
 for(let t=1;t<=+journeys;t++){
   const hard=policy==='last'||policy==='all'
   const seed=(Math.imul(72000+profile*100+t,0x9e3779b1)+0x5f356495)>>>0
   const bot={rng:seed^0x11223344}
   const had=p.upgrades.length,was=p.gold
   assert.ok(start(s,role,seed))
   const r=s.game!
   const bills:{act:number;mode:string;pot:number;now:number;future:number}[]=[]
   let future=0
   for(let j=0;j<1400&&!['victory','defeat'].includes(r.stage);j++){
     let c=advancePolicy(r,'tactician',hard,bot)
     if(r.stage==='rest'&&r.pot&&policy==='tea')c=['bank']
     if(r.stage==='inn'){
       const gamble=policy==='all'||(policy==='last'&&r.act===2)
       if(future)assert.equal(multiplier(r),future)
       future=gamble?projectedRate(r):0
       bills.push({act:r.act!,mode:gamble?'carry':'safe',pot:r.pot,now:bankValue(r),future})
       c=['cross',Number(gamble)]
     }
     assert.ok(perform(s,c))
   }
   const win=r.stage==='victory'
   assert.ok(win||r.stage==='defeat')
   if(win){
     if(future)assert.equal(multiplier(r),future)
     assert.ok(bank(s)>0);assert.equal(bank(s),0)
   }
   assert.equal(p.gold,was+r.saved)
   closeRun(s)
   for(const i of upgrades.keys()){
     if(p.upgrades.includes(i))continue
     if(!buy(s,i))break
     upgradesAt[i]=t
     assert.ok(!buy(s,i))
   }
   if(t===1)assert.ok(p.upgrades.length<upgrades.length)
   const raw=encode(s),z=decode(raw)
   assert.ok(z&&raw===encode(z),'连局后读档')
   trace.push({seed,t,win,bills,stage:r.act,marks:p.marks||0,purse:p.gold,paid:r.saved,lost:r.lost,bought:p.upgrades.length-had,owned:p.upgrades.length,bytes:Buffer.byteLength(raw)})
   if(p.upgrades.length===upgrades.length)break
 }
 return {policy,role,profile,upgradesAt,trace}
}
type Row=ReturnType<typeof entry>
if(idx!=null){
 const rows=[]
 for(const method of plan)for(let i=0;i<+profiles;i++)rows.push(entry(Number(idx),method,i))
 writeFileSync(dir+'/role-'+idx+'.json',JSON.stringify(rows))
}else{
 mkdirSync(dir,{recursive:true})
 await Promise.all([0,1,2].map(r=>new Promise<void>((yes,no)=>{
   const w=spawn(process.execPath,['--import','tsx','scripts/v1/economy.ts',target,profiles,journeys,String(r)],{stdio:'inherit',windowsHide:true})
   w.on('exit',code=>code?no(Error('worker '+r)):yes())
 })))
 const rows:Row[]=[0,1,2].flatMap(r=>JSON.parse(readFileSync(dir+'/role-'+r+'.json','utf8')))
 const average=(x:number[])=>+(x.reduce((a,b)=>a+b,0)/x.length).toFixed(2)
 const summaries=plan.map(policy=>{
   const list=rows.filter(r=>r.policy===policy),a=list.flatMap(r=>r.trace)
   const first=list.map(r=>r.trace[0]),completed=list.filter(r=>r.upgradesAt.at(-1)!=null)
   return {policy,profiles:list.length,count:a.length,wins:a.filter(t=>t.win).length,firstMean:average(first.map(t=>t.owned)),
    firstMax:Math.max(...first.map(t=>t.owned)),firstIncome:average(first.map(t=>t.paid)),firstLoss:average(first.map(t=>t.lost)),
    earned:average(a.map(t=>t.paid)),lost:average(a.map(t=>t.lost)),maxIncome:Math.max(...a.map(t=>t.paid)),full:completed.length,
    firstFinish:completed.length?Math.min(...completed.map(r=>r.upgradesAt.at(-1)!)):null,
    tenRunsMean:average(list.map(r=>r.trace[9]?.owned??r.trace.at(-1)!.owned)),
    maxSave:Math.max(...a.map(t=>t.bytes))}
 })
 const result={profiles:+profiles,journeys:+journeys,rows:rows.length,runs:rows.reduce((a,r)=>a+r.trace.length,0),summaries,price:upgrades.reduce((a,t)=>a+t.cost,0)}
 writeFileSync(dir+'/summary.json',JSON.stringify(result,null,2))
 console.log(JSON.stringify(result))
}
