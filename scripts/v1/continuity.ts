/** Re-enter every frame of authentic schema 1 expeditions. No player database is read here. */
import {strict as assert} from 'node:assert'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import * as old from '../../archive/v0.2/src/sim'
import {decision,choose,upgrade,pathFor,type Style} from '../../archive/v0.2/scripts/strategy'
import {act,leave,bank,rest,openChest,take,visit,loadSlot,read,encode,persist,LEGACY_KEY,slotKey,bankValue,closeRun,start,decode,available,type Save} from '../../src/sim'
const root='reports/v'+JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)
mkdirSync(root,{recursive:true})
const n=Number(process.argv[2]||64),fixtures:any[]=[],stages:Record<string,number>={}
const sha=createHash('sha256')
let frames=0,reruns=0,banked=0,allLearned=0,corrupt=0,jackpots=0,transitions=0
const same=(s:Save,ref:old.Save)=>{
 const r=JSON.parse(encode(s))
 delete r.slot;delete r.contracts;r.schema=1
 if(r.game){delete r.game.classic;if(r.game.battle)delete r.game.battle.classic}
 assert.deepEqual(r,JSON.parse(old.encode(ref)))
 assert.equal(s.game?.classic,s.game?true:undefined)
 if(s.game){
    assert.equal(bankValue(s.game),old.bankValue(ref.game!))
    assert.deepEqual(available(s.game),old.available(ref.game!))
 }
}
for(let j=0;j<n;j++)for(const role of [0,1])for(const hard of [false,true]){
 const seed=[0,4294967295,41,173][j]??Math.imul(j,113119)>>>0
 const ref=old.newSave()
 const style:Style=j%7===3?'random':j%7===6?'armor':'tactician'
 const bot={rng:(seed^0x323fca25)>>>0}
 Object.assign(ref.profile,{gold:j*850,pity:j%20,upgrades:[0,1,2,3,4,5].filter((_,i)=>j&(1<<i)),attempts:j+3,wins:j,best:Math.min(100,j*2)})
 Object.assign(ref.settings,{music:j%2,volume:j%4/4,calm:!!(j&8),reduced:!!(j&2),fast:!!(j&1),mute:!!(j&16)})
 if(ref.profile.upgrades.length===6)allLearned++
 const db=new Map<string,string>()
 const slot={getItem:(k:string)=>db.get(k)??null,setItem:(k:string,v:string)=>{db.set(k,v)}}
 const measure=(save:old.Save)=>{
   const raw=old.encode(save),stage=save.game?.stage??'hub'
   db.clear()
   if(frames%4===2){db.set(LEGACY_KEY,'{truncated');db.set(LEGACY_KEY+'.previous',raw);corrupt++}
   else db.set(LEGACY_KEY,raw)
   const oldKeys=[slot.getItem(LEGACY_KEY),slot.getItem(LEGACY_KEY+'.previous')]
   const {s,migrated,damaged,empty}=loadSlot(slot,0)
   assert.equal(empty,false);assert.equal(migrated,true);assert.equal(damaged,frames%4===2)
   same(s,ref)
   persist(slot,s)
   const replayed=read(slot,0)
   assert.ok(slot.getItem(slotKey(0)))
   assert.equal(encode(replayed),encode(s))
   assert.deepEqual([slot.getItem(LEGACY_KEY),slot.getItem(LEGACY_KEY+'.previous')],oldKeys)
   stages[stage]=(stages[stage]??0)+1;frames++;sha.update(raw)
   return replayed
 }
 let s=measure(ref)
 old.start(ref,role,seed)
 let k=0,bankedOnce=false
 for(;k<400;k++){
   s=measure(ref)
   const r=ref.game!
   let a:boolean|number,b:boolean|number
   if(r.stage==='victory'||r.stage==='defeat'){
     if(r.stage==='victory'){
       assert.equal(bank(s),old.bank(ref))
       assert.equal(bank(s),0)
       same(s,ref);banked++;measure(ref)
     }
     break
   }else if(r.stage==='map'){
      if(j%3===2&&r.path.length===3&&!bankedOnce){
        a=old.bank(ref);b=bank(s);bankedOnce=true;banked++
      }else{
        const id=pathFor(r,hard);a=old.visit(ref,id);b=visit(s,id)
      }
   }else if(r.stage==='battle'){
      const d=decision(r.battle!,style,bot)
      a=old.act(ref,d.op,d.i,d.p);b=act(s,d.op,d.i,d.p)
   }else if(r.stage==='chest'){
      a=old.openChest(ref);b=openChest(s);if(ref.game?.jackpot)jackpots++
   }else if(r.stage==='pick'){
      const i=choose(r,style);a=old.take(ref,i);b=take(s,i)
   }else if(r.stage==='rest'){
      if(r.restAction){a=old.leave(ref);b=leave(s)}
      else if(r.hp<r.max&&j%3===1){a=old.rest(ref,'heal');b=rest(s,'heal')}
      else{
         const i=upgrade(r,style)
         if(j%3===2&&r.deck.some(x=>old.def(x).rarity===0)){
           const id=r.deck.findIndex(x=>old.def(x).rarity===0);a=old.rest(ref,'thin',id);b=rest(s,'thin',id)
         }else{a=old.rest(ref,'upgrade',i);b=rest(s,'upgrade',i)}
      }
   }else throw Error(r.stage)
   assert.equal(b,a);assert.ok(b)
   same(s,ref);transitions++
   assert.equal(encode(decode(encode(s))!),encode(s))
 }
 assert.ok(k<400)
 const outcome=ref.game!.stage
 fixtures.push({seed,role,hard,style,k,outcome})
 closeRun(s)
 assert.deepEqual(s.profile,ref.profile)
 assert.ok(start(s,2,seed));assert.equal(s.game?.act,1);assert.deepEqual(s.game?.entry?.upgrades,ref.profile.upgrades)
 reruns++
}
for(const stage of ['hub','battle','map','rest','chest','pick','defeat','victory'])assert.ok(stages[stage])
const out={cases:fixtures.length,n,frames,reruns,banked,allLearned,corrupt,jackpots,transitions,stages,sha256:sha.digest('hex')}
console.log(out)
writeFileSync(root+'/continuity.json',JSON.stringify({...out,fixtures},null,2))
