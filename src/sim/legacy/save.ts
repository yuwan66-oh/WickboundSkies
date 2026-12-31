import { cards, relics, tags } from './catalog'
import { inside } from './grid'
import { newSave, route } from './run'
import { names, type Save } from './model'

export const SAVE_KEY='wickbound.save.1'
export interface Slot {getItem(key:string):string|null;setItem(key:string,value:string):void}
export function encode(s:Save){
  // Effects are ephemeral; they must never repeat on resume.
  return JSON.stringify(s,(key,value)=>key==='effects'?[]:value)
}
function decode(raw:string|null){
  if(!raw)return
  try{
    const s=JSON.parse(raw) as Save,r=s.game,p=s.profile,t=s.settings
    const nat=(n:number)=>Number.isSafeInteger(n)&&n>=0
    const bool=(v:boolean)=>typeof v==='boolean'
    const unit=(v:number)=>typeof v==='number'&&v>=0&&v<=1
    const codes=(a:number[])=>Array.isArray(a)&&a.every(n=>nat(n)&&n<200&&n%100<cards.length)
    if(s.schema!==1||![0,1].includes(s.role)||![p.gold,p.pity,p.best,p.attempts,p.wins].every(nat)
      ||!p.upgrades.every(id=>nat(id)&&id<6)||!t||![t.volume,t.music].every(unit)
      ||![t.calm,t.reduced,t.fast,t.mute].every(bool)||p.best>100||p.pity>=20)return
    if(r){
      const b=r.battle
      if(!['map','battle','pick','rest','chest','victory','defeat'].includes(r.stage)
        ||![0,1].includes(r.role)||!r.path.every((id,i)=>route[id]?.depth===i)
        ||!codes(r.deck)||!r.deck.length||!codes(r.options)||!r.relics.every(id=>nat(id)&&id<relics.length)
        ||![r.seed,r.rng,r.hp,r.pot,r.streak,r.meter].every(nat)||r.hp>r.max||!r.stats)return
      if(r.meter>100||r.path.length>7||!nat(r.max)||!r.max||!nat(r.progress)||r.progress>100)return
      if(![r.saved,r.lost,r.lastReward,r.picks].every(nat)||typeof r.restAction!=='string'||/[<>]/.test(r.restAction))return
      const stats=r.stats
      if(![stats.turns,stats.plays,stats.peak,stats.bestHit,stats.damage,stats.fire,stats.jumps,stats.collisions,
        stats.friendly,stats.surges,stats.perfect,stats.kills].every(nat))return
      if(r.stage==='pick'&&(r.options.length!==3||!nat(r.prize)||r.prize>=relics.length||!r.picks||r.picks>3))return
      if(['battle','chest','pick','defeat','victory'].includes(r.stage)&&!b)return
      if(r.stage==='map'&&r.path.length>=7||r.stage==='rest'&&r.path.at(-1)!==5)return
      if(b&&(![b.hand,b.draw,b.discard,b.spent,b.out].every(codes)||b.tiles.length!==49
         ||b.hand.length>9||b.node!==r.path.at(-1)||b.room!==route[b.node]?.room||b.role!==r.role
         ||!b.tiles.every(tile=>bool(tile.oil)&&[tile.fire,tile.charge,tile.trap,tile.wet].every(nat))
         ||!b.units.every(u=>inside(u.pos)&&Object.hasOwn(names,u.kind)&&nat(u.id)&&nat(u.hp)&&nat(u.max)&&u.max>0&&u.hp<=u.max&&nat(u.guard))
         ||new Set(b.units.filter(u=>u.hp).map(u=>u.pos)).size!==b.units.filter(u=>u.hp).length
         ||b.units[0].kind!=='hero'||!b.warnings.every(w=>inside(w.from)&&w.cells.every(inside)&&nat(w.dmg)&&typeof w.name==='string'&&!/[<>]/.test(w.name))
         ||!b.relics.every(id=>nat(id)&&id<relics.length)||![b.turn,b.energy,b.chain,b.meter,b.rng,b.shrinkStart].every(nat)
         ||!Array.isArray(b.history)||!Array.isArray(b.used)||![...b.history,...b.used].every(t=>tags.includes(t))
         ||!Array.isArray(b.reactions)||!Array.isArray(b.effects)||b.meter>100))return
      if(b&&r.stage==='battle'&&(!b.units[0].hp||b.units[0].hp!==r.hp))return
    }
    return s
  }catch{return}
}
export function restore(raw:string|null):Save{return decode(raw)??newSave()}
export function persist(slot:Slot,s:Save){
  const data=encode(s),old=slot.getItem(SAVE_KEY)
  if(old&&decode(old))slot.setItem(SAVE_KEY+'.previous',old)
  slot.setItem(SAVE_KEY,data)
}
export function read(slot:Slot){return decode(slot.getItem(SAVE_KEY))??restore(slot.getItem(SAVE_KEY+'.previous'))}
