import {axes,cells,dir,step,X,Y,type Dir} from './grid'
import {deviceNames,at,intact,hero,type Battle,type Device,type Run} from './model'
import type {Rules} from './effects'

/** Fixtures hang above a floor cell. Occupants, runes and liquids keep their own
 * state. Selection uses a different stream from draws, enemies and rewards. */
export const devices:Device[]=['lantern','kiln','vane']
export const deviceLimit=49
export function furnish(run:Run,b:Battle){
 if(run.entry?.tier===undefined)return
 b.tier=run.entry.tier
 const z=(run.seed^Math.imul(0x9e3779b9,b.node+1)^Math.imul(0x85ebca6b,(b.lands??0)+1))>>>0
 const first=(z>>>11)%3
 const amount=b.room==='boss'?3:b.room==='elite'||b.room==='trial'?2:1
 // Adjacent to the wet causeway, the oil trail, and a traffic lane respectively.
 const routes=[[10,17,19,15,12],[26,39,33,16,23],[32,24,18,22,37]]
 for(let i=0;i<amount;i++){
   const k=(first+i)%3,a=routes[k],off=b.node===0?0:(z>>>(i*4))%a.length
   const p=a.map((_,j)=>a[(j+off)%a.length]).find(q=>intact(b,q)&&!at(b,q)&&!b.tiles[q].device&&!b.tiles[q].fire)
   if(p!=null)b.tiles[p].device=devices[k]
 }
}
export const deviceCells=(b:Battle)=>cells.filter(p=>b.tiles[p].device&&intact(b,p))
export const vaneLine=(p:number,d:Dir)=>cells.filter(q=>d[0]?Y(q)===Y(p):X(q)===X(p))
export const heading=(d:Dir)=>axes.findIndex(a=>a[0]===d[0]&&a[1]===d[1])
export const mount=(r:Rules,p:number,kind:Device)=>{
 const t=r.b.tiles[p]
 if(!intact(r.b,p)||t.device)return false
 t.device=kind
 r.b.effects.push({kind:'buff',p,device:kind,msg:'布设 · '+deviceNames[kind]})
 return true
}

/** This queue lives for exactly one card or enemy action. Consume a lamp or
 * reserve a vane BEFORE recursing. The limit is the number of floor cells.
 * Rows resolve front-to-back; secondary rows wait in FIFO order. */
export class DeviceChain{
 private readonly seen=new Set<number>()
 private readonly gusts:{p:number;d:Dir}[]=[]
 private flushing=false
 radiating=false
 constructor(private r:Rules){}
 private awaken(p:number,kind:Device,d?:Dir){
   const r=this.r,b=r.b
   if(!intact(b,p)||this.seen.has(p)||this.seen.size>=deviceLimit)return false
   this.seen.add(p)
   b.effects.push({kind:'device',p,device:kind,direction:d?heading(d):undefined,msg:deviceNames[kind],value:kind==='kiln'?2:kind==='lantern'?8:2})
   if(!b.awakened&&r.has(45)){
     r.shield(4)
     if(!b.surge)b.meter=Math.min(100,b.meter+8)
   }
   b.awakened=true
   r.link('机关')
   return true
 }
 strike(p:number){
   const tile=this.r.b.tiles[p]
   if(tile?.device!=='lantern'||!this.awaken(p,'lantern'))return
   delete tile.device
   this.r.zap(p,8,true)
 }
 kindle(p:number){
   const r=this.r,b=r.b,t=b.tiles[p]
   if(t?.device!=='kiln'||this.radiating||!this.awaken(p,'kiln'))return
   t.heat=2
   if(r.has(43)&&!b.reactions.includes('凤凰炭')){
     b.reactions.push('凤凰炭')
     r.shield(5)
   }
 }
 spin(p:number,d:Dir){
   const r=this.r
   if(r.b.tiles[p]?.device!=='vane'||!this.awaken(p,'vane',d))return
   this.gusts.push({p,d})
 }
 activate(p:number,d?:Dir){
   const kind=this.r.b.tiles[p]?.device
   if(kind==='lantern')this.strike(p)
   else if(kind==='kiln')this.kindle(p)
   else if(kind==='vane')this.spin(p,d??dir(hero(this.r.b).pos,p))
 }
 flush(){
   if(this.flushing||!this.gusts.length)return
   this.flushing=true
   const r=this.r,b=r.b
   try{
     for(let j=0;j<this.gusts.length;j++){
       const {p,d}=this.gusts[j],front=(q:number)=>q*(d[0]||d[1])
       const line=vaneLine(p,d).sort((a,z)=>front(z)-front(a))
       const riders=line.map(q=>at(b,q))
       let end=p
       for(let k=1;intact(b,step(p,d,k));k++)end=step(p,d,k)
       b.effects.push({kind:'wind',from:p,p:end,msg:'风车幡'})
       for(const u of riders)if(u?.hp)r.push(u,d,2,true)
     }
     this.gusts.length=0
   }finally{this.flushing=false}
 }
 scatter(){
   const r=this.r,b=r.b
   // Heat is decremented before ignition. Side-by-side kilns cannot keep each
   // other alive forever. The same patch of oil ignites once in this wave.
   const hot=cells.filter(p=>b.tiles[p].device==='kiln'&&b.tiles[p].heat&&intact(b,p))
   this.radiating=true
   try{
     for(const p of hot){
       const t=b.tiles[p],power=r.has(43)?7:4
       t.heat!--
       b.effects.push({kind:'device',p,device:'kiln',msg:'炉火四溅',value:t.heat})
       for(const d of axes)r.ignite(step(p,d),power)
     }
   }finally{this.radiating=false}
 }
}
