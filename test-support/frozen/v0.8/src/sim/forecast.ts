import * as legacy from './legacy'
import {endTurn} from './enemy'
import {duplicate, hero, hostile, won, type Battle} from './model'

export type Projection={
  damage:number;removed:number;self:number;take:number;postHP:number
  danger:number;endHP:number;assists:{uid:number;damage:number}[];hits:{uid:number;before:number;after:number;amount:number;oldPos:number;pos:number;stunned:boolean}[]
}
/** Project the complete end-of-turn pipeline, including stationary attacks, walls, fire,
 * counterstrikes, traps crossed by moving enemies, and units killed before their intent.
 * No turn RNG, particles or state leaks back into the live board.
 */
export function aftermath(b:Battle){
  const next=duplicate(b)
  if(hero(next).hp>0&&!won(next)){
    if(b.classic)legacy.endTurn(next as legacy.Battle)
    else endTurn(next)
  }
  const take=Math.max(0,hero(b).hp-hero(next).hp)
  return {take,endHP:hero(next).hp,events:next.effects}
}
export function forecast(before:Battle,after:Battle):Projection{
  const hits=before.units.filter(hostile).flatMap(u=>{
    const z=after.units.find(x=>x.id===u.id)
    if(!z)return []
    const amount=after.effects.reduce((a,e)=>a+(e.kind==='hit'&&e.uid===u.id?e.value!:0),0)
    if(u.hp===z.hp&&u.pos===z.pos&&z.stun===u.stun)return []
    return [{uid:u.id,before:u.hp,after:z.hp,amount,oldPos:u.pos,pos:z.pos,stunned:!!z.stun}]
  })
  const damage=hits.reduce((sum,v)=>sum+v.amount,0),removed=hits.reduce((sum,v)=>sum+v.before-v.after,0)
  const h=hero(after),self=after.effects.reduce((a,e)=>a+(e.kind==='hit'&&e.ally?e.value!:0),0)
  const {take,endHP,events}=aftermath(after)
  const assists=after.units.filter(hostile).flatMap(u=>{
    const damage=events.reduce((sum,e)=>sum+(e.kind==='hit'&&e.msg==='借刀'&&e.uid===u.id?e.value!:0),0)
    return damage?[{uid:u.id,damage}]:[]
  })
  return {damage,removed,self,take,postHP:h.hp,danger:h.hp-endHP,endHP,assists,hits}
}
