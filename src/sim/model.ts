import type {Tag} from './catalog'
export type Kind = 'hero'|'fox'|'bow'|'guard'|'wolf'|'mage'|'king'|'keg'|'umbrella'|'hook'|'eel'|'drummer'|'heron'|'bell'|'regent'|'sentinel'|'moth'|'wyrm'|'dragon'
export type Room = 'fight'|'elite'|'trial'|'tea'|'boss'|'stars'|'trader'|'tale'
export type Phase = 'map'|'battle'|'chest'|'pick'|'rest'|'victory'|'defeat'|'stars'|'trader'|'inn'|'tale'
export type Rune={power:number;mode:'seal'|'lock'|'storm'}
export type Imprint={code:number;offsets:[number,number][]}
export const deviceNames={lantern:'悬雷灯',kiln:'聚火炉',vane:'风车幡'}
export type Device=keyof typeof deviceNames
export const deviceLore:Record<Device,string>={
 lantern:'受击或有单位被推入时破碎。向十字放电 8，接通湿地与导体，敌我皆伤。',
 kiln:'点火或油火爆燃可续燃两轮。每轮末向四邻溅火 4，可引燃油迹，敌我皆伤。',
 vane:'风过或撞入时，沿来势将整行或整列的敌我与油瓮再推 2 格。每步每幡只转一次。'
}
export type Tile={device?:Device;heat?:number;gone?:boolean;rune?:Rune;oil:boolean;fire:number;wet:number;charge:number;trap:number}
export type Unit={
  id:number;kind:Kind;pos:number;hp:number;max:number;guard:number;oil:boolean;wet:number
  metal:boolean;charge:number;stun:number;fear:boolean;canopy?:boolean
}
export type Intent={source:number;from:number;cells:number[];dmg:number;name:string;summon?:boolean;hook?:boolean;mirror?:number;charge?:boolean}
export type Element='火'|'雷'|'风'|'推撞'|'斩'|'穿甲'|'灼烧'|'敌袭'|'反击'|'禁区'|'钟尽'|'失血'|'符印'|'分担'|'碎钟'|'镜影'|'坍塌'
export type Beat={label:string;amount:number}
export type EventKind='hit'|'blast'|'spark'|'move'|'wind'|'stun'|'heal'|'block'|'oil'|'energy'|'phase'|'kill'|'draw'|'fear'|'perfect'|'summon'|'buff'|'surge'|'trap'|'cast'|'attack'|'rune'|'trigger'|'gust'|'rainline'|'mirror'|'fall'|'bell'|'device'
export type Fx={device?:Device;direction?:number;code?:number;kind:EventKind;p:number;from?:number;uid?:number;value?:number;msg?:string;beats?:Beat[];element?:Element;ally?:boolean;target?:Kind;removed?:number;cause?:string}
export type Battle={
  tier?:number;awakened?:boolean;oilGuard?:boolean
  wind?:number;cracking?:number[];rainRow?:number;imprint?:Imprint;refuge?:number
  enemyPhase?:boolean;triggers?:number;runeGuard?:boolean;sheltered?:boolean;exchanged?:boolean
  classic?:boolean;act?:number;contracts?:number;lands?:number;intercepts?:number;drags?:number
  rng:number;room:Room;node:number;role:number;turn:number;units:Unit[];tiles:Tile[];echo?:number
  nextId:number;warnings:Intent[];hand:number[];draw:number[];discard:number[];spent:number[];out:number[]
  relics:number[];stake:number;energy:number;meter:number;surge:boolean
  history:Tag[];used:Tag[];chain:number;reactions:string[];tossed:number;refund:boolean;coin:boolean
  nextAmp:number;parry:number;phase2:boolean;shrinkStart:number;stepped:boolean;effects:Fx[]
}
// Absent tier identifies v1.0.0. Zero is v1.1.0 without a challenge.
export type Entry={tier?:number;role:number;seed:number;contracts:number;upgrades:number[];pity:number;mode:'story'|'daily'|'endless';day:number}
export type Command=[string,number?,number?,number?]
export type Deal={exchange:number;blind:number;offers:number[][];fee:number;done:string}
export type Ledger={id:number;entry:Entry;status:'victory'|'defeat'|'retired';act:number;floor:number;turns:number;hit:number;gold:number;lost:number;score:number;pages:number[][];survived:number;relics:number[];deck:number[];badges:number[]}
export type DailyBest={day:number;role:number;score:number;won:boolean;floor:number;turns:number;seed:number}
export type Profile={
 marks?:number;badges?:number[];history?:Ledger[];board?:DailyBest[];clears?:number;endlessBest?:number
 gold:number;upgrades:number[];best:number;pity:number;wins:number;attempts:number}
export type Settings={mute:boolean;volume:number;calm:boolean;reduced:boolean;fast:boolean;music:number;ambience?:number;sfx?:number;font?:0|1|2;patterns?:boolean;rumble?:boolean;pad?:number[];hideLesson?:boolean}
export type Stats={seals?:number;peal?:number;reflected?:number;rain?:number;fall?:number;bosses?:number;elites?:number;spent?:number;banks?:number;winStreak?:number;turns:number;plays:number;peak:number;bestHit:number;damage:number;fire:number;jumps:number;collisions:number;friendly:number;surges:number;perfect:number;kills:number}
export type Run={
  taleChoice?:number;taleGift?:string
  books?:number[][];stamp?:number;locked?:number;pending?:number;bonus?:number;insight?:number;newBadges?:number[];archived?:boolean;previous?:number;adapted?:boolean
  entry?:Entry;classic?:boolean;practice?:boolean;act?:number;layout?:number;shop?:Deal;stars?:boolean
  actions?:Command[];drawPity?:number;lands?:number
  seed:number;rng:number;role:number;stage:Phase;hp:number;max:number;meter:number
  path:number[];deck:number[];relics:number[];battle?:Battle;pot:number;streak:number
  saved:number;lost:number;lastReward:number;picks:number;options:number[];prize:number
  jackpot:boolean;restAction:string;progress:number;stats:Stats
}
export type Save={tier?:number;schema:1|2;profile:Profile;settings:Settings;role:number;game?:Run;contracts?:number;slot?:number;last?:{entry:Entry;actions:Command[]}}
export const tile=():Tile=>({oil:false,fire:0,wet:0,charge:0,trap:0})
export const names:Record<Kind,string>={hero:'执灯人',fox:'赤尾',bow:'逐月弓',guard:'金猊卫',wolf:'玄狼王',mage:'无面巫',king:'沉钟烬君',keg:'引火瓮',umbrella:'持伞者',hook:'执钩者',eel:'潮刃鲛',drummer:'雨巷鼓师',heron:'电鹭',bell:'分潮浮钟',regent:'三更掌市',sentinel:'断桥魁',moth:'劫火蛾',wyrm:'熔脊蛟',dragon:'烛龙'}
export const lore:Record<Kind,string>={
  hero:'沾油时移动距离缩短 1 格。可借风推敌，自身也会被火与雷波及。',
  fox:'疾行两步追猎，爪击锁定前方。用油污拖慢它。',
  bow:'远射锁定地格，风推后仍向原处放箭。可让其他敌人代受。',
  guard:'铁甲减免 4 点普通斩击与风伤。金属导电，易吃雷击与撞伤。',
  wolf:'精英突袭。冲锋扫过长线，击中金属目标也不会停步。',
  mage:'精英术士。落咒覆盖十字。拉向墙角击晕可打断。',
  king:'金色钟座减伤 80%。推离或击晕立即破阵。清空护法后，烬君会在行动时离座追击。半血后火雷抗性 25%，击退距离减 1。',
  umbrella:'守在金猊卫身边。每轮第一次跳电抵达自身或相邻同伴时，伞面拦截并切断这条电路。直接落雷或推开她可破局。',
  hook:'钩链锁定一条直线。只拖动并击伤路径上第一个单位。可送入油桶或敌人，途中会踩响陷阱。',
  eel:'沿四格直线突刺并跃向尽头，途中引爆符印。落点上的伏雷也会生效。',
  drummer:'敲击目标周围一圈。落在鼓点正中反而安全。',
  heron:'雷羽横扫整行。雨线到来时伤害增加。受击格固定，不会追踪。',
  bell:'分担掌市受到的四分之一伤害。眩晕会中断分担，碰撞伤害翻倍，破碎后反震掌市 28 点。',
  regent:'三口浮钟各分担 25% 伤害。拆钟、击晕、推撞或借第二轮末的雨线导电。过半或失去全部浮钟便切换招式。',
  sentinel:'挥锤粉碎身前三列。以罡风推撞侧翼，避开密集红格。',
  moth:'锁定自身周围的环形区域，前后振翅时会在落脚处点火。',
  wyrm:'高阶精英，冲过整排后落位。用符印封住冲锋路径。',
  dragon:'镜影记下你最后一张攻击牌的形状，下一回合红框预告，回合末复刻。留一张单点牌喂招。金羽格可抵挡本轮敌袭、镜影与地形伤害。',
  keg:'金属导电，沾油易燃。破裂时向四邻泼油，遇火引爆。'
}
export const hostile = (u:Unit)=>u.hp>0 && u.kind!=='hero' && u.kind!=='keg'
export const normal = (u:Unit)=>['fox','bow','guard','umbrella','hook','eel','moth'].includes(u.kind)
export const hero=(b:Battle)=>b.units[0]
export const at=(b:Battle,p:number)=>b.units.find(u=>u.pos===p&&u.hp>0)
export const isBoss=(u:Unit)=>u.kind==='king'||u.kind==='regent'||u.kind==='dragon'
export const king=(b:Battle)=>b.units.find(isBoss)
export const bells=(b:Battle)=>b.units.filter(u=>u.kind==='bell'&&u.hp>0)
export const intact=(b:Battle,p:number)=>!!b.tiles[p]&&!b.tiles[p].gone
export const has=(b:Battle,id:number)=>b.relics.includes(id)
export const conductive=(b:Battle,u:Unit)=>!!(u.metal || u.wet || u.charge || b.tiles[u.pos].wet || b.tiles[u.pos].charge)
export function spawn(b:Battle,kind:Kind,pos:number,hp:number){
  const u:Unit={id:b.nextId++,kind,pos,hp,max:hp,guard:0,oil:kind==='keg',metal:['guard','king','keg','hook','bell','heron','sentinel','regent'].includes(kind),wet:0,charge:0,stun:0,fear:false}
  if(kind==='umbrella')u.canopy=true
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
  return b.room==='boss'&&!b.phase2&&k?.kind==='king'&&k.pos===ALTAR&&!k.stun&&k.hp>0
}
export const chainAmp=(b:Battle)=>1+Math.min(8,b.chain)*0.15
export const ringPace=(b:Battle)=>(b.tier??0)>=5?1:2
export const burnedRings=(b:Battle)=>b.shrinkStart===0?0:Math.min(3,Math.max(0,1+Math.floor((b.turn-b.shrinkStart)/ringPace(b))))
export const nextRing=(b:Battle)=>b.shrinkStart>0&&b.turn>=b.shrinkStart-1&&b.turn<b.shrinkStart+2*ringPace(b)&&(b.turn-b.shrinkStart+1)%ringPace(b)===0?burnedRings(b):-1
export const fatigue=(b:Battle)=>Math.max(0,b.turn-((b.tier??0)>=10?5:7))*3
export function activeWarnings(b:Battle){
  return b.warnings.filter(w=>w.source===-1||b.units.some(u=>u.id===w.source&&u.hp>0&&!u.fear&&!u.stun))
}
export function exposed(b:Battle,w:Intent,p:number){
  if(!w.cells.includes(p))return false
  if(!w.hook)return true
  return !w.cells.slice(0,w.cells.indexOf(p)).some(q=>{const u=at(b,q);return u&&u.id!==w.source})
}
export function incoming(b:Battle,p:number){
  return activeWarnings(b).reduce((acc,w)=>exposed(b,w,p)?acc+w.dmg:acc,0)
}
export const perfectAt = (ms:number)=>ms>=650 && ms<750
