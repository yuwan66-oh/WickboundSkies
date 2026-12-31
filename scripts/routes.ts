import {act,bank,warded,valid,ALTAR,newSave,openChest,rest,leave,STEP,start,take,visit,king,type Run} from '../src/sim'
import {decision,pathFor,choose,upgrade,type Decision} from './strategy'
const play=(i:number,p:number):Decision=>({op:'play',i,p})
export function demoMove(r:Run,bot:{rng:number},lose=false,breach=r.role===0):Decision{
 const b=r.battle!,n=b.history.length
 if(r.path.length===1&&b.turn===1){
  if(!r.role){
    if(!n)return play(0,31)
    if(!b.stepped)return play(STEP,36)
    return {op:'end',i:-1,p:-1} as Decision
  }
  if(n===0||n===1)return play(0,32)
 }
 if(lose&&b.room==='boss'&&b.phase2)return {op:'end',i:-1,p:-1} as Decision
 // Intentional lamp demonstration. Spend the four-link refund on the finisher
 // instead of stepping off the opening warning. This file is not imported by the bots.
 if(breach&&r.role===1&&b.room==='boss'&&b.turn===1){
   if(n===1&&b.meter===100&&!b.surge)return {op:'surge',i:-1,p:-1}
   const order=[[19,18],[14,30],[12,24],[0,18],[22,20]][n]
   if(order){
     const i=b.hand.findIndex(c=>c%100===order[0])
     if(i>=0&&valid(b,i,order[1]))return play(i,order[1])
   }
 }
 // A human-style opening in the recorded runs. Try to break the altar before a big hit.
 if(breach&&warded(b)){
   for(const id of [0,8,9,26,19,10,11]){
     const i=b.hand.findIndex(c=>c%100===id)
     if(i>=0&&valid(b,i,ALTAR))return play(i,ALTAR)
   }
 }
 return decision(b,'tactician',bot)
}
export function demoHard(r:Run){return r.path.length===1||r.path.length===5}
export function tryDemo(seed:number,role:number,lose=false,breach=role===0){
 const s=newSave(),bot={rng:667}
 start(s,role,seed)
 const r=s.game!
 let jackpot=-1,phase=0,rounds=0,turn=0,ring=false,min=40,bossPerc=0
 for(let i=0;i<300;i++){
  if(r.stage==='map'){
    if(r.path.length===1)bank(s)
    visit(s,pathFor(r,demoHard(r)))
  }else if(r.stage==='battle'){
    const b=r.battle!,d=demoMove(r,bot,lose,breach)
    if(b.room==='boss'){
      rounds=b.turn
      if(b.phase2){if(!phase)phase=b.turn;if(b.turn>phase)ring=true}
      const hp=Math.ceil(king(b)!.hp/king(b)!.max*100)
      if(hp>0)bossPerc=hp
    }
    if(!act(s,d.op,d.i,d.p))throw Error('failed demo')
    min=Math.min(min,r.hp);turn++
  }else if(r.stage==='chest'){
    openChest(s);if(r.jackpot&&jackpot<0)jackpot=r.path.length
  }else if(r.stage==='pick')take(s,choose(r,'tactician'))
  else if(r.stage==='rest'){rest(s,'upgrade',upgrade(r,'tactician'));leave(s)}
  else break
 }
 return {seed,stage:r.stage,role,turn,jackpot,min,rounds,phase,ring,bossPerc,stats:r.stats}
}
