import {choices,available,devices,taleId,start,upgrades,newSave,perform,STEP,setTier,bankValue,type Command,type Save,type Run,type Battle} from '../../src/sim'
import {advancePolicy,type Tactic} from '../v1/policy'
import {strict as assert} from 'node:assert'
export type Controls={seed:number;role:number;hard:boolean;style:Tactic;tier?:number;forged?:boolean;curate?:boolean}
export function setup(option:Controls){
 const s=newSave(),{seed,role,tier,forged}=option
 if(tier||forged)s.profile.clears=1
 if(forged)s.profile.upgrades=upgrades.map((_,i)=>i)
 if(tier!==undefined)assert.ok(setTier(s,tier))
 assert.ok(start(s,role,seed))
 return s
}
export function branch(r:Run,control:Controls,bot:{rng:number}):Command{
 if(r.stage==='tale'&&r.taleChoice===undefined){
   const offer=choices(r)
   const preference=(r.seed+(r.lands??0)+r.path.at(-1)!)%2
   const i=[preference,1-preference].find(i=>!offer[i].blocked)
   if(i!==undefined)return ['tale',i]
 }
 const c=advancePolicy(r,control.style,control.hard,bot,true)
 // For the cinematography search only, favour less common cards in shops
 // and rewards. Balance and full live test runs do not use this option.
 if(control.curate){
   const goals=[84,85,86,87,88,89,90,91,92,47,11,35,22,6,34,9,26,71,80,83,77,45,46,23,44]
   const index=(deck:number[])=>goals.find(id=>deck.includes(id)&&!r.deck.some(v=>v%100===id))
   if(c[0]==='take'){
     const id=index(r.options)
     if(id!=null)return ['take',r.options.indexOf(id)]
   }
   if(c[0]==='buy'){
     const offers=r.shop!.offers,z=index(offers.flat())
     if(z!=null){
       const i=offers.findIndex(a=>a.includes(z))
       return ['buy',i,offers[i].indexOf(z)]
     }
   }
 }
 return c
}
export function tour(option:Controls,inspect?:(s:Save,c:Command,when:'before'|'after')=>void){
 const s=setup(option),r=s.game!,bot={rng:(r.seed^0x11223344)>>>0}
 const paths:number[][]=[[]],visits:number[]=[],gifts:number[]=[],rigs=devices.map(()=>0),newCards=new Set<number>()
 let count=0,reflect=0,arcs=0,exchanges=0
 for(;count<1100&&r.stage!=='defeat'&&r.stage!=='victory';count++){
   const c=branch(r,option,bot)
   inspect?.(s,c,'before')
   const combat=r.stage==='battle',act=r.act!
   if(c[0]==='visit')paths.at(-1)!.push(c[1]!)
   if(c[0]==='cross')paths.push([])
   if(c[0]==='tale')gifts.push(2*taleId(r)+c[1]!)
   if(c[0]==='play'&&c[1]!==STEP){
      const card=r.battle!.hand[c[1]!]%100
      if(card>=84)newCards.add(card)
   }
   assert.ok(perform(s,c),JSON.stringify([option,act,r.stage,c]))
   if(c[0]==='visit'&&r.stage==='tale')visits.push(taleId(r))
   if(combat){
     const b=r.battle!
     for(const e of b.effects){
       if(e.kind==='device')rigs[devices.indexOf(e.device!)]++
       if(e.kind==='mirror')reflect++
       if(e.kind==='spark'&&e.p!==e.from)arcs++
     }
     if(b.exchanged)exchanges++
   }
   inspect?.(s,c,'after')
 }
 assert.ok(count<1100)
 return {s,row:{...option,count,paths,visits,gifts,rigs,newCards:[...newCards],reflect,arcs,exchanges,win:r.stage==='victory',act:r.act,hp:r.hp,bankable:bankValue(r),...r.stats}}
}
export function filmRoute(role:number,tier=0){
 for(let seed=170;seed<1900;seed++){
   const result=tour({role,seed,hard:role!==0&&!tier,style:'tactician',tier})
   const {row}=result
   if(row.win&&row.visits.length===6&&row.gifts.length>=4&&row.surges>=1&&row.newCards.length&&row.rigs.some(Boolean)&&
      (tier||row.paths.some(p=>p.includes(11))&&row.paths.some(p=>p.includes(12))))return result
 }
 throw Error('没有找到适合全程验收的路线')
}
