import {newSave,start,visit,act,openChest,take,rest,leave,king,classes} from '../../archive/v0.2/src/sim'
import {choose,decision,pathFor,upgrade} from '../../archive/v0.2/scripts/strategy'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const raw=[]
for(const variant of ['base','switchDeck','switchRelic','switchDraft','removeRelics','firstChoice','windCircuit'])for(const hard of [false,true])for(const role of [0,1]){
 let wins=0,reached=0,bossHealth=0,hp=0,fire=0,jumps=0,damage=0,plays=0,rounds=0
 const paired=[]
 for(let i=0;i<96;i++){
  const seed=91001+i*5,bot={rng:(seed^0x11223344)>>>0}
  const s=newSave()
  start(s,role,seed)
  const r=s.game!
  if(variant==='switchDeck')r.deck=classes[1-role].deck.slice()
  if(variant==='switchRelic')r.relics=[classes[1-role].relic]
  if(variant==='removeRelics')r.relics=[]
  if(variant==='windCircuit'&&role===0)r.relics.push(12)
  const draft=(op:typeof choose)=>op(variant==='switchDraft'?{...r,role:1-role}:r,'tactician')
  for(let j=0;j<400;j++){
    if(r.stage==='map'){
      const id=pathFor(r,hard)
      if(id===10){reached++;hp+=r.hp;fire+=r.stats.fire;jumps+=r.stats.jumps}
      visit(s,id)
    }else if(r.stage==='battle'){
      const b=r.battle!,d=decision(b,'tactician',bot)
      assert.ok(act(s,d.op,d.i,d.p))
      if(b.room==='boss'){damage+=b.effects.filter(e=>e.ally&&e.kind==='hit'&&e.element==='雷').reduce((v,e)=>v+(e.removed||0),0);plays++}
    }else if(r.stage==='rest'){if(r.max-r.hp>=11)rest(s,'heal');else rest(s,'upgrade',draft(upgrade));leave(s)}
    else if(r.stage==='chest')openChest(s)
    else if(r.stage==='pick')take(s,variant==='firstChoice'?0:draft(choose))
    else break
  }
  assert.ok(['victory','defeat'].includes(r.stage))
  wins+=Number(r.stage==='victory');bossHealth+=king(r.battle!)?.hp||0;rounds+=r.stats.turns
  paired.push([seed,r.stage==='victory'?1:0,king(r.battle!)?.hp??null])
 }
 const avg=(v:number)=>+(v/96).toFixed(3)
 const row={variant,role,hard,n:96,wins,reached,hp:avg(hp),left:avg(bossHealth),bossLightningSelf:avg(damage),rounds:avg(rounds),fire:avg(fire),arcs:avg(jumps)}
 raw.push({...row,paired})
 console.log(variant,role,+hard,wins,row.hp,row.left,row.bossLightningSelf)
}
writeFileSync('reports/v0.5/diagnose.json',JSON.stringify(raw,null,2))
