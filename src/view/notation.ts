import { at, iso, type Battle } from '../sim'
import { overlaps, type Box } from './annotations'
import type { Survey } from './field'
import { inscriptions } from './inscriptions'

export type Caption=Box & { p:number,dx:number,dy:number,design:number,scaleX:number,scaleY:number }

/** Every damage cartouche owns a reserved box. Even a completely filled
 * attack pattern has a valid solution at the cell centres: rows are 37 px
 * apart and columns on the same row are 150 px apart. Move slightly around
 * faces or boots only after reserving *all* future resting positions. */
export function captions(b:Battle,map:Survey,scale:number,patterns:boolean,etched=inscriptions(b,map,patterns)){
  const signs=new Map<number,Caption>()
  for(const {p,caption,mirror} of map.view){
    if(!caption)continue
    const {x,y}=iso(p), wide=caption.length>5
    const w=wide?72:58
    const flanked=patterns||etched.some(z=>z.p===p&&Math.abs(z.x-x)>=48)
    const scaleX=Math.min(scale,(flanked?72:88)/w)
    signs.set(p,{p,x,y,w:w*scaleX+4,h:24*scale,dx:0,dy:0,scaleX,scaleY:scale,design:(mirror?2:0)+Number(wide)})
  }
  if(patterns)return signs
  const resting=[...signs.values()]
  const safe=resting.map(m=>({...m}))
  for(const mark of resting){
    const {x,y,p}=mark
    const behind=b.units.some(u=>u.hp&&iso(u.pos).x===x&&iso(u.pos).y===y+74&&u.kind!=='keg')
    const occupied=!!at(b,p)
    const sign=x>800?1:-1
    const shifts=behind?[24*sign,18*sign,-18*sign,0]:[0]
    const drops=occupied?[11,7,4,0]:[0]
    tryPositions:for(const dx of shifts)for(const dy of drops){
      if(Math.abs(dx)/75+dy/37>.51)continue
      const box={x:x+dx,y:y+dy,w:mark.w,h:mark.h}
      if(etched.some(q=>overlaps(q,box,1)))continue
      if(resting.some(n=>n.p!==p&&overlaps(n,box,2))||safe.some(n=>n.p!==p&&overlaps(n,box,2)))continue
      Object.assign(mark,box,{dx,dy})
      break tryPositions
    }
  }
  return signs
}
