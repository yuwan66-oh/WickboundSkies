import type {Room,Run} from './model'
import {taleId,tales} from './tales'
import {hasPact,tierRate} from './charter'
export type Stop={name:string;room:Room;depth:number;x:number;y:number;gold:number}
export const atlasNames=['青岚栈道','月涧回廊','枫津古渡']
const names=['问钟台','竹岫寺','焚潮戍堡','鸣鹤涧','断火炼坊','翠崖茶肆','浮玉阶','赤潮来火','天阶渡','血灯祭坛','沉钟殿','观星台','行脚商贩']
export const chapters=['逆流天阶','倒悬雨市','烛龙归墟']
export const chapterTitles=chapters.map((n,i)=>'第'+'一二三'[i]+'幕 · '+n)
const stops=[names,
 ['沈香渡','逐雨桥','失舵船','簪花市','碎玉坪','望潮茶坊','琉璃堤','引潮台','回声廊','暴雨荒街','三更钟楼','观星台','行脚商贩'],
 ['入烬关','朱砂驿','熔炉栈','焰脊峰','绝壁关','红尘茶庐','天裂口','断桥悬壁','苍龙鳞','赤渊天井','昼夜之门','观星台','行脚商贩']]
const rooms:Room[]=['fight','fight','elite','fight','trial','tea','fight','elite','fight','trial','boss','stars','trader']
const depths=[0,1,1,2,2,3,4,4,5,5,6,1,4]
const positions=[
 [[6,47],[20,29],[20,64],[37,26],[37,67],[49,48],[59,24],[59,68],[77,31],[77,64],[93,46],[28,46],[68,47]],
 [[6,43],[18,27],[18,64],[34,33],[35,69],[46,51],[57,23],[57,68],[79,26],[79,65],[93,44],[25,48],[68,46]],
 [[6,52],[19,23],[20,65],[36,27],[36,64],[49,42],[63,27],[63,65],[79,23],[79,67],[94,44],[28,44],[71,46]]
]
// A merchant or an observatory is an optional side stop. These are graph edges,
// not a row of buttons that merely reskins the same decisions.
const links:number[][][]=[
 [[1,2],[3,4,11],[3,4,11],[5],[5],[6,7],[8,9,12],[8,9,12],[10],[10],[],[3,4],[8,9]],
 [[1,2],[3,11],[4,11],[5],[5],[6,7],[8,12],[9,12],[10],[10],[],[3,4],[8,9]],
 [[1,2],[3,4,11],[4],[5],[5],[6,7],[8],[8,9,12],[10],[10],[],[3,4],[8,9]]
]
const classicLinks=[[1,2],[3,4],[3,4],[5],[5],[6,7],[8,9],[8,9],[10],[10],[]]
export function pickLayout(seed:number,act=1){
 let z=(seed^Math.imul(act,0x9e3779b1))>>>0
 z=Math.imul(z^(z>>>16),0x7feb352d)
 return ((z^(z>>>15))>>>0)%positions.length
}
export function makeMap(layout:number,classic=false,act=1):Stop[]{
 return positions[layout].slice(0,classic?11:13).map(([x,y],i)=>{
   const depth=depths[i],room=rooms[i]
   const gold=room==='boss'?80:['stars','trader','tea'].includes(room)?0:(12+depth*3)*(room==='fight'?1:3)
   return {x,y,depth,name:classic&&i===6?'观星台':stops[act-1][i],room,gold:Math.floor(gold*(1+(act-1)*.5))}
 })
}
const atlases=chapters.map((_,a)=>positions.map((_,i)=>makeMap(i,false,a+1))),oldMap=makeMap(0,true)
export const route=atlases[0][0]
const detours=links.map(graph=>[...graph.map((list,i)=>i===3||i===4?[...list,13]:i===5?[...list,14]:list),[5],[6,7]])
const sideMaps=atlases.map(routes=>routes.map((route,layout)=>tales.map(t=>tales.map(u=>[
  ...route.map((n,i)=>i===3||i===4?{...n,x:Math.min(n.x,35)}:i===6||i===7?{...n,x:Math.max(n.x,61)}:n),
  {name:t.name,room:'tale' as const,x:[48,47,49][layout],y:22,depth:2,gold:0},
  {name:u.name,room:'tale' as const,x:[48,47,49][layout],y:67,depth:3,gold:0}
]))))
export function mapOf(r:Pick<Run,'classic'|'act'|'layout'|'entry'|'seed'|'path'|'lands'>):Stop[]{
 if(r.classic)return oldMap
 const a=(r.act??1)-1,l=r.layout??0
 return r.entry?.tier===undefined?atlases[a][l]:sideMaps[a][l][taleId(r,13)][taleId(r,14)]
}
export const roads=(r:Run)=>r.classic?classicLinks:(r.entry?.tier===undefined?links:detours)[r.layout??0]
export const nextStops=(r:Run,id:number|undefined)=>id==null?[0]:roads(r)[id]??[]
export const available=(r:Run)=>nextStops(r,r.path.at(-1))
export const risk=(n:Stop)=>n.room==='elite'||n.room==='trial'
export const progressDepth=(r:Run)=>r.path.filter(i=>i<11).length
export const multipliers=[1,1.5,2.5,4,6]
export const multiplier=(r:Run,inc=0)=>Math.min(108,Math.round(100*(r.bonus||1)*tierRate(r.entry?.tier)*multipliers[Math.max(0,Math.min(multipliers.length-1,Math.max(0,r.streak+inc-1)+Number(hasPact(r.entry?.contracts,1))))])/100)
// Rates have two decimal places. Multiply in hundredths before flooring.
export const cashAt=(pot:number,rate:number)=>Math.floor(pot*Math.round(100*rate)/100)
export const bankValue=(r:Run)=>cashAt(r.pot,multiplier(r))
export const carryGain=(r:Run)=>r.act===2?3:2
// Six wins separate inns. During a carry the player cannot reset the streak by banking.
export const projectedRate=(r:Run)=>Math.min(108,Math.round(100*multiplier(r,6)*carryGain(r))/100)
export const spendable=(r:Run)=>Math.max(0,r.pot-(r.locked||0))
export const goldOf=(r:Run,n:Stop,bonus=0)=>n.gold?Math.floor(n.gold*(hasPact(r.entry?.contracts,3)?1.5:1))+bonus:0
export const nextValue=(r:Run,n:Stop,bonus=0)=>n.gold?cashAt(r.pot+goldOf(r,n,bonus),Math.min(108,multiplier(r,1)*(n.room==='boss'?r.pending||1:1))):bankValue(r)
