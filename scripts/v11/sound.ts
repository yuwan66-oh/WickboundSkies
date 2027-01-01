/** Observe named WebAudio sources and their actual scheduling on the Q key
 * and the clash frames. Listening is passive, after the game's compressor. */
import {strict as assert} from 'node:assert'
import {launch,inject,record,platform} from './session'
import {ready,point} from '../v1/ui'
import {checkpoint} from './sequences'
import {listen,audioState} from '../soundcheck'
import {state} from '../lab'
import {perform,encode} from '../../src/sim'
const {page,checks,end}=await launch()
const stages=['surge-0','surge-1','surge-2','cast-35','cast-22','cast-6','cast-47','seal-0','seal-3']
const log:any={samples:[],checks}
try{
 await ready(page,'hub')
 await page.addInitScript(`(()=>{
   const data=window.__sound={calls:[],loaded:[],input:0}
   const seen=new WeakMap()
   const read=Response.prototype.arrayBuffer
   Response.prototype.arrayBuffer=async function(...args){
     const out=await read.apply(this,args)
     if(this.url.includes('/music/'))seen.set(out,this.url.split('/').pop())
     return out
   }
   const decode=BaseAudioContext.prototype.decodeAudioData
   BaseAudioContext.prototype.decodeAudioData=async function(buf,...args){
      const label=seen.get(buf)
      const info=await decode.call(this,buf,...args)
      if(label){data.loaded.push(label);seen.set(info,label)}
      return info
   }
   const play=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
      const delta=Math.max(0,(args[0]||0)-this.context.currentTime)
      data.calls.push({id:seen.get(this.buffer),delay:delta*1000,loop:this.loop,stamp:performance.now()-data.input})
      return play.apply(this,args)
   }
   const start=()=>{data.input=performance.now();data.calls=[]}
   window.addEventListener('pointerdown',start,true)
   window.addEventListener('keydown',start,true)
 })()`)
 for(const [i,key] of stages.entries()){
   const {s,cmd}=checkpoint(key)
   const [op,index=-1,p=-1]=cmd
   s.settings.music=op==='surge'?.7:0
   s.settings.sfx=op==='surge'?0:.8
   s.settings.ambience=0
   await inject(page,s)
   await listen(page)
   await page.keyboard.press('Alt')
   await page.waitForFunction(()=>(window as any).__sound.loaded.length===13)
   if(op==='surge')await page.keyboard.press('q')
   else{
    await page.mouse.move(60,250)
    await page.keyboard.press(String(index+1))
    const pos=await point(page,p)
    await page.mouse.move(pos.x,pos.y,{steps:4})
    await page.mouse.click(pos.x,pos.y)
   }
   const levels=await audioState(page,664)
   const data=await page.evaluate<any>('window.__sound')
   const ids=data.calls.map((a:any)=>a.id)
   const must=['tempest','tempest','tempest','thunder','fire','steel','sigil','fracture','fracture'][i]+'.mp3'
   console.log(key,must,levels.peak,ids.join(','))
   assert.ok(perform(s,cmd));assert.equal(encode(await state(page)),encode(s))
   assert.ok(ids.includes(must)&&levels.peak>.00005)
   const chosen=data.calls.find((v:any)=>v.id===must)
   if(op==='surge')assert.ok(chosen.loop&&chosen.delay===0)
   if(key==='cast-35')assert.ok(Math.abs(chosen.delay-100)<5)
   log.samples.push({key,required:must,levels,...data})
 }
 assert.deepEqual(checks,{errors:[],warnings:[],outside:[]})
 log.passed=true
 console.log('PASS',platform,log.samples.length)
}finally{record('special-audio',log);await end()}
