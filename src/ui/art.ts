import {createElement, Play, Gamepad2, Accessibility, BookOpen, Settings, Anvil, Volume2, VolumeX, Coins, X, ChevronRight, RotateCcw, Maximize, Shield, CircleHelp, ArrowLeft, Swords, Wind, Zap, Droplet, Flame, Shuffle, Hand, Footprints, Sparkles, Gem, Orbit, Dices, ChevronsRight, Skull, Crown, CupSoda, Heart, ArrowUp, Trash2, Layers, Check, Compass, Goal, TriangleAlert, Clock3, ScrollText, Mountain, Eye, LockKeyhole, ArrowRight, ChevronsUp, CircleDot, Bolt, Hexagon, Feather, Landmark } from 'lucide'
import {legendary,classes, def, label, rules, relics, type Tag, type Save, type Run, type Battle, cost} from '../sim'
export const icons={Play,Gamepad2,Accessibility,BookOpen,Settings,Anvil,Volume2,VolumeX,Coins,X,ChevronRight,RotateCcw,Maximize,Shield,CircleHelp,ArrowLeft,Swords,Wind,Zap,Droplet,Flame,Shuffle,Hand,Footprints,Sparkles,Gem,Orbit,Dices,ChevronsRight,Skull,Crown,CupSoda,Heart,ArrowUp,Trash2,Layers,Check,Compass,Goal,TriangleAlert,Clock3,ScrollText,Mountain,Eye,LockKeyhole,ArrowRight,ChevronsUp,CircleDot,Bolt,Hexagon,Feather,Landmark}
export type Icon = keyof typeof icons
import {rules as classicRules,relics as classicRelics} from '../sim/legacy'
let classic=false,edition100=false
export function useClassicRules(active=false,old=false){classic=active;edition100=old}
export const displayTag=(t:string)=>t==='豪赌'?'行险':t
export const displayRules=(t:string)=>t.replaceAll('豪赌','行险')
const textFor=(code:number)=>displayRules(classic?classicRules(code):rules(code))
export const itemFor=(id:number)=>classic?classicRelics[id]:edition100&&id===0?{...relics[id],desc:'爆燃基础伤害 +2。自身受到的火伤乘 0.8。'}:edition100&&id===2?{...relics[id],desc:'风牌之后，雷伤 ×1.5，自身雷伤减半。'}:relics[id]
const cache=new Map<Icon,string>()
export function icon(id:Icon){
  if(!cache.has(id))cache.set(id,createElement(icons[id]).outerHTML)
  return cache.get(id)!
}
export const tagIcon:Record<Tag,Icon>={'风':'Wind','火':'Flame','油':'Droplet','雷':'Zap','推撞':'ChevronsRight','弃牌':'Shuffle','豪赌':'Dices','连携':'Orbit','符印':'Hexagon'}
export const coin=()=>'<span class="coin"></span>'
export const face=(role:number)=>`<img class="face" src="./props/face${role}.webp" alt="${classes[role].name}">`
export const btn=(action:string,text:string,style='',data='',title='')=>`<button class="ui-btn ${style}" data-do="${action}" ${data} ${title?'aria-label="'+title+'" title="'+title+'"':''}>${text}</button>`
export const small=(key:string,ico:Icon,title:string)=>btn(key,icon(ico),'icon-btn','',title)
export const tag=(t:Tag)=>`<span class="tag" data-tag="${t}">${icon(tagIcon[t])}${displayTag(t)}</span>`
export const tagList=(a:string[])=>a.map(t=>tag(t as Tag)).join('')
export function cardArt(code:number,attr='',i=-1,b?:Battle){
  const c=def(code),n=b?cost(b,code):c.cost
  return `<button type="button" class="card rarity${c.rarity} ${b&&n>b.energy?'expensive':''}" data-code="${code}" ${attr?'':'tabindex="-1"'} aria-label="${label(code)}，${n} 灵火。${textFor(code)}" ${attr}>
    <div class="surface">
      <img class="art" draggable="false" src="./card/${code%100}.webp">
      <img class="frame" draggable="false" src="./props/frame${c.rarity}.webp">
      <div class="cost ${n<c.cost?'free':''}"><b>${n}</b></div>
      <h3>${label(code)}</h3><p>${textFor(code)}</p>
      <div class="card-tags">${tagList(c.tags)}</div>
      ${i!==-1?`<span class="hotkey">${i+1}</span>`:''}
      <span class="foil"></span>
    </div>
  </button>`
}
export const trinket=(id:number)=>`<img class="trinket" src="./relic/${id}.webp" alt="${relics[id].name}">`
export function relicRow(id:number){
 const r=itemFor(id)
 return `<div class="relic-row">${trinket(id)}<div><h4>${r.name} ${legendary(id)?'<em>传说</em>':''}</h4><div class="tags">${tagList(r.tags)}</div><p>${displayRules(r.desc)}</p></div></div>`
}
export function top(s:Save,title='',showRelic=true){
  const r=s.game,h=r?.battle?.units[0]
  const shield=r?.stage==='battle'?h?.guard:0
  return `<div class="top">
  ${r?`<div class="profile">
      ${btn('deck',face(r.role),'portrait','',classes[r.role].name+' · 查看构筑')}
      <div class="hpbar"><div class="fill" style="width:${r.hp/r.max*100}%"></div><strong>${r.hp} / ${r.max}</strong></div>
      ${shield?`<div class="shield">${icon('Shield')}${shield}</div>`:''}
      ${showRelic?`<div class="equipped">${r.relics.slice(-8).map(i=>btn('deck',trinket(i),'',`data-tip="${i}"`,itemFor(i).name+' · '+displayRules(itemFor(i).desc))).join('')}${r.relics.length>8?btn('deck','+'+(r.relics.length-8),'more-relics','','查看全部遗物'):''}</div>`:''}
    </div>`:''}
    ${title?`<div class="roomname">${title}</div>`:''}
    <div class="bar">
      ${r?.practice?'<span class="practice">演练</span>':''}${!r?btn('slots',icon('ScrollText')+'灯卷 · '+['壹','贰','叁'][s.slot??0],'quick')+btn('share',icon('Compass')+'灯码','quick'):''}
      <span class="cash" title="已落袋秘金">${coin()} ${s.profile.gold}</span>
      ${r?small('book','BookOpen','图鉴'):''}
      ${small('help','CircleHelp','行旅指南')}
      ${small('settings','Settings','设置与菜单 · Esc')}
    </div>
  </div>`
}
export function cardsGrid(a:number[],action='inspect'){
  return `<div class="cards-grid">${a.map((c,i)=>cardArt(c,`data-do="${action}" data-i="${i}"`)).join('')}</div>`
}
export function summary(r:Run){
  return `<div class="summary"><div class="flexline"><h3>本局遗物 · ${r.relics.length}</h3><span>种子 ${r.seed}</span></div>
    <div class="statline">${[['出牌',r.stats.plays],['击破',r.stats.kills],['爆燃格',r.stats.fire],['跳电格',r.stats.jumps],['碰撞命中',r.stats.collisions],['借刀',r.stats.friendly],['狂潮',r.stats.surges],['完美',r.stats.perfect],['起符',r.stats.seals??0]].map(([a,b])=>`<span>${a} <b>${b}</b></span>`).join('')}</div>
    <div class="relics-grid">${r.relics.map(relicRow).join('')}</div>
    <h3>牌组 · ${r.deck.length}</h3>${cardsGrid(r.deck)}</div>`
}
export const head=(t:string)=>`<h1 class="page-title">${t}</h1>`
export const scrollTitle=(t:string)=>`<div class="scroll-title"><i></i>${t}<i></i></div>`
