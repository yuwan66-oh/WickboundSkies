import type {Battle, Save, Settings} from '../sim'
import {identify,signatures} from './director'

const levels={hub:.89,rest:.52,boss:.20,battle:.51,surge:.23,rain:.59,bells:.52,caldera:.53,dawnwyrm:.54,aftersky:.7,pressure:.26,drizzle:.61,coals:.5,pines:.44}
const fx=['fire','paper','bolt','wind','steel','chest','sigil','gust','fracture','reflect','toll','thunder'] as const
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
  private variation?:AudioBuffer
  private surgeVoice?:{voice:AudioBufferSourceNode;gain:GainNode}
  private rising=false
  private current?:string
  private settings:Settings
  private active:Music[]=['hub','pines']
  constructor(settings:Settings){this.settings=settings}
  private device?:AudioContext
  // Device negotiation is synchronous on some Windows audio drivers.
  // Reserve a silent context while the loading screen is still active.
  // No media source is connected or started before a player gesture.
  primeDevice(){
    if(this.ctx||this.device||typeof AudioContext==='undefined')return
    try{
      const ac=this.device=new AudioContext()
      if(ac.state==='running')void ac.suspend().catch(()=>{})
    }catch{ /* A gesture can retry on devices that require one. */ }
  }
  unlock(){
    if(this.ctx){if(this.ctx.state==='suspended')void this.ctx.resume();return}
    const ac=this.ctx=this.device??new AudioContext()
    this.device=undefined
    if(ac.state==='suspended')void ac.resume()
    const master=this.master=ac.createGain()
    const bus=this.music=ac.createGain()
    this.sfx=ac.createGain();this.sfx.connect(master)
    this.ambience=ac.createGain();this.ambience.connect(master)
    const limiter=ac.createDynamicsCompressor()
    limiter.threshold.value=-9;limiter.knee.value=8;limiter.ratio.value=7
    master.connect(limiter);limiter.connect(ac.destination);bus.connect(master)
    this.apply()
    // A ready-to-start buffer avoids opening or seeking a media element on Q.
    void fetch('./music/tempest.mp3').then(r=>r.arrayBuffer()).then(raw=>ac.decodeAudioData(raw)).then(buffer=>{
      this.variation=buffer;this.accent()
    })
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
    this.rising=!!b?.surge
    this.active=[main,air]
    if(b&&b.phase2&&!b.surge)this.active.push('pressure')
    this.mix()
  }
  private accent(){
    const ac=this.ctx
    if(!ac||!this.variation)return
    const live=this.surgeVoice
    if(live&&!this.rising){
      live.gain.gain.setTargetAtTime(0,ac.currentTime,.068)
      live.voice.stop(ac.currentTime+.38);this.surgeVoice=undefined
    }else if(!live&&this.rising){
      const voice=ac.createBufferSource(),gain=ac.createGain()
      voice.buffer=this.variation;voice.loop=true;gain.gain.value=0
      voice.connect(gain);gain.connect(this.music!)
      gain.gain.setTargetAtTime(.61,ac.currentTime,.017)
      voice.start();this.surgeVoice={voice,gain}
    }
  }
  private mix(){
    this.accent()
    const key=this.active.join('/')+Number(this.rising)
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
    const fast=this.rising?.032:.21
    for(const [id,{element,gain}] of this.tracks){
      const active=this.active.includes(id)
      if(active)void element.play().catch(()=>{this.current=undefined})
      else setTimeout(()=>{if(!this.active.includes(id))element.pause()},1800)
      gain.gain.setTargetAtTime(active?levels[id]*(this.rising&&this.active[0]===id?.19:1):0,ac.currentTime,fast)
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
    const special=signatures[identify(b.effects)]
    const ms=this.settings.reduced?0:(special?.impact??0)*(this.settings.fast?.46:1)/1000
    if(has('surge')){this.play('gust',.59,1.51);this.play('toll',.37,1.22,.056)}
    if(special?.school==='thunder'){
      this.play('thunder',.85,.91,Math.max(0,ms-.060));this.play('bolt',.48,1.07,ms)
    }else if(special?.school==='flame'){
      this.play('gust',.38,1.35)
      this.play(special.form==='amber'?'paper':'fire',.73,.82,ms)
    }else if(special?.school==='blade'){
      this.play('wind',.43,1.35);this.play('steel',.52,1.28,ms)
    }else if(special?.school==='seal'){
      this.play('sigil',.58,1.22)
      const count=Math.min(5,Math.max(2,b.effects.filter(e=>e.kind==='trigger').length))
      for(let i=0;i<count;i++)this.play('toll',.24,1.2+i*.18,ms+i*(this.settings.fast?.025:.054))
    }
    if(b.effects.some(e=>e.kind==='kill'&&['king','regent','dragon','bell'].includes(e.msg!)||e.kind==='hit'&&(e.value||0)>=200))this.play('fracture',.48,.86,ms)
    if(has('device'))this.play('toll',.41,1.61,ms)
    if(has('cast'))this.play('paper',.32,1.53)
    if(special?.school!=='blade'&&(has('wind')||has('move')))this.play('wind',.41,1.12)
    if(special?.school!=='thunder'&&has('spark'))this.play('bolt',.47)
    if(special?.school!=='flame'&&has('blast'))this.play('fire',.59)
    if(has('perfect')||has('stun')||has('block')||has('attack'))this.play('steel',has('perfect')?.78:.28,has('perfect')?1.3:.89)
    if(special?.school!=='seal'&&(has('rune')||has('trigger')))this.play('sigil',has('trigger')?.68:.39,has('trigger')?1.02:1.38)
    if(has('fall'))this.play('fracture',.64)
    if(has('gust')||has('rainline'))this.play('gust',.36,has('rainline')?1.45:.85)
    if(has('mirror'))this.play('reflect',.73)
    if(has('bell')||has('phase'))this.play('toll',.58,.92)
    if(has('draw'))this.deal()
    if(has('cast')||has('surge'))this.ring(has('surge')?11:b.chain)
  }
}
