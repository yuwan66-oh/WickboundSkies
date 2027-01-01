import { Container, GraphicsContext, Sprite, Texture } from 'pixi.js'
import { near, iso, type Battle } from '../sim'
import { court, courts, type Survey } from './field'

// Rasterise the signed edge of a silhouette once while its source is hot.
// At runtime a walking unit and its rim share scale, rotation and anchor.
function baked(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
  const surface=document.createElement('canvas')
  surface.width=w;surface.height=h
  const c=surface.getContext('2d')!
  draw(c)
  const tex=Texture.from(surface)
  tex.source.autoGenerateMipmaps=true
  tex.source.autoGarbageCollect=false
  return tex
}
export function contour(tx:Texture,side=1){
  const h=Math.min(420,tx.height),w=Math.round(tx.width*h/tx.height)
  const source=tx.source.resource as CanvasImageSource
  return baked(w,h,c=>{
    c.drawImage(source,0,0,w,h)
    c.globalCompositeOperation='destination-out'
    c.drawImage(source,Math.round(h*.009)*side,Math.round(h*.013),w,h)
    c.globalCompositeOperation='source-in'
    c.fillStyle='white';c.fillRect(0,0,w,h)
  })
}
export function talisman(glyph:string){
  return baked(350,350,c=>{
    c.translate(175,175)
    const tau=2*Math.PI
    c.lineCap='round'
    c.shadowBlur=8;c.shadowColor='#b51d0f'
    c.fillStyle='rgba(64,13,5,.37)'
    c.beginPath();c.arc(0,0,146,0,tau);c.fill()
    for(const [n,w] of [[150,5],[131,3],[88,6],[78,2]]){
      c.lineWidth=w;c.strokeStyle=n===150||n===78?'#ffda80':'#ff673a'
      for(let i=0;i<4;i++){
        const a=i*tau/4
        c.beginPath();c.arc(0,0,n,a+.095,a+tau/4-.095);c.stroke()
      }
    }
    c.shadowBlur=0
    c.strokeStyle='#ffdf81';c.lineWidth=4
    for(let i=0;i<16;i++){
      c.beginPath()
      if(i%4===0){
        c.moveTo(89,0);c.lineTo(120,-13);c.lineTo(168,0);c.lineTo(120,13);c.closePath()
      }else{
        c.moveTo(98,-9);c.lineTo(118,-9);c.lineTo(118,10);c.moveTo(101,-3);c.lineTo(101,10);c.lineTo(112,10)
      }
      c.stroke();c.rotate(tau/16)
    }
    c.font='bold 121px Brush,"KaiTi","Microsoft YaHei"'
    c.textAlign='center';c.textBaseline='middle'
    c.strokeStyle='#a7210b';c.lineWidth=11;c.strokeText(glyph,0,5)
    c.fillStyle='#fff1b1';c.fillText(glyph,0,5)
  })
}

export function groundLight(b:Battle,map:Survey,p:number){
  const flame=(q:number)=>!!(b.tiles[q].fire||b.tiles[q].heat||map.view[q].hot)
  const fire=flame(p)?p:near[p].find(flame)
  const id=court(b)
  const wet=!!b.tiles[p].wet||id===1
  const tone=fire!=null?0xff8c33:wet?0x66eeff:courts[id].rim
  const side=fire!=null?iso(fire).x>iso(p).x:iso(p).x<800
  return {tone,side,wet,fire:fire!=null,power:fire!=null?.83:id===0?.35:.64}
}
export type Lighting=ReturnType<typeof groundLight>

export function weight(parent:Container,glow:Texture,tx:Texture,w:number,h:number,light:Lighting){
  const node=parent.addChild(new Container())
  const width=Math.min(138,Math.max(43,w*1.13))
  function haze(x:number,y:number,w:number,h:number,tone:number,alpha:number){
    const m=node.addChild(new Sprite(glow))
    m.anchor.set(.5);m.position.set(x,y);m.width=w;m.height=h
    m.tint=tone;m.alpha=alpha
    return m
  }
  if(light.wet){
    const pool=node.addChild(new Sprite(tx))
    pool.anchor.set(.5,1);pool.position.set(0,3)
    pool.width=w*.96;pool.height=Math.min(h*.32,39)
    pool.scale.y*=-1;pool.skew.x=.24;pool.alpha=.185;pool.tint=0xa2ecff
  }
  const fall=haze(light.side?-7:7,7,width*1.26,Math.min(54,h*.51),0x101019,.57)
  fall.rotation=light.side?-.105:.105
  haze(0,4,width*.82,Math.min(27,h*.25),0x140b09,.90)
  haze(0,4,width*.58,Math.max(7,h*.091),0x070607,.88)
  haze((light.side?1:-1)*width*.26,2,width*.69,Math.max(13,h*.23),light.tone,light.fire?.43:light.wet?.24:.096)
  return node
}
export function edgeLight(body:Sprite,tx:Texture,light:Lighting){
  const rim=body.parent!.addChild(new Sprite(tx))
  rim.anchor.copyFrom(body.anchor)
  rim.position.copyFrom(body.position)
  rim.zIndex=body.zIndex
  rim.width=body.width
  rim.height=body.height
  rim.tint=light.tone;rim.alpha=light.power
  return rim
}

// A very small brush cartouche keeps the arrow and number legible on fire
// without concealing either the corners or the stone around it.
export function plaque(w:number,mirror:boolean){
  const a=w/2,fill=mirror?0x401850:0x651216
  const rim=mirror?0xf1be68:0xff7751
  const g=new GraphicsContext()
  g.ellipse(0,1,a+5,14).fill({color:0x190911,alpha:.21})
  g.poly([-a-3,4,-a+2,-7,-a+8,-10,a-1,-11,a+2,-6,a+1,2,a-4,9,-a+3,11],true)
    .fill({color:fill,alpha:.935})
  g.moveTo(-a+4,-9).quadraticCurveTo(-5,-12,a-2,-10)
   .moveTo(a-4,9).quadraticCurveTo(0,8,-a+6,10)
   .stroke({color:rim,width:1.35,alpha:.85})
  return g
}
