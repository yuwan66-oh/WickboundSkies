import { cards, classes, def, plus, relics, upgrades } from './catalog'
import { cast, surge } from './cards'
import { encounter, endTurn } from './enemy'
import { rand, shuffled } from './grid'
import { hero, king, won, type Profile, type Room, type Run, type Save } from './model'

export type Stop={name:string;room:Room;depth:number;x:number;y:number;gold:number}
function node(name:string,room:Room,depth:number,x:number,y:number):Stop{
  return {name,room,depth,x,y,gold:room==='tea'?0:room==='boss'?80:(12+depth*3)*(room==='fight'?1:3)}
}
export const route=[
  node('问钟台','fight',0,7,48),
  node('竹岫寺','fight',1,21,37),node('焚潮戍堡','elite',1,21,62),
  node('鸣鹤涧','fight',2,35,31),node('断火炼坊','trial',2,37,68),
  node('翠崖茶肆','tea',3,47,47),
  node('观星台','fight',4,52,25),node('赤潮来火','elite',4,56,66),
  node('天阶渡','fight',5,69,31),node('血灯祭坛','trial',5,71,63),
  node('沉钟殿','boss',6,89,46)
]
export const risk=(n:Stop)=>n.room==='elite'||n.room==='trial'
export const available=(r:Run)=>route.map((_,i)=>i).filter(i=>route[i].depth===r.path.length)
export const multipliers=[1,1.5,2.5,4,6]
export const multiplier=(r:Run)=>multipliers[Math.max(0,Math.min(4,r.streak-1))]
export const bankValue=(r:Run)=>Math.floor(r.pot*multiplier(r))
export const nextValue=(r:Run,n:Stop,bonus=0)=>n.gold?Math.floor((r.pot+n.gold+bonus)*multipliers[Math.min(4,r.streak)]):bankValue(r)
export const newSave=():Save=>({
  schema:1,role:0,settings:{mute:false,volume:.7,music:.65,calm:false,reduced:false,fast:false},
  profile:{gold:0,upgrades:[],best:0,pity:0,wins:0,attempts:0}
})
export function start(s:Save,role:number,seed:number){
  if(![0,1].includes(role))return false
  const meta=s.profile
  meta.attempts++;s.role=role
  const max=40+(meta.upgrades.includes(0)?6:0)
  const run:Run={
    seed:seed>>>0,rng:seed>>>0,role,stage:'map',hp:max,max,meter:meta.upgrades.includes(4)?30:0,
    path:[],deck:classes[role].deck.slice(),relics:[classes[role].relic],pot:0,streak:0,
    saved:0,lost:0,lastReward:0,picks:0,options:[],prize:-1,jackpot:false,restAction:'',progress:0,
    stats:{turns:0,plays:0,peak:0,bestHit:0,damage:0,fire:0,jumps:0,collisions:0,friendly:0,surges:0,perfect:0,kills:0}
  }
  s.game=run
  return true
}
export function retry(s:Save,seed:number){
  if(!s.game||s.game.stage!=='defeat')return false
  start(s,s.game.role,seed)
  return visit(s,0)
}
export function buy(s:Save,id:number){
  const meta=s.profile,g=upgrades[id]
  if(!g||meta.gold<g.cost||meta.upgrades.includes(id)||s.game)return false
  meta.gold-=g.cost;meta.upgrades.push(id)
  return true
}
export function bank(s:Save){
  const r=s.game
  if(!r||!r.pot||r.stage==='battle'||r.stage==='defeat')return 0
  const gold=bankValue(r)
  s.profile.gold+=gold;r.saved+=gold;r.streak=0;r.pot=0
  return gold
}
function record(s:Save,progress:number){
  s.game!.progress=Math.max(s.game!.progress,progress)
  s.profile.best=Math.max(s.profile.best,progress)
}
export function visit(s:Save,id:number){
  const r=s.game
  if(!r||r.stage!=='map'||!available(r).includes(id))return false
  const n=route[id]
  r.path.push(id);r.options=[];r.prize=-1;r.jackpot=false
  if(n.room==='tea'){r.stage='rest';r.restAction='';record(s,4*12);return true}
  r.stage='battle';r.battle=encounter(r,n.room,id,s.profile.upgrades,multiplier(r));r.stats.turns++
  return true
}
export function finish(s:Save){
  const r=s.game,b=r?.battle
  if(!r||!b||r.stage!=='battle')return
  r.hp=hero(b).hp;r.meter=b.meter;r.rng=b.rng
  const k=king(b)
  if(k)record(s,72+Math.min(27,Math.floor((1-k.hp/k.max)*28)))
  if(r.hp<=0){
    r.lost=bankValue(r);r.pot=0;r.streak=0;r.stage='defeat'
    return
  }
  if(!won(b))return
  const n=route[b.node]
  r.lastReward=n.gold+(s.profile.upgrades.includes(5)?5:0)
  r.pot+=r.lastReward;r.streak++
  if(s.profile.upgrades.includes(3))r.hp=Math.min(r.max,r.hp+3)
  if(n.room==='fight'&&n.depth>0)r.hp=Math.min(r.max,r.hp+3)
  record(s,k?100:r.path.length*12)
  if(k){r.stage='victory';s.profile.wins++}
  else r.stage='chest'
}
export function act(s:Save,action:'play'|'end'|'surge',index=-1,p=-1,perfect=false){
  const r=s.game,b=r?.battle
  if(!r||!b||r.stage!=='battle')return false
  const before=b.turn,stats=r.stats
  const ok=action==='play'?cast(b,index,p,perfect):action==='end'?endTurn(b):surge(b)
  if(!ok)return false
  if(action==='play')stats.plays++
  if(action==='surge')stats.surges++
  stats.turns+=b.turn-before;stats.peak=Math.max(stats.peak,b.chain)
  for(const e of b.effects){
    if(e.kind==='hit'&&!e.ally&&e.element!=='敌袭'&&e.target!=='keg'){
      stats.damage+=e.value!;stats.bestHit=Math.max(stats.bestHit,e.value!)
    }
    if(e.kind==='hit'&&e.msg==='借刀')stats.friendly++
    if(e.kind==='spark'&&e.from!==e.p)stats.jumps++
    if(e.kind==='blast'&&e.msg==='爆燃')stats.fire++
    if(e.kind==='hit'&&e.element==='推撞')stats.collisions++
    if(e.kind==='kill'&&e.msg!=='hero'&&e.msg!=='keg')stats.kills++
    if(e.kind==='perfect')stats.perfect++
  }
  finish(s);return true
}
export const PITY=20
export function lucky(meta:Profile,roll:number){
  const jackpot=meta.pity>=PITY-1||roll<.05
  meta.pity=jackpot?0:meta.pity+1
  return jackpot
}
export function offer(r:Run){
  const hard=risk(route[r.path.at(-1)!])
  const list=shuffled(r,cards.map((_,i)=>i))
  const wanted=classes[r.role].tags
  const opts:number[]=[]
  const add=(predicate:(i:number)=>boolean)=>{
    const filter=(i:number)=>!opts.some(o=>def(o).tags[0]===def(i).tags[0])
    const chosen=list.find(i=>predicate(i)&&filter(i))??list.find(filter)!
    opts.push(chosen)
  }
  add(i=>def(i).rarity===(hard||r.jackpot?2:1)&&def(i).tags.some(t=>wanted.includes(t)))
  add(i=>def(i).rarity>=Number(hard)&&def(i).cost<=1)
  add(i=>def(i).rarity>=Number(hard)&&def(i).aim!==def(opts[0]).aim)
  r.options=shuffled(r,opts)
}
export function openChest(s:Save){
  const r=s.game
  if(!r||r.stage!=='chest')return false
  r.jackpot=lucky(s.profile,rand(r))
  const hard=risk(route[r.path.at(-1)!])
  const pool=shuffled(r,relics.map((_,i)=>i).filter(i=>!r.relics.includes(i)))
  const elite=hard&&rand(r)<.25
  const id=pool.find(i=>r.jackpot?i>=21:elite?i>=16&&i<21:i<21)
  r.prize=id??(r.jackpot?21:pool[0])
  r.relics.push(r.prize);r.picks=r.jackpot?3:1
  offer(r);r.stage='pick'
  return true
}
export function take(s:Save,index:number){
  const r=s.game
  if(!r||r.stage!=='pick'||!Number.isInteger(index)||index<0||index>=r.options.length)return false
  r.deck.push(r.options[index])
  if(--r.picks>0)offer(r)
  else{r.stage='map';r.options=[];delete r.battle}
  return true
}
export function rest(s:Save,which:'heal'|'upgrade'|'thin',index=-1){
  const r=s.game
  if(!r||r.stage!=='rest'||r.restAction)return false
  if(which==='heal'){
    if(r.hp===r.max)return false
    const n=Math.min(20,r.max-r.hp);r.hp+=n;r.restAction='温茶回春 · 体力 +'+n
  }else{
    const code=r.deck[index]
    if(code==null)return false
    if(which==='upgrade'){
      if(plus(code))return false
      r.deck[index]+=100;r.restAction='淬炼 · '+def(code).name+' +'
    }else{
      if(def(code).rarity!==0||r.deck.length<=5)return false
      r.deck.splice(index,1);r.restAction='遗忘 · '+def(code).name
    }
  }
  return true
}
export function leave(s:Save){
  const r=s.game
  if(!r||r.stage!=='rest')return false
  r.stage='map';return true
}
export function nearMiss(r:Run){
  const k=r.battle&&king(r.battle)
  if(k&&k.hp>0)return '距击败第一幕首领仅差 '+Math.ceil(k.hp/k.max*100)+'%'
  if(k)return '同归于尽 · 还差一线生机'
  return '距沉钟殿还有 '+(route.at(-1)!.depth-r.path.length+1)+' 程'
}
