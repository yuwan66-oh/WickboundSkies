import { cards, classes, relics, tags, upgrades } from './catalog'
import { inside } from './grid'
import { newSave } from './run'
import {available, mapOf, nextStops, pickLayout} from './atlas'
import {badges} from './ledger'
import {dailySeed,dateOK,entryRelics,ownCard,validTier,learned,validPacts, seedOK, validateEntry} from './charter'
import {goodsCost} from './market'
import { deviceNames,names,won, type Save,type Entry } from './model'

export const LEGACY_KEY='wickbound.save.1', SLOT_KEY='wickbound.current.2'
export const slots=[0,1,2]
export function slotKey(id:number){
  if(!slots.includes(id))throw RangeError('存档槽越界')
  return 'wickbound.save.2.slot.'+id
}
export const SAVE_KEY=slotKey(0)
export interface Slot {getItem(key:string):string|null;setItem(key:string,value:string):void}
export function encode(s:Save){
  // Effects are ephemeral; they must never repeat on resume.
  return JSON.stringify(s,(key,value)=>key==='effects'?[]:value)
}
// Stored tuples use the exact lengths emitted by log(). A valid tuple can still
// be illegal at a particular point. The replay engine checks that separately.
export function validActions(a:unknown,entry?:Entry){
  return Array.isArray(a)&&a.every(c=>{
    if(!Array.isArray(c)||!c.length||c.length>4||!c.slice(1).every(Number.isSafeInteger))return false
    const [op,i,p,f]=c
    switch(op){
     case 'cross':return c.length===2&&(i===0||i===1)
     case 'visit':return c.length===2&&i>=0&&i<(entry?.tier!==undefined?15:13)
     case 'tale':return entry?.tier!==undefined&&c.length===2&&(i===0||i===1)
     case 'play':return c.length===4&&(i===-2||i>=0&&i<9)&&inside(p)&&(f===0||f===1&&i!==-2)
     case 'take':return c.length===2&&i>=0&&i<3
     case 'heal':return c.length===2&&i===-1
     case 'upgrade':case 'thin':return c.length===2&&i>=0&&i<1000000
     case 'buy':return c.length===3&&i>=0&&i<tags.length&&p>=0&&p<3
     case 'draw':return c.length===3&&i===0&&p===0
     case 'swap':return c.length===3&&i>=0&&i<entryRelics(entry)&&p===0
     case 'redraw':case 'skip':case 'end':case 'surge':case 'leave':case 'bank':case 'open':return c.length===1
     default:return false
    }
  })
}
export function decode(raw:string|null){
  if(!raw)return
  try{
    const s=JSON.parse(raw) as Save,r=s.game,p=s.profile,t=s.settings
    const nat=(n:number)=>Number.isSafeInteger(n)&&n>=0
    const bool=(v:boolean)=>typeof v==='boolean'
    const unit=(v:number)=>typeof v==='number'&&v>=0&&v<=1
    const codes=(a:number[])=>Array.isArray(a)&&a.every(n=>nat(n)&&n<200&&n%100<cards.length)
    if(s.schema===1){
      if(![0,1].includes(s.role)||r&&![0,1].includes(r.role)||p.upgrades.some(i=>i>=6))return
      s.schema=2;s.slot=0;s.contracts=0
      if(r){r.classic=true;if(r.battle)r.battle.classic=true}
    }
    if(s.schema!==2||!slots.includes(s.slot!)||!validPacts(s.contracts!)||!nat(s.role)||!classes[s.role]||![p.gold,p.pity,p.best,p.attempts,p.wins].every(nat)
      ||!p.upgrades.every(id=>nat(id)&&id<upgrades.length)||!t||![t.volume,t.music].every(unit)||[t.ambience,t.sfx].some(v=>v!==undefined&&!unit(v))
      ||t.font!==undefined&&![0,1,2].includes(t.font)
      ||[t.patterns,t.rumble,t.hideLesson].some(v=>v!==undefined&&!bool(v))
      ||t.pad!==undefined&&(!Array.isArray(t.pad)||t.pad.length!==12||new Set(t.pad).size!==12||!t.pad.every(i=>nat(i)&&i<12))
      ||![t.calm,t.reduced,t.fast,t.mute].every(bool)||p.best>100||p.pity>=20)return
    if(s.tier!==undefined&&(!validTier(s.tier)||s.tier>0&&!p.clears))return
    const medalList=(a:number[])=>Array.isArray(a)&&new Set(a).size===a.length&&a.every(id=>nat(id)&&id<badges.length)
    const itemList=(a:number[])=>Array.isArray(a)&&a.every(id=>nat(id)&&id<relics.length)
    const pages=(a:number[][])=>Array.isArray(a)&&a.every(path=>Array.isArray(path)&&path.every(i=>nat(i)&&i<15))
    if(!Array.isArray(p.upgrades)||new Set(p.upgrades).size!==p.upgrades.length)return
    if(![p.marks??0,p.clears??0,p.endlessBest??0].every(nat)||!medalList(p.badges??[]))return
    if(p.history&&!p.history.every(h=>validateEntry(h.entry)&&[1,2,3].includes(h.act)&&h.act===h.survived%3+1&&pages(h.pages)&&h.pages.length===h.survived+1&&medalList(h.badges)&&
      ['defeat','victory','retired'].includes(h.status)&&[h.id,h.act,h.floor,h.turns,h.hit,h.gold,h.lost,h.score,h.survived].every(nat)&&itemList(h.relics)&&codes(h.deck)))return
    if(p.board&&!p.board.every(z=>[z.day,z.role,z.score,z.floor,z.turns,z.seed].every(nat)&&classes[z.role]&&dateOK(z.day)&&dailySeed(z.day)===z.seed&&bool(z.won)))return
    if(s.last&&(!validateEntry(s.last.entry)||!validActions(s.last.actions,s.last.entry)))return
    if(r){
      const b=r.battle,route=mapOf(r)
      if((r.classic!==undefined&&!bool(r.classic))||!bool(r.jackpot)||r.archived!==undefined&&!bool(r.archived)||r.stars!==undefined&&!bool(r.stars))return
      if(r.classic&&(![0,1].includes(r.role)||!['battle','map','chest','pick','victory','defeat','rest'].includes(r.stage)))return
      if(!r.classic&&(![0,1].includes(r.insight!)||r.entry?.mode!=='endless'&&r.lands!>=3||
        new Set(r.relics).size!==r.relics.length||!!r.locked!==(r.pending!==1)))return
      if(!r.classic&&(!validateEntry(r.entry!)||!validActions(r.actions,r.entry)||r.entry!.seed!==r.seed||r.entry!.role!==r.role||
        !nat(r.drawPity!)||r.drawPity!>=20||!bool(r.practice!)||r.layout!==pickLayout(r.seed,(r.lands??0)+1)||!nat(r.lands!)||r.act!==r.lands!%3+1||!pages(r.books!)||r.books!.length!==r.lands||!medalList(r.newBadges!)||![r.previous!,r.stamp!,r.insight!,r.bonus!,r.locked!,r.pending!].every(nat)||r.locked!>r.pot||r.bonus!<1||r.bonus!>18||![1,2,3].includes(r.pending!)))return
      if(r.classic&&(r.entry||r.actions||r.practice||r.path.some(id=>id>10)||r.deck.some(id=>id%100>=48)||r.relics.some(id=>id>=24)))return
      const modern=r.entry?.tier!==undefined,capacity=entryRelics(r.entry)
      if(r.stage==='tale'&&(!modern||!([13,14].includes(r.path.at(-1)!))||b))return
      if(r.taleChoice!==undefined&&(r.stage!=='tale'||![0,1].includes(r.taleChoice)||typeof r.taleGift!=='string'||r.taleGift.length>90||/[<>&]/.test(r.taleGift)))return
      if(r.taleChoice===undefined&&r.taleGift!==undefined)return
      if([...r.deck,...r.options].some(id=>!ownCard(r.entry,id%100))||r.relics.some(id=>id>=capacity))return
      if(r.stage==='stars'&&r.path.at(-1)!==11)return
      if(r.stage==='trader'){
        const d=r.shop,prize=(i:number)=>i===-1||nat(i)&&i<relics.length
        if(!d||r.path.at(-1)!==12||!prize(d.exchange)||!prize(d.blind)||d.fee!==goodsCost-(learned(r).includes(7)?4:0)||
          typeof d.done!=='string'||/[<>]/.test(d.done)||d.offers.length!==tags.length||
          !d.offers.every((a,i)=>codes(a)&&a.length===3&&a.every(n=>n<cards.length&&cards[n].tags.includes(tags[i]))))return
      }else if(r.shop)return
      if(!['map','battle','pick','rest','chest','victory','defeat','stars','trader','inn','tale'].includes(r.stage)
        ||!nat(r.role)||!classes[r.role]||!r.path.every((id,i)=>nextStops(r,i?r.path[i-1]:undefined).includes(id))
        ||!codes(r.deck)||!r.deck.length||!codes(r.options)||!r.relics.every(id=>nat(id)&&id<relics.length)
        ||![r.seed,r.rng,r.hp,r.pot,r.streak,r.meter].every(nat)||r.hp>r.max||!r.stats)return
      if(!seedOK(r.seed)||!seedOK(r.rng)||r.meter>100||r.path.length>(modern?11:9)||!nat(r.max)||!r.max||!nat(r.progress)||r.progress>100)return
      if(![r.saved,r.lost,r.lastReward,r.picks].every(nat)||typeof r.restAction!=='string'||/[<>]/.test(r.restAction))return
      const stats=r.stats
      if(![stats.turns,stats.plays,stats.peak,stats.bestHit,stats.damage,stats.fire,stats.jumps,stats.collisions,
        stats.friendly,stats.surges,stats.perfect,stats.kills].every(nat))return
      if(!r.classic&&![stats.peal??0,stats.seals??0,stats.rain??0,stats.banks??0,stats.bosses??0,stats.elites??0,stats.fall??0,stats.reflected??0].every(nat))return
      if(r.stage==='pick'&&(r.options.length!==3||!(nat(r.prize)||r.prize===-1&&r.relics.length===capacity)||r.prize>=capacity||!r.picks||r.picks>3))return
      if(['battle','chest','pick','defeat','victory','inn'].includes(r.stage)&&!b)return
      if(r.stage==='map'&&!available(r).length||r.stage==='rest'&&r.path.at(-1)!==5)return
      if(r.stage==='inn'&&(r.classic||!b||b.room!=='boss'||!r.hp||r.act===3&&r.entry?.mode!=='endless'))return
      if(b){
        if(b.oilGuard!==undefined&&(!modern||!bool(b.oilGuard)))return
        if(b.tier!==r.entry?.tier||b.awakened!==undefined&&(!modern||!bool(b.awakened)))return
        if(!b.tiles.every(t=>(t.device===undefined||modern&&!t.gone&&typeof t.device==='string'&&Object.hasOwn(deviceNames,t.device))
           &&(t.heat===undefined||t.device==='kiln'&&nat(t.heat)&&t.heat<=2)))return
        if(b.relics.some(i=>i>=capacity)||[b.hand,b.draw,b.out,b.discard,b.spent].some(xs=>xs.some(id=>!ownCard(r.entry,id%100))))return
        if(r.stage==='battle'&&won(b)||r.stage==='defeat'&&r.hp>0)return
        if(r.classic&&(
          b.units.some(u=>!['hero','fox','bow','guard','wolf','mage','king','keg'].includes(u.kind))||
          b.relics.some(n=>n>=24)||[b.hand,b.draw,b.out,b.discard,b.spent,r.options].some(deck=>deck.some(n=>n%100>=48))))return
        if(b.echo!==undefined&&!inside(b.echo)||b.units.filter(u=>u.kind==='hero').length!==1||
           b.units.some(u=>u.canopy!==undefined&&!bool(u.canopy))||
           b.warnings.some(w=>w.source!==-1&&!b.units.some(u=>u.id===w.source)||
            ![w.summon,w.hook,w.charge].every(v=>v===undefined||bool(v))||
            new Set(w.cells).size!==w.cells.length))return
        if(!r.classic&&(['victory','inn','pick','chest'].includes(r.stage)&&(!won(b)||!r.hp)||
          r.stage==='victory'&&(b.room!=='boss'||r.act!==3||r.entry?.mode==='endless')||
          ['pick','chest'].includes(r.stage)&&b.room==='boss'||
          r.stage==='pick'&&r.prize>=0&&!r.relics.includes(r.prize)))return
        if(!r.classic&&(b.act!==r.act||b.lands!==r.lands||b.contracts!==r.entry!.contracts||
          b.enemyPhase||b.sheltered!==undefined||!nat(b.triggers||0)||(b.triggers||0)>49||
          b.units.some(u=>u.hp&&b.tiles[u.pos].gone)||b.wind!==undefined&&![0,1,2,3].includes(b.wind)||
          b.rainRow!==undefined&&(!nat(b.rainRow)||b.rainRow>6)||b.refuge!==undefined&&!inside(b.refuge)||
          !Array.isArray(b.cracking??[])||!b.cracking?.every(inside)&&!!b.cracking||
          b.imprint&&(!codes([b.imprint.code])||!Array.isArray(b.imprint.offsets)||b.imprint.offsets.length>49||
           !b.imprint.offsets.every(v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&Math.abs(n)<7)))))return
        if(!!b.classic!==!!r.classic||!seedOK(b.rng)||!nat(b.nextId)||!b.turn||
          new Set(b.units.map(u=>u.id)).size!==b.units.length||
          !b.units.every(u=>u.id<b.nextId&&bool(u.oil)&&bool(u.metal)&&bool(u.fear)&&[u.charge,u.wet,u.stun].every(nat)))return
        if(!r.classic&&(![b.tossed,b.parry].every(nat)||!Number.isFinite(b.nextAmp)||b.nextAmp<0||
          typeof b.stake!=='number'||b.stake<1||b.stake>108||
          ![b.runeGuard,b.exchanged].every(v=>v===undefined||bool(v))))return
        if(![b.stepped,b.coin,b.phase2,b.surge,b.refund].every(bool)||!b.reactions.every(x=>typeof x==='string'&&!/[<>]/.test(x)))return
        b.effects=[]
      }
      if(b&&(![b.hand,b.draw,b.discard,b.spent,b.out].every(codes)||b.tiles.length!==49
         ||b.hand.length>9||b.node!==r.path.at(-1)||b.room!==route[b.node]?.room||b.role!==r.role
         ||!b.tiles.every(tile=>bool(tile.gone??false)&&(!tile.rune||nat(tile.rune.power)&&tile.rune.power<=99&&['seal','storm','lock'].includes(tile.rune.mode))&&bool(tile.oil)&&[tile.fire,tile.charge,tile.trap,tile.wet].every(nat))
         ||!b.units.every(u=>inside(u.pos)&&Object.hasOwn(names,u.kind)&&nat(u.id)&&nat(u.hp)&&nat(u.max)&&u.max>0&&u.hp<=u.max&&nat(u.guard))
         ||new Set(b.units.filter(u=>u.hp).map(u=>u.pos)).size!==b.units.filter(u=>u.hp).length
         ||b.units[0].kind!=='hero'||!b.warnings.every(w=>(w.mirror==null||codes([w.mirror]))&&inside(w.from)&&w.cells.every(inside)&&nat(w.dmg)&&typeof w.name==='string'&&!/[<>]/.test(w.name))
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
  const id=s.slot??0,key=slotKey(id),data=encode(s),old=slot.getItem(key)
  if(old===data){if(slot.getItem(SLOT_KEY)!==String(id))slot.setItem(SLOT_KEY,String(id));return}
  if(old&&decode(old))slot.setItem(key+'.previous',old)
  slot.setItem(key,data)
  slot.setItem(SLOT_KEY,String(id))
}
export function selectedSlot(slot:Slot){
  const id=slot.getItem(SLOT_KEY)
  return id==='1'||id==='2'?Number(id):0
}
export function loadSlot(slot:Slot,id=selectedSlot(slot)){
  const key=slotKey(id)
  let damaged=false
  for(const k of id===0?[key,key+'.previous',LEGACY_KEY,LEGACY_KEY+'.previous']:[key,key+'.previous']){
    const raw=slot.getItem(k)
    if(!raw)continue
    const s=decode(raw)
    if(!s){damaged=true;continue}
    s.slot=id
    return {s,damaged,migrated:k.startsWith(LEGACY_KEY),empty:false}
  }
  return {s:{...newSave(),slot:id},damaged,migrated:false,empty:true}
}
export function read(slot:Slot,id=selectedSlot(slot)):Save{return loadSlot(slot,id).s}
