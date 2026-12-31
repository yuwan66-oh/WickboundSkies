/** A separate repeatability probe, not included in the FPS baseline.
 * Reopen the same shipped demo over and over in one Electron process.
 * No write to a user profile. Ordinary samples never trigger collection.
 * A final optional forced-GC sample is labelled and excluded from the trend.
 * Run via node --import tsx scripts/v1/repeated-scenes.mjs [loops] [ms] [label]
 */
import {_electron} from 'playwright'
import {readFileSync,writeFileSync,mkdtempSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {pathExe,click,observe,report,info} from '../lab.ts'
import {ready} from './ui.ts'
import {scenes} from '../../src/ui/chronicle.ts'
import {Reel,importReel} from '../../src/sim/index.ts'
const repeat=Number(process.argv[2]||12),interval=Number(process.argv[3]||115)
const key=process.argv[4]||'repeated'
assert.match(key,/^[a-z0-9-]+$/i)
const destination=report+'/sessions/'+key+'.json'
assert.ok(!existsSync(destination),'Test label already exists')
assert.ok(Number.isSafeInteger(repeat)&&repeat>=1&&interval>=0)
const getHash=b=>createHash('sha256').update(b).digest('hex')
const binary=resolve(pathExe,'../resources/app.asar')
const raw=readFileSync('assets/replays/duel.json')
const t=new Reel(importReel(raw.toString()))
const scene=scenes.findIndex(s=>s.id==='duel')
assert.equal(t.rooms.length,18);assert.equal(t.length,293);assert.equal(scenes[scene].from,0)
const result={asar:getHash(readFileSync(binary)),tape:getHash(raw),started:new Date().toISOString(),
 repeat,interval,steps:0,repeated:0,samples:[],passed:false,observation:null}
const profile=mkdtempSync(resolve('.tmp/v1','repeat-'))
const app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+profile,'--enable-precise-memory-info','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
const page=await app.firstWindow(),o=observe(page)
result.observation=o
// Weak references are to the browser's WebGL handles only. They neither
// keep textures alive nor estimate bytes, and do not intercept draw calls.
const watch=()=>{
 const groups={},p=WebGL2RenderingContext.prototype
 for(const name of ['Buffer','Framebuffer','Renderbuffer','Texture','VertexArray','Program','Shader']){
   const create=p['create'+name],del=p['delete'+name]
   if(!create||!del)continue
   const slot={created:0,deleted:0,expired:0,objects:new Set(),byObject:new WeakMap()}
   groups[name]=slot
   p['create'+name]=function(...args){
     const handle=create.apply(this,args)
     if(handle){
       const ref=new WeakRef(handle)
       slot.byObject.set(handle,ref);slot.objects.add(ref)
       slot.created++
     }
     return handle
   }
   p['delete'+name]=function(handle){
     const ref=slot.byObject.get(handle)
     if(ref&&slot.objects.delete(ref))slot.deleted++
     return del.call(this,handle)
   }
 }
 window.__readProbe=()=>Object.fromEntries(Object.entries(groups).map(([key,s])=>{
   for(const ref of s.objects)if(!ref.deref()){s.objects.delete(ref);s.expired++}
   return [key,{created:s.created,deleted:s.deleted,expired:s.expired,live:s.objects.size}]
 }))
}
const start=Date.now()
const cdp=await page.context().newCDPSession(page)
const size=n=>+(n/1048576).toFixed(3)
async function see(cycle,label){
 const heap=await cdp.send('Runtime.getHeapUsage')
 const tree=await cdp.send('Memory.getDOMCounters')
 const resources=await page.evaluate(()=>window.__readProbe())
 const proc=await app.evaluate(({app})=>app.getAppMetrics().map(m=>({
   pid:m.pid,type:m.type,service:m.serviceName||m.name||'',working:+(m.memory.workingSetSize/1024).toFixed(2),
   private:+((m.memory.privateBytes||0)/1024).toFixed(2)
 })))
 const sum=field=>+proc.reduce((a,p)=>a+p[field],0).toFixed(2)
 const row={cycle,label,at:(Date.now()-start)/1000,heap:size(heap.usedSize),backing:size(heap.backingStorageSize),tree,
             private:sum('private'),working:sum('working'),proc,resources}
 result.samples.push(row)
 return row
}
const flush=()=>writeFileSync(destination,JSON.stringify(result,null,2))
async function storage(){return getHash(await page.evaluate(()=>JSON.stringify(localStorage)))}
try{
 let request=[1280,720]
 for(let i=0;i<4;i++){
   await app.evaluate(({BrowserWindow},[w,h])=>BrowserWindow.getAllWindows()[0].setContentSize(w,h),request)
   await page.waitForTimeout(180)
   const [w,h]=await page.evaluate(()=>[innerWidth,innerHeight])
   if(w===1280&&h===720)break
   request=[request[0]+1280-w,request[1]+720-h]
 }
 await page.addInitScript(watch)
 await page.reload()
 await ready(page,'hub')
 result.device=await info(page)
 assert.deepEqual([result.device.width,result.device.height],[1280,720])
 await click(page,'role',2);await click(page,'journal')
 result.initial=await storage()
 await see(0,'journal')
 console.log('Ready',result.device.renderer,result.device.dpr)
 const scrub=page.locator('#scrub')
 for(let cycle=1;cycle<=repeat;cycle++){
   await click(page,'demo',scene);await scrub.waitFor()
   assert.equal(await scrub.inputValue(),'0')
   for(let i=1;i<=t.length;i++){
     await page.keyboard.press('ArrowRight')
     ++result.steps
     assert.equal(await scrub.inputValue(),String(i))
     if(t.rooms.includes(i))await see(cycle,'room-'+(t.rooms.indexOf(i)+1))
     if(interval)await page.waitForTimeout(interval)
   }
   await ready(page,'victory');await see(cycle,'victory')
   await click(page,'stopTape')
   await page.locator('[data-do="demo"]').first().waitFor()
   await page.waitForTimeout(2000)
   assert.equal(result.initial,await storage())
   const r=await see(cycle,'journal')
   result.repeated=cycle
   console.log('cycle',cycle,'heap',r.heap,'private',r.private,'live',Object.fromEntries(Object.entries(r.resources).map(([k,v])=>[k,v.live])))
   assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
   flush()
 }
 await page.waitForTimeout(15000)
 await see(repeat,'idle15')
 await cdp.send('HeapProfiler.collectGarbage')
 await page.waitForTimeout(2200)
 await see(repeat,'diagnostic-gc')
 assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
 result.final=await storage()
 assert.equal(result.initial,result.final)
 assert.equal(result.steps,repeat*t.length)
 assert.equal(result.asar,getHash(readFileSync(binary)))
 result.ended=new Date().toISOString()
 result.passed=true
}finally{
 flush()
 await app.close()
}
