import { legendary, cards, classes, def, plus, relics, upgrades } from './catalog'
import { cast, surge } from './cards'
import { encounter, endTurn } from './enemy'
import { rand, shuffled } from './grid'
import { hero, king, won, type Profile, type Entry, type Run, type Save } from './model'

import {chronicle,collect,forgeBadges} from './ledger'
import {carryGain,chapters,available, bankValue, goldOf, mapOf, multiplier, pickLayout, progressDepth, risk} from './atlas'
import {dailyEntry,departure, entryRelics, ownCard, hasPact, learned, log, validateEntry} from './charter'
import {stall} from './market'
import * as old from './legacy'

const legacy=(s:Save)=>s as unknown as old.Save
export const newSave=():Save=>({
  schema:2,slot:0,contracts:0,role:0,settings:{mute:false,volume:.7,music:.65,ambience:.53,sfx:.8,calm:false,reduced:false,fast:false},
  profile:{gold:0,upgrades:[],best:0,pity:0,wins:0,attempts:0}
})
export function start(s:Save,role:number,seed:number){
  return begin(s,departure(s,role,seed))
}
export function begin(s:Save,e:Entry,practice=false){
  if(s.game||!validateEntry(e))return false
  if(!practice&&(e.mode!=='story'||e.tier)&&!s.profile.clears)return false
  const {role,seed,contracts,upgrades:learn}=e
  if(!practice){s.profile.attempts++;s.role=role}
  const max=40+(learn.includes(0)?6:0)+(learn.includes(13)?4:0)-(hasPact(contracts,0)?8:0)
  const run:Run={
    books:[],stamp:practice?0:s.profile.attempts,locked:0,pending:1,bonus:1,insight:0,newBadges:[],previous:0,
    entry:{...e,upgrades:learn.slice()},actions:[],practice,drawPity:e.pity,act:1,lands:0,layout:pickLayout(seed),
    seed:seed>>>0,rng:seed>>>0,role,stage:'map',hp:max,max,meter:(learn.includes(4)?30:0)+(hasPact(contracts,2)?45:0),
    path:[],deck:classes[role].deck.slice(),relics:[classes[role].relic],pot:0,streak:0,
    saved:0,lost:0,lastReward:0,picks:0,options:[],prize:-1,jackpot:false,restAction:'',progress:0,
    stats:{turns:0,plays:0,peak:0,bestHit:0,damage:0,fire:0,jumps:0,collisions:0,friendly:0,surges:0,perfect:0,kills:0}
  }
  s.game=run
  return true
}
export function expedition(s:Save,mode:Entry['mode'],role:number,seed:number,day=0){
 if(!['daily','endless','story'].includes(mode))return false
 return begin(s,mode==='daily'?dailyEntry(day,role):{...departure(s,role,seed),mode})
}
export function retry(s:Save,seed:number){
  if(!s.game||s.game.stage!=='defeat')return false
  const r=s.game
  if(!r.practice&&!validateEntry(departure(s,r.role,seed)))return false
  closeRun(s)
  if(!(r.practice?begin(s,r.entry!,true):expedition(s,r.entry?.mode??'story',r.role,seed,r.entry?.day)))return false
  return visit(s,0)
}
export function closeRun(s:Save){
  const r=s.game
  if(!r)return false
  chronicle(s)
  if(r.actions?.length&&r.entry&&!r.practice)s.last={entry:r.entry,actions:r.actions}
  delete s.game
  return true
}
export function buy(s:Save,id:number){
  const meta=s.profile,g=upgrades[id]
  if(!Number.isInteger(id)||!g||(meta.marks||0)<g.marks||meta.gold<g.cost||meta.upgrades.includes(id)||s.game)return false
  meta.gold-=g.cost;meta.upgrades.push(id);forgeBadges(s)
  return true
}
export function bank(s:Save){
  const r=s.game
  if(!r||!r.pot||r.locked||r.stage==='battle'||r.stage==='defeat'||r.stage==='inn')return 0
  if(r.classic)return old.bank(legacy(s))
  const gold=bankValue(r)
  log(r,'bank')
  return cash(s)
}
function cash(s:Save){
 const r=s.game!,gold=bankValue(r)
 if(!gold)return 0
 if(!r.practice&&r.entry?.mode!=='daily')s.profile.gold+=gold
 r.saved+=gold;r.streak=0;r.pot=0;r.bonus=1;r.previous=gold
 r.stats.banks=(r.stats.banks||0)+1
 collect(s)
 if(r.archived)chronicle(s)
 return gold
}
export const SETTLE_MARKS=12
export const teaHeal=(r:Run)=>20+(learned(r).includes(8)?6:0)-((r.entry?.tier??0)>=2?5:0)
export const innHeal=(r:Run)=>20+(learned(r).includes(6)?6:0)-((r.entry?.tier??0)>=6?6:0)
export function crossAct(s:Save,gamble:boolean){
 const r=s.game
 if(!r||r.stage!=='inn'||!r.act||r.classic||typeof gamble!=='boolean'||gamble&&!r.pot)return false
 log(r,'cross',Number(gamble))
 if(gamble){r.pending=carryGain(r);r.locked=r.pot}
 else if(cash(s)&&!r.practice&&r.entry?.mode!=='daily')s.profile.marks=(s.profile.marks||0)+SETTLE_MARKS
 r.books!.push(r.path.slice())
 r.lands=(r.lands||0)+1
 r.act=r.act%3+1
 r.layout=pickLayout(r.seed,r.lands+1)
 r.hp=Math.min(r.max,r.hp+innHeal(r))
 r.stage='map';r.path=[];r.restAction='';r.prize=-1;r.options=[];r.lastReward=0;r.insight=0
 delete r.battle
 return true
}
function record(s:Save,progress:number){
  const r=s.game!
  const actual=r.entry?.mode==='endless'?Math.min(100,progress):Math.floor(((r.act!-1)*100+progress)/3)
  r.progress=Math.max(r.progress,actual)
  if(!s.game!.practice)s.profile.best=Math.max(s.profile.best,actual)
}
export function visit(s:Save,id:number){
  const r=s.game
  if(!r||r.stage!=='map'||!available(r).includes(id))return false
  if(r.classic){
    const ok=old.visit(legacy(s),id)
    if(ok&&r.battle)r.battle.classic=true
    return ok
  }
  const n=mapOf(r)[id]
  log(r,'visit',id)
  r.path.push(id);r.options=[];r.prize=-1;r.jackpot=false
  if(n.room==='tale'){r.stage='tale';delete r.taleChoice;return true}
  if(n.room==='tea'){r.stage='rest';r.restAction='';record(s,4*12);return true}
  if(n.room==='trader'){r.stage='trader';r.shop=stall(r);return true}
  if(n.room==='stars'){r.stage='stars';r.stars=true;return true}
  delete r.stars
  r.stage='battle';r.battle=encounter(r,n.room,id,learned(r),multiplier(r));r.stats.turns++
  return true
}
export function finish(s:Save){
  const r=s.game,b=r?.battle
  if(!r||!b||r.stage!=='battle')return
  if(r.classic)return old.finish(legacy(s))
  r.hp=hero(b).hp;r.meter=b.meter;r.rng=b.rng
  const k=king(b)
  if(k)record(s,72+Math.min(27,Math.floor((1-k.hp/k.max)*28)))
  if(r.hp<=0){
    r.lost=bankValue(r);r.pot=0;r.streak=0;r.stage='defeat';r.locked=0;r.pending=1;chronicle(s)
    return
  }
  if(!won(b))return
  const n=mapOf(r)[b.node]
  r.lastReward=goldOf(r,n,(learned(r).includes(5)?5:0)+(b.node===0&&learned(r).includes(14)?30:0))
  if(!r.practice&&r.entry!.mode!=='daily')s.profile.marks=(s.profile.marks||0)+(k?5:risk(n)?2:1)
  if(risk(n)){
    r.stats.elites=(r.stats.elites||0)+1
    if(learned(r).includes(12))r.hp=Math.min(r.max,r.hp+2)
  }
  r.pot+=r.lastReward;r.streak++
  if(learned(r).includes(3))r.hp=Math.min(r.max,r.hp+3)
  if(n.room==='fight'&&n.depth>0&&!hasPact(r.entry?.contracts,3))r.hp=Math.min(r.max,r.hp+3)
  record(s,k?100:progressDepth(r)*12)
  if(k){
    r.stats.bosses=(r.stats.bosses||0)+1
    r.locked=0;r.bonus=Math.min(18,(r.bonus||1)*(r.pending||1));r.pending=1
    const final=r.act===3&&r.entry!.mode!=='endless'
    if(final){
      r.stage='victory'
      if(!r.practice){s.profile.wins++;s.profile.clears=(s.profile.clears||0)+1}
      chronicle(s)
    }else r.stage='inn'
  }else r.stage='chest'
  collect(s)
}
export function act(s:Save,action:'play'|'end'|'surge',index=-1,p=-1,perfect=false){
  const r=s.game,b=r?.battle
  if(!r||!b||r.stage!=='battle')return false
  if(r.classic)return old.act(legacy(s),action,index,p,perfect)
  const before=b.turn,stats=r.stats
  const ok=action==='play'?cast(b,index,p,perfect):action==='end'?endTurn(b):surge(b)
  if(!ok)return false
  if(action==='play')log(r,action,index,p,Number(perfect));else log(r,action)
  if(action==='play')stats.plays++
  if(action==='surge')stats.surges++
  stats.turns+=b.turn-before;stats.peak=Math.max(stats.peak,b.chain)
  for(const e of b.effects){
    if(e.kind==='hit'&&!e.ally&&!['敌袭','镜影'].includes(e.element!)&&e.target!=='keg'){
      stats.damage+=e.value!;stats.bestHit=Math.max(stats.bestHit,e.value!)
    }
    if(e.kind==='hit'&&e.msg==='借刀')stats.friendly++
    if(e.kind==='spark'&&e.from!==e.p)stats.jumps++
    if(e.kind==='blast'&&e.msg==='爆燃')stats.fire++
    if(e.kind==='hit'&&e.element==='推撞')stats.collisions++
    if(e.kind==='kill'&&e.msg!=='hero'&&e.msg!=='keg')stats.kills++
    if(e.kind==='perfect')stats.perfect++
    if(e.kind==='trigger')stats.seals=(stats.seals||0)+1
    if(e.kind==='bell')stats.peal=(stats.peal||0)+1
    if(e.kind==='mirror')stats.reflected=(stats.reflected||0)+1
    if(e.kind==='rainline')stats.rain=(stats.rain||0)+1
    if(e.kind==='fall')stats.fall=(stats.fall||0)+1
  }
  finish(s);collect(s);return true
}
export const PITY=20
export function lucky(meta:Profile,roll:number){
  const jackpot=meta.pity>=PITY-1||roll<.05
  meta.pity=jackpot?0:meta.pity+1
  return jackpot
}
export function offer(r:Run){
  const hard=risk(mapOf(r)[r.path.at(-1)!])
  const list=shuffled(r,cards.flatMap((_,i)=>ownCard(r.entry,i)?[i]:[]))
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
  if(r.classic)return old.openChest(legacy(s))
  log(r,'open')
  const meta=r.practice||r.entry?.mode==='daily'?{...s.profile,pity:r.drawPity!}:s.profile
  r.jackpot=lucky(meta,rand(r));r.drawPity=meta.pity
  const hard=risk(mapOf(r)[r.path.at(-1)!])
  const pool=shuffled(r,relics.slice(0,entryRelics(r.entry)).map((_,i)=>i).filter(i=>!r.relics.includes(i)))
  const elite=hard&&rand(r)<.25
  const id=pool.find(i=>r.jackpot?legendary(i):!legendary(i)&&(!elite||i>=16))
  r.prize=id??pool[0]??-1
  if(r.prize>=0)r.relics.push(r.prize)
  else{r.pot+=35;r.hp=Math.min(r.max,r.hp+5)}
  r.picks=r.jackpot?3:1
  offer(r);r.stage='pick'
  return true
}
export function redraw(s:Save){
  const r=s.game
  if(!r||r.stage!=='pick'||!learned(r).includes(9)||r.insight)return false
  r.insight=1;log(r,'redraw');offer(r);return true
}
export function skip(s:Save){
  const r=s.game
  if(!r||r.stage!=='pick'||r.classic)return false
  log(r,'skip')
  r.pot+=5;r.picks--
  if(r.picks>0)offer(r)
  else{r.stage='map';r.options=[];delete r.battle}
  return true
}
export function take(s:Save,index:number){
  const r=s.game
  if(!r||r.stage!=='pick'||!Number.isInteger(index)||index<0||index>=r.options.length)return false
  if(r.classic)return old.take(legacy(s),index)
  log(r,'take',index)
  r.deck.push(r.options[index])
  if(--r.picks>0)offer(r)
  else{r.stage='map';r.options=[];delete r.battle}
  return true
}
export function rest(s:Save,which:'heal'|'upgrade'|'thin',index=-1){
  const r=s.game
  if(!r||r.stage!=='rest'||r.restAction)return false
  if(r.classic)return old.rest(legacy(s),which,index)
  if(!['heal','thin','upgrade'].includes(which))return false
  if(which==='heal'){
    if(r.hp===r.max)return false
    const n=Math.min(teaHeal(r),r.max-r.hp);r.hp+=n;r.restAction='温茶回春 · 体力 +'+n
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
  log(r,which,index);collect(s)
  return true
}
export function leave(s:Save){
  const r=s.game
  if(!r||!['rest','trader','stars','tale'].includes(r.stage))return false
  if(r.classic)return old.leave(legacy(s))
  log(r,'leave')
  delete r.shop;delete r.taleChoice;delete r.taleGift
  r.stage='map';return true
}
export function nearMiss(r:Run){
  const k=r.battle&&king(r.battle)
  if(k&&k.hp>0)return '距击败'+(r.classic?'第一幕':chapters[r.act!-1])+'首领仅差 '+Math.ceil(k.hp/k.max*100)+'%'
  if(k)return '同归于尽 · 还差一线生机'
  return '距'+mapOf(r)[10].name+'还有 '+(mapOf(r)[10].depth-progressDepth(r)+1)+' 程'
}
