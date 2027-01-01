import {bells,cards,king,warded,type Battle,type Fx} from '../sim'

export type School='thunder'|'flame'|'blade'|'seal'
export type Signature={school:School;duration:number;impact:number;form:string}
const spell=(school:School,duration:number,impact:number,form:string):Signature=>({school,duration,impact,form})
// Form selects a separate emitter pattern. The impact clock is milliseconds,
// independent of simulation steps and frame rate.
export const signatures:Partial<Record<number,Signature>>={
  35:spell('thunder',620,160,'judgment'),
  11:spell('thunder',590,160,'tempest'),
   2:spell('thunder',465,160,'fork'),
  22:spell('flame',630,182,'comet'),
  17:spell('flame',550,142,'phoenix'),
  13:spell('flame',475,125,'lotus'),
  12:spell('flame',420,118,'amber'),
   6:spell('blade',510,143,'pierce'),
  34:spell('blade',550,152,'divide'),
   9:spell('blade',465,130,'swallow'),
   0:spell('blade',405,113,'crescent'),
  47:spell('seal',640,213,'destiny'),
  65:spell('seal',540,170,'paper'),
  26:spell('seal',535,162,'cage'),
  61:spell('seal',480,134,'orbit'),
   4:spell('blade',385,120,'parry'),
  23:spell('flame',590,156,'sun'),
  44:spell('flame',550,155,'dragon'),
  45:spell('blade',510,135,'coin'),
  46:spell('seal',530,145,'mountain'),
  71:spell('seal',595,170,'universe'),
  77:spell('flame',590,172,'eclipse'),
  80:spell('thunder',575,160,'raft'),
  83:spell('flame',600,165,'dawn'),
  84:spell('blade',440,110,'pinwheel'),
  85:spell('thunder',455,160,'tip'),
  86:spell('blade',610,143,'autumn'),
  87:spell('flame',455,119,'kiln'),
  88:spell('flame',485,118,'firefly'),
  89:spell('thunder',620,160,'drake'),
  90:spell('seal',450,120,'chime'),
  91:spell('seal',485,165,'thunderseal'),
  92:spell('seal',640,200,'solstice')
}
export type Highlight='碎钟'|'破阵'|'千钧'|'绝杀'
export type Prior={ward:boolean;shielded:boolean}
export const prior=(b:Battle):Prior=>({ward:!!warded(b),shielded:b.room==='boss'&&b.act===2&&bells(b).some(u=>!u.stun)})
export function identify(events:Fx[]){
 const c=events[0]
 if(c?.kind!=='cast')return -1
 return c.code==null?cards.findIndex(v=>v.name===c.msg?.replace(/\+$/,'')):c.code%100
}
export function highlight(b:Battle,previous?:Prior):Highlight|undefined{
 if(b.room==='boss'&&b.effects.some(e=>e.kind==='kill'&&['king','regent','dragon'].includes(e.msg!)))return '绝杀'
 if(b.act===2&&b.room==='boss'&&b.effects.some(e=>e.kind==='kill'&&e.msg==='bell')&&!bells(b).length)return '碎钟'
 if(previous?.ward&&!warded(b)||previous?.shielded&&king(b)?.hp&&!bells(b).some(u=>!u.stun))return '破阵'
 if(b.effects.some(e=>e.kind==='hit'&&!e.ally&&e.target!=='keg'&&(e.value??0)>=200))return '千钧'
}
export const cutDuration=450
export const bladeStop=55
export const climaxStop=120
export function timing(s:Signature|undefined,cut:boolean,stamp:Highlight|undefined,fast:boolean,reduced:boolean){
 const pause=reduced?0:stamp?climaxStop:s?.school==='blade'?bladeStop:0
 const length=cut?cutDuration:Math.max(s?.duration??0,stamp?560:0)
 const impact=s?.impact??(cut?0:105)
 const rate=fast?.46:1
 // Compress the decay to accommodate the pause. A finisher replaces the
 // normal sword pause, never stacking two long freezes.
 const recover=length-impact-pause
 const clock=(elapsed:number)=>{
    const t=Math.max(0,elapsed/rate)
    if(t<impact||!pause||recover<=0)return t
    const slow=stamp?.055:0
    const held=impact+Math.min(pause,t-impact)*slow
    return t<=impact+pause?held:held+(t-impact-pause)*(length-held)/recover
 }
 return {length,impact,pause,duration:Math.round(length*rate),rate,clock}
}
