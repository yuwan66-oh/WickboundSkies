/** First room and full-board cost on the public programs.
 * All statistics are in view time, keyed by consecutive rAF timestamps with
 * at least one real WebGL draw. No CSS overrides, seeks, paused clocks, or
 * screenshots while the counters are armed. */
import {chromium,_electron,type Page,type Browser,type ElectronApplication} from 'playwright'
import {strict as assert} from 'node:assert'
import {once} from 'node:events'
import type {Server} from 'node:http'
import {readFileSync} from 'node:fs'
import {performance} from 'node:perf_hooks'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {info,observe,pathExe,state,click} from '../lab'
import {native,platform,tmp,discard,inject,record} from '../v11/session'
import {point,ready} from '../v1/ui'
import {count,takes,restore,digest} from './frames'
import {encode,perform} from '../../src/sim'

const shots=takes()
const quick=process.argv.includes('--quick')
const sustained=process.argv.includes('--sustain')
const rounds=sustained?0:quick?1:6
const root=resolve('releases/v1.2/WickboundSkies-Web')
const checksum=digest(readFileSync(native?resolve(pathExe,'../resources/app.asar'):resolve(root,'dist/index.html')))
const result:any={platform,checksum,href:native?'unpacked win32 EXE':'loopback release serve.mjs',rounds,boots:[],samples:[],checks:[]}
const timed=String.raw`(()=>{
 const canvas=document.querySelector('#world canvas')
 const gl=canvas.getContext('webgl2')
 const start=()=>({draws:0,compile:0,link:0,pictures:0,canvases:0,field:0})
 const log=window.__measure={primed:{...canvas.dataset},idle:start(),live:start(),frames:[],tasks:[],at:0,first:0,done:0}
 let count=0,last=0,prev=null
 const tag=()=>log.at?(log.done?null:log.live):log.idle
 for(const k of ['drawArrays','drawElements','drawElementsInstanced','drawArraysInstanced','compileShader','linkProgram','texImage2D','texSubImage2D']){
   const fn=gl[k]
   gl[k]=function(...a){
      const z=tag()
      if(z){
        if(k.startsWith('draw')){
          z.draws++
          count++
          if(log.at&&!log.first)log.first=performance.now()
        }else if(k==='compileShader')z.compile++
        else if(k==='linkProgram')z.link++
        else if(a.some(x=>x instanceof HTMLImageElement||x instanceof ImageBitmap))z.pictures++
        else if(a.some(x=>x instanceof HTMLCanvasElement||x instanceof OffscreenCanvas))z.canvases++
        else if(a.some(x=>x instanceof Uint8Array&&x.length===324))z.field++
      }
      return fn.apply(this,a)
   }
 }
 new PerformanceObserver(list=>{
    for(const t of list.getEntries())if(log.at&&t.startTime+t.duration>log.at&&(!log.done||t.startTime<=log.done))log.tasks.push([t.startTime,t.duration])
 }).observe({type:'longtask'})
 const poll=t=>{
   const now=performance.now()
   if(log.at){
     const on=!!canvas.dataset.duration
     if(on&&!log.started){log.started=now;log.effect={...canvas.dataset}}
     if(!on&&log.started&&!log.ended)log.ended=now
     if(count>last)log.frames.push([t,now,count-last,+on])
     if(now-log.at>=log.duration&&count>last){
       log.done=now;log.final={...canvas.dataset}
       log.error=gl.getError()
       log.marks=Object.fromEntries(performance.getEntriesByType('mark').map(x=>[x.name,x.startTime]))
       return
     }
   }else prev=[t,now,count-last,0]
   last=count
   requestAnimationFrame(poll)
 }
 requestAnimationFrame(poll)
 window.__arm=(type,duration)=>{
   log.duration=duration
   const begin=()=>{
     if(log.at)return
     log.at=performance.now()
     log.prev=prev
     if(prev)log.frames.push(prev)
   }
   document.addEventListener(type,begin,{capture:true,once:true})
 }
})()`
function summarize(rows:number[]){
 assert.ok(rows.length)
 const sorted=rows.slice().sort((a,b)=>a-b),n=rows.length,total=rows.reduce((a,b)=>a+b,0)
 const q=(p:number)=>+sorted[Math.ceil(p*n)-1].toFixed(2)
 return {intervals:n,seconds:+(total/1000).toFixed(3),fps:+(n*1000/total).toFixed(2),p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),
   over16_8:rows.filter(x=>x>16.8).length,over33:rows.filter(x=>x>33.34).length,over50:rows.filter(x=>x>=50).length}
}
async function session(width:number,height:number){
 const start=performance.now()
 let server:Server|undefined,page:Page,app:ElectronApplication|Browser
 const dir=native?tmp('telemetry'):''
 if(native){
   app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+dir,'--force-device-scale-factor=1'],timeout:38000})
   page=await app.firstWindow()
   await app.evaluate(({BrowserWindow},[w,h])=>{
      const win=BrowserWindow.getAllWindows()[0]
      win.center();win.setContentSize(w,h)
   },[width,height])
 }else{
   const {serve}=await import(pathToFileURL(resolve(root,'serve.mjs')).href)
   server=serve(0)
   await once(server!,'listening')
   app=await chromium.launch({channel:'msedge',headless:true})
   page=await app.newPage({viewport:{width,height}})
 }
 const checks=observe(page)
 result.checks.push(checks)
 const close=async()=>{
   await app.close()
   if(server){
     server.closeAllConnections()
     await new Promise<void>((ok,fail)=>server!.close(err=>err?fail(err):ok()))
   }
   if(dir)discard(dir)
   assert.deepEqual(checks,{errors:[],warnings:[],outside:[]})
 }
 if(server){
   const at=server.address()
   assert.ok(at&&typeof at!=='string'&&at.address==='127.0.0.1')
   await page.goto('http://127.0.0.1:'+at.port+'/')
 }
 await ready(page,'hub')
 await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height])
 const bootMs=Math.round(performance.now()-start)
 const device=await info(page)
 assert.ok(device.webgl.startsWith('WebGL 2.0'))
 assert.deepEqual([device.width,device.height],[width,height])
 return {page,close,bootMs,device}
}
const arm=(page:Page,type:string,duration:number)=>page.evaluate(([k,n])=>(window as any).__arm(k,n),[type,duration])
const collect=async(page:Page,duration:number)=>{
 await page.waitForTimeout(duration+158)
 const log:any=await page.evaluate('window.__measure')
 assert.ok(log.at&&log.first&&log.prev&&log.done&&log.frames.length>20,'no submission')
 const frames:number[][]=log.frames
 const times=frames.slice(1).map((f,i)=>f[0]-frames[i][0])
 const wall=frames.slice(1).map((f,i)=>f[1]-frames[i][1])
 assert.equal(log.error,0)
 assert.equal(log.primed.fence,'ready')
 assert.equal(log.final.fence,'ready')
 assert.ok(+log.primed.warm>=122)
 assert.equal(log.live.compile+log.live.link,0,'compiled on a live board')
 assert.equal(log.live.pictures,0,'image upload during critical window')
 const first=+(log.first-log.at).toFixed(2)
 return {fps:summarize(times),wall:summarize(wall),inputToDraw:first,frameToFrame:times,timing:log}
}
const sessionId=(n:number)=>['御风客','提灯使','篆阵师'][n%3]
async function firstRoom(n:number){
 const {page,device,close,bootMs}=await session(n<3?1280:1920,n<3?720:1080)
 const role=n%3
 try{
   await page.evaluate(timed)
   await click(page,'role',role)
   await click(page,'settings')
   await page.locator('input[data-key="seed"]').fill(String(628920+n))
   await click(page,'close')
   await click(page,'start');await ready(page,'map')
   const seed=(await state(page)).game!.seed
   assert.equal(seed,628920+n)
   // First triplet uses the first actionable click. Second triplet lingers
   // on the route as a player would, without waiting on any test hooks.
   if(n>=3)await page.waitForTimeout(330)
   const duration=732
   await arm(page,'pointerdown',duration)
   await click(page,'enter',0)
   const data=await collect(page,duration)
   const {timing:trace}=data
   result.boots.push({role,seed,device,bootMs,...data})
   assert.equal(trace.final.scenery,'wen-zhong')
   assert.ok(trace.marks['lanterns-ready']>0)
   assert.ok(trace.marks['room-prepared']>0&&trace.marks['room-prepared']<=trace.at)
   assert.ok(trace.marks['room-revealed']>=trace.at)
   assert.equal(trace.idle.compile+trace.idle.link,0,'new programs during route preview')
   assert.equal((await state(page)).game?.stage,'battle')
   console.log('room',n,sessionId(n),data.inputToDraw,data.fps.fps,data.fps.max,JSON.stringify(trace.live),trace.tasks)
 }finally{await close()}
}
/** Traverse each legal board coordinate four times in a snake. Alternate
 * figure hover and Alt ground inspection. These are real Playwright inputs,
 * never synthetic DOM events. Count trusted events at the display too.
 */
type Point={x:number,y:number}
async function sweep(page:Page,points:Point[]){
  await page.waitForTimeout(907)
  await page.evaluate(()=>{
    const observation=(window as any).__measure.sweep={moves:0,altDown:0,altUp:0}
    document.addEventListener('pointermove',e=>{if(e.isTrusted)observation.moves++},true)
    document.addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Alt')observation.altDown++},true)
    document.addEventListener('keyup',e=>{if(e.isTrusted&&e.key==='Alt')observation.altUp++},true)
  })
  const started=performance.now()
  for(let round=0;round<4;round++){
    if(round%2)await page.keyboard.down('Alt')
    for(let j=0;j<49;j++){
      const i=Math.floor(j/7),col=i%2?6-j%7:j%7
      const p=round<2?i*7+col:col*7+i
      const {x,y}=points[p]
      await page.mouse.move(x,y)
      const due=started+(round*49+j+1)*75
      const slack=due-performance.now()
      if(slack>0)await page.waitForTimeout(slack)
    }
    if(round%2)await page.keyboard.up('Alt')
  }
  const elapsed=performance.now()-started
  assert.ok(elapsed<17350)
  return +elapsed.toFixed(1)
}
async function dramatic(){
 const {page,device,close}=await session(1920,1080)
 const keys=sustained?['rainfront','edge','storm','gui-xu-danger']:quick?['rainfront','storm','edge','gui-xu-danger']:['rainfront','edge','storm','patterns','gui-xu-elements','vision','fall','conduction','sigils','traps','wen-zhong-ultimate','yu-jie-ultimate','gui-xu-ultimate','chen-zhong-ultimate']
 result.device=device
 try{
   for(const key of quick&&sustained?keys.slice(0,1):keys){
     const item=shots.find(t=>t.key===key)!
     const {s,meta,apply,after}=restore(item)
     const b=s.game!.battle!
     const before=count(b)
     await page.mouse.move(8,412)
     await inject(page,s)
     await page.waitForTimeout(431)
     await page.evaluate(timed)
     const [op,i=-1,p=-1]=item.cmd??[]
     const cardID=op==='play'?b.hand[i]%100:undefined
     if(op==='play'){
       await page.keyboard.press(String(i+1))
       const {x,y}=await point(page,p)
       await page.mouse.move(x,y,{steps:4})
     }
     await page.waitForTimeout(256)
     const points=sustained?await Promise.all(Array.from({length:49},(_,i)=>point(page,i))):[]
     const duration=sustained?19040:quick?1060:2440
     await arm(page,op==='play'?'pointerdown':'keydown',duration)
     if(op==='play'){await page.mouse.down();await page.mouse.up()}
     else if(op==='end')await page.keyboard.press('e')
     else {
       await page.keyboard.down('Alt')
       if(key!=='vision'){
         await page.waitForTimeout(382)
         await page.keyboard.up('Alt')
       }
     }
     const [data,travel]=await Promise.all([collect(page,duration),sustained?sweep(page,points):undefined])
     const gl=data.timing
     if(sustained){
       assert.deepEqual(gl.sweep,{moves:196,altDown:2,altUp:2})
       gl.sweep.elapsed=travel
     }
     const span=gl.frames.findIndex((v:number[])=>v[1]-gl.at>=650)
     assert.ok(span>0)
     const opening=summarize(data.frameToFrame.slice(0,span))
     if(key==='vision')await page.keyboard.up('Alt')
     if(apply)assert.ok(perform(s,item.cmd!))
     assert.equal(encode(s),after)
     assert.equal(digest(encode(await state(page))),meta.after,key)
     if(op==='play'){
       assert.equal(gl.effect?.spell,String(cardID))
       assert.ok(gl.started&&gl.ended)
     }
     result.samples.push({key,before,after:meta.stats,seed:meta.seed,cmd:item.cmd,opening,...data})
     console.log('field',key,'fps',data.fps.fps,'p95',data.fps.p95,'max',data.fps.max,'first650',opening.fps,'input',data.inputToDraw,'uploads',gl.live.pictures)
   }
 }finally{await close()}
}
try{
 for(let n=0;n<rounds;n++)await firstRoom(n)
 await dramatic()
 const {samples,boots}=result
 const cases=[...samples,...boots]
 const add=(key:string)=>cases.reduce((c:number,x:any)=>c+x.timing.live[key],0)
 result.aggregate={
   entry:boots.length?summarize(boots.flatMap((x:any)=>x.frameToFrame)):undefined,
   board:summarize(samples.flatMap((x:any)=>x.frameToFrame)),
   openings:summarize(samples.flatMap((x:any)=>x.frameToFrame.slice(0,x.opening.intervals))),
   clicks:boots.map((x:any)=>x.inputToDraw),longTasks:cases.flatMap((x:any)=>x.timing.tasks),draws:add('draws'),compile:add('compile'),link:add('link'),pictures:add('pictures'),field:add('field'),canvases:add('canvases')
 }
 assert.deepEqual(result.aggregate.longTasks,[])
 result.passed=true
 console.log('PASS',platform,result.aggregate)
}finally{
 record(sustained?(quick?'sustained-pilot':'sustained'):quick?'surfaces-pilot':'surfaces',result)
}
