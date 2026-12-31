import {act,bank,bankValue,classes,hero,king,label,leave,newSave,openChest,relics,rest,start,take,visit,warded} from '../src/sim'
import {choose,pathFor,upgrade} from './strategy'
import {demoHard,demoMove} from './routes'
import {strict as assert} from 'node:assert'
export function recordRun(seed:number,role:number,breach:boolean,lose=false){
  const s=newSave(),bot={rng:667},bossActions:Record<string,unknown>[]=[]
  start(s,role,seed)
  const r=s.game!
  for(let i=0;i<300;i++){
    if(r.stage==='map'){
      if(r.path.length===1)bank(s)
      visit(s,pathFor(r,demoHard(r)))
    }else if(r.stage==='battle'){
      const b=r.battle!,d=demoMove(r,bot,lose,breach)
      const lead={turn:b.turn,hp:hero(b).hp,king:king(b)?.hp,ward:warded(b),energy:b.energy,meter:b.meter,card:d.op==='play'?d.i===-2?'踏步':label(b.hand[d.i]):d.op,p:d.p}
      assert.ok(act(s,d.op,d.i,d.p))
      if(b.room==='boss'){
        const hits=b.effects.filter(e=>e.target==='king')
        bossActions.push({...lead,after:king(b)?.hp,chain:b.chain,hits,phase2:b.phase2,wardAfter:warded(b),summons:b.effects.filter(e=>e.kind==='summon').length})
      }
    }else if(r.stage==='chest')openChest(s)
    else if(r.stage==='pick')take(s,choose(r,'tactician'))
    else if(r.stage==='rest'){rest(s,'upgrade',upgrade(r,'tactician'));leave(s)}
    else break
  }
  return {seed,role:classes[role].name,breach,stage:r.stage,bankable:bankValue(r),stats:r.stats,route:r.path,
   relics:r.relics.map(i=>relics[i].name),deck:r.deck.map(label),bossTurns:r.battle?.turn,bossActions}
}
