import {axes,cells,dir,dist,cross,line,near,ring,step,xy,X,Y,zone,type Dir} from './grid'
import {at,hero,hostile,intact,king,tile,type Battle,type Intent} from './model'
import {label} from './catalog'
import type {Rules} from './effects'
export const rainIndex=(b:Battle)=>(2+Math.floor((b.turn-1)/2))%7
export const windArrow=['↘','↙','↖','↗']
export const compass=['东','南','西','北']
export const blow=(b:Battle)=>axes[b.wind??0]
export function pushPath(b:Battle,p:number,d:Dir,n:number){
 const gust=b.wind===undefined?undefined:blow(b)
 const dot=gust?gust[0]*d[0]+gust[1]*d[1]:0
 const len=n>0?Math.max(1,n+dot):0
 const result:number[]=[]
 for(let i=0;i<len;i++){
   p=step(p,i===1&&gust&&!dot?gust:d)
   result.push(p)
   if(!intact(b,p))break
 }
 return result
}
// Old fractures never reopen. Each wave removes two outer tiles, not the centre.
export function cracks(b:Battle){
 if(b.act!==3||(b.tier??0)<8&&b.turn%2!==0)return []
 const start=(b.node*3+b.turn*5)%49
 return cells.map(i=>(i+start)%49).filter(p=>!ring(p)&&intact(b,p)).slice(0,2)
}
export function rainStreet(r:Rules){
 const b=r.b
 if(b.act!==2||b.turn%2)return
 b.rainRow=rainIndex(b)
 for(let x=0;x<7;x++){
   const p=xy(x,b.rainRow)
   r.rain(p)
   b.tiles[p].charge=3
   const u=at(b,p);if(u)u.charge=3
 }
 b.effects.push({kind:'rainline',p:xy(3,b.rainRow),msg:'移动雨线'})
}
export function ravine(r:Rules){
 const b=r.b
 if(b.wind==null)return
 const gust=blow(b)
 const fall=b.cracking||[]
 for(const p of fall){
   const u=at(b,p)
   const dst=u&&cells.filter(q=>intact(b,q)&&!fall.includes(q)&&!at(b,q)).sort((a,z)=>dist(a,p)-dist(z,p)||ring(z)-ring(a)||a-z)[0]
   if(u&&dst===undefined)continue
   b.tiles[p]={...tile(),gone:true}
   b.effects.push({kind:'fall',p,msg:'断桥坍塌'})
   if(u?.hp){
     r.hit(u,6,'坍塌')
     if(u.hp&&dst!==undefined)r.move(u,dst)
   }
 }
 // All flame and oil movement reads a single snapshot. New fires cannot propagate twice.
 const sources=cells.filter(p=>intact(b,p)&&(b.tiles[p].oil||b.tiles[p].fire))
 const oil:number[]=[],fire:number[]=[]
 for(const p of sources){
   const q=step(p,gust)
   if(!intact(b,q))continue
   if(b.tiles[p].oil)oil.push(q)
   if(b.tiles[p].fire>=2)fire.push(q)
 }
 if(oil.length)r.pour(oil)
 for(const q of fire){
   if(b.tiles[q].oil||at(b,q)?.oil)r.ignite(q,5)
   else if(!b.tiles[q].wet){b.tiles[q].fire=Math.max(b.tiles[q].fire,2);if(b.tiles[q].device==='kiln')r.devices.kindle(q)}
 }
 if(b.turn%2===0){
   b.wind=(b.wind+1)%4
   b.effects.push({kind:'gust',p:24,msg:'罡风转'+compass[b.wind]})
 }
}
const strikes=new Set([0,2,5,6,7,8,10,11,13,14,17,19,20,22,23,24,26,27,28,29,31,33,34,35,36,38,44,45,46,47,48,52,53,54,58,59,63,65,66,69,70,71,72,73,75,77,79,80,82,83,85,86,88,89,90,91,92])
// Store relative offsets, never opponent damage numbers, card energy or the player's multipliers.
export function remember(b:Battle,code:number,from:number,p:number){
 const id=code%100
 if(king(b)?.kind!=='dragon'||!strikes.has(id))return
 const d=dir(from,p)
 let footprint=[p],origin=p
 if([7,17,54,58,59,70,72,77,83,92].includes(id))footprint=cross(p)
 else if(id===5)footprint=near[p]
 else if(id===65)footprint=[p,step(p,d)].filter(q=>intact(b,q))
 else if([6,34,66,80,86].includes(id)){footprint=line(from,d);origin=footprint[0]??p}
 else if([14,33].includes(id)){origin=from;footprint=near[from]}
 else if([23,27,28,35,53,71].includes(id)){
    footprint=[...new Set(b.effects.filter(e=>id===71?e.kind==='rune':id===23?e.kind==='blast':e.kind==='hit'&&!e.ally).map(e=>e.p))]
    origin=footprint[0]??p
 }
 if(!footprint.length)footprint=[p]
 b.imprint={code,offsets:footprint.map(q=>[X(q)-X(origin),Y(q)-Y(origin)])}
}
export function imprintText(b:Battle){
 const record=b.imprint
 if(!record)return ''
 const id=record.code%100
 const form=[14,33,5].includes(id)?'四邻':[7,17,54,58,59,70,72,77,83,92].includes(id)?'十字':[6,34,66,80,86].includes(id)?'直线':record.offsets.length===1?'单点':'散列'
 return label(record.code)+' · '+form+' '+record.offsets.length+' 格'
}
export function dragonMirror(b:Battle,k:ReturnType<typeof king>){
 const imprint=b.imprint
 if(k?.kind!=='dragon'||!imprint)return
 const p=hero(b).pos
 const area=imprint.offsets.map(([x,y])=>xy(X(p)+x,Y(p)+y)).filter(q=>intact(b,q))
 const w:Intent={source:k.id,from:k.pos,dmg:b.phase2?((b.tier??0)>=4?21:18):14,mirror:imprint.code,cells:area,name:'镜影 · '+label(imprint.code)}
 b.warnings.push(w)
 // Reserve a reachable, visibly marked refuge. It also absorbs the gust at end of turn.
 const reach=hero(b).oil?1:2
 const exits=zone(p,reach).filter(q=>intact(b,q)&&!at(b,q)&&!b.tiles[q].trap&&!b.tiles[q].rune&&!b.tiles[q].fire&&!b.cracking?.includes(q))
 const score=(q:number)=>Number(area.includes(q))*500+b.warnings.filter(z=>z.cells.includes(q)).length*100+dist(q,p)*3-ring(q)
 const refuge=exits.sort((a,z)=>score(a)-score(z)||a-z)[0]??p
 b.refuge=refuge
 // A new warning array was made this turn. Previous telegraphs are immutable.
 for(const z of b.warnings)z.cells=z.cells.filter(q=>q!==refuge)
 delete b.imprint
}
/** A victory via a burst can end an enemy turn before the next predict().
 * A finished fight must not retain a pending mirror, refuge or future fracture.
 * Effects keep the actual strike so instant and sequential playback still agree.
 */
export function clearResolvedWarnings(b:Battle){
 if(b.act===3&&(!hero(b).hp||king(b)?.hp===0||!b.units.some(hostile))){
    b.warnings=[]
    b.cracking=[]
    delete b.imprint
    delete b.refuge
 }
}
export function weatherHint(b:Battle){
 if(b.act===2)return `雨线 · ${b.turn%2?'下回合末':'本回合末'} 第 ${rainIndex(b)+1} 行导电`
 if(b.wind!=null)return `罡风 ${compass[b.wind]} ${windArrow[b.wind]}　${b.turn%2?'两轮后转向':'本轮末转向'}`
 return ''
}
