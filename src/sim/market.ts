import {legendary,cards, label, relics, tags} from './catalog'
import {learned, log, ownCard, entryRelics} from './charter'
import {spendable,mapOf, multiplier, nextStops} from './atlas'
import {encounter} from './enemy'
import {rand, shuffled} from './grid'
import {deviceNames,hostile, type Deal, type Run, type Save} from './model'

export const goodsCost=12,blindCost=18
export function stall(r:Run):Deal{
 const pool=shuffled(r,relics.slice(0,entryRelics(r.entry)).flatMap((_,i)=>r.relics.includes(i)?[]:[i]))
 const offers=tags.map(tag=>shuffled(r,cards.flatMap((c,i)=>ownCard(r.entry,i)&&c.tags.includes(tag)?[i]:[])).slice(0,3))
 const blind=rand(r)<.32?-1:pool.find(legendary)??pool[1]??pool[0]??-1
 return {exchange:pool[0]??-1,offers,fee:learned(r).includes(7)?goodsCost-4:goodsCost,blind,done:''}
}
export function trade(s:Save,which:'swap'|'draw'|'buy',index=0,choice=0){
 const r=s.game,d=r?.shop
 if(!r||!d||r.stage!=='trader'||d.done||!Number.isInteger(index)||!Number.isInteger(choice))return false
 if(which==='buy'){
   const id=d.offers[index]?.[choice]
   if(id===undefined||spendable(r)<d.fee)return false
   r.pot-=d.fee;r.deck.push(id);d.done='收下招式 · '+label(id)
 }else if(which==='swap'){
   const id=r.relics[index]
   if(id==null||d.exchange<0||r.relics.includes(d.exchange))return false
   r.relics[index]=d.exchange;d.done=relics[id].name+'  换得  '+relics[d.exchange].name
 }else if(which==='draw'){
   if(spendable(r)<blindCost||r.relics.length>=entryRelics(r.entry))return false
   r.pot-=blindCost
   if(d.blind<0)d.done='掀开空匣 · 折损 '+blindCost+' 本金'
   else{r.relics.push(d.blind);d.done='暗匣开出 · '+relics[d.blind].name}
 }else return false
 log(r,which,index,choice)
 return true
}
// Read only. Taking a look never advances the deck's random stream.
export function visions(r:Run){
 return nextStops(r,11).map(id=>{
   const n=mapOf(r)[id], b=encounter(r,n.room,id,learned(r),multiplier(r))
   const kinds=b.units.filter(hostile).slice(0,2).map(u=>u.kind)
   const counts=[b.tiles.filter(t=>t.oil).length,b.tiles.filter(t=>t.wet).length,b.units.filter(u=>u.kind==='keg').length]
   const details=b.tiles.flatMap(t=>t.device?[deviceNames[t.device]]:[])
   const ground=`油迹 ${counts[0]} 格 · 浅水 ${counts[1]} 格 · 油瓮 ${counts[2]} 口`+(details.length?' · '+details.join('、'):'')
   return {id,kinds,ground,rule:r.act===2?'双轮雨线 · 高压导电':r.act===3?'断桥坍塌 · 罡风转向':b.shrinkStart?'第 2 轮开始外圈灼烧':'空旷栈道 · 可推敌撞墙'}
 })
}
