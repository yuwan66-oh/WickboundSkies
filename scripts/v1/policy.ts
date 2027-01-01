import {type Battle,type Run,type Command,type Save,legal,STEP,hero,hostile,king,preview,def,cost,spendable,aftermath,won,dist,has,rand,classes,available,risk,mapOf,plus,bankValue,newSave,start,perform} from '../../src/sim'
import {type Style, type Decision,decision,choose,upgrade} from '../strategy'
export type Tactic=Style|'navigator'
const end:Decision={op:'end',i:-1,p:-1}
// An independent scorer. Estimate actual loss at the end of a turn instead of red cell totals.
export function navigate(b:Battle):Decision{
 if(b.meter===100&&!b.surge)return {...end,op:'surge'}
 const h=hero(b),foes=b.units.filter(hostile),initial=aftermath(b),boss=king(b)
 const seen=new Set<number>()
 let best=.15,move=end
 for(const i of [...b.hand.keys(),STEP]){
  const code=i===STEP?-2:b.hand[i]
  if(seen.has(code))continue
  seen.add(code)
  const c=def(code===-2?1:code),id=code%100,price=code===-2?1:cost(b,code)
  if(price>b.energy)continue
  for(const p of legal(b,i)){
   if(['wind','empty','any'].includes(c.aim)&&!b.tiles[p].oil&&!foes.some(u=>dist(p,u.pos)<=2))continue
   const a=preview(b,i,p)!,me=hero(a)
   if(!me.hp)continue
   if(won(a))return {op:'play',i,p}
   const after=aftermath(a)
   if(after.endHP<=0&&a.energy===0&&!a.hand.some(z=>!cost(a,z)))continue
   let impact=0
   for(const u of foes){
    const v=a.units.find(x=>x.id===u.id)!
    const harm=after.events.filter(e=>e.uid===v.id&&e.kind==='hit').reduce((n,e)=>n+(e.removed||0),0)
    const loss=Math.min(v.hp,harm)
    impact+=((u.hp-v.hp)+loss*.62)*(u===boss?1.65:1)+(u.guard-v.guard)*.35
    if(!v.hp||loss===v.hp)impact+=5
    else{
      if(v.oil&&!u.oil)impact+=a.hand.some(z=>cost(a,z)<=a.energy&&def(z).tags.includes('火'))?9:1
      if(v.stun&&!u.stun)impact+=3
    }
   }
   if(has(b,2)&&c.tags.includes('风')&&!b.used.includes('风')&&a.hand.some(z=>def(z).tags.includes('雷')&&cost(a,z)<=a.energy))impact+=8
   if(a.nextAmp>b.nextAmp&&a.hand.some(z=>cost(a,z)<=a.energy))impact+=8
   if(id===4&&initial.take)impact+=Math.min(12,initial.take*.62)
   const score=(impact+(after.endHP-initial.endHP)*(h.hp<20?3.5:2.3)+(me.hp-h.hp)*1.1+
    (a.hand.length-b.hand.length+1)*1.5+(a.energy-b.energy+price)*6+(a.meter-b.meter)*.13)/(price+.95)
   if(score>best){best=score;move={op:'play',i,p}}
  }
 }
 return move
}
export function rankCard(r:Run,code:number){
 const c=def(code),id=code%100
 return c.rarity*2+6*c.tags.filter(t=>classes[r.role].tags.includes(t)).length-c.cost*2+
   ([2,0,4,12,13,26,31,32,34,35,44,45,46,47,52,54,55,59].includes(id)?6:0)+
   ([22,35,44,45,46].includes(id)?5:0)+(r.role===1&&[12,13,17].includes(id)?6:0)
}
const high=(r:Run,arr:number[],match:(c:number)=>boolean=()=>true)=>[...arr.keys()].filter(i=>match(arr[i])).sort((a,b)=>rankCard(r,arr[b])-rankCard(r,arr[a]))[0]
export function advancePolicy(r:Run,style:Tactic,hard:boolean,bot:{rng:number},tour=false):Command{
 if(r.stage==='inn')return ['cross',Number(hard)]
 if(r.stage==='map'){
  const a=available(r)
  if(tour&&a.some(n=>n>=11))return ['visit',a.find(n=>n>=11)!]
  return ['visit',a.find(n=>n<11&&risk(mapOf(r)[n])===hard)??a[0]]
 }
 if(r.stage==='stars'||r.stage==='tale')return ['leave']
 if(r.stage==='trader'){
  if(!r.shop!.done&&spendable(r)>=12)return ['buy',0,0]
  return ['leave']
 }
 if(r.stage==='battle'){
  const d=style==='navigator'?navigate(r.battle!):decision(r.battle!,style,bot)
  return d.op==='play'?['play',d.i,d.p,0]:[d.op]
 }
 if(r.stage==='chest')return ['open']
 if(r.stage==='pick')return ['take',style==='random'?Math.floor(rand(bot)*3):style==='navigator'?high(r,r.options):choose(r,style)]
 if(r.stage==='rest'){
   if(r.restAction)return ['leave']
   if(r.max-r.hp>=11)return ['heal']
   if(!r.deck.some(i=>!plus(i)))return ['leave']
   return ['upgrade',style==='navigator'?high(r,r.deck,c=>!plus(c)):upgrade(r,style)]
 }
 throw Error('未处理 '+r.stage)
}
export function simulate(seed:number,role:number,style:Tactic,hard:boolean,tour=false,inspect?:(s:Save,c:Command)=>void){
 const s=newSave(),bot={rng:(seed^0x11223344)>>>0}
 if(!start(s,role,seed))throw Error('启程失败')
 const r=s.game!,maps=[r.layout!],encounters:number[][]=[[]],reached:number[]=[],atBoss:number[]=[],victories:number[]=[],bossTurns:number[]=[],foes:string[]=[],reflections:number[]=[],used:Array<Record<string,number>>=[]
 let moves=0
 for(;moves<1200&&!['victory','defeat'].includes(r.stage);moves++){
  const c=advancePolicy(r,style,hard,bot,tour)
  inspect?.(s,c)
  const previous=r.stage,act=r.act!
  if(c[0]==='play'&&c[1]!==STEP){
    const z=used[act-1]??={}
    const tag=def(r.battle!.hand[c[1]!]).tags[0]
    z[tag]=(z[tag]||0)+1
  }
  if(c[0]==='end'&&r.battle?.warnings.some(w=>w.mirror!=null))reflections.push(act)
  if(!perform(s,c))throw Error('操作失败 '+JSON.stringify([c,r.stage,seed,role,style,hard]))
  if(c[0]==='cross'){maps.push(r.layout!);encounters.push([])}
  if(c[0]==='visit')encounters[act-1].push(c[1]!)
  if(c[0]==='visit'&&c[1]===10){reached.push(r.act!);atBoss.push(r.hp)}
  if(previous==='battle'&&r.stage!=='battle'){
    foes.push(...r.battle!.units.filter(hostile).map(u=>u.kind))
    if(r.battle!.room==='boss'){
      bossTurns.push(r.battle!.turn)
      if(won(r.battle!)&&r.hp>0)victories.push(act)
    }
  }
 }
 if(moves>=1200)throw Error('未收束 '+JSON.stringify([seed,role,style,hard]))
 const k=king(r.battle!)
 return {s,row:{seed,role,style,hard,win:r.stage==='victory',layout:maps[0],maps,encounters,act:r.act,node:r.path.at(-1),hp:r.hp,atBoss,reached,victories,bossTurns,reflections,used,bossHP:k?.hp,phase2:r.battle!.phase2,moves,bankable:bankValue(r),lost:r.lost,...r.stats}}
}
