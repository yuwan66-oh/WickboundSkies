import {chromium,_electron,type Browser,type ElectronApplication,type Page} from 'playwright'
import {preview} from 'vite'
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {strict as check} from 'node:assert'
import {click,info,observe,report,pathExe} from '../lab'
import {ready} from './ui'
const argv=process.argv.slice(2)
const native=argv.includes('--native'), count=Number(argv.find(x=>x.startsWith('--n='))?.slice(4)||12)
const stamp=argv.find(x=>x.startsWith('--label='))?.slice(8)??(native?'native-load':'web-load')
const first='.tmp/v1/m2-baseline',current=argv.includes('--packed')?'releases/v1.0/WickboundSkies-Web/dist':'dist'
const result:any={samples:[],native,count,mode:'One new process per first room. Alternating order in browser. All shader uploads counted before and during the first battle.'}
if(native)result.asar=createHash('sha256').update(readFileSync(resolve(pathExe,'../resources/app.asar'))).digest('hex')
const observer=`(()=>{
 const stats=window.__entry={setup:{assets:0,programs:0,draws:0},battle:{assets:0,programs:0,draws:0},pointer:0,click:0,times:[],tasks:[]}
 const api=WebGL2RenderingContext.prototype
 for(const key of ['texImage2D','texSubImage2D','linkProgram','drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
   const old=api[key]
   api[key]=function(...args){
      const sample=stats.click?stats.battle:stats.setup
      if(key.startsWith('tex')){
         if(args.some(x=>x&&typeof x==='object'&&x.width>=75&&x.height>=65&&!(x instanceof HTMLCanvasElement)))sample.assets++
      }else if(key==='linkProgram')sample.programs++
      else {sample.draws++;if(stats.click&&!stats.first)stats.first=performance.now()}
      return old.apply(this,args)
   }
 }
 try{new PerformanceObserver(list=>{for(const e of list.getEntries())stats.tasks.push({start:e.startTime,ms:e.duration})}).observe({type:'longtask',buffered:true})}catch{}
 const render=t=>{
   if(!stats.boot&&!document.getElementById('loading')&&document.querySelector('#frame[data-scene=hub]'))stats.boot=performance.now()
   if(!stats.click)stats.prior=t
   if(stats.click){
      stats.times.push(t)
      if(stats.first&&!stats.second)requestAnimationFrame(()=>{stats.second=performance.now()})
   }
   if(stats.times.length<28)requestAnimationFrame(render)
 }
 const start=(e)=>{
   if(e.target.closest('[data-do=enter]'))stats[e.type==='click'?'click':'pointer']=performance.now()
 }
 document.addEventListener('pointerdown',start,true)
 document.addEventListener('click',start,true)
 document.addEventListener('click',e=>{if(stats.click&&!stats.logic)stats.logic=performance.now()})
 requestAnimationFrame(render)
})()`
const pct=(arr:number[],q:number)=>+arr.slice().sort((a,b)=>a-b)[Math.ceil(q*arr.length)-1].toFixed(2)
const run=async(name:string,i:number,site:string)=>{
 let app:Browser|ElectronApplication,page:Page
 const flags=['--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']
 if(native){
    app=await _electron.launch({executablePath:pathExe,args:[...flags,'--user-data-dir='+mkdtempSync(resolve('.tmp/v1','startup-'))]})
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1280,720))
    page=await app.firstWindow()
    await page.addInitScript(observer)
    // A fresh renderer is instrumented before any scene initializes.
    await page.reload({waitUntil:'domcontentloaded'})
 }else{
    app=await chromium.launch({channel:'msedge',headless:true,args:flags})
    page=await app.newPage({viewport:{width:1280,height:720}})
    await page.addInitScript(observer)
 }
 const o=observe(page)
 try{
   if(!native)await page.goto(site,{waitUntil:'domcontentloaded'})
   await ready(page,'hub')
   const device=await info(page)
   const role=i%3
   await click(page,'role',role)
   await click(page,'start')
   await ready(page,'map')
   await page.waitForTimeout(250)
   await click(page,'enter',0)
   await ready(page,'battle')
   await page.evaluate('new Promise((resolve,reject)=>{const t=performance.now();function check(){if(window.__entry.times.length>=28)resolve();else if(performance.now()-t>6000)reject(Error(\'frames missing\'));else requestAnimationFrame(check)}check()})')
   const obj=await page.evaluate('({raw:window.__entry,canvas:{...document.querySelector("canvas").dataset}})') as any
   const a=obj.raw
   const gaps=a.times.map((t:number,j:number)=>+(t-(j?a.times[j-1]:a.prior)).toFixed(2))
   const timing={
      bootstrap:a.boot,handler:a.logic-a.click,toFirstGL:a.first-a.click,toNextFrame:a.second-a.click,fromPointer:a.second-a.pointer,
      firstFrame:gaps[0],maxFrame:Math.max(...gaps),longFrames:gaps.filter((x:number)=>x>33).length,frame95:pct(gaps,.95),
      longTasks:a.tasks.filter((x:any)=>x.start>=a.click-2).length
   }
   const row={name,i,device,role,o,...obj,timing,gaps}
   result.samples.push(row)
   console.log(name,i,'handler',timing.handler.toFixed(1),'GL',timing.toFirstGL.toFixed(1),'frame',timing.toNextFrame.toFixed(1),'long',timing.longFrames,'uploads',a.battle.assets,'link',a.battle.programs)
   check.ok(a.battle.draws>10&&a.pointer&&a.click&&a.first&&a.logic&&a.second)
   check.deepEqual(o.errors,[]);check.deepEqual(o.outside,[])
   check.equal(await page.evaluate(()=>document.visibilityState),'visible')
   if(name!=='prior'){
      check.equal(obj.canvas.fence,'ready');check.ok(+obj.canvas.warm>=40)
   }
 }finally{await app.close()}
}
const names=native?['desktop']:['prior','release']
const servers:any={}
try{
 if(!native){
   for(const [i,dir] of [first,current].entries()){
      servers[names[i]]=await preview({build:{outDir:dir},preview:{host:'127.0.0.1',port:4974+i}})
      result[names[i]+'Hash']=createHash('sha256').update(readFileSync(dir+'/index.html')).digest('hex')
   }
 }
 for(let i=0;i<count;i++)for(const name of i%2?[...names].reverse():names)await run(name,i,servers[name]?.resolvedUrls.local[0]||'')
 for(const name of names){
   const samples=result.samples.filter((s:any)=>s.name===name)
   const item:any={}
   for(const k of Object.keys(samples[0].timing)){
     const values=samples.map((s:any)=>s.timing[k])
     item[k]={median:pct(values,.5),p95:pct(values,.95),max:pct(values,1),total:+values.reduce((a:number,b:number)=>a+b,0).toFixed(2)}
   }
   item.links=samples.reduce((a:number,s:any)=>a+s.raw.battle.programs,0)
   item.uploads=samples.reduce((a:number,s:any)=>a+s.raw.battle.assets,0)
   result[name]=item
   console.log(name,item)
 }
 result.passed=true
}finally{
 writeFileSync(report+'/'+stamp+'.json',JSON.stringify(result,null,2))
 for(const server of Object.values(servers) as any[])await server.close()
}
