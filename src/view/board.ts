import { Application, Assets, Container, Filter, GlProgram, Graphics, GraphicsContext, Rectangle, Sprite, Text, Texture, UniformGroup } from 'pixi.js'
import vertex from './light.vert?raw'
import fragment from './light.frag?raw'
import {prior,type Prior} from './director'
import {Spectacle} from './spectacle'
import {strokes} from './strokes'
import { axes,vaneLine,rainIndex,Y,X,windArrow,isBoss,bells,exposed, activeWarnings, at, burnedRings, cells, ALTAR, def, hero, incoming, iso, ISO, legal, nextRing, ring, STEP, warded, type Battle, type Fx, type Unit } from '../sim'
const color={ice:0x93ebff,gold:0xffd87b,jade:0x77ffe0,fire:0xff8930}
const point=(p:number)=>iso(p)
const props=['tile','brazier','fire','oil','cloud','halo']
const actors=['hero0','hero1','fox','bow','guard','mage','wolf','king','keg','umbrella','hook','hero2','scribe-attack','eel','drummer','heron','sentinel','moth','wyrm','regent','bell','dragon']
import {artId,paintedHeight,stature as size,nameplates} from './annotations'
type Actor={dx:number;dy:number;node:Container;body:Sprite;u:Unit;from:number;hp:Container;hit:boolean;attack:boolean}
type Current={node:Sprite;x:number;y:number;h:number;p:number}
type Motion={item:Container;birth:number;duration:number;step:(a:number)=>void}
function sparkTexture(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d')!,grad=ctx.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'rgba(255,255,255,1)')
  grad.addColorStop(.32,'rgba(255,255,255,.7)')
  grad.addColorStop(1,'rgba(255,255,255,0)')
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
  return Texture.from(canvas)
}
function put<T extends Container>(parent:Container,child:T,x=0,y=0):T{
  parent.addChild(child);child.position.set(x,y)
  return child
}
function sprite(parent:Container,tx:Texture,x:number,y:number,w:number,h:number,ay=.5){
  const s=put(parent,new Sprite(tx),x,y)
  s.anchor.set(.5,ay);s.width=w;s.height=h
  return s
}
function ink(parent:Container,x:number,y:number,str:string,px:number,c='#fff5db',shadow=3){
  const o=put(parent,new Text({text:str,style:{fontFamily:['Arial','Microsoft YaHei'],fontWeight:'bold',fontSize:px,fill:c,stroke:{color:0x160f12,width:shadow},align:'center'},resolution:1.5}),x,y)
  o.anchor.set(.5)
  return o
}
function diamond(g:Graphics,p:number,fill:number,a:number,stroke=fill,w=2,r=.96){
  const {x,y}=point(p),hw=ISO.w*.5*r,hh=ISO.h*.5*r
  g.poly([x,y-hh,x+hw,y,x,y+hh,x-hw,y],true).fill({color:fill,alpha:a})
  if(w)g.stroke({color:stroke,width:w,alpha:.97,join:'round'})
}
function arrow(g:Graphics,a:number,z:number,c:number,dashed=false){
  const {x,y}=point(a),{x:tx,y:ty}=point(z)
  const len=Math.hypot(tx-x,ty-y)
  if(len<2)return
  const dx=(tx-x)/len,dy=(ty-y)/len
  const endX=tx-dx*9,endY=ty-dy*9
  for(const [width,col] of [[8,0x332219],[4,c]]){
    if(dashed){
      for(let i=8;i<len-16;i+=16)g.moveTo(x+i*dx,y+i*dy).lineTo(x+(i+9)*dx,y+(i+9)*dy)
    }else g.moveTo(x,y).lineTo(endX,endY)
    g.stroke({color:col,width,cap:'round'})
  }
  g.poly([endX,endY,endX-21*dx-10*dy,endY-21*dy+10*dx,endX-21*dx+10*dy,endY-21*dy-10*dx]).fill(c).stroke({color:0x4b350f,width:1.5})
}
function clearLayer(layer:Container){
  for(const c of layer.removeChildren())c.destroy({children:true})
}
/** High contrast marks occupy the side facets of a tile. Damage numbers keep
 * the middle and the pointer never has to hover to distinguish the elements. */
function facets(g:Graphics,x:number,y:number,t:Battle['tiles'][number],warn:boolean,edge:boolean){
 const signs=[t.oil,t.fire||edge,t.wet,t.charge||t.trap].flatMap((v,i)=>v?[i]:[])
 const slots=[[-46,-1],[46,-1],[0,-21],[0,21]]
 if(warn){
    for(const dy of [-21,21]){
      g.moveTo(x-5,y+dy-4).lineTo(x+5,y+dy+4).moveTo(x+5,y+dy-4).lineTo(x-5,y+dy+4)
        .stroke({color:0x331215,width:5,cap:'round'})
      g.moveTo(x-5,y+dy-4).lineTo(x+5,y+dy+4).moveTo(x+5,y+dy-4).lineTo(x-5,y+dy+4)
        .stroke({color:0xfff2d2,width:2.1,cap:'round'})
    }
 }
 for(const [n,type] of signs.entries()){
    const [dx,dy]=slots[n],a=x+dx,b=y+dy,c=[0xffce7c,0xff8953,0x97eeff,0xfffa9e][type]
    g.circle(a,b,11).fill({color:0x0b1018,alpha:.98}).stroke({color:c,width:1.2})
    if(type===0){
      g.moveTo(a,b-7).quadraticCurveTo(a-11,b+5,a,b+6).quadraticCurveTo(a+11,b+5,a,b-7).fill(c)
      g.circle(a-2,b+2,1.7).fill(0x1b1613)
    }else if(type===1){
      g.moveTo(a-1,b-8).quadraticCurveTo(a,b-3,a-5,b-1).lineTo(a-6,b-4)
        .quadraticCurveTo(a-10,b+7,a,b+7).quadraticCurveTo(a+9,b+6,a+6,b-4)
        .lineTo(a+3,b-1).quadraticCurveTo(a+4,b-5,a-1,b-8).fill(c)
      g.poly([a-2,b+6,a,b,a+2,b+6],true).fill(0xffefd2)
    }else if(type===2){
      for(const sy of [-3,2])g.moveTo(a-7,b+sy).quadraticCurveTo(a-4,b+sy-4,a,b+sy)
        .quadraticCurveTo(a+4,b+sy+4,a+7,b+sy).stroke({color:c,width:2.4,cap:'round'})
    }else g.poly([a+1,b-8,a+6,b-8,a+1,b-1,a+6,b-1,a-5,b+9,a-1,b+1,a-6,b+1],true).fill(c)
 }
}
function dirArrow(from:number,p:number){
  if(from===p)return '◎'
  const a=point(from),q=point(p)
  const oct=Math.round(Math.atan2(q.y-a.y,q.x-a.x)*4/Math.PI)
  return ['→','↘','↓','↙','←','↖','↑','↗'][(oct+8)%8]
}
export class Stage {
  app=new Application()
  // A cast often leaves every warning and most HP labels untouched.
  // Keep matching Pixi text nodes (and their raster textures) for the
  // next state only, so a long endless run cannot grow this cache.
  private labels=new Map<string,Text[]>()
  private warningBack=new GraphicsContext().roundRect(-32,-12,64,24,7)
    .fill({color:0x85090c,alpha:.97}).stroke({color:0xffbb8d,width:.8})
  private plateBack=[76,116].map(width=>new GraphicsContext().roundRect(-width/2,-8,width,21,5)
    .fill({color:0x130f0f,alpha:.94}).stroke({color:0xe7bc78,width:1,alpha:.84}))
  tex:Record<string,Texture>={}
  backdrop=new Container()
  floor=new Container()
  terrain=new Container()
  danger=new Container()
  units=new Container()
  markers=new Container()
  target=new Graphics()
  path=new Graphics()
  fx=new Container()
  shadows=new Container()
  nameplates=new Container()
  altar?:Sprite
  marks:{item:Container;dx:number}[]=[]
  private slabs:{p:number;body:Sprite;layer:number;tone:number}[]=[]
  private fronts:Sprite[]=[]
  private streaks:Sprite[]=[]
  private rigs:{node:Sprite;gem:Sprite;x:number;y:number;p:number;hot:boolean}[]=[]
  private spectacle!:Spectacle
  private prior?:Prior
  private applied?:Fx[]
  private held=false
  private glowAt=-1000
  private glowPower=0
  private burstAt=-1000
  motes:Sprite[]=[]
  clouds:Sprite[]=[]
  rain:Sprite[]=[]
  pointer={x:0,y:0}
  private drift=0
  private rise=0
  lamps:Sprite[]=[]
  actors:Actor[]=[]
  fire:Current[]=[]
  oil:Sprite[]=[]
  currents:number[]=[]
  bolts=new Graphics()
  warning=new Graphics()
  motions:Motion[]=[]
  active?:Battle
  current=0
  time=0
  patterns=false
  reading=1
  reduced=false
  light=new UniformGroup({
    shock:{value:new Float32Array(4),type:'vec4<f32>'},band:{value:new Float32Array(4),type:'vec4<f32>'},
    region:{value:1,type:'f32'},seconds:{value:0,type:'f32'},frenzy:{value:0,type:'f32'},flashPower:{value:0,type:'f32'},impactAge:{value:2,type:'f32'},accent:{value:new Float32Array([1,.65,.29]),type:'vec3<f32>'},strike:{value:new Float32Array([.5,.5]),type:'vec2<f32>'}
  })
  private sky!:Sprite
  private glow!:Texture
  private turnStamp=0
  private flash=0
  private animLength=230
  private shown=false
  async init(root:HTMLElement){
    await this.app.init({width:1600,height:900,resolution:1,preference:'webgl',preferWebGLVersion:2,background:0x111b1d,antialias:true,autoStart:false,autoDensity:true,hello:false,powerPreference:'high-performance'})
    const canvas=this.app.canvas
    canvas.setAttribute('aria-label','七乘七悬空棋盘')
    root.appendChild(canvas)
    const gl=canvas.getContext('webgl2')
    if(!gl)throw new Error('本机无法启动 WebGL2')
    canvas.dataset.api=gl.getParameter(gl.VERSION)
    const list:Record<string,string>={normal:'art/cloudsea',boss:'art/eclipse',elite:'art/jade-storm',trial:'art/kiln',rain:'art/rain',rainKing:'art/rain-king',abyss:'art/abyss',abyssKing:'art/abyss-king',eaves:'art/eaves',bridge:'art/bridge'}
    for(const k of ['lantern','kiln','vane'])list['device-'+k]='units/'+k
    for(const [i,k] of ['sword','lamp','scribe'].entries())list['cut'+i]='art/surge-'+k
    for(const k of actors)list[k]='units/'+(k==='hero0'?'duelist':k==='hero1'?'lamp':k==='hero2'?'scribe':k)
    for(const k of props)list[k]='props/'+k
    for(const k of ['seal','slash','flare','arc','glass','mandala','water','shards'])list[k]='fx/'+k
    await Promise.all(Object.entries(list).map(async([k,url])=>{
      const tx=await Assets.load<Texture>('./'+url+'.webp')
      if(!url.startsWith('art/')){
        tx.source.autoGenerateMipmaps=true
        tx.source.scaleMode='linear'
      }
      tx.source.autoGarbageCollect=false
      this.tex[k]=tx
    }))
    this.tex.spark=this.glow=sparkTexture()
    Object.assign(this.tex,await strokes())
    this.spectacle=new Spectacle(this.tex,canvas)
    this.light.uniforms.shock=this.spectacle.shock
    this.light.uniforms.band=this.spectacle.band
    const scene=this.app.stage
    scene.addChild(this.backdrop,this.floor,this.terrain,this.danger,this.bolts,this.target,this.shadows,this.units,this.markers,this.nameplates,this.path,this.fx,this.spectacle.layer)
    scene.filterArea=new Rectangle(0,0,1600,900)
    const f=new Filter({glProgram:GlProgram.from({vertex,fragment,name:'wickbound-lanterns'}),resources:{lanterns:this.light,uCutA:this.tex.cut0.source,uCutB:this.tex.cut1.source,uCutC:this.tex.cut2.source}})
    scene.filters=[f]
    this.units.sortableChildren=true
    this.sky=sprite(this.backdrop,this.tex.normal,800,450,1620,912)
    for(let i=0;i<5;i++){
      const s=sprite(this.backdrop,this.tex.cloud,0,0,320+i*60,124+i*12)
      s.alpha=.26;this.clouds.push(s)
    }
    const shade=sprite(this.backdrop,this.glow,800,448,1350,590);shade.tint=0x102227;shade.alpha=.9
    this.fronts.push(sprite(this.backdrop,this.tex.eaves,102,78,314,310),sprite(this.backdrop,this.tex.bridge,1487,419,351,351))
    for(let i=0;i<36;i++){
      const m=sprite(this.backdrop,this.glow,0,0,45+i%4*30,3+i%3)
      m.blendMode='add';m.tint=0xffac60;this.streaks.push(m)
    }
    const sorted=cells.slice().sort((a,b)=>point(a).y-point(b).y)
    // Two staggered courses of stone underneath the walkable surface.
    for(let layer=2;layer>=0;layer--)for(const p of sorted){
      if(layer&&ring(p)!==0)continue
      const {x,y}=point(p)
      const s=sprite(this.floor,this.tex.tile,x,y+layer*11,ISO.w+1,ISO.h*1.175,.424)
      const tone=[0xffffff,0xebe9e5,0xe3e7ec,0xd9dbe0,0xfff3e4][p*73%5]
      s.tint=layer?layer===1?0x8d836d:0x5f574e:tone
      this.slabs.push({p,body:s,layer,tone:s.tint})
    }
    for(const x of [296,1304]){
      const s=sprite(this.floor,this.tex.brazier,x,507,91,104,1)
      this.lamps.push(s)
    }
    this.danger.addChild(this.warning)
    for(let i=0;i<32;i++){
      const s=sprite(this.backdrop,this.glow,0,0,3+i%7,4+i%6)
      s.tint=i%3===0?0xffaa53:0xffe0ac;s.blendMode='add';this.motes.push(s)
    }
    for(let i=0;i<82;i++){
      const s=sprite(this.backdrop,this.glow,0,0,1.5+i%3,27+i%7*4)
      s.rotation=.28;s.tint=0xc2f6ff;s.alpha=.26;s.visible=false
      this.rain.push(s)
    }
    this.app.ticker.add(()=>this.tick())
    this.app.ticker.maxFPS=0
    await this.prime(gl)
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      this.app.stop()
      root.dataset.device='lost'
      window.dispatchEvent(new Event('wick-lost'))
    })
    canvas.addEventListener('webglcontextrestored',async()=>{
      if(root.dataset.device!=='lost')return
      root.dataset.device='recovering'
      await this.prime(gl)
      this.shown=false
      root.dataset.device='ready'
      window.dispatchEvent(new Event('wick-restored'))
    })
  }
  private async prime(gl:WebGL2RenderingContext){
    // Draw with the actual filter graph before exposing the board. Loading
    // compressed files alone does not upload mipmaps or compile GLSL programs.
    const canvas=this.app.canvas
    const started=performance.now()
    const warm=put(this.app.stage,new Container())
    const images=Object.values(this.tex)
    for(const [i,tx] of images.entries()){
       const s=sprite(warm,tx,50+(i%10)*90,50+90*Math.floor(i/10),74,74)
       if(i%5===2)s.blendMode='add'
    }
    const strokes=put(warm,new Graphics())
    for(const p of cells)diamond(strokes,p,0xaa9062,.3,0xffd997,3)
    ink(warm,800,400,'0123456789 / 盾 雷 雨 火 油 镜 −21',18)
    this.app.render()
    const complete=await this.finishPrepare()
    warm.destroy({children:true})
    this.app.render()
    canvas.dataset.warm=String(images.length)
    canvas.dataset.fence=complete?'ready':'submitted'
    canvas.dataset.prime=String(Math.round(performance.now()-started))
    performance.mark('lanterns-ready')
  }
  async finishPrepare(){
    const gl=this.app.canvas.getContext('webgl2')!
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    gl.flush()
    let complete=!fence
    if(fence){
       for(let k=0;k<140&&!gl.isContextLost();k++){
          const status=gl.clientWaitSync(fence,0,0)
          if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED){complete=true;break}
          if(status===gl.WAIT_FAILED)break
          await new Promise<void>(done=>setTimeout(done,3))
       }
       gl.deleteSync(fence)
    }
    return complete
  }
  prepare(b:Battle,reduced:boolean,fast:boolean){
    this.draw(b,reduced,fast,true)
    this.app.stop()
    this.app.render()
    this.app.canvas.getContext('webgl2')!.flush()
    this.warmed=b
    this.shown=false
    this.active=undefined
  }
  private warmed?:Battle
  hide(){this.app.stop();this.active=undefined;this.shown=false;this.spectacle.reset();this.prior=undefined;this.applied=undefined}
  calm(){this.spectacle.reset();this.motions=[];clearLayer(this.fx);this.flash=this.glowPower=0;this.burstAt=-1000}
  draw(b:Battle,reduced:boolean,fast:boolean,refresh=false){
    this.reduced=reduced
    if(this.warmed&&!refresh&&JSON.stringify(b)===JSON.stringify(this.warmed)){
       this.warmed=undefined
       this.active=b;this.shown=true;this.turnStamp=performance.now();this.prior=prior(b);this.applied=b.effects
       for(const a of this.actors)a.u=b.units.find(u=>u.id===a.u.id)!
       this.animLength=reduced?0:fast?105:265
       this.tick()
       this.app.render()
       this.app.start()
       return
    }
    this.warmed=undefined
    const first=refresh||this.active!==b||!this.shown||this.applied===b.effects
    this.applied=b.effects
    this.active=b;this.shown=true
    const flooded=b.act===2,hot=b.act===3
    this.sky.texture=this.tex[flooded?b.room==='boss'?'rainKing':'rain':hot?b.room==='boss'?'abyssKing':'abyss':b.room]??this.tex.normal
    this.light.uniforms.region=b.act||1
    this.fronts[0].visible=flooded;this.fronts[1].visible=hot
    for(const m of this.streaks)m.visible=hot&&!reduced
    for(const {p,layer,body,tone} of this.slabs){
      body.visible=!b.tiles[p].gone
      body.tint=layer?tone:flooded?[0xd0fcff,0xa2dbe8,0xddffff][p%3]:hot?[0xffc5a0,0xe1ad9e,0xf3ceba][p%3]:tone
    }
    for(const drop of this.rain)drop.visible=(flooded||b.room==='elite'&&!hot)&&!reduced
    for(const mote of this.motes)mote.tint=hot?0xff723a:flooded||b.room==='elite'?0x8de6ee:b.room==='trial'?0xff9330:0xffda84
    this.light.uniforms.frenzy=b.surge?1:0
    this.animLength=reduced?0:fast?105:265
    this.turnStamp=performance.now()
    this.current=-1
    this.target.clear();this.path.clear();this.warning.clear();this.bolts.clear()
    const previous=this.labels,labels=this.labels=new Map<string,Text[]>()
    for(const stack of previous.values())for(const item of stack)item.removeFromParent()
    const label=(parent:Container,x:number,y:number,str:string,px:number,c='#fff5db',shadow=3)=>{
      const key=str+'|'+px+'|'+c+'|'+shadow
      const available=previous.get(key)?.pop()
      const item=available?put(parent,available,x,y):ink(parent,x,y,str,px,c,shadow)
      const group=labels.get(key)
      if(group)group.push(item)
      else labels.set(key,[item])
    }
    for(const layer of [this.terrain,this.units,this.markers,this.nameplates,this.shadows])clearLayer(layer)
    this.calm()
    this.rigs=[]
    this.altar=undefined;this.marks=[]
    this.actors=[];this.fire=[];this.oil=[];this.currents=[]
    const warnings=activeWarnings(b),edge=burnedRings(b),next=nextRing(b)
    const g=put(this.terrain,new Graphics())
    const aid=this.patterns?put(this.markers,new Graphics()):null
    const player=hero(b)
    for(const p of cells){
      const t=b.tiles[p],{x,y}=point(p),outside=ring(p)<edge
      if(t.gone)continue
      if(b.act===2&&Y(p)===rainIndex(b)){
        diamond(g,p,0x90d2e8,b.turn%2?.03:.16,0x8cecff,b.turn%2?1.4:2.6,.97)
        if(X(p)===0)label(this.markers,x-66,y-9,'雨',20,'#97f7ff')
      }
      if(b.cracking?.includes(p)){
        diamond(g,p,0xdc470a,.4,0xffb149,3.2)
        g.moveTo(x-32,y+17).lineTo(x+4,y+7).lineTo(x-8,y-3).lineTo(x+30,y-19).stroke({color:0x2b1109,width:9})
        g.moveTo(x-32,y+17).lineTo(x+4,y+7).lineTo(x-8,y-3).lineTo(x+30,y-19).stroke({color:0xffb32b,width:3})
        label(this.markers,x-43,y-9,'裂',18,'#ffe087')
      }
      if(b.refuge===p){
        const safe=sprite(this.terrain,this.tex.seal,x,y,137,67)
        safe.blendMode='add';diamond(g,p,0xffcb23,.16,0xffdf63,3.4)
        label(this.markers,x,y+13,'金羽',18,'#fffb8e')
      }
      if(t.wet)diamond(g,p,0x14afda,.26,0x68b3d3,1,.87)
      if(t.oil){
        const s=sprite(this.terrain,this.tex.oil,x,y,ISO.w*.91,ISO.h*.91)
        this.oil.push(s)
      }
      if(t.rune){
        const mark=sprite(this.terrain,this.tex.mandala,x,y,132,66)
        mark.tint=t.rune.mode==='lock'?0xffad77:t.rune.mode==='storm'?0x62fcea:0xffceff
        label(this.markers,x-34,y+7,(t.rune.mode==='lock'?'锁':t.rune.mode==='storm'?'雷':'符')+t.rune.power,15,'#ffcaeb')
      }
      if(t.device){
        const k=t.device,heat=t.heat??0,covered=!!at(b,p),alert=warnings.some(w=>exposed(b,w,p))
        const hue=k==='vane'?color.jade:k==='kiln'?heat?color.fire:0xffc06e:color.ice
        const behind=b.units.some(u=>u.hp&&point(u.pos).x===x&&point(u.pos).y===y+74)
        const ax=x+((covered||behind)?(x>800?-43:43):0),ay=y+(covered?-4:alert?-7:7)
        const tx=this.tex['device-'+k]
        const h=(covered||behind?47:k==='vane'?88:k==='kiln'?65:81)
        g.ellipse(ax,ay,covered?18:33,covered?8:13).fill({color:0x23140d,alpha:.76}).stroke({color:hue,width:2.2})
        const gem=sprite(this.terrain,this.glow,ax,ay-h*.43,h*1.25,h*1.1)
        gem.blendMode='add';gem.tint=hue
        const node=sprite(covered||behind?this.markers:this.units,tx,ax,ay,h*tx.width/tx.height,h,.93)
        node.zIndex=y-1
        this.rigs.push({node,gem,x:ax,y:ay,p,hot:heat>0})
        if(k==='kiln'&&heat){
          const embers=sprite(this.markers,this.tex.fire,ax,ay-h*.46,h*.58,h*.69,.96)
          this.fire.push({node:embers,x:ax,y:ay,h:h*.69,p})
          label(this.markers,ax+23,ay-23,String(heat),18,'#ffe6a4',5)
        }
      }
      if(t.charge||t.trap)this.currents.push(p)
      if(ring(p)===next)diamond(this.warning,p,0xfa8621,.17,0xffb732,2.7,.86)
      if(outside)diamond(this.warning,p,0x922007,.51,0xff8022,1.5)
      if(t.fire||outside){
        const h=outside?46:62
        const s=sprite(this.terrain,this.tex.fire,x,y+11,outside?90:79,h,.92)
        s.alpha=outside?.74:.95
        this.fire.push({node:s,x,y,h,p})
      }
      if(p===player.pos){
        const halo=sprite(this.terrain,this.tex.halo,x,y,134,59)
        halo.tint=0x8bffce;halo.blendMode='add'
        diamond(this.warning,p,0x21bca7,.1,color.jade,3,.99)
      }
      if((b.act??1)===1&&b.room==='boss'&&p===ALTAR&&!b.phase2){
        this.altar=sprite(this.terrain,this.tex.seal,x,y,146,73)
        if(warded(b))diamond(this.warning,p,0xffb535,.15,0xffdf77,3)
      }
      const warn=warnings.filter(w=>exposed(b,w,p))
      if(aid)facets(aid,x,y,t,!!warn.length,outside)
      for(const w of warnings)if(w.hook&&w.cells.includes(p)){
        const prev=w.cells[w.cells.indexOf(p)-1]??w.from
        arrow(this.warning,p,prev,exposed(b,w,p)?0xffbe67:0xaeafa4,true)
      }
      if(warn.length){
        const dmg=warn.reduce((sum,w)=>sum+w.dmg,0)
        const fuel=t.oil||t.fire||t.wet
        diamond(this.warning,p,0xd00c19,fuel?.27:.55,0xffd2a0,2.5,.95)
        diamond(this.warning,p,0xf41d19,.13,0xff302a,3.4,.86)
        if(warn.some(w=>w.mirror!=null)){
          diamond(this.warning,p,0xff1a5b,.04,0xff9dce,3.7,.74)
          const mirror=sprite(this.terrain,this.tex.glass,x,y,149,75);mirror.alpha=.94
        }
        const occupied=at(b,p)
        const behind=b.units.some(a=>a.hp&&point(a.pos).x===x&&point(a.pos).y===y+74&&a.kind!=='keg')
        const dx=behind?(x>800?41:-41):0
        const mark=put(this.markers,new Container(),x+(this.held?0:dx),y+(occupied?17:0))
        this.marks.push({item:mark,dx})
        const text=warn.some(w=>w.mirror!=null)?'镜 −'+dmg:warn.length>1?'合 −'+dmg:(warn[0].hook?'钩'+dirArrow(p,warn[0].from):dirArrow(warn[0].from,p))+' −'+dmg
        if(warn.length>1){
          for(const w of warn){
            const from=point(w.from)
            if(w.from===p)continue
            const angle=Math.atan2(from.y-y,from.x-x)
            const co=Math.cos(angle),si=Math.sin(angle)
            const k=1/(Math.abs(co)/70+Math.abs(si)/35)
            const ax=x+co*k*.94,ay=y+si*k*.94
            this.warning.poly([ax,ay,ax+co*10-si*5,ay+si*10+co*5,ax+co*10+si*5,ay+si*10-co*5],true)
              .fill(0xfff2bc).stroke({width:1.8,color:0x711018})
          }
        }
        put(mark,new Graphics(this.warningBack))
        label(mark,0,-1,text,17,'#fff8db',2)
        mark.scale.set(this.reading)

      }
    }
    if(b.act===2&&b.room==='boss'){
      const boss=b.units.find(isBoss)!
      for(const bell of bells(b))if(!bell.stun&&boss.hp){
        const a=point(bell.pos),z=point(boss.pos)
        const mid=(a.x+z.x)/2
        this.warning.moveTo(a.x,a.y).quadraticCurveTo(mid,(a.y+z.y)/2-23,z.x,z.y).stroke({color:0xffda84,alpha:.75,width:2.2})
      }
    }
    const plates=nameplates(b,this.reading,this.marks.map(({item})=>({x:item.x,y:item.y,w:78,h:28})))
    for(const u of b.units){
      if(!u.hp)continue
      const id=artId(u,b.role),tx=this.tex[id]
      const h=paintedHeight(u,b.role),w=h*tx.width/tx.height
      const node=put(this.units,new Container())
      const {x,y}=point(u.pos)
      node.position.set(x,y);node.zIndex=y
      const shadow=sprite(this.shadows,this.glow,x+2,y+5,w*1.2,h*.4)
      shadow.tint=0x0a1114;shadow.alpha=.9
      const body=sprite(node,tx,0,6,w,h,1)
      if(u.fear||u.stun)body.tint=0xa997ad
      const hp=put(this.nameplates,new Container(),x,y)
      hp.scale.set(this.reading)
      const plate=plates.get(u.id)
      const dx=(plate?.x??x)-x,dy=(plate?.y??y)-y
      if(plate&&Math.hypot(plate.dx,plate.dy)>20){
        const hairline=put(hp,new Graphics())
        const tx=-dx/this.reading,ty=(9-plate.dy)/this.reading
        for(const [width,color] of [[4,0x2c1e16],[1.55,u.kind==='hero'?0x53ffda:0xffce77]]){
          hairline.moveTo(0,3).lineTo(tx,ty).stroke({alpha:.9,width,color})
        }
        hairline.circle(tx,ty,2.3).fill(0xffdf8a)
      }
      if(u.kind==='king'&&warded(b)){
        const crown=sprite(node,this.tex.seal,0,-h*.56,h*1.3,h*1.26)
        node.setChildIndex(crown,0);crown.alpha=.95
      }
      if(u.kind!=='keg'){
        const boss=isBoss(u)
        const width=boss?116:76
        put(hp,new Graphics(this.plateBack[Number(boss)]))
        const bars=put(hp,new Graphics())
        bars.roundRect(-width/2+3,6,(width-6)*u.hp/u.max,4,2).fill(u.kind==='hero'?0x56ffd8:0xfd4833)
        label(hp,0,-1,u.hp+'/'+u.max,boss?16:14,'#fffbe9',2)
        const info=plate?.info
        if(info)label(hp,0,-20,info,14,'#ffeba8',4)
      }
      const start=b.effects.find(e=>e.kind==='move'&&e.uid===u.id)
      const hit=b.effects.some(e=>e.kind==='hit'&&e.uid===u.id&&e.value)
      const attack=b.effects.some(e=>e.kind==='attack'&&e.uid===u.id||e.kind==='cast'&&u.kind==='hero')
      this.actors.push({node,body,u,hp,hit,attack,dx,dy,from:!first&&start?.from!=null?start.from:u.pos})
    }
    for(const stack of previous.values())for(const stale of stack)stale.destroy()
    if(!first){
      this.turnStamp=performance.now()
      const special=this.spectacle.start(b,this.prior,fast,reduced,this.turnStamp)
      this.perform(b.effects,special)
    }
    this.prior=prior(b)
    this.tick()
    this.app.start()
  }
  bodyCell(x:number,y:number){
    let nearest=-1,front=-1
    for(const {node,u,body} of this.actors){
      if(node.y<front||Math.abs(node.x-x)>body.width*.27||y>node.y+2||y<node.y-body.height+4)continue
      front=node.y;nearest=u.pos
    }
    return nearest
  }
  focus(active:boolean){
    if(this.held!==active){
      for(const mark of this.marks)mark.item.x+=active?-mark.dx:mark.dx
    }
    this.held=active
    this.nameplates.visible=!active
    this.units.alpha=active?.18:1
    this.shadows.alpha=active?.1:1
  }
  pulse(p:number,power:number){
    if(this.reduced)return
    const z=point(p)
    this.light.uniforms.strike=new Float32Array([z.x/1600,z.y/900])
    this.glowAt=performance.now()
    this.glowPower=power
    if(power>=.5)this.burstAt=this.glowAt
  }
  aim(p:number,expected?:Battle,index?:number){
    const b=this.active,g=this.target.clear(),high=this.path.clear()
    if(!b)return
    const pending=index!=null
    if(pending){
      const kind=index===STEP?'move':def(b.hand[index]).aim
      if(['move','foe','line'].includes(kind))for(const q of legal(b,index)){
        const danger=kind==='move'&&(incoming(b,q)>0||b.tiles[q].fire||b.tiles[q].trap||b.tiles[q].rune||b.cracking?.includes(q)||ring(q)<burnedRings(b))
        const c=danger?0xffaa62:kind==='foe'?color.gold:color.jade
        const {x,y}=point(q)
        diamond(g,q,c,.20,c,2,.82)
        if(!at(b,q))g.circle(x-34,y,5).fill(c).stroke({color:0x16231c,width:2})
      }
    }
    if(p<0)return
    if(expected){
      const changed=new Set<number>()
      for(const e of expected.effects){
        if(['hit','spark','blast','trap','wind','oil','buff','move','rune','trigger','device'].includes(e.kind)||e.device)changed.add(e.p)
        if(e.kind==='device'){
          const {x,y}=point(e.p),tint=e.device==='vane'?color.jade:e.device==='kiln'?color.fire:color.ice
          high.ellipse(x,y,58,27).stroke({color:0x281416,width:7})
          high.ellipse(x,y,58,27).stroke({color:tint,width:3})
        }
        if(e.kind==='device'&&e.device==='vane'&&e.direction!=null){
          const d=axes[e.direction],span=vaneLine(e.p,d).filter(q=>!b.tiles[q].gone)
          if(d[0]+d[1]<0)span.reverse()
          for(const q of span)diamond(g,q,color.jade,.18,color.jade,2.2,.94)
          if(span.length>1)arrow(high,span[0],span.at(-1)!,color.jade,true)
        }
      }
      for(const q of changed)diamond(g,q,color.gold,.27,0xffefad,3,.86)
      for(const a of b.units){
        const t=expected.units.find(z=>z.id===a.id)
        if(t&&a.pos!==t.pos){
          const c=t.kind==='hero'?color.jade:color.gold
          const {x,y}=point(t.pos)
          diamond(g,t.pos,c,.24,c,3.5,.96)
          const path=expected.effects.filter(e=>e.kind==='move'&&e.uid===a.id&&e.from!=null)
          if(path.length>1)for(const e of path)arrow(high,e.from!,e.p,c)
          else arrow(high,a.pos,t.pos,c)
          high.ellipse(x,y,41,20).stroke({color:0x302114,width:7})
          high.ellipse(x,y,41,20).stroke({color:c,width:4})
        }
      }
      for(const e of expected.effects)if(e.kind==='spark'&&e.from!==undefined&&e.from!==e.p)arrow(high,e.from,e.p,color.ice,true)
    }else if(!pending){
      const u=at(b,p)
      for(const w of activeWarnings(b))if(w.source===u?.id||w.cells.includes(p)){
        const source=b.units.find(a=>a.id===w.source)
        if(!source)continue
        if(w.hook){arrow(high,w.cells.at(-1)!,w.from,0xffc665,true);continue}
        for(const q of w.cells)if(w.cells.length<9||q===p)arrow(high,source.pos,q,0xff9179,true)
      }
    }
    const c=expected?0xfff1ae:pending?0xff4422:0xfff9df
    diamond(g,p,c,.1,c,4)
    if(pending){
      const {x,y}=point(p)
      high.moveTo(x-71,y-5).lineTo(x-81,y).lineTo(x-71,y+5)
        .moveTo(x+71,y-5).lineTo(x+81,y).lineTo(x+71,y+5)
        .stroke({color:c,width:4,cap:'round',join:'round'})
    }
  }
  private animate(item:Container,duration:number,step:(x:number)=>void){
    this.motions.push({item,duration,step,birth:performance.now()})
  }
  private perform(events:Fx[],special:boolean){
    const start=events[0]
    this.flash=this.glowPower=0
    this.burstAt=-1000
    const hits=events.filter(e=>e.kind==='hit').sort((a,b)=>b.value!-a.value!)
    const impact=hits.find(e=>!e.ally&&e.target!=='keg')??hits[0]
    if(impact){
      const {x,y}=point(impact.p)
      this.light.uniforms.strike=new Float32Array([x/1600,y/900])
      this.flash=this.reduced||special?0:Math.min(.78,.16+impact.value!/85)
      this.light.uniforms.accent=new Float32Array(impact.element==='雷'?[.29,.78,1]:impact.element==='符印'?[.86,.52,1]:impact.element==='火'?[1,.42,.13]:impact.element==='风'||impact.element==='推撞'?[.36,1,.76]:[1,.69,.31])
      if(!special&&!this.reduced&&impact.value!>=60&&(impact.beats?.length??0)<2)this.burstAt=this.turnStamp
    }
    if(this.reduced)return
    const flourish=(p:number,key:string,w:number,offset:number,spin:number,delay=0)=>{
      const {x,y}=point(p)
      const s=sprite(this.fx,this.tex[key],x,y+offset,w,w)
      const base=s.scale.x
      s.alpha=0;s.blendMode=key==='slash'?'normal':'add'
      this.animate(s,this.animLength*1.85+delay,t=>{
        const k=Math.max(0,(t*(this.animLength*1.85+delay)-delay)/(this.animLength*1.85))
        const ease=1-(1-k)**3
        s.rotation=(ease-.5)*spin
        s.scale.set(base*(.23+.96*ease))
        s.y=y+offset-k*30
        s.alpha=Math.min(1,k*9)*(1-k*k)
      })
    }
    let order=0
    for(const e of events){
      if(e.kind==='device'&&order<12)flourish(e.p,e.device==='vane'?'slash':e.device==='kiln'?'flare':'arc',196,-34,.78,32*order++)
      if(special)continue
      if(e.kind==='rune')flourish(e.p,'mandala',115,-8,.54)
      if(e.kind==='trigger'&&order<12)flourish(e.p,'shards',166,-31,-.44,40*order++)
      if(e.kind==='mirror')flourish(e.p,'glass',277,-49,1.2)
      if(e.kind==='bell')flourish(e.p,'shards',211,-49,1)
      if(e.kind==='fall')flourish(e.p,'flare',129,12,-.4)
      if(e.kind==='rainline')for(let j=-3;j<=3;j++)flourish(e.p+j,'water',145,-11,.41,25*(j+3))
    }
    const primary=events.find(e=>e.kind==='wind'||e.kind==='spark'||e.kind==='blast'||e.kind==='block'||e.kind==='perfect'||e.kind==='surge')
    if(primary&&!special){
      const p=primary.kind==='wind'?primary.from??primary.p:primary.p
      if(primary.kind==='wind')flourish(p,'slash',233,-36,1.15)
      else if(primary.kind==='spark')flourish(p,'arc',193,-46,-.64)
      else if(primary.kind==='blast')flourish(p,'flare',214,-44,.28)
      else flourish(p,'seal',primary.kind==='block'?151:251,-57,1.35)
    }
    let i=0
    for(const e of events){
      if(special&&e.kind!=='kill')continue
      if(e.kind==='blast'&&e.msg==='爆燃'&&e!==primary&&i<12)flourish(e.p,'flare',125,-26,.49,24*++i)
      if(e.kind==='spark'&&e!==primary&&i<12)flourish(e.p,'arc',87,-19,-.2,18*++i)
      if(e.kind==='hit'&&e.element==='推撞')flourish(e.p,'seal',137,-27,.8)
      if(e.kind==='kill'&&e.msg&&this.tex[e.msg]){
        const a=point(e.p),tx=this.tex[e.msg],h=size[e.msg]
        const ghost=sprite(this.fx,tx,a.x,a.y+5,h*tx.width/tx.height,h,1)
        ghost.tint=0xffb071;ghost.blendMode='add'
        this.animate(ghost,this.animLength*(special?1.8:1.3),t=>{
          if(special)t=Math.max(0,(t-.38)/.62)
          ghost.alpha=.85*(1-t);ghost.rotation=-t*.42;ghost.y=a.y+5-26*t
        })
      }
    }
    if(special)return
    const hot=events.filter(e=>['blast','hit','wind','spark','oil','kill','stun','perfect','surge'].includes(e.kind))
    for(const e of hot.slice(0,38)){
      const {x,y}=point(e.p),z=point(e.from??e.p)
      const c=e.kind==='spark'?color.ice:e.kind==='oil'||e.kind==='wind'?color.jade:e.kind==='blast'?color.fire:color.gold
      const sparks=put(this.fx,new Graphics(),x,y)
      sparks.blendMode='add'
      if(e.kind==='spark'){
        if(e.p===e.from){z.y-=184;z.x+=15}
        for(let a=0;a<2;a++){
          sparks.moveTo(0,0)
          for(let i=1;i<=8;i++)sparks.lineTo((z.x-x)*i/8+Math.sin(i*875+a)*11,(z.y-y)*i/8+Math.sin(124*i)*8)
          sparks.stroke({width:a===0?8:3,color:c,alpha:a===0?.4:1})
        }
      }else if(e.kind==='wind'){
        const angle=Math.atan2(y-z.y,x-z.x)
        for(let i=0;i<3;i++)sparks.arc(0,0,48+9*i,angle-2,angle+.5).stroke({color:c,width:4-i,alpha:.85})
        sparks.scale.y=.55
      }else{
        sparks.ellipse(0,0,46,24).stroke({color:c,width:5})
        for(let i=0;i<13;i++){
          const a=i*2.4,dx=Math.sin(a),dy=Math.cos(a)
          sparks.moveTo(dx*21,dy*20).lineTo(dx*(33+i*2),dy*51).stroke({color:c,width:2.6})
        }
      }
      this.animate(sparks,this.animLength*1.65,t=>{
        sparks.alpha=1-t
        if(e.kind!=='spark'){
          sparks.scale.set(.3+t*1.25,(.3+t*1.25)*(e.kind==='wind'?.55:1))
          sparks.y=y-32*t
        }
      })
    }
    if(start?.kind==='cast'&&start.from!==undefined&&start.from!==start.p){
      const a=point(start.from),z=point(start.p)
      const trail=put(this.fx,new Graphics())
      trail.blendMode='add'
      this.animate(trail,this.animLength*.85,t=>{
        const dx=z.x-a.x,dy=z.y-a.y
        trail.clear().moveTo(a.x+t*dx,a.y-52+t*(dy+52)).lineTo(a.x+Math.min(1,t+.3)*dx,a.y-52+Math.min(1,t+.3)*(dy+52)).stroke({color:0xffecaa,width:5,cap:'round'})
      })
    }
  }
  private tick(){
    const b=this.active
    if(!b)return
    const now=performance.now(),age=this.spectacle.tick(now,now-this.turnStamp)
    const s=this.reduced?0:(this.turnStamp+age)/1000
    this.time=s
    this.light.uniforms.seconds=s
    this.light.uniforms.impactAge=this.reduced?2:Math.min(2,(now-this.burstAt)/(this.animLength<200?254:466))
    this.light.uniforms.flashPower=this.reduced?0:Math.max(this.flash*Math.max(0,1-age/270),this.glowPower*Math.max(0,1-(now-this.glowAt)/190))
    if(this.altar)this.altar.alpha=.82+.17*Math.sin(s*4.2)
    this.drift+=(this.pointer.x-this.drift)*.038
    this.rise+=(this.pointer.y-this.rise)*.038
    this.sky.x=800+Math.sin(s*.22)*3+(this.reduced?0:this.drift*5)
    this.sky.y=450+(this.reduced?0:this.rise*5)
    this.fronts[0].x=97+(this.reduced?0:this.drift*22)
    this.fronts[0].y=96+Math.sin(s*.46)*6+(this.reduced?0:this.rise*11)
    this.fronts[1].x=1523+(this.reduced?0:this.drift*33)
    this.fronts[1].y=459+Math.cos(s*.67)*8+(this.reduced?0:this.rise*19)
    if(b.wind!=null&&!this.reduced)this.streaks.forEach((m,i)=>{
      const theta=[.46,2.68,3.60,-.46][b.wind!],sn=Math.sin(theta),cs=Math.cos(theta)
      m.x=((i*173+s*(210+i%5*91)*cs)%1700+1700)%1700-50
      m.y=((i*337+s*(210+i%5*91)*sn)%990+990)%990-50
      m.rotation=theta;m.alpha=(Math.abs(m.x-800)>534?.37:.046)*(.6+.4*Math.cos(i+3*s))
    })
    if((b.room==='elite'||b.act===2)&&!this.reduced)this.rain.forEach((drop,i)=>{
      const speed=500+73*(i%8)+(b.act===2&&b.turn%2===0?295:0)
      drop.alpha=b.act===2?(i%3===0?.48:.24):.26
      drop.y=(i*233.4+speed*s)%960-30
      drop.x=(i*229.7+.33*(960-drop.y))%1640-20
    })
    this.clouds.forEach((c,i)=>{
      c.x=(i%2?1375:130)+Math.sin(i+s*.105)*102+(this.reduced?0:this.drift*(13+i*2))
      c.y=300+116*i+12*Math.sin(s*.18+i*45)
    })
    this.motes.forEach((m,i)=>{
      m.x=(i*113.7+25*Math.sin(s*.28+i))%1630
      m.y=924-(i*84.5+s*(b.room==='trial'||b.act===3?37+8*(i%5):7+3*(i%7)))%945
      m.alpha=.59+.39*Math.sin(s*3+i)
    })
    this.lamps.forEach((a,i)=>a.height=104+Math.sin(s*6+i*3)*2)
    this.warning.alpha=.91+.09*Math.sin(s*4.4)
    for(const {node,u,body,from,hp,attack,hit,dx:plateX,dy:plateY} of this.actors){
      const a=point(from),z=point(u.pos),k=this.animLength?1-Math.pow(1-Math.min(1,age/this.animLength),3):1
      node.x=a.x+(z.x-a.x)*k
      node.y=a.y+(z.y-a.y)*k-(from===u.pos?0:Math.sin(k*Math.PI)*12)
      const kick=this.animLength?Math.sin(Math.PI*Math.min(1,age/this.animLength)):0
      if(b.role===2&&u.kind==='hero'){
        const tx=attack&&kick>.12?this.tex['scribe-attack']:this.tex.hero2
        if(body.texture!==tx){body.texture=tx;body.width=Math.min(193,body.height*tx.width/tx.height)}
      }
      if(attack||hit){
        const dx=(u.kind==='hero'?1:-1)*(hit?-1:1)
        node.x+=kick*(hit?9:13)*dx
        node.y-=kick*(attack?7:2)
      }
      hp.position.set(node.x+plateX,node.y+plateY)
      node.zIndex=node.y
      if(u.kind!=='keg'){
        body.y=6+Math.sin(s*2.8+u.id*20)*1.6
        body.rotation=(u.stun?-.12:.008*Math.sin(s*2+u.id))+(hit?-.086:attack?.06:0)*kick
      }
    }
    for(const {node,gem,y,p,hot} of this.rigs){
      const wave=Math.sin(p*3.1+s*3.53)
      gem.alpha=(hot?.86:.54)+.15*wave
      if(b.tiles[p].device==='lantern')node.y=y+2.7*wave
      if(b.tiles[p].device==='vane')node.rotation=.032*wave
    }
    for(const {node,h,p} of this.fire){
      node.height=h*(1+.13*Math.sin(p*s*.2+6*s)+.04*Math.sin(11*s+p))
      node.rotation=.07*Math.sin(s*5+p)
    }
    this.oil.forEach((o,i)=>o.alpha=.89+.1*Math.sin(2.3*s+i))
    if(Math.floor(s*10)!==this.current||this.current===0){
      this.current=Math.floor(s*10)
      this.bolts.clear()
      for(const p of this.currents){
        const {x,y}=point(p)
        const g=this.bolts
        g.moveTo(x-43,y)
        for(let k=1;k<=6;k++)g.lineTo(x-43+14*k,y+11*Math.sin(p+this.current*7+k*17))
        g.stroke({color:0x8deaff,width:2.7})
      }
    }
    for(let i=this.motions.length-1;i>=0;i--){
      const m=this.motions[i],t=(this.turnStamp+age-m.birth)/m.duration
      if(t>=1){m.item.destroy();this.motions.splice(i,1)}
      else m.step(Math.max(0,t))
    }
  }
}
