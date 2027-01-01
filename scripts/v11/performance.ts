/** Measure real WebGL submissions with unmodified rAF and presentation clocks.
 * Count the gap containing input and the return to the first normal frame.
 * No screenshots, CDP polling, save I/O by the harness or animation seeks
 * within the observed interval. */
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {performance} from 'node:perf_hooks'
import {launch,native,platform,record,inject} from './session'
import {point,ready} from '../v1/ui'
import {info,state,pathExe} from '../lab'
import {checkpoint,subset,authoring} from './sequences'
import {encode,perform} from '../../src/sim'
const sample=process.argv.includes('--sample')
const quick=process.argv.includes('--quick')
const rawNames=process.argv.find(z=>z.startsWith('--names='))?.slice(8)
const names=rawNames?.split(',')??(quick?['cast-35','cast-22','cast-6','cast-47','surge-0','seal-0','seal-3']:
 [...(sample?subset:authoring).map(i=>'cast-'+i),'surge-0','surge-1','surge-2','seal-0','seal-1','seal-2','seal-3'])
const source=native?resolve(pathExe,'../resources/app.asar'):'dist/index.html'
const requests=Number(process.argv.find(z=>z.startsWith('--repeat='))?.slice(9)??1)
const start=performance.now()
const {page,checks,end}=await launch(1600,900)
const file=process.argv.find(z=>z.startsWith('--label='))?.slice(8)??(quick?'burst-demo':'burst')
const results:any={checks,sha256:createHash('sha256').update(readFileSync(source)).digest('hex'),utc:new Date().toISOString(),sessions:[]}
const observer=String.raw`(()=>{
 const canvas=document.querySelector('#world canvas')
 const gl=canvas.getContext('webgl2')
 const data=window.__tr={list:[],long:[],prime:canvas.dataset.prime,warm:canvas.dataset.warm,fence:canvas.dataset.fence,
 trigger:0,first:0,started:0,ended:0,draws:0,links:0,compile:0,assets:0,batches:0}
 let count=0
 for(const method of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','linkProgram','compileShader','texImage2D','texSubImage2D']){
   const original=gl[method]
   gl[method]=function(...args){
     if(method.startsWith('draw')){
       count++
       if(data.trigger&&!data.ended){
         if(!data.first)data.first=performance.now()
         data.draws++
       }
     }else if(data.trigger&&!data.ended){
       if(method==='linkProgram')data.links++
       else if(method==='compileShader')data.compile++
       else if(args.some(x=>x instanceof HTMLImageElement||x instanceof ImageBitmap))data.assets++
     }
     return original.apply(this,args)
   }
 }
 try{new PerformanceObserver(list=>{for(const e of list.getEntries())if(data.trigger&&e.startTime+e.duration>data.trigger&&(!data.ended||e.startTime<data.ended))data.long.push(e.duration)}).observe({type:'longtask'})}catch{}
 const trace=key=>{if(data.trigger&&!data.first)(data.schedule??=[]).push([key,+(performance.now()-data.trigger).toFixed(2)])}
 const saved=Storage.prototype.setItem
 Storage.prototype.setItem=function(...args){
   trace('save')
   const v=saved.apply(this,args)
   trace('written')
   return v
 }
 const html=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML')
 Object.defineProperty(Element.prototype,'innerHTML',{...html,set(value){
   const hud=this.id==='ui'
   if(hud)trace('board')
   html.set.call(this,value)
   if(hud)trace('hud')
 }})
 window.addEventListener('pointerdown',()=>trace('input'))
 window.addEventListener('keydown',()=>trace('key'))
 const frame=()=>{trace('raf');if(!data.first)requestAnimationFrame(frame)}
 requestAnimationFrame(frame)
 const trigger=()=>{if(!data.trigger)data.trigger=performance.now()}
 document.addEventListener('pointerdown',trigger,{capture:true,once:true})
 document.addEventListener('keydown',trigger,{capture:true,once:true})
 let last=0
 const track=t=>{
   if(count!==last){
     const on=!!canvas.dataset.duration
     const now=performance.now()
     if(on&&data.trigger&&!data.started){
       data.label={...canvas.dataset};data.started=now
     }
     if(!on&&data.started&&!data.ended)data.ended=now
     data.list.push([t,now,count-last,on?1:0])
     last=count
   }
   if(!data.ended)requestAnimationFrame(track)
 }
 requestAnimationFrame(track)
})()`
function summarize(times:number[]){
 const sorted=[...times].sort((a,b)=>a-b),n=sorted.length
 const total=times.reduce((s,x)=>s+x,0)
 const quant=(q:number)=>+(sorted[Math.ceil(q*n)-1]??0).toFixed(2)
 return {n,seconds:+(total/1000).toFixed(3),fps:+(1000*n/total).toFixed(2),median:quant(.5),p95:quant(.95),p99:quant(.99),max:quant(1),over16_8:times.filter(t=>t>16.8).length,over33:times.filter(t=>t>33).length,over50:times.filter(t=>t>50).length}
}
const draws:number[]=[],before:number[]=[],first:number[]=[],wall:number[]=[]
try{
 await ready(page,'hub');results.device=await info(page)
 results.bootMs=Math.round(performance.now()-start)
 for(let r=0;r<requests;r++)for(const name of names){
   const {s,cmd}=checkpoint(name)
   await inject(page,s)
   await page.waitForTimeout(226)
   const [op,i=-1,p=-1]=cmd
   if(op==='play'){
     await page.mouse.move(57,278)
     await page.keyboard.press(String(i+1))
     const pt=await point(page,p)
     await page.mouse.move(pt.x,pt.y,{steps:3})
   }else await page.keyboard.press('Alt')
   await page.evaluate(observer)
   await page.waitForTimeout(468)
   if(op==='play'){await page.mouse.down();await page.mouse.up()}
   else await page.keyboard.press(op==='surge'?'q':'e')
   await page.waitForTimeout(850)
   const trace=await page.evaluate<any>('window.__tr')
   assert.ok(perform(s,cmd))
   assert.equal(encode(await state(page)),encode(s))
   const list=trace.list as [number,number,number,number][]
   const j=list.findIndex(row=>row[1]>=trace.trigger)
   assert.ok(trace.trigger&&trace.first&&trace.ended&&j>1&&list.length>j+4,name+JSON.stringify(trace))
   const deltas=(k:number)=>list.slice(1).map((row,i)=>row[k]-list[i][k])
   const t=deltas(0),pre=t.slice(0,j-1),burst=t.slice(j-1)
   draws.push(...burst);before.push(...pre)
   wall.push(...deltas(1).slice(j-1))
   const startMs=trace.first-trace.trigger
   first.push(startMs)
   results.sessions.push({name,r,act:s.game!.act,j,pre:summarize(pre),burst:summarize(burst),inputToFirst:+startMs.toFixed(2),trace})
   console.log(name,'fps',summarize(burst).fps,'max',summarize(burst).max,'latency',startMs.toFixed(1),'ms','links',trace.links,'assets',trace.assets)
   if(quick||rawNames)console.log(JSON.stringify(trace.schedule))
   assert.equal(trace.compile+trace.links,0,'在特效中编译了新着色器')
   assert.equal(trace.fence,'ready')
   assert.ok(+trace.warm>=64)
 }
 const sum=(name:string)=>results.sessions.reduce((s:number,z:any)=>s+z.trace[name],0)
 Object.assign(results,{baseline:summarize(before),during:summarize(draws),wall:summarize(wall),firstDraw:{...summarize(first),fps:undefined},links:sum('links'),compiled:sum('compile'),drawCalls:sum('draws'),uploads:sum('assets'),
  longTasks:results.sessions.flatMap((v:any)=>v.trace.long),elapsedMs:Math.round(performance.now()-start)})
 assert.deepEqual(checks,{errors:[],warnings:[],outside:[]})
 results.passed=true
 console.log('PASS',platform,results.sessions.length,results.during,results.firstDraw)
}finally{record(file,results);await end()}
