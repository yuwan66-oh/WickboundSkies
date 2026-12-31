/** Continuous real-input sessions. The observation script measures draw submissions, never writes save data or game state. */
import {chromium,_electron,type Page,type Browser,type ElectronApplication} from 'playwright'
import {preview} from 'vite'
import {existsSync,writeFileSync,mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {strict as assert} from 'node:assert'
import {click,state,observe,info,report,scene,pathExe} from '../lab'
import {ready,journey,sync,point} from './ui'
import {advancePolicy} from './policy'
import {hero,type Command} from '../../src/sim'

const args=process.argv.slice(2)
const name=args[0]||'run'
const seconds=Number(args[1]||1800)
const width=Number(args[2]||1280),height=Math.round(width*9/16)
const native=args.includes('--native')
const dir=report+'/sessions'
mkdirSync(dir,{recursive:true})
const path=dir+'/'+name+'.json'
if(existsSync(path))throw Error('会话报告已存在')
const record:any={type:native?'Electron':'Edge',width,height,duration:seconds,complete:false,rooms:[],memory:[],runs:[]}
const write=()=>writeFileSync(path,JSON.stringify(record,null,2))
const source=native?resolve(pathExe,'../resources/app.asar'):resolve(args[3]||'dist','index.html')
const hash=()=>createHash('sha256').update(readFileSync(source)).digest('hex')
record.sha256=hash();record.startedUTC=new Date().toISOString()
const watcher=String.raw`(()=>{
  const state={frames:[],marks:[],all:[],pending:0,draws:0,count:0,now:'',start:performance.now(),starts:[],longTasks:[]}
  window.__observation=state
  const gl=WebGL2RenderingContext.prototype
  for(const method of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
    const fn=gl[method]
    gl[method]=function(...args){
      if(state.pending&&document.getElementById('frame')?.dataset.scene==='battle'){
         state.starts.push(performance.now()-state.pending);state.pending=0
      }
      state.draws++
      return fn.apply(this,args)
    }
  }
  const ob=new PerformanceObserver(list=>list.getEntries().forEach(x=>state.longTasks.push({ms:x.duration,at:Math.round(x.startTime)})))
  try{ob.observe({type:'longtask',buffered:true})}catch{}
  document.addEventListener('pointerdown',e=>{
    if(e.target.closest('[data-do=enter]'))state.pending=performance.now()
  },true)
  let prev,prior,count=0,scene
  const tick=t=>{
    const current=document.getElementById('frame')?.dataset.scene
    if(prev&&current==='battle'&&scene===current)state.marks.push(t-prev)
    if(current==='battle'&&state.draws>count){
      if(prior&&current===scene)state.frames.push(t-prior)
      prior=t
    }
    if(current!=='battle')prior=0
    if(prev)state.all.push(t-prev)
    scene=current;prev=t;count=state.draws
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})()`
const stats=(d:number[])=>{
 const sorted=d.slice().sort((a,b)=>a-b),n=d.length
 const pct=(q:number)=>+(sorted[Math.ceil(n*q)-1]??0).toFixed(3)
 const total=d.reduce((a,b)=>a+b,0)
 return {samples:n,seconds:+(total/1000).toFixed(3),fps:n?+(1000*n/total).toFixed(2):0,p50:pct(.5),p95:pct(.95),p99:pct(.99),over33:d.filter(q=>q>33).length,over50:d.filter(q=>q>50).length,max:pct(1)}
}
let app:Browser|ElectronApplication,page:Page,sv:Awaited<ReturnType<typeof preview>>|undefined
const flags=['--enable-precise-memory-info','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']
if(!native){
 sv=await preview({build:{outDir:args[3]||'dist'},preview:{port:4293,host:'127.0.0.1'}})
 app=await chromium.launch({channel:'msedge',headless:true,args:flags})
 page=await app.newPage({viewport:{width,height}})
 await page.addInitScript(watcher)
}else{
 app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp/v1','soak-')),...flags]})
 page=await app.firstWindow()
 record.windowAttempts=[]
 // Windows may round non-client borders by one DIP at 200% scaling. Measure
 // the actual CSS client size and correct the native bounds before sampling.
 let request=[width,height]
 for(let j=0;j<3;j++){
   await app.evaluate(({BrowserWindow},[w,h])=>{BrowserWindow.getAllWindows()[0].setContentSize(w,h)},request)
   await page.waitForTimeout(180)
   const measured=await page.evaluate(()=>[innerWidth,innerHeight])
   record.windowAttempts.push({request,measured})
   if(measured[0]===width&&measured[1]===height)break
   request=[request[0]+width-measured[0],request[1]+height-measured[1]]
 }
 await page.addInitScript(watcher)
}
const o=observe(page);record.observe=o
const draws:number[]=[],raf:number[]=[],all:number[]=[],load:number[]=[]
const begin=Date.now()
const elapsed=()=>+((Date.now()-begin)/1000).toFixed(2)
const cdp=await page.context().newCDPSession(page)
const sample=async()=>{
 const heap=await cdp.send('Runtime.getHeapUsage')
 const dom=await cdp.send('Memory.getDOMCounters')
 const visible=await page.evaluate(()=>document.visibilityState)
 const desktop='firstWindow' in app?await app.evaluate(({app})=>{
   const tasks=app.getAppMetrics()
   return {
      processes:tasks.length,
      workingMiB:tasks.reduce((a,m)=>a+m.memory.workingSetSize,0)/1024,
      privateMiB:tasks.reduce((a,m)=>a+(m.memory.privateBytes||0),0)/1024
   }
 }):undefined
 record.memory.push({at:elapsed(),visible,...heap,...dom,desktop})
}
let action=0,room:any
const flushed=async()=>{
 const data=await page.evaluate<{frames:number[];marks:number[];all:number[];draws:number;starts:number[];longTasks:unknown[]}>('(()=>{const z=window.__observation;let r={};for(const k of ["frames","marks","starts","all","longTasks"]){r[k]=z[k];z[k]=[]}r.draws=z.draws;z.draws=0;return r})()')
 all.push(...data.all);draws.push(...data.frames);raf.push(...data.marks);load.push(...data.starts)
 if(room)record.rooms.push({...room,until:elapsed(),initialMs:data.starts.map((x:number)=>+x.toFixed(2)),gl:stats(data.frames),raf:stats(data.marks),longTasks:data.longTasks,calls:data.draws})
 room=null
 await sample()
 record.elapsed=elapsed();record.actions=action
 write()
}
try{
 if(sv)await page.goto(sv.resolvedUrls!.local[0]);else await page.reload()
 await ready(page,'hub')
 record.host=await info(page)
 assert.deepEqual([record.host.width,record.host.height],[width,height],'unexpected client size')
 record.initialReadyMs=Date.now()-begin
 await sample()
 console.log('startup',record.host.renderer,record.initialReadyMs)
 const roles=[2,0,1]
 for(let attempt=0;elapsed()<seconds;attempt++){
   const role=roles[attempt%3],seed=170+Math.floor(attempt/3)*23+role
   const s=await journey(page,role,seed)
   const r=s.game!,bot={rng:seed}
   const run:any={role,seed,begin:elapsed(),actions:0}
   record.runs.push(run)
   let prev=-1
   for(let k=0;k<1400&&!['victory','defeat'].includes(r.stage);k++){
     const cmd=advancePolicy(r,'navigator',attempt%2===1,bot,true)
     if(r.stage==='battle'&&cmd[0]==='play'){
       const p=await point(page,cmd[2]!)
       await page.mouse.move(p.x,p.y,{steps:5})
       await page.waitForTimeout(seconds<120?30:230)
     }
     const from=r.stage
     await sync(page,s,cmd)
     action++;run.actions++
     if(from!=='battle'&&r.stage==='battle'){
       room={at:elapsed(),role,seed,chapter:r.act,node:r.battle!.node,type:r.battle!.room,hp:r.hp}
     }
     if(from==='battle'&&r.stage!=='battle'){
       room.turns=r.battle!.turn;room.endHP=r.hp;await flushed()
     }
     if(Math.floor(elapsed()/60)>prev){prev=Math.floor(elapsed()/60);console.log(name,elapsed(),action,record.rooms.length,r.act,r.stage);await sample();write()}
     if(elapsed()>=seconds){
       if(room)room.partial=true
       break
     }
     await page.waitForTimeout(seconds<120?14:r.stage==='battle'?1840:510)
   }
   run.finalStage=r.stage;run.end=elapsed()
   if(elapsed()>=seconds)break
   if(r.stage==='victory')await click(page,'bank')
   await click(page,'home');await ready(page,'hub')
 }
 await flushed()
 record.gl=stats(draws);record.raf=stats(raf);record.frameIntervalsWithMenus=stats(all)
 record.initial={ms:load[0],avgMs:load.reduce((a,b)=>a+b,0)/load.length,warm:stats(load.slice(1))}
 record.heapMiB={first:record.memory[0].usedSize/2**20,peak:Math.max(...record.memory.map((q:any)=>q.usedSize))/2**20,last:record.memory.at(-1).usedSize/2**20}
 assert.equal(o.errors.length,0,JSON.stringify(o));assert.deepEqual(o.outside,[])
 assert.ok(record.elapsed>=seconds&&load.length&&draws.length)
 record.finishedUTC=new Date().toISOString()
 assert.equal(record.sha256,hash(),'Session binary changed')
 assert.ok(record.memory.every((q:any)=>q.visible==='visible'),'Window was hidden during measurement')
 record.complete=true
 console.log('done',record.elapsed,record.gl,record.heapMiB,record.initial)
}catch(e){record.failure=String(e);throw e}
finally{write();await app.close();await sv?.close()}
