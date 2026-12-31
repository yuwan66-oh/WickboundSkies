import {strict as assert} from 'node:assert'
import type {Page} from 'playwright'

/** Observe Web Audio on a parallel, unconnected analyser branch. Do not set any
 * volume, replace audio buffers, play media or call into application state. */
export async function listen(page:Page){
  await page.evaluate(`(()=>{
    if(globalThis.__audioQA)return
    const native=AudioNode.prototype.connect
    const tap=globalThis.__audioQA={tracks:[],effects:[],tones:[],analyser:null}
    AudioNode.prototype.connect=function(...args){
      const ret=native.apply(this,args)
      if(args[0] instanceof AudioDestinationNode){
        tap.analyser=this.context.createAnalyser()
        tap.analyser.fftSize=2048
        native.call(this,tap.analyser)
      }
      if(this instanceof MediaElementAudioSourceNode){
        const stream=this.context.createAnalyser()
        stream.fftSize=2048
        native.call(this,stream)
        tap.tracks.push({element:this.mediaElement,stream})
      }
      if(this instanceof AudioBufferSourceNode)tap.effects.push(this.buffer?.duration||0)
      if(this instanceof OscillatorNode)tap.tones.push(+this.frequency.value.toFixed(1))
      return ret
    }
  })()`)
}

export type Checkpoint={context:string;hz:number;peak:number;music:{name:string;peak:number;time:number;duration:number;state:number;error?:string;paused:boolean}[];sfx:number[];tones:number}
export async function audioState(page:Page,ms=200):Promise<Checkpoint>{
  return page.evaluate(`(async()=>{
    const tap=globalThis.__audioQA,a=tap?.analyser
    if(!a)throw Error('No Web Audio output was observed')
    const wave=new Float32Array(a.fftSize)
    function sample(node){
      node.getFloatTimeDomainData(wave)
      return Math.max(...wave,-Math.min(...wave))
    }
    let peak=0,end=performance.now()+${ms}
    const peaks=tap.tracks.map(()=>0)
    do{
      peak=Math.max(peak,sample(a))
      tap.tracks.forEach((tr,i)=>peaks[i]=Math.max(peaks[i],sample(tr.stream)))
      await new Promise(r=>setTimeout(r,20))
    }while(performance.now()<end)
    return {context:a.context.state,hz:a.context.sampleRate,peak:+peak.toFixed(6),music:tap.tracks.map(({element:m},i)=>({
       name:m.src.split('/').pop().split('.')[0],peak:+peaks[i].toFixed(6),time:+m.currentTime.toFixed(2),
       duration:+m.duration.toFixed(2),state:m.readyState,error:m.error?.message,paused:m.paused
    })),sfx:[...new Set(tap.effects.map(x=>+x.toFixed(3)))],tones:tap.tones.length}
  })()`)
}
export async function verifyMusic(page:Page,track:string,muted=false){
  await page.waitForTimeout(muted?720:690)
  const r=await audioState(page,340)
  const playing=r.music.find(t=>t.name===track)
  assert.equal(r.context,'running')
  assert.ok(playing&&!playing.paused&&playing.time>0&&!playing.error&&playing.peak>0.00001,'No source measured on '+track+' '+JSON.stringify(r))
  if(muted)assert.ok(r.peak<0.00001,'mute '+JSON.stringify(r))
  else assert.ok(r.peak>0.0001,'silence '+JSON.stringify(r))
  return r
}
