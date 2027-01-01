import {type Run,type Save,type Ledger,type DailyBest} from './model'
import {pactNames} from './charter'
import {bankValue} from './atlas'
type Badge={name:string;desc:string;earned:(s:Save,r:Run)=>boolean}
const badge=(name:string,desc:string,earned:Badge['earned']):Badge=>({name,desc,earned})
export const badges:Badge[]=[
 badge('第一盏','完成一场战斗',(_,r)=>r.lastReward>0),
 badge('借影','让敌人误伤同伴',(_,r)=>r.stats.friendly>0),
 badge('压岁','亲手落袋一次',(_,r)=>!!r.stats.banks),
 badge('火树','一局爆燃 12 格',(_,r)=>r.stats.fire>=12),
 badge('星汉','一局跳电 24 格',(_,r)=>r.stats.jumps>=24),
 badge('叩山','一局撞击 10 次',(_,r)=>r.stats.collisions>=10),
 badge('篆林','一局引爆 16 枚符',(_,r)=>(r.stats.seals||0)>=16),
 badge('千钧','单次打出 200 点伤害',(_,r)=>r.stats.bestHit>=200),
 badge('行云','连携达到 6',(_,r)=>r.stats.peak>=6),
 badge('一刹','抓住一次完美时机',(_,r)=>r.stats.perfect>0),
 badge('识路','一幕既观星又赶集',(_,r)=>r.path.includes(11)&&r.path.includes(12)),
 badge('茶烟','在茶肆淬炼招式',(_,r)=>r.restAction.startsWith('淬炼')),
 badge('碎岳','击败沉钟烬君',(_,r)=>(r.stats.bosses||0)>=1),
 badge('渡雨','击败三更掌市',(_,r)=>(r.stats.bosses||0)>=2),
 badge('无钟','一场打碎三口浮钟',(_,r)=>r.battle?.act===2&&r.battle.room==='boss'&&!r.battle.units.some(u=>u.kind==='bell'&&u.hp)),
 badge('知我','见过烛龙的镜影并活下来',(_,r)=>!!r.stats.reflected&&r.hp>0),
 ...['破风','续灯','天书'].map((n,role)=>badge(n,['御风客','提灯使','篆阵师'][role]+' 通关三幕',(_,r)=>r.role===role&&r.stage==='victory')),
 badge('白手','无永久锻造通关三幕',(_,r)=>r.stage==='victory'&&!r.entry!.upgrades.length),
 badge('双约','同时签下两份契约并通关',(_,r)=>r.stage==='victory'&&pactNames(r.entry!.contracts).length===2),
 badge('千金渡','一次落袋至少一万秘金',(_,r)=>(r.previous||0)>=10000),
 badge('踏浪','一局通过 12 次险境',(_,r)=>(r.stats.elites||0)>=12),
 badge('不熄','无尽长阶通过一轮三幕',(_,r)=>r.entry?.mode==='endless'&&(r.stats.bosses||0)>=3),
 badge('日晷','通关一次每日试炼',(_,r)=>r.stage==='victory'&&r.entry?.mode==='daily'),
 badge('百炼','营地锻造完成至少六项',s=>s.profile.upgrades.length>=6),
 badge('三生','三职业均通关三幕',s=>[16,17,18].every(id=>s.profile.badges?.includes(id))),
 badge('灯海','完成其余二十七枚初篇成就',s=>(s.profile.badges??[]).filter(id=>id<27).length===27),
 ...[1,4,7,10].map((n,i)=>badge(['闻霆','啸风','涅槃','十劫长明'][i],'携第 '+n+' 阶或更高劫数通关三幕',(_,r)=>
    (r.entry?.tier??0)>=n&&(r.stats.bosses??0)>=3&&['victory','inn'].includes(r.stage)))
]
export function forgeBadges(s:Save){
 if(s.profile.upgrades.length<6)return
 const a=s.profile.badges??=[]
 if(!a.includes(25))a.push(25)
 if(a.filter(id=>id<27).length===27&&!a.includes(27))a.push(27)
}
export function collect(s:Save){
 const r=s.game
 if(!r||r.classic||r.practice)return
 const list=s.profile.badges??=[]
 const fresh=r.newBadges??=[]
 for(const [i,b] of badges.entries())if(!list.includes(i)&&b.earned(s,r)){
   list.push(i);fresh.push(i)
 }
}
export const floorOf=(r:Run)=>(r.lands||0)*6+r.path.filter(n=>n!==5&&n<11).length
export function totalScore(r:Run){
 const earned=(r.stats.bosses||0)*1600+(r.stats.elites||0)*320+r.stats.kills*31+
  (r.stage==='victory'?3000+r.hp*12:0)+Math.min(1500,r.stats.bestHit)*2+Math.min(2000,r.stats.friendly*35)+r.stats.peak*35
 return Math.max(0,earned+(r.stage==='victory'?Math.min(6000,Math.floor((r.saved+bankValue(r))/5)):Math.min(3000,Math.floor(r.saved/5)))-r.stats.turns*8)
}
export function chronicle(s:Save){
 const r=s.game,p=s.profile
 if(!r||r.classic||!r.entry||r.practice)return
 collect(s)
 const status:Ledger['status']=r.stage==='victory'?'victory':r.stage==='defeat'?'defeat':'retired'
 const score=totalScore(r)
 const item:Ledger={
   id:r.stamp!,entry:r.entry,status,act:r.act!,floor:floorOf(r),turns:r.stats.turns,hit:r.stats.bestHit,
   gold:r.saved,lost:r.lost+(status==='retired'?bankValue(r):0),score,
   pages:[...r.books!,r.path.slice()],survived:r.lands!,relics:r.relics.slice(),deck:r.deck.slice(),badges:r.newBadges!.slice()
 }
 const history=p.history??=[]
 if(r.archived){
   if(history[0]?.id===r.stamp)history[0]=item
   return
 }
 r.archived=true
 history.unshift(item)
 if(r.entry.mode==='endless')p.endlessBest=Math.max(p.endlessBest||0,item.floor-Number(r.stage==='defeat'||r.stage==='battle'))
 if(r.entry.mode==='daily'&&status!=='retired'){
   const board=p.board??=[]
   const best:DailyBest={day:r.entry.day,role:r.role,score,won:status==='victory',floor:item.floor,turns:r.stats.turns,seed:r.seed}
   board.push(best)
   board.sort((a,z)=>z.day-a.day||z.score-a.score||a.turns-z.turns)
   const ranks=new Map<number,number>()
   p.board=board.filter(line=>{const n=1+(ranks.get(line.day)||0);ranks.set(line.day,n);return n<=10})
 }
}
