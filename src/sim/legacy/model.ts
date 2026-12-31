import type {Tag} from './catalog'
export type Kind = 'hero'|'fox'|'bow'|'guard'|'wolf'|'mage'|'king'|'keg'
export type Room = 'fight'|'elite'|'trial'|'tea'|'boss'
export type Phase = 'map'|'battle'|'chest'|'pick'|'rest'|'victory'|'defeat'
export type Tile={oil:boolean;fire:number;wet:number;charge:number;trap:number}
export type Unit={
  id:number;kind:Kind;pos:number;hp:number;max:number;guard:number;oil:boolean;wet:number
  metal:boolean;charge:number;stun:number;fear:boolean
}
export type Intent={source:number;from:number;cells:number[];dmg:number;name:string;summon?:boolean}
export type Element='火'|'雷'|'风'|'推撞'|'斩'|'穿甲'|'灼烧'|'敌袭'|'反击'|'禁区'|'钟尽'|'失血'
export type Beat={label:string;amount:number}
export type EventKind='hit'|'blast'|'spark'|'move'|'wind'|'stun'|'heal'|'block'|'oil'|'energy'|'phase'|'kill'|'draw'|'fear'|'perfect'|'summon'|'buff'|'surge'|'trap'|'cast'|'attack'
export type Fx={kind:EventKind;p:number;from?:number;uid?:number;value?:number;msg?:string;beats?:Beat[];element?:Element;ally?:boolean;target?:Kind;removed?:number;cause?:string}
export type Battle={
  rng:number;room:Room;node:number;role:number;turn:number;units:Unit[];tiles:Tile[];echo?:number
  nextId:number;warnings:Intent[];hand:number[];draw:number[];discard:number[];spent:number[];out:number[]
  relics:number[];stake:number;energy:number;meter:number;surge:boolean
  history:Tag[];used:Tag[];chain:number;reactions:string[];tossed:number;refund:boolean;coin:boolean
  nextAmp:number;parry:number;phase2:boolean;shrinkStart:number;stepped:boolean;effects:Fx[]
}
export type Profile={gold:number;upgrades:number[];best:number;pity:number;wins:number;attempts:number}
export type Settings={mute:boolean;volume:number;calm:boolean;reduced:boolean;fast:boolean;music:number}
export type Stats={turns:number;plays:number;peak:number;bestHit:number;damage:number;fire:number;jumps:number;collisions:number;friendly:number;surges:number;perfect:number;kills:number}
export type Run={
  seed:number;rng:number;role:number;stage:Phase;hp:number;max:number;meter:number
  path:number[];deck:number[];relics:number[];battle?:Battle;pot:number;streak:number
  saved:number;lost:number;lastReward:number;picks:number;options:number[];prize:number
  jackpot:boolean;restAction:string;progress:number;stats:Stats
}
export type Save={schema:1;profile:Profile;settings:Settings;role:number;game?:Run}
export const tile=():Tile=>({oil:false,fire:0,wet:0,charge:0,trap:0})
export const names:Record<Kind,string>={hero:'执灯人',fox:'赤尾',bow:'逐月弓',guard:'金猊卫',wolf:'玄狼王',mage:'无面巫',king:'沉钟烬君',keg:'引火瓮'}
export const lore:Record<Kind,string>={
  hero:'沾油时移动距离缩短 1 格。可借风推敌，自身也会被火与雷波及。',
  fox:'疾行两步追猎，爪击锁定前方。用油污拖慢它。',
  bow:'远射锁定地格，风推后仍向原处放箭。可让其他敌人代受。',
  guard:'铁甲减免 4 点普通斩击与风伤。金属导电，易吃雷击与撞伤。',
  wolf:'精英突袭。冲锋扫过长线，击中金属目标也不会停步。',
  mage:'精英术士。落咒覆盖十字。拉向墙角击晕可打断。',
  king:'金色钟座减伤 80%。推离或击晕立即破阵。清空护法后，烬君会在行动时离座追击。半血后火雷抗性 25%，击退距离减 1。',
  keg:'金属导电，沾油易燃。破裂时向四邻泼油，遇火引爆。'
}
export const hostile = (u:Unit)=>u.hp>0 && u.kind!=='hero' && u.kind!=='keg'
export const normal = (u:Unit)=>['fox','bow','guard'].includes(u.kind)
export const hero=(b:Battle)=>b.units[0]
export const at=(b:Battle,p:number)=>b.units.find(u=>u.pos===p&&u.hp>0)
export const king=(b:Battle)=>b.units.find(u=>u.kind==='king')
export const has=(b:Battle,id:number)=>b.relics.includes(id)
export const conductive=(b:Battle,u:Unit)=>!!(u.metal || u.wet || u.charge || b.tiles[u.pos].wet || b.tiles[u.pos].charge)
export function spawn(b:Battle,kind:Kind,pos:number,hp:number){
  const u:Unit={id:b.nextId++,kind,pos,hp,max:hp,guard:0,oil:kind==='keg',metal:['guard','king','keg'].includes(kind),wet:0,charge:0,stun:0,fear:false}
  b.units.push(u)
  return u
}
export function duplicate(b:Battle):Battle{
  // Warnings are immutable snapshots. New intents always replace the array.
  return {...b,units:b.units.map(u=>({...u})),tiles:b.tiles.map(t=>({...t})),
    hand:b.hand.slice(),draw:b.draw.slice(),discard:b.discard.slice(),spent:b.spent.slice(),out:b.out.slice(),
    history:b.history.slice(),used:b.used.slice(),reactions:b.reactions.slice(),effects:[]}
}
export function won(b:Battle){
  return b.room==='boss'?king(b)?.hp===0:!b.units.some(hostile)
}
export const ALTAR=18
export function warded(b:Battle){
  const k=king(b)
  return b.room==='boss'&&!b.phase2&&!!k&&k.pos===ALTAR&&!k.stun&&k.hp>0
}
export const chainAmp=(b:Battle)=>1+Math.min(8,b.chain)*0.15
export const burnedRings=(b:Battle)=>b.shrinkStart===0?0:Math.min(3,Math.max(0,1+Math.floor((b.turn-b.shrinkStart)/2)))
export const nextRing=(b:Battle)=>b.shrinkStart>0&&b.turn>=b.shrinkStart-1&&b.turn<b.shrinkStart+4&&(b.turn-b.shrinkStart)%2!==0?burnedRings(b):-1
export const fatigue=(b:Battle)=>Math.max(0,b.turn-7)*3
export function activeWarnings(b:Battle){
  return b.warnings.filter(w=>w.source===-1||b.units.some(u=>u.id===w.source&&u.hp>0&&!u.fear&&!u.stun))
}
export function incoming(b:Battle,p:number){
  return activeWarnings(b).reduce((acc,w)=>w.cells.includes(p)?acc+w.dmg:acc,0)
}
export const perfectAt = (ms:number)=>ms>=650 && ms<750
