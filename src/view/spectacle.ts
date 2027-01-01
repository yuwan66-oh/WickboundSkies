import {Container,Sprite,Texture} from 'pixi.js'
import {iso,type Battle} from '../sim'
import {floating,overlaps} from './annotations'
import {identify,highlight,signatures,timing,type Prior,type Highlight,type Signature} from './director'

const gold=0xffcd63,white=0xfffee1,blue=0x60dfff,red=0xff5823,jade=0x65ffe7
const pi=Math.PI,tau=pi*2
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const ease=(x:number)=>1-(1-clamp(x))**3
const envelope=(x:number,attack=.12)=>clamp(x/attack)*(1-x*x)
type Spot={x:number;y:number}
type Track={start:number;duration:number;body:Sprite;update:(s:Sprite,k:number)=>void}
const path=(p:number)=>iso(p)
const unique=(a:number[])=>[...new Set(a)]
const dice=(n:number)=>{const x=Math.sin(170.47+n*329.7)*459.83;return x-Math.floor(x)}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const dist=(a:Spot,b:Spot)=>Math.hypot(a.x-b.x,a.y-b.y)
const angle=(a:Spot,b:Spot)=>Math.atan2(b.y-a.y,b.x-a.x)

/** A short score driven by the committed event tape. Each frame samples
 * absolute presentation time. Nothing here can cast a card or delay a save. */
export class Spectacle{
 readonly layer=new Container()
 private readonly sprites:Sprite[]=[]
 private readonly tracks:Track[]=[]
 private readonly orrery=new Container()
 private readonly shade=new Sprite(Texture.WHITE)
 private used=0
 private started=0
 private program?:ReturnType<typeof timing>
 private stamp?:Highlight
 private signature?:Signature
 private cut=false
 private role=0
 private reduced=false
 private center={x:800,y:350}
 private rate=1
 private shake=0
 // x,y are camera offsets in normalized screen units. z is wave strength.
 readonly shock=new Float32Array(4)
 readonly band=new Float32Array(4)
 private dataset:DOMStringMap
 constructor(private tex:Record<string,Texture>,canvas:HTMLCanvasElement){
   this.layer.eventMode='none';this.layer.visible=false
   this.shade.width=1600;this.shade.height=900;this.shade.tint=0x030b16
   this.layer.addChild(this.shade,this.orrery)
   this.dataset=canvas.dataset
   // Keep a small arena alive for rapid card sequences. Extra slots are
   // allocated only for rare all-board chains, never once per rendered frame.
   for(let i=0;i<144;i++)this.allocate()
 }
 private allocate(){
   const s=new Sprite(Texture.WHITE)
   this.sprites.push(s);this.layer.addChild(s)
   s.visible=false
   return s
 }
 reset(){
   this.layer.visible=false
   this.program=undefined;this.signature=undefined;this.stamp=undefined
   this.shock.fill(0);this.band.fill(0)
   for(let i=0;i<this.used;i++)this.sprites[i].visible=false
   this.used=0;this.tracks.length=0
   delete this.dataset.spell;delete this.dataset.finish;delete this.dataset.cut
   delete this.dataset.duration;delete this.dataset.stop
 }
 private emit(key:string,start:number,duration:number,update:Track['update'],tint=0xffffff,add=true,parent=this.layer){
   const s=this.sprites[this.used]??this.allocate()
   this.used++
   if(s.parent!==parent)parent.addChild(s)
   s.visible=false;s.texture=this.tex[key]??Texture.WHITE
   s.anchor.set(.5);s.rotation=0;s.scale.set(1);s.position.set(0);s.tint=tint
   s.alpha=1;s.blendMode=add?'add':'normal'
   this.tracks.push({start,duration,body:s,update})
   return s
 }
 private glow(p:Spot,ms:number,span:number,w:number,h:number,tint:number,power=1){
   this.emit('spark',ms,span,(s,k)=>{
     const gain=.45+.75*ease(k)
     s.position.set(p.x,p.y);s.width=w*gain;s.height=h*gain;s.alpha=power*envelope(k,.08)
   },tint)
 }
 private ring(p:Spot,ms:number,span:number,radius:number,tint:number,scale=.49){
   this.emit('goldWave',ms,span,(s,k)=>{
     s.position.set(p.x,p.y)
     s.width=radius*(.13+ease(k)*.96);s.height=s.width*scale;s.alpha=envelope(k,.07)
   },tint)
 }
 private trail(a:Spot,b:Spot,ms:number,span:number,size:number,tint:number,amount=1){
   const dx=b.x-a.x,dy=b.y-a.y,length=dist(a,b),theta=angle(a,b)
   this.emit('speedLine',ms,span,(s,k)=>{
     const t=ease(k)
     s.position.set(a.x+t*dx,a.y+t*dy);s.rotation=theta
     s.width=length*(.94-.36*k);s.height=size*(1-.51*k);s.alpha=amount*envelope(k,.045)
   },tint).anchor.set(.92,.5)
 }
 private rain(p:Spot,ms:number,span:number,tint:number,count:number,radius:number,up=1){
   for(let i=0;i<count;i++){
     const theta=i*2.39996,spd=radius*(.19+.86*dice(i+4)),vx=Math.cos(theta)*spd
     const vy=spd*(Math.sin(theta)*.48-up*dice(541+i))
     const size=2+5*dice(i+53)
     this.emit(i%3?'speedLine':'spark',ms+35*dice(i-2),span*(.49+.51*dice(i+57)),(s,k)=>{
       const u=1-(1-k)**1.65
       s.position.set(p.x+vx*u,p.y+vy*u+radius*.48*k*k)
       s.rotation=Math.atan2(vy+radius*.9*k,vx)
       s.width=size*(i%3?5.6-4*k:1.7);s.height=size*(i%3?.9:1.75)
       s.alpha=envelope(k,.055)
     },i%5===0?white:i%2?tint:gold)
   }
 }
 private arc(a:Spot,b:Spot,ms:number,span:number,width:number,index:number){
   const dx=b.x-a.x,dy=b.y-a.y,length=Math.max(10,dist(a,b)),theta=angle(a,b)-pi/2
   this.emit('bolt'+index%4,ms,span,(s,k)=>{
     s.position.set(a.x+.5*dx,a.y+.5*dy);s.rotation=theta
     s.width=width*(.87+.13*Math.sin(k*29+index));s.height=length
     s.alpha=envelope(k,.04)*(.86+.14*Math.sin(35*k))
   })
 }
 private column(p:Spot,ms:number,span:number,power:number,kind:number,azure=true){
   const tint=azure?blue:gold
   const sky={x:p.x,y:Math.min(-6,p.y-460)}
   if(azure){
     this.arc(sky,p,ms,span,207*power,kind)
     this.emit('bolt'+((kind+3)%4),ms,span*.86,(s,k)=>{
       s.position.set(p.x,p.y-.5*(p.y-sky.y));s.width=383*power;s.height=p.y-sky.y
       s.alpha=.68*envelope(k,.05)
     },0x7acfff)
     this.arc({x:p.x+124*Math.cos(kind*2),y:sky.y},p,ms+15,span*.87,139*power,kind+1)
   }
   for(let i=0;i<3;i++){
     this.emit('speedLine',ms,span*(i===1?.81:1),(s,k)=>{
       s.position.set(p.x+(i===2?14:0)*power,p.y+7)
       s.rotation=pi/2;s.width=900
       s.height=[205,36,8][i]*power*(.34+.7*(1-k))
       s.alpha=(i===0?.32:.93)*envelope(k,.055)
     },i===1?white:tint).anchor.set(.925,.5)
   }
   this.glow(p,ms,span,207*power,144*power,tint,.81)
   this.ring(p,ms,span,273*power,tint)
 }
 private thunder(b:Battle,form:string,impact:number,end:number){
   const cast=b.effects[0],from=path(cast.from??cast.p)
   const events=b.effects.filter(e=>e.kind==='spark'&&e.from!==e.p)
   const hit=b.effects.filter(e=>e.kind==='hit'&&e.element==='雷')
   const start=b.effects.find(e=>e.kind==='spark')
   const hubs=form==='judgment'||form==='raft'?unique(hit.map(e=>e.p)):[start?.p??cast.p]
   if(!hubs.length)hubs.push(cast.p)
   const lead=path(hubs[0])
   if(form==='tempest'||form==='drake'){
     for(let i=0;i<3;i++)this.emit('inkArc',i*35,232,(s,k)=>{
       s.position.set(lead.x,lead.y-8-110*k);s.width=250+150*k;s.height=92;
       s.alpha=envelope(k);s.rotation=.15*(i-1)
     },i===2?gold:blue)
   }else if(form==='tip')this.trail(from,lead,0,180,23,white)
   const all=form==='judgment'||form==='raft'
   for(const [i,p] of hubs.slice(0,9).entries()){
     const spot=path(p),ms=impact+(all?Math.min(i*26,124):0),span=end-ms
     this.column(spot,ms,span*.84,all?.85:form==='fork'?.99:1.26,i)
     this.emit('fissure',ms,span,(s,k)=>{s.position.set(spot.x,spot.y);s.width=(all?244:408)*(.51+.49*ease(k*3));s.height=s.width*.56;s.alpha=envelope(k,.06)},0xffffff,false)
     this.rain(spot,ms,span,blue,all?12:32,all?132:254,.82)
     if(!all)this.ring(spot,ms+30,span-30,526,gold)
   }
   // Follow the simulation's BFS, including the rain street and canopy stops.
   const done=new Set<number>()
   let n=0
   for(const e of events){
     if(e.from==null||done.has(e.p))continue
     done.add(e.p)
     const a=path(e.from),z=path(e.p),ms=impact+18+Math.min(150,n*16)
     this.arc(a,z,ms,Math.max(90,end-ms),95,n++)
     this.glow(z,ms,end-ms,106,70,blue,.85)
   }
 }

 private flame(b:Battle,form:string,impact:number,end:number){
   const cast=b.effects[0],p=path(cast.p)
   const amber=form==='amber',sun=form==='sun',meteor=form==='comet'||form==='dawn'
   const big=meteor||sun||form==='phoenix',hue=amber?0xffcd42:red
   const burns=unique(b.effects.filter(e=>e.kind==='blast'||amber&&e.kind==='oil').map(e=>e.p))
   const span=end-impact
   const origin={x:p.x+(p.x<865?1:-1)*(meteor?416:236),y:-78}
   const theta=angle(origin,p)
   for(let i=0;i<(meteor?14:6);i++){
     const dx=(dice(i)-.5)*(meteor?108:62)
     this.emit('speedLine',0,impact+86,(s,k)=>{
       const progress=clamp(k*(impact+86)/impact),v=progress**1.5
       s.position.set(mix(origin.x,p.x,v)+dx*(1-.84*v),mix(origin.y,p.y,v))
       s.rotation=theta
       s.width=(.63+dice(i+62)*.4)*dist(p,origin)
       s.height=(i===0?153:i%3===0?14:63)*(meteor?1.3:.86)
       s.alpha=clamp(k*12)*clamp((1-k)*2.6)*(i===0?.48:i%3===0?.94:.34)
     },i%3?hue:gold).anchor.set(.9,.5)
   }
   this.emit('spark',0,impact+38,(s,k)=>{
     const t=clamp(k*(impact+38)/impact)**1.5
     s.position.set(mix(origin.x,p.x,t),mix(origin.y,p.y,t))
     s.width=s.height=(meteor?158:105)*(.6+.6*t)
     s.alpha=envelope(k,.18)
   },white)
   if(form==='phoenix'||form==='firefly'){
     for(const side of [-1,1])for(let j=0;j<5;j++){
       this.emit('petal',impact-37+j*8,span*.84,(s,k)=>{
         const v=ease(k)
         s.position.set(p.x+side*60*v,p.y-30*v)
         s.width=53;s.height=v*(340-j*31);s.rotation=side*(.67+j*.198)
         s.alpha=envelope(k)
       }).anchor.set(.5,.95)
     }
   }
   for(let j=0;j<(big?3:2);j++){
     this.ring(p,impact+j*36,span-j*39,(big?740:464)-j*137,j%2?hue:gold)
   }
   this.glow(p,impact-28,span,340,197,hue)
   if(amber){
     // The golden oil leaves a slick. There is no fictitious fire on the tile.
     for(let i=0;i<11;i++)this.emit('oil',impact+i*6,span*.89,(s,k)=>{
       const theta=i*2.4,rad=ease(k)*153
       s.position.set(p.x+rad*Math.cos(theta),p.y+rad*.49*Math.sin(theta)-Math.sin(k*pi)*68)
       s.rotation=theta*.5;s.width=27;s.height=19;s.alpha=envelope(k,.07)
     },gold,false)
   }else for(let j=0;j<(big?2:1);j++){
     const n=big?13-j*4:10
     for(let i=0;i<n;i++){
       const a=i*tau/n+j*.27,x=Math.cos(a),y=Math.sin(a)
       const high=(big?207:133)*(1-.41*j)
       this.emit('petal',impact-16+21*j+9*y,span*.92,(s,k)=>{
         const f=ease(k),lift=ease(1-k)
         const dx=x*(.4+f)*high*.76,dy=y*(.4+f)*high*.38-high*.84*lift
         s.position.set(p.x+54*x*f,p.y+24*y*f-65*k)
         s.rotation=Math.atan2(dy,dx)+pi/2
         s.width=high*(.27+.16*(1-k));s.height=(.14+.81*f)*Math.hypot(dx,dy)
         s.alpha=envelope(k,.14)*.9
       },0xffffff,i%4===1).anchor.set(.49,.94)
     }
   }
   for(const [j,v] of burns.entries()){
     if(v===cast.p)continue
     const ms=impact+Math.min(173,j*18),spot=path(v)
     this.ring(spot,ms,end-ms,amber?139:182,amber?gold:hue)
     if(!amber){
       this.glow(spot,ms,end-ms,125,143,hue,.86)
       this.emit('fire',ms,end-ms,(s,k)=>{
         s.position.set(spot.x,spot.y+14-k*58);s.width=109;s.height=130+40*k;s.alpha=envelope(k)
       },0xffffff,true).anchor.set(.5,.9)
     }
   }
   if(form==='dawn')this.column(p,impact,span,.88,0)
   this.rain(p,impact-10,span,amber?gold:0xff8a23,big?84:34,big?996:357,.51)
 }
 private blade(b:Battle,form:string,impact:number,end:number){
   const cast=b.effects[0],from=path(cast.from??cast.p)
   const line=form==='pierce'||form==='divide'||form==='autumn'
   const leaf=form==='autumn',change=form==='swallow'
   const target=path(line?b.effects.filter(e=>e.kind==='wind').at(-1)?.p??cast.p:cast.p)
   const theta=angle(from,target)
   const reach=dist(from,target),tint=leaf?gold:jade
   const center={x:mix(from.x,target.x,line?.53:.74),y:mix(from.y,target.y,.52)-32}
   const span=end-impact
   const focus={x:target.x,y:target.y-44}
   const a={x:from.x,y:from.y-35}
   // A duelist crosses the ink trail. The actual landing remains the one
   // returned by the simulation even if a swap triggers a second push.
   for(let i=0;i<4;i++){
     this.emit('hero'+b.role,13*i,impact+span*.55,(s,k)=>{
       const t=clamp(1.37*k)*(1-i*.19)
       s.position.set(mix(from.x,target.x,t),mix(from.y,target.y,t)-Math.sin(t*pi)*24)
       s.rotation=.10*(target.x>=from.x?1:-1)
       s.height=129;s.width=129*s.texture.width/s.texture.height
       s.alpha=.36*envelope(k)
     },i%2?gold:jade).anchor.set(.5,.96)
   }
   for(let i=0;i<(line?17:7);i++){
     const dy=(dice(i)-.5)*108
     this.trail({x:a.x,y:a.y+dy},{x:focus.x,y:focus.y+dy*.3},i*4,impact+88,i%4===0?28:4,i%4===0?white:tint,.71)
   }
   const n=form==='divide'||change?2:form==='pinwheel'?3:1
   for(let i=0;i<n;i++){
     const dir=(i===1?-1:1),offset=i*pi*.667
     this.emit('inkArc',i*41,Math.max(246,end-55*i),(s,k)=>{
       const t=ease(clamp(k*1.45))
       s.position.set(center.x+(t-.8)*Math.cos(theta)*181,center.y+28+(t-.81)*Math.sin(theta)*181)
       s.width=Math.max(line?782:546,reach*1.6)*(.39+.8*t)
       s.height=(line?320:278)*(.48+.54*t)
       s.rotation=form==='pinwheel'?offset+k*1.55:theta+(i===1?pi:0)+dir*(t-.55)*.96
       s.alpha=envelope(k,.08)
     },0xffffff,false)
   }
   if(change)this.trail(focus,a,impact-25,span,52,white)
   const victims=unique(b.effects.filter(e=>e.kind==='hit'&&!e.ally).map(e=>e.p))
   if(!victims.length)victims.push(cast.p)
   for(const [i,id] of victims.entries()){
     const t=path(id),spot={x:t.x,y:t.y-42}
     const ms=impact-29+Math.min(84,i*19)
     this.glow(spot,ms,span,225,140,tint,.8)
     for(const side of [1,-1]){
       this.emit('speedLine',ms,span,(s,k)=>{
         s.position.set(spot.x,spot.y);s.rotation=-.91+(side<0?pi:0)+i*.067
         s.width=(line?498:423)*(.65+.5*ease(k));s.height=40*(1-k)
         s.alpha=envelope(k,.066)
       },0xff3315,false).anchor.set(.918,.5)
     }
     this.emit('slash',ms,span,(s,k)=>{
       s.position.set(spot.x,spot.y);s.rotation=.21*k-.22
       s.width=s.height=163*(.55+.82*ease(k*2));s.alpha=envelope(k,.09)
     },0xff6636,false)
     this.rain(spot,ms,span,tint,line?13:31,line?215:370,.66)
   }
   if(form==='parry'||form==='pinwheel')this.ring(from,impact-28,span,349,tint,.77)
   if(leaf)for(let i=0;i<26;i++){
     const dx=dice(i+4)*962-481,dy=dice(6*i+1)*371-223
     this.emit('petal',impact-75+i*6,span*.8,(s,k)=>{
       s.position.set(center.x+dx+(k-.5)*232,center.y+dy-145*k+160*k*k)
       s.width=13+13*Math.sin(8*k+i);s.height=31;s.rotation=i+5*k
       s.alpha=envelope(k)
     },gold)
   }
 }

 private seal(b:Battle,form:string,impact:number,end:number){
   const cast=b.effects[0],aim=path(cast.p),hub=path(24)
   const orbit=form==='orbit',cage=form==='cage',twin=form==='paper'
   const lightning=cage||form==='thunderseal'
   const full=form==='destiny'||form==='solstice'||form==='universe'
   const radius=full?391:305
   this.orrery.position.set(hub.x,hub.y);this.orrery.scale.set(1,.515)
   this.emit('dial',0,end,(s,k)=>{
     s.rotation=(orbit?-1:1)*k*1.75
     s.width=s.height=radius*2.26*(.29+.68*ease(k*2.4)+.06*k)
     s.alpha=envelope(k,.15)
   },0xffffff,true,this.orrery)
   this.emit('goldWave',25,end-25,(s,k)=>{
     s.rotation=-k
     s.width=s.height=radius*2.18*ease(k*2.9)
     s.alpha=envelope(k,.18)
   },gold,true,this.orrery)
   const count=twin?2:orbit?4:8
   for(let i=0;i<count;i++){
     const start=i*impact/(1.24*count),a=i*tau/count
     const p=twin?path(b.effects.filter(e=>e.kind==='rune')[i]?.p??cast.p):hub
     const paper=this.emit('paperSeal',start,end-start,(s,k)=>{
       const f=clamp((k-.14)*1.6),t=a+(orbit?-1:1)*k*.76
       const reach=radius*(.55+.4*ease(k*3))
       const dx=Math.cos(t)*reach,dy=Math.sin(t)*reach*.5
       s.position.set(p.x+dx*(twin?.21:1),p.y+(twin?-33:dy)-28-129*f)
       s.rotation=Math.cos(t)*.17+.28*f
       s.height=(twin?173:111)*(.39+.63*ease(k*3))*(1-.67*f*f)
       s.width=s.height*(.37+.088*Math.cos(a+7*k))
       s.alpha=envelope(k,.16)*(1-f*f)
       s.tint=f>.45?0xffd865:0xffffff
     },0xffffff,false)
     this.emit('spark',start,end-start,(s,k)=>{
       s.position.set(paper.x,paper.y-.34*paper.height)
       s.alpha=clamp(k*4)*envelope(k,.28)*.88
       s.width=67;s.height=110*k
     },red)
   }
   const ordered=b.effects.filter(e=>e.kind==='trigger'||e.kind==='spark'||e.kind==='blast')
   const landings=unique(ordered.length?ordered.map(e=>e.p):b.effects.filter(e=>e.kind==='rune').map(e=>e.p))
   if(!landings.length)landings.push(cast.p)
   for(const [i,q] of landings.entries()){
     const ms=impact+Math.min(i*37,(end-impact)*.53),spot=path(q)
     const power=i===0?1.13:.72
     if(i<10)this.column(spot,ms,end-ms,power,i,lightning)
     else this.glow(spot,ms,end-ms,113,142,gold,.87)
     if(i<6)this.rain(spot,ms,end-ms,lightning?blue:gold,16,167)
     if(i){
       const prev=path(landings[i-1])
       this.trail(prev,spot,ms-51,167,24,gold)
     }
   }
   if(orbit){
     const p=path(cast.from??cast.p)
     this.trail(p,aim,41,242,41,gold);this.trail(aim,p,41,242,41,red)
     this.ring(aim,impact,end-impact,237,gold)
   }
   if(cage)for(let i=0;i<6;i++){
     const theta=tau*i/6,x=aim.x+Math.cos(theta)*94,y=aim.y+Math.sin(theta)*47
     this.arc({x:aim.x,y:aim.y-217},{x,y},impact-32,end-impact,82,i)
   }
   if(form==='destiny'){
     this.ring(aim,impact,end-impact,465,red)
     this.arc({x:aim.x+112,y:-16},aim,impact,end-impact,187,1)
   }
 }
 private finish(p:Spot,impact:number,end:number,stamp:Highlight,b:Battle){
   // Keep the impression clear of the rising numbers, phase banner and sidebar.
   const reserved=floating(b.effects).map(({box})=>({...box,w:box.w*1.19,y:box.y-22,h:box.h+56}))
   if(b.effects.some(e=>e.kind==='phase'||e.kind==='perfect'))reserved.push({x:800,y:462,w:525,h:124})
   const candidates=[-1,1].flatMap(sign=>[171,286,401,512].flatMap(dx=>[0,111,-107,229,293].map(off=>({
     x:Math.max(355,Math.min(1228,p.x+sign*dx)),y:Math.max(182,Math.min(513,p.y-59+off)),w:158,h:158
   }))))
   const cost=(a:typeof candidates[number])=>dist(a,p)+3000*Number(dist(a,p)<142)+5100*reserved.filter(r=>overlaps(a,r,4)).length
   const at=candidates.sort((a,b)=>cost(a)-cost(b))[0]
   const ms=impact-21,span=end-ms
   this.emit('fissure',ms,span,(s,k)=>{
     s.position.set(p.x,p.y)
     s.width=s.height=(.63+.58*ease(k*3))*1470
     s.alpha=envelope(k,.06)
   },0xffffff,false)
   this.rain(p,ms,span,gold,37,571,.32)
   this.emit('seal-'+stamp,ms,span,(s,k)=>{
     s.position.set(at.x,at.y)
     s.width=s.height=(1+.78*(1-ease(k*8))+.035*k)*197
     s.rotation=-.17+.04*k
     s.alpha=envelope(k,.059)
   },0xffffff,false)
 }
 start(b:Battle,previous:Prior|undefined,fast:boolean,reduced:boolean,now:number){
   this.reset()
   const id=identify(b.effects),cut=b.effects.some(e=>e.kind==='surge')
   const stamp=highlight(b,previous),special=signatures[id]
   if(!cut&&!special&&!stamp)return false
   this.cut=cut;this.role=b.role;this.stamp=stamp;this.signature=special
   this.started=now;this.reduced=reduced
   const program=this.program=timing(special,cut,stamp,fast,reduced)
   const {length,impact,pause,duration,rate}=program
   this.rate=rate
   if(special)this.dataset.spell=String(id)
   if(stamp)this.dataset.finish=stamp
   if(cut&&!reduced)this.dataset.cut=String(b.role)
   this.dataset.duration=String(duration);this.dataset.stop=String(Math.round(pause*rate))
   if(reduced)return true
   this.layer.visible=true
   const wound=b.effects.filter(e=>e.kind==='hit'&&!e.ally&&e.target!=='keg').sort((a,z)=>(z.value||0)-(a.value||0))[0]
   const killed=b.effects.find(e=>e.kind==='kill'&&['king','regent','dragon','bell'].includes(e.msg!))
   const focal=path(killed?.p??wound?.p??b.effects[0]?.p??24)
   this.center={x:focal.x,y:focal.y-25}
   this.shake=stamp?5.9:cut?0:special?.school==='thunder'?5.4:special?.school==='blade'?2.8:3.3
   if(special)this[special.school](b,special.form,impact,length)
   if(stamp)this.finish(this.center,impact,length,stamp,b)
   return true
 }
 tick(now:number,fallback:number):number{
   const score=this.program
   if(!score)return fallback
   const elapsed=Math.max(0,now-this.started)
   if(elapsed>=score.duration){
     this.reset()
     return fallback
   }
   if(this.reduced)return fallback
   const time=score.clock(elapsed),k=time/score.length,d=time-score.impact
   const force=d<0?0:Math.max(0,1-d/105)**2
   this.shock[0]=this.shake*force*Math.cos(d*.176)/1600
   this.shock[1]=this.shake*force*Math.sin(d*.209+1.3)/900
   this.shock[2]=force;this.shock[3]=this.stamp?1:0
   const night=this.signature?.school==='thunder'
   this.shade.alpha=this.cut?.43*envelope(k):night?.65*clamp(time/66)*clamp((365-time)/205):
     (this.stamp?.43:this.signature?.school==='seal'?.35:.22)*envelope(k)
   if(this.cut){
     this.band[0]=clamp(k/.12)*clamp((1-k)/.17)
     this.band[1]=this.role;this.band[2]=k;this.band[3]=this.rate
   }
   for(let i=0;i<this.tracks.length;i++){
     const t=this.tracks[i],v=(time-t.start)/t.duration
     t.body.visible=v>=0&&v<1
     if(t.body.visible)t.update(t.body,v)
   }
   return time*this.rate
 }
}
