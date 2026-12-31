import {chromium} from 'playwright'
import {preview} from 'vite'
import {writeFileSync} from 'node:fs'
import {click,info,observe,report} from '../lab'
import {ready} from './ui'
const args=process.argv.slice(2)
const tag=args[0]??'gpu-a'
const sv=await preview({preview:{port:4937,host:'127.0.0.1'}})
const data:any={}
const run=async(mode:string)=>{
 const app=await chromium.launch({channel:'msedge',headless:true})
 const p=await app.newPage({viewport:{width:1280,height:720}})
 const trace:any[]=[]
 const dev=await p.context().newCDPSession(p)
 const css:Record<string,string>={
   normal:'',
   canvas:'#world[hidden]{display:block!important}#world{transform:translateZ(0);will-change:transform}#frame[data-scene="map"] #world{z-index:2;opacity:.008;pointer-events:none}',
   ui:'#frame[data-scene="battle"] #ui{visibility:hidden!important}',
   flat:'.hand .card *, .battle button,.battle *{filter:none!important;box-shadow:none!important;text-shadow:none!important;mix-blend-mode:normal!important;animation:none!important}',
   plain:'.hand .card .foil,.hand .card .art,.hand .card .frame{display:none!important}',
   gpu:'#world{display:none!important}',
   hidden:'#ui .battle,#world{visibility:hidden!important}',
   hand:'.hand{display:none!important}'
 }
 try{
   await p.goto(sv.resolvedUrls!.local[0])
   await ready(p,'hub')
   if(css[mode])await p.addStyleTag({content:css[mode]})
   await p.evaluate(`(()=>{
     const steps=window.__steps=[]
     document.addEventListener('click',e=>{if(e.target.closest('[data-do=enter]')){window.__start=performance.now();performance.mark("gate-open")}},true)
     const tick=t=>{steps.push(t);requestAnimationFrame(tick)}
     requestAnimationFrame(tick)
   })()`)
   await click(p,'start');await ready(p,'map')
   await p.waitForTimeout(540)
   const capture=args.includes('--trace')
   if(capture){
     dev.on('Tracing.dataCollected',e=>trace.push(...e.value))
     await dev.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,gpu,cc,disabled-by-default-devtools.timeline.frame',transferMode:'ReportEvents'})
   }
   await click(p,'enter')
   await ready(p,'battle')
   await p.waitForTimeout(840)
   const t=await p.evaluate('window.__steps.map(t=>t-window.__start)') as number[]
   const index=t.findIndex(x=>x>0)
   const gaps=t.slice(index,index+25).map((v,i)=>+(v-t[i+index-1]).toFixed(1))
   data[mode]={gaps,max:Math.max(...gaps)}
   console.log(mode,data[mode].max,gaps.slice(0,9).join(' '))
   if(capture){
     const done=new Promise<void>(resolve=>dev.once('Tracing.tracingComplete',()=>resolve()))
     await dev.send('Tracing.end');await done
     const start=trace.find(x=>x.name==='gate-open').ts
     data[mode].events=trace.filter(x=>x.dur>1500&&x.ts>=start-10000).map(x=>[x.tid,+((x.ts-start)/1000).toFixed(3),x.name,+(x.dur/1000).toFixed(3),x.args?.data?.type||x.args?.data?.url])
     console.log(data[mode].events.filter((x:any)=>x[3]>22).slice(0,20))
   }
 }finally{await app.close()}
}
try{
 for(const key of (args[1]||'normal,canvas,flat,gpu,hand,ui').split(','))await run(key)
}finally{writeFileSync(report+'/'+tag+'.json',JSON.stringify(data,null,2));await sv.close()}
