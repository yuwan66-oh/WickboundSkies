import {advancePolicy,simulate} from './policy'
import {tour} from '../v11/route'
import {newSave,start,taleId,closeRun,setTier,perform,decode,verifiedBackup,encode,type Command,type Save,type Settings,king,STEP,legal} from '../../src/sim'
import {strict as check} from 'node:assert'
export function fixtureData(){
 const stages=new Map<string,Save>()
 const add=(key:string,s:Save)=>{
   if(!stages.has(key)){
     const z=verifiedBackup(encode(s))
     if(!z)throw Error('回放校验失败 '+key)
     stages.set(key,z)
   }
 }
 add('hub',newSave())
 for(let n=170;n<220;n++){
   const role=(n+2)%3
   const z=simulate(n,role,'tactician',role!==0,true,(s,c)=>{
     const r=s.game!,b=r.battle,a=r.act
     if(r.stage==='map'&&r.path.length===1)add('map-'+a,s)
     if(r.stage==='battle'){
       if(b!.turn===1&&b!.node===0&&a===1)add('lesson',s)
       if(b!.room==='boss'&&b!.turn===1)add('boss-'+a,s)
       if(b!.refuge!=null&&b!.warnings.some(w=>w.mirror!=null)&&b!.cracking?.length)add('mirror',s)
       if(b!.rainRow!=null&&b!.room==='boss')add('rain',s)
       if((b!.hand.length===9))add('nine',s)
       if(b!.tiles.some(t=>t.rune))add('sigil',s)
       if(b!.tiles.some(t=>t.charge)&&b!.tiles.some(t=>t.fire)&&b!.tiles.some(t=>t.oil)&&b!.tiles.some(t=>t.wet))add('four',s)
       if(b!.hand.some(code=>[22,44,45,46,47].includes(code%100)))add('art',s)
     }else if(['stars','trader','rest','chest','pick','inn'].includes(r.stage)){
       if(r.stage==='inn')add('inn-'+a,s)
       else if(r.stage==='trader'&&!r.shop?.done&&a===3)add('market',s)
       else add(r.stage,s)
     }
   }).s
   add(z.game!.stage,z)
   if(n>=173&&['mirror','rain','victory','defeat','four','sigil'].every(k=>stages.has(k)))break
 }
 // Real opening contracts + first-hand forge + a third draw source.
 for(let seed=700;seed<1110&&!stages.has('nine');seed++){
   const s=newSave();s.contracts=1;s.profile.upgrades=[0,1,2];s.profile.pity=19
   start(s,1,seed)
   const bot={rng:1},r=s.game!
   for(let j=0;j<135&&!['victory','defeat'].includes(r.stage);j++){
      let cmd=advancePolicy(r,'tactician',false,bot)
      if(r.stage==='rest'&&!r.restAction&&r.deck.includes(12))cmd=['upgrade',r.deck.indexOf(12)]
      if(r.stage==='pick'){
         const n=r.options.findIndex(id=>[39,81,42].includes(id%100))
         if(n>=0)cmd=['take',n]
      }
      if(r.stage==='battle'){
        const b=r.battle!,i=b.hand.findIndex(code=>[112,115,39,81,139,181].includes(code)&&b.hand.length>=7)
        if(i>=0&&legal(b,i).length)cmd=['play',i,legal(b,i)[0],0]
      }
      check.ok(perform(s,cmd))
      if(r.stage==='battle'&&r.battle!.hand.length===9){
        add('nine',s)
        break
      }
   }
 }
 check.ok(stages.has('nine'))
 for(const seed of [170,172]){
   const {s}=tour({role:seed===170?0:1,seed,hard:seed===172,style:'tactician'},(z,c,when)=>{
      if(z.game?.stage==='tale')add(z.game.taleChoice==null?'tale-'+taleId(z.game):'tale-done',z)
   })
   if(s.game?.stage==='victory'){
     check.ok(closeRun(s));check.ok(setTier(s,10));add('tier10',s)
   }
 }
 for(let i=0;i<8;i++)check.ok(stages.has('tale-'+i))
 check.ok(stages.has('tier10'))
 return stages
}
export function withSettings(s:Save,settings:Partial<Settings>){
 return encode({...s,settings:{...s.settings,fast:true,mute:true,calm:true,...settings}})
}
