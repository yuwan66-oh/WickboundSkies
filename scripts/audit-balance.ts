import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {report} from './lab'
import type {playRun} from './strategy'
import {rand,lucky,newSave,act,legal,label,hero,start,visit,rest,leave,bank,take,openChest,def} from '../src/sim'
import {pathFor,choose,upgrade} from './strategy'

const digest=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex')
const bot=digest('scripts/strategy.ts')
assert.equal(bot,digest('archive/v0.1/scripts/strategy.ts'))
type Row=ReturnType<typeof playRun>
const group=(rows:Row[])=>['random','armor','tactician'].map(style=>{
 const a=rows.filter(x=>x.style===style),done=a.filter(x=>x.win)
 const sum=(k:'friendly'|'fire'|'jumps'|'collisions'|'turns'|'surges'|'plays')=>a.reduce((n,r)=>n+r[k],0)
 return {style,n:a.length,boss:a.filter(x=>x.boss).length,phase2:a.filter(x=>x.phase2).length,wins:done.length,
   percent:+(100*done.length/a.length).toFixed(3),safe:done.filter(x=>!x.hard).length,hard:done.filter(x=>x.hard).length,
   sword:done.filter(x=>!x.role).length,lamp:done.filter(x=>x.role).length,
   perAttempt:Object.fromEntries((['plays','turns','friendly','collisions','fire','jumps','surges'] as const).map(k=>[k,+(sum(k)/a.length).toFixed(3)])),
   highest:a.reduce((x,y)=>x.bestHit>y.bestHit?x:y)}
})
function inspect(file:string,first:number,count:number):Row[]{
 const r=JSON.parse(readFileSync(file,'utf8')),rows:Row[]=r.rows
 assert.equal(r.first,first)
 assert.equal(r.count,count)
 assert.equal(r.perfect,false)
 assert.equal(r.permanentUpgrades,0)
 assert.equal(rows.length,12*count)
 const expected=new Set<string>()
 for(let seed=first;seed<first+count;seed++)for(const role of [0,1])for(const hard of [false,true])for(const style of ['random','armor','tactician'])expected.add([seed,role,style,hard].join('|'))
 for(const row of rows){
   assert.ok(expected.delete([row.seed,row.role,row.style,row.hard].join('|')))
   assert.equal(row.perfect,0)
   if(row.win)assert.ok(row.depth===7&&row.bossHP===0&&row.progress===100&&row.hp>0)
   else assert.ok(row.hp===0&&row.bankable===0)
 }
 assert.equal(expected.size,0)
 for(const g of r.summary){
   const section=rows.filter(x=>x.hard===g.hard&&x.style===g.style)
   assert.equal(section.length,count*2)
   assert.equal(section.filter(x=>x.win).length,g.wins)
   assert.equal(section.filter(x=>x.boss).length,g.boss)
 }
 return rows
}
// Extra negative control. Exclude all movement, elemental play and direct attacks.
// The unmodified v0.1 shield-priority bot remains the comparator for both versions.
function shieldOnly(seed:number,role:number,hard:boolean){
 const s=newSave()
 start(s,role,seed)
 const r=s.game!,allow=[3,4,40,21,43,42]
 for(let t=0;t<400;t++){
   if(r.stage==='map'){
     if(r.path.length===3)bank(s)
     visit(s,pathFor(r,hard))
   }else if(r.stage==='battle'){
     const b=r.battle!
     const i=allow.map(code=>b.hand.findIndex((c,j)=>c%100===code&&legal(b,j).length)).find(j=>j>=0)
     if(i!=null)assert.ok(act(s,'play',i,hero(b).pos))
     else assert.ok(act(s,'end'))
   }else if(r.stage==='pick')take(s,choose(r,'armor'))
   else if(r.stage==='chest')openChest(s)
   else if(r.stage==='rest'){rest(s,'heal');leave(s)}
   else return {seed,role,hard,win:r.stage==='victory',depth:r.path.length,plays:r.stats.plays}
 }
 throw Error('Shield run did not terminate')
}
const original=inspect('reports/v0.1/balance.json',1001,160)
const control=inspect(report+'/balance.json',1001,160)
const recheck=inspect(report+'/recheck.json',70001,256)
const blind=inspect(report+'/holdout.json',91001,512)
const all=control.concat(recheck,blind)
const tank=all.filter(x=>x.style==='armor').map(x=>shieldOnly(x.seed,x.role,x.hard))
writeFileSync(report+'/defense-only.json',JSON.stringify(tank,null,2))
const chance={rng:1},p=newSave().profile
let raw=0,actual=0
for(let i=0;i<100000;i++){p.pity=0;raw+=Number(lucky(p,rand(chance)))}
chance.rng=1;p.pity=0
for(let i=0;i<100000;i++)actual+=Number(lucky(p,rand(chance)))
const aggregate={botSha256:bot,original:group(original),control:group(control),recheck:group(recheck),holdout:group(blind),overall:group(all),
 defenseOnly:{n:tank.length,wins:tank.filter(t=>t.win).length,boss:tank.filter(t=>t.depth===7).length},
 chest:{rng:1,n:100000,raw,withPity:actual}}
writeFileSync(report+'/balance-summary.json',JSON.stringify(aggregate,null,2))
console.table(aggregate.overall.map(({highest,perAttempt,...data})=>data))
console.log('Pure defense',aggregate.defenseOnly,'chest',aggregate.chest)
