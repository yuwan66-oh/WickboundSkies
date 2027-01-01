import {
  ALTAR, STEP, X, Y, activeWarnings, at, axes, burnedRings, cells, def, exposed, hero, incoming, iso, legal,
  near, nextRing, ring, step, vaneLine, warded, type Battle, type Intent
} from '../sim'

// Surveyed points on the four 1586 × 992 paintings. Only the open walkable
// surface is registered. Parapets, steps and the fascia extend past it.
export const courts = [
  {key:'wen-zhong', name:'问钟台',       corners:[793,100, 1410,409, 169,409, 793,712], mist:0xf8e5c8, rim:0xffdc95},
  {key:'yu-jie',    name:'倒悬雨市青石街', corners:[793,104, 1416,412, 170,412, 793,712], mist:0x91c8e4, rim:0x80eaff},
  {key:'gui-xu',    name:'烛龙归墟断桥祭坛',corners:[793,78,  1411,365, 174,365, 793,650], mist:0xe18269, rim:0xff8444},
  {key:'chen-zhong',name:'赤蚀沉钟殿',   corners:[793,151, 1408,427, 178,427, 793,722], mist:0xd2847a, rim:0xff5945}
] as const

export function court(b:Pick<Battle,'room'|'act'>) {
  if(b.act===3)return 2
  if(b.act===2||b.room==='elite')return 1
  return b.room==='boss'||b.room==='trial'?3:0
}

function heading(from:number,p:number){
  if(from===p)return 0
  const a=iso(from), z=iso(p)
  const oct=Math.round(Math.atan2(z.y-a.y,z.x-a.x)*4/Math.PI)
  return 1+(oct+8)%8
}
export function direction(from:number,p:number){
  return ['◎','→','↘','↓','↙','←','↖','↑','↗'][heading(from,p)]
}
export function warningCaption(w:Intent[],p:number) {
  if(!w.length)return ''
  const dmg=w.reduce((sum,o)=>sum+o.dmg,0)
  const mark=w.some(o=>o.mirror!=null)?'镜':w.length>1?'合':
    w[0].hook?'钩'+direction(p,w[0].from):direction(w[0].from,p)
  return mark+' −'+dmg
}

export function survey(b:Battle) {
  const attacks=activeWarnings(b), edge=burnedRings(b), next=nextRing(b)
  // Do not infer a hook's footprint from its path. A barrel or a unit can
  // block it part-way along. Use the simulator's current exposed cells.
  const view=cells.map(p=>{
    const t=b.tiles[p], broken=!!t.gone
    const hits=broken?[]:attacks.filter(w=>exposed(b,w,p))
    const mirror=hits.some(w=>w.mirror!=null)
    const hot=!broken&&ring(p)<edge
    const cracking=!broken&&!!b.cracking?.includes(p)
    const soon=!broken&&ring(p)===next
    const first=hits[0], arrow=first?first.hook?heading(p,first.from):heading(first.from,p):0
    const links=t.charge||t.trap?axes.reduce((mask,axis,k)=>{
      const z=b.tiles[step(p,axis)]
      return z&&!z.gone&&(z.charge||z.trap)?mask|(1<<k):mask
    },0):0
    // Damp redundant vertical links in a fully charged patch. Keep the
    // only path between pools strong, even around a missing edge cell.
    const threads=(links&5)?axes.reduce((mask,axis,k)=>{
      if(!(k&1)||!(links&(1<<k)))return mask
      return [0,2].some(side=>{
        if(!(links&(1<<side)))return false
        const q=b.tiles[step(step(p,axis),axes[side])]
        return q&&!q.gone&&(q.charge||q.trap)
      })?mask|(1<<k):mask
    },0):0
    const flags=broken?1024:
      (hits.length?1:0)|(mirror?2:0)|(t.charge||t.trap?4:0)|(t.trap?8:0)|
      (soon?16:0)|(cracking?32:0)|(hot?64:0)|(b.refuge===p?128:0)|
      (hero(b).pos===p?256:0)|(p===ALTAR&&warded(b)?512:0)|(arrow<<11)|(links<<15)|(threads<<19)
    return {p,hits,caption:warningCaption(hits,p),mirror,flags,cracking,hot,broken,soon}
  })
  return {view,attacks}
}
export type Survey=ReturnType<typeof survey>

// A one-cell dry border closes pools against the outer edge. Linear
// interpolation connects neighbours, including oil over charged water.
export function groundChannels(b:Battle, map:Survey, data=new Uint8Array(9*9*4)){
  data.fill(0)
  for(const {p,hot,broken} of map.view){
    const i=4*((Y(p)+1)*9+X(p)+1), t=b.tiles[p]
    if(broken){data[i+3]=255;continue}
    data[i]=t.oil?255:0
    data[i+1]=t.wet?255:0
    data[i+2]=t.fire?255:hot?188:0
  }
  return data
}

export const hue={jade:1,gold:2,unsafe:3,lost:4,ivory:5} as const
export class Tracery {
  // One vec4 per cell. Static terrain flags, line strength, hue and cursor.
  readonly values=new Float32Array(49*4)
  private target=new Float32Array(49)
  private tone=new Uint8Array(49)
  private focus=-1
  private held=false
  private last=0
  private board?:Battle
  private elevated=0
  get tilt(){return this.elevated}
  set(b:Battle,map:Survey){
    this.values.fill(0)
    for(const {p,flags} of map.view)this.values[4*p]=flags
    this.board=b
    this.last=0
    this.aim(-1)
  }
  reveal(held:boolean){
    this.held=held
  }
  aim(p:number,preview?:Battle,index?:number){
    const b=this.board
    if(!b)return
    this.target.fill(0)
    this.tone.fill(0)
    const mark=(q:number,strength:number,tint:number)=>{
      if(q<0||q>48||strength<this.target[q]||b.tiles[q].gone&&q!==p)return
      this.target[q]=strength
      this.tone[q]=tint
    }
    if(index!=null){
      const kind=index===STEP?'move':def(b.hand[index]).aim
      const open=legal(b,index)
      for(const q of open){
        const t=b.tiles[q]
        const risk=kind==='move'&&(incoming(b,q)>0||t.fire||t.trap||t.rune||b.cracking?.includes(q)||ring(q)<burnedRings(b))
        mark(q,open.length>25?.42:.76,risk?hue.unsafe:kind==='foe'?hue.gold:hue.jade)
      }
    }
    this.focus=p
    if(p<0)return
    if(preview){
      for(const e of preview.effects){
        if(e.device==='vane'&&e.direction!=null)for(const q of vaneLine(e.p,axes[e.direction]))mark(q,.82,hue.jade)
        if(e.device||['hit','spark','blast','trap','wind','oil','buff','move','rune','trigger','device'].includes(e.kind))mark(e.p,.92,hue.gold)
      }
      for(const u of b.units){
        const v=preview.units.find(z=>z.id===u.id)
        if(v&&v.pos!==u.pos)mark(v.pos,1,v.kind==='hero'?hue.jade:hue.gold)
      }
    }else if(index==null){
      const u=at(b,p)
      if(u){
        for(const q of near[p])mark(q,.26,hue.jade)
        for(const w of activeWarnings(b))if(w.source===u.id)for(const q of w.cells)if(exposed(b,w,q))mark(q,.62,hue.gold)
      }
    }
    mark(p,1,preview?hue.gold:index!=null||b.tiles[p].gone?hue.lost:hue.ivory)
  }
  tick(ms:number,reduced:boolean){
    const dt=this.last?Math.max(0,ms-this.last):16
    this.last=ms
    const enter=reduced?1:1-Math.exp(-dt/37)
    const leave=reduced?1:1-Math.exp(-dt/61)
    this.elevated+=((this.held?1:0)-this.elevated)*(this.held?enter:leave)
    const data=this.values,b=this.board
    if(!b)return
    for(let q=0;q<49;q++){
      const i=q*4
      const floor=this.held&&!b.tiles[q].gone?.72:0
      const goal=Math.max(floor,this.target[q])
      if(goal>0)data[i+2]=this.tone[q]||hue.jade
      const v=data[i+1]+(goal-data[i+1])*(goal>data[i+1]?enter:leave)
      data[i+1]=Math.abs(v-goal)<.002?goal:v
      data[i+3]=q===this.focus?1:0
    }
  }
}
