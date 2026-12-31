import type {Battle, Save, Settings} from '../sim'

const levels={hub:.89,rest:.52,boss:.20,battle:.51,surge:.23,rain:.59,bells:.52,caldera:.53,dawnwyrm:.54,aftersky:.7,pressure:.26,drizzle:.61,coals:.5,pines:.44}
const fx=['fire','paper','bolt','wind','steel','chest','sigil','gust','fracture','reflect','toll'] as const
type Music=keyof typeof levels
type Effect=typeof fx[number]
type Track={element:HTMLAudioElement;gain:GainNode}
export class Soundscape {
  ctx?:AudioContext
  private master?:GainNode
  private music?:GainNode
  private ambience?:GainNode
  private sfx?:GainNode
  private tracks=new Map<Music,Track>()
  private effects=new Map<Effect,AudioBuffer>()
  private current?:string
  private settings:Settings
  private active:Music[]=['hub','pines']
  constructor(settings:Settings){this.settings=settings}
  unlock(){
    if(this.ctx){if(this.ctx.state==='suspended')void this.ctx.resume();return}
    const ac=this.ctx=new AudioContext()
    const master=this.master=ac.createGain()
    const bus=this.music=ac.createGain()
    this.sfx=ac.createGain();this.sfx.connect(master)
    this.ambience=ac.createGain();this.ambience.connect(master)
    const limiter=ac.createDynamicsCompressor()
    limiter.threshold.value=-9;limiter.knee.value=8;limiter.ratio.value=7
    master.connect(limiter);limiter.connect(ac.destination);bus.connect(master)
    this.apply()
    for(const name of fx){
      void fetch('./music/'+name+'.mp3').then(r=>r.arrayBuffer()).then(raw=>ac.decodeAudioData(raw)).then(data=>{this.effects.set(name,data)})
    }
    this.mix()
  }
  apply(){
    const t=this.ctx?.currentTime||0
    this.master?.gain.setTargetAtTime(this.settings.mute?0:this.settings.volume,t,.04)
    this.music?.gain.setTargetAtTime(this.settings.music,t,.08)
    this.ambience?.gain.setTargetAtTime(this.settings.ambience??.53,t,.08)
    this.sfx?.gain.setTargetAtTime(this.settings.sfx??.8,t,.04)
  }
  scene(s:Save){
    if(s.settings!==this.settings){this.settings=s.settings;this.apply()}
    const r=s.game,a=r?.act??1,b=r?.stage==='battle'?r.battle:null
    const main:Music=r?.stage==='victory'&&!r.classic?'aftersky':r?.stage==='rest'?'rest':
      a===3?b?.room==='boss'?'dawnwyrm':'caldera':a===2?b?.room==='boss'?'bells':'rain':
      b?b.surge?'surge':b.room==='boss'?'boss':'battle':'hub'
    const air:Music=main==='aftersky'?'pines':a===3?'coals':a===2?'drizzle':'pines'
    this.active=[main,air]
    if(b&&(b.phase2||b.surge&&a!==1))this.active.push('pressure')
    this.mix()
  }
  private mix(){
    const key=this.active.join('/')
    if(!this.ctx||this.current===key)return
    const ac=this.ctx
    this.current=key
    for(const [index,n] of this.active.entries())if(!this.tracks.has(n)){
      const element=new Audio('./music/'+n+'.mp3')
      element.loop=true
      const gain=ac.createGain();gain.gain.value=0
      gain.connect(index===1?this.ambience!:this.music!)
      ac.createMediaElementSource(element).connect(gain)
      this.tracks.set(n,{element,gain})
    }
    const fast=this.active.includes('surge')?.13:.32
    for(const [id,{element,gain}] of this.tracks){
      const active=this.active.includes(id)
      if(active)void element.play().catch(()=>{this.current=undefined})
      else setTimeout(()=>{if(!this.active.includes(id))element.pause()},1800)
      gain.gain.setTargetAtTime(active?levels[id]:0,ac.currentTime,fast)
    }
  }
  play(name:Effect,volume=.65,rate=1,delay=0){
    const ac=this.ctx,buffer=this.effects.get(name)
    if(!ac||!buffer||this.settings.mute)return
    const source=ac.createBufferSource(),gain=ac.createGain()
    source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=volume
    source.connect(gain);gain.connect(this.sfx!)
    source.start(ac.currentTime+delay)
  }
  /** Short brass UI transients, pitched by the current multiplier count. */
  ring(n=0,volume=.064){
    const ac=this.ctx
    if(!ac||this.settings.mute)return
    for(const partial of [1,2.015,3.21]){
      const osc=ac.createOscillator(),env=ac.createGain(),now=ac.currentTime
      osc.frequency.value=345*Math.pow(1.115,Math.min(n,12))*partial
      env.gain.setValueAtTime(.00001,now)
      env.gain.exponentialRampToValueAtTime(volume/partial,now+.006)
      env.gain.exponentialRampToValueAtTime(.00001,now+.44/Math.sqrt(partial))
      osc.connect(env);env.connect(this.sfx!)
      osc.start();osc.stop(now+.48)
    }
  }
  deal(){
    for(let i=0;i<3;i++)this.play('paper',.15,1.25+i*.12,i*.057)
  }
  resolve(b:Battle){
    const has=(k:string)=>b.effects.some(e=>e.kind===k)
    if(has('cast'))this.play('paper',.32,1.53)
    if(has('wind')||has('move'))this.play('wind',.41,1.12)
    if(has('spark'))this.play('bolt',.47)
    if(has('blast'))this.play('fire',.59)
    if(has('perfect')||has('stun')||has('block')||has('attack'))this.play('steel',has('perfect')?.78:.28,has('perfect')?1.3:.89)
    if(has('rune')||has('trigger'))this.play('sigil',has('trigger')?.68:.39,has('trigger')?1.02:1.38)
    if(has('fall'))this.play('fracture',.64)
    if(has('gust')||has('rainline'))this.play('gust',.36,has('rainline')?1.45:.85)
    if(has('mirror'))this.play('reflect',.73)
    if(has('bell')||has('phase'))this.play('toll',.58,.92)
    if(has('draw'))this.deal()
    if(has('cast')||has('surge'))this.ring(has('surge')?11:b.chain)
  }
}
