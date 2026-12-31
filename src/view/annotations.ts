import {iso,isBoss,type Fx,type Battle,type Unit} from '../sim'

export const stature:Record<string,number>={hero0:128,hero1:133,fox:91,bow:114,guard:118,wolf:103,mage:127,king:161,keg:70,umbrella:122,hook:120,hero2:132,eel:103,drummer:115,heron:106,sentinel:122,moth:87,wyrm:121,regent:163,bell:99,dragon:177}
export const artId=(u:Unit,role:number)=>u.kind==='hero'?'hero'+role:u.kind
export function paintedHeight(u:Unit,role:number){
 const y=iso(u.pos).y
 return Math.min(stature[artId(u,role)]*Math.min(1.02,.87+y/2700),y-46)
}
export const conditions=(u:Unit)=>[u.canopy?'伞':'',u.stun?'晕':'',u.fear?'惧':'',u.oil?'油':'',u.wet?'湿':'',u.charge?'雷':'',u.guard?'盾'+u.guard:''].filter(Boolean).join(' ')
export function crowdAtHorizon(b:Battle){
 return b.units.some(u=>u.hp>0&&iso(u.pos).y-paintedHeight(u,b.role)<133&&Math.abs(iso(u.pos).x-800)<=285)
}

type Box={x:number;y:number;w:number;h:number}
export const overlaps=(a:Box,b:Box,gap=0)=>Math.abs(b.x-a.x)*2<a.w+b.w+gap*2&&Math.abs(b.y-a.y)*2<a.h+b.h+gap*2

/** Use screen space rather than depth order for nameplate collisions. A
 * displaced bar stays attached to its unit with a short line. Run only when
 * the battle changes, never in the animation loop. */
export function nameplates(b:Battle,scale:number,red:Box[]){
 const taken:Box[]=[{x:258,y:50,w:516,h:100},{x:1333,y:42,w:534,h:84},{x:1432,y:355,w:352,h:542}]
 if(!crowdAtHorizon(b))taken.push({x:800,y:43,w:386,h:66})
 const result=new Map<number,{x:number;y:number;info:string;rect:Box;dx:number;dy:number}>()
 const live=b.units.filter(u=>u.hp&&u.kind!=='keg')
 const faces=live.map(u=>{
    const a=iso(u.pos)
    return {x:a.x,y:a.y-paintedHeight(u,b.role)+32,w:44,h:43}
 })
 for(const u of live.slice().sort((u,v)=>iso(u.pos).y-iso(v.pos).y||Number(isBoss(v))-Number(isBoss(u)))){
   const anchor=iso(u.pos),info=conditions(u)
   const lift=info?9*scale:-2*scale
   const y0=anchor.y-paintedHeight(u,b.role)-8-lift,x0=anchor.x
   const w=Math.max(isBoss(u)?118:78,info.replaceAll(' ','').length*14+4*info.split(' ').length)*scale
   const h=(info?46:24)*scale
   let best=Infinity
   for(const dy of [0,-13,-26,-40,-54,-72,-94,14,31]){
    for(const dx of [0,-19,19,-38,38,-57,57,-78,78,-102,102,-129,129]){
      const loss=Math.abs(dx)*1.25+Math.abs(dy)*(dy>0?3.1:1)
      if(loss>=best)continue
      const rect={x:x0+dx,y:Math.max(4+h*.5,y0+dy),w,h}
      const cost=loss+Number(taken.some(q=>overlaps(rect,q,3)))*5000+Number(faces.some(q=>overlaps(rect,q)))*160+Number(red.some(q=>overlaps(rect,q)))*52
      if(cost<best){
       best=cost
       result.set(u.id,{x:rect.x,y:rect.y+lift,info,rect,dx,dy:rect.y-y0})
      }
    }
    if(best===0)break
   }
   // In a corner three units can share the same top edge. Use a second
   // line of labels or the next gap in the row, whichever is closer.
   if(best>=5000){
     for(let shift=-256;shift<=256;shift+=8)for(let step=-104;step<=152;step+=8){
       const rect={x:x0+shift,y:Math.max(4+h*.5,y0+step),w,h}
       const loss=Math.abs(shift)*1.18+Math.abs(step)*(step>0?1.55:1)
       if(loss>=best||taken.some(q=>overlaps(rect,q,3)))continue
       const cost=loss+Number(faces.some(q=>overlaps(rect,q)))*185+Number(red.some(q=>overlaps(rect,q)))*52
       if(cost<best){
         best=cost
         result.set(u.id,{x:rect.x,y:rect.y+lift,info,rect,dx:shift,dy:rect.y-y0})
       }
     }
   }
   taken.push(result.get(u.id)!.rect)
 }
 return result
}

export type Floating={kind:Fx['kind'];p:number;msg:string;ally?:boolean;minor:boolean;amount:number;count:number;uid?:number;box:Box}
export function floating(events:Fx[]){
 const map=new Map<string,Floating>()
 for(const e of events){
   if(!['hit','block','heal','stun','energy'].includes(e.kind))continue
   const key=e.kind+'-'+(e.uid!=null?'unit'+e.uid:'cell'+e.p)
   let item=map.get(key)
   if(!item){
     item={uid:e.uid,kind:e.kind,p:e.p,ally:e.ally,minor:e.target==='keg',amount:0,count:0,msg:'',box:{x:0,y:0,w:0,h:0}}
     map.set(key,item)
   }
   item.p=e.p
   item.count++
   item.amount+=e.value||0
   if(e.msg==='借刀')item.msg=e.msg
 }
 const placed:Box[]=[]
 const result=[...map.values()].sort((a,b)=>Number(a.minor)-Number(b.minor)||b.amount-a.amount)
 for(const item of result){
   const {x,y}=iso(item.p)
   const {kind,amount,count,minor}=item
   item.msg=kind==='hit'?(item.msg||(count>1?count+'击':''))+' −'+amount:kind==='stun'?'眩晕':(kind==='energy'?'灵火':kind==='block'?'盾':'体力')+' +'+amount
   const w=Math.min(225,item.msg.length*(minor?17:kind==='hit'?26:22)+12)
   const h=minor?27:kind==='hit'?46:35
   const targetY=Math.max(112,y-106)
   let distance=Infinity
   for(const delta of [0,49,-49,98,-98,147,-147,196,-196,245,294]){
    for(const shift of [0,-60,60,-121,121,-183,183,-245,245,-315,315]){
      const cost=Math.abs(delta)+Math.abs(shift)*1.25
      if(distance<=cost)continue
      const trial={x:Math.max(260+w*.5,Math.min(1240-w*.5,x+shift)),y:Math.max(112,Math.min(526,targetY+delta)),w,h}
      if(placed.some(a=>overlaps(a,trial,3)))continue
      distance=cost
      item.box=trial
    }
    if(!distance)break
   }
   if(distance===Infinity)item.box={x,y:targetY,w,h}
   placed.push(item.box)
 }
 return result
}

export function impactSummary(b:Battle){
 const hits=b.effects.filter(e=>e.kind==='hit'&&!e.ally&&e.target!=='keg')
 const removed=hits.reduce((n,e)=>n+(e.removed??0),0)
 const down=b.effects.filter(e=>e.kind==='kill'&&e.msg!=='keg'&&e.msg!=='hero')
 const main=hits.slice().sort((a,z)=>z.value!-a.value!)[0]
 if(!main)return
 const shattered=down.filter(e=>e.msg==='bell').length
 const finish=down.some(e=>['king','regent','dragon'].includes(e.msg!))
 if(removed<100&&main.value!<100&&down.length<2&&!finish)return
 const seal=shattered===3?'三钟尽碎':finish?'破阵':down.length>1?down.length+' 连破':main.element==='符印'?'符阵齐发':main.element==='火'?'烈火燎原':main.element==='雷'?'雷霆万钧':'一击千钧'
 return {seal,removed,finish,count:hits.length,down:down.length}
}
