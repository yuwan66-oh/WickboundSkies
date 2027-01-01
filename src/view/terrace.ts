import { BufferImageSource, GlProgram, Mesh, MeshGeometry, Shader, UniformGroup, type Texture } from 'pixi.js'
import { rainIndex, Y, type Battle } from '../sim'
import { Tracery, court, courts, groundChannels, type Survey } from './field'
import vertex from './terrace.vert?raw'
import relief from './terrace.frag?raw'
import inlay from './inlay.frag?raw'

// One small tileable noise LUT shared by ink, ash, droplets and cliff faces.
// The render seed is private. Never read or advance the campaign RNG.
function grain(){
  const n=256, bytes=new Uint8Array(n*n*4)
  let seed=0x3c6ef372
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed>>>24
  }
  for(let i=0;i<bytes.length;i+=4)bytes[i+3]=random()
  for(const [channel,scale] of [10,28,5].entries()){
    const mix=new Float32Array(n*n)
    for(let d=scale,weight=.64;d>=(channel===1?7:channel===0?4:2);d=Math.floor(d/2),weight*=.34){
      const size=Math.round(n/d),values=Float32Array.from({length:size*size},()=>random()-127)
      for(let y=0;y<n;y++){
        const fy=y*size/n,oy=fy|0,ty=fy-oy
        const a=oy*size,b=((oy+1)%size)*size,v=ty*ty*(3-2*ty)
        for(let x=0;x<n;x++){
          const fx=x*size/n,i=fx|0,j=(i+1)%size,tx=fx-i,u=tx*tx*(3-2*tx)
          const upper=values[a+i]*(1-u)+values[a+j]*u,lower=values[b+i]*(1-u)+values[b+j]*u
          mix[y*n+x]+=weight*(upper*(1-v)+lower*v)
        }
      }
    }
    for(let i=0;i<n*n;i++)bytes[i*4+channel]=Math.min(255,Math.max(0,128+mix[i]*1.35))
  }
  return new BufferImageSource({resource:bytes,width:n,height:n,format:'rgba8unorm',alphaMode:'no-premultiply-alpha',
    addressMode:'repeat',scaleMode:'linear',autoGarbageCollect:false})
}
// Convex hulls include the furthest corner ornaments, the elevating rain
// front and the outer fringe. No fragment shader work in the empty corners.
function hull(shader:Shader,xy:number[]){
  const indices:number[]=[]
  for(let i=2;i<xy.length/2;i++)indices.push(0,i-1,i)
  const geometry=new MeshGeometry({positions:new Float32Array(xy),indices:new Uint32Array(indices)})
  return new Mesh({geometry,shader})
}

export class Terrace {
  private readonly pigment=grain()
  private readonly channels=new Uint8Array(9*9*4)
  private readonly scratch=new Uint8Array(9*9*4)
  private readonly pools=new BufferImageSource({resource:this.channels,width:9,height:9,
    format:'rgba8unorm',alphaMode:'no-premultiply-alpha',scaleMode:'linear',autoGarbageCollect:false})
  readonly guide=new Tracery()
  private readonly stone=new UniformGroup({
    uFar:{type:'vec4<f32>',value:new Float32Array(4)},
    uNear:{type:'vec4<f32>',value:new Float32Array(4)},
    uCurrent:{type:'vec4<f32>',value:new Float32Array([0,0,0,2])},
    uClimate:{type:'vec4<f32>',value:new Float32Array(4)}
  })
  private readonly script=new UniformGroup({
    uMarks:{type:'vec4<f32>',size:49,value:this.guide.values},
    uCloudburst:{type:'vec4<f32>',value:new Float32Array([0,-9,-9,0])},
    uFlow:{type:'vec4<f32>',value:new Float32Array(4)}
  })
  private readonly paint:Shader
  readonly floor
  readonly overlay
  private advanced=-9
  private length=560
  private current=-1
  constructor(private readonly textures:Record<string,Texture>){
    this.paint=new Shader({glProgram:GlProgram.from({name:'wickbound-stone',vertex,fragment:relief}),
      resources:{land:this.stone,uPainting:textures[courts[0].key].source,uGrit:this.pigment,uPools:this.pools}})
    const calligraphy=new Shader({glProgram:GlProgram.from({name:'wickbound-inlay',vertex,fragment:inlay}),
      resources:{layout:this.script,uGrit:this.pigment}})
    this.floor=hull(this.paint,[437,0,1163,0,1464,109,1490,282,1490,503,1370,703,1010,900,583,900,227,707,110,503,110,282,136,109])
    this.overlay=hull(calligraphy,[653,0,964,0,1360,196,1360,358,800,630,253,358,253,204])
    this.register(0)
  }
  private register(id:number){
    if(this.current===id)return
    this.current=id
    const {key,corners}=courts[id]
    this.paint.resources.uPainting=this.textures[key].source
    const {uFar,uNear,uClimate}=this.stone.uniforms
    for(let i=0;i<4;i++){
      const extent=i%2?992:1586
      uFar[i]=corners[i]/extent
      uNear[i]=corners[i+4]/extent
    }
    uClimate[1]=id
  }
  set(b:Battle,map:Survey,fresh:boolean,fast:boolean,reduced:boolean,patterns:boolean){
    this.register(court(b))
    groundChannels(b,map,this.scratch)
    if(this.scratch.some((v,i)=>v!==this.channels[i])){
      this.channels.set(this.scratch)
      this.pools.update()
    }
    this.guide.set(b,map)
    const {uCloudburst,uFlow}=this.script.uniforms
    uCloudburst[1]=b.act===2?rainIndex(b)+.5:-9
    uFlow[0]=Number(b.turn%2===0)
    uFlow[1]=Number(patterns)
    uFlow[2]=this.current
    uFlow[3]=Number(reduced)
    const current=this.stone.uniforms.uCurrent
    const oil=!fresh&&!reduced&&b.effects.find(e=>e.kind==='oil')
    current[2]=oil?1:0
    current[0]=oil?oil.p%7+.5:0
    current[1]=oil?Y(oil.p)+.5:0
    const sweep=!fresh&&!reduced&&b.effects.find(e=>e.kind==='rainline')
    this.advanced=sweep?Y(sweep.p)+.5:-9
    this.length=fast?254:560
    this.stone.uniforms.uClimate[2]=Number(reduced)
    this.stone.uniforms.uClimate[3]=Number(map.view.some(v=>v.broken))
  }
  update(time:number,ms:number,age:number,reduced:boolean){
    this.guide.tick(ms,reduced)
    this.stone.uniforms.uClimate[0]=time
    this.stone.uniforms.uCurrent[3]=age/this.length
    const {uCloudburst}=this.script.uniforms
    uCloudburst[0]=time
    uCloudburst[2]=age<this.length?this.advanced:-9
    uCloudburst[3]=Math.max(0,Math.min(1,age/this.length))
  }
}
