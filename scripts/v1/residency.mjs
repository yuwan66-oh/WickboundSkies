/** Second observation on the same final binary. No wrapping WebGL or CDP
 * heap requests. Advance the actual DOM key handler in one page task per
 * cycle, check every scrub index, and sample both V8 processes at rest.
 * Intentionally not a performance or hardware-input measurement. */
import {_electron} from 'playwright'
import {readFileSync,writeFileSync,mkdtempSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {pathExe,click,observe,report,info} from '../lab.ts'
import {ready} from './ui.ts'
import {scenes} from '../../src/ui/chronicle.ts'
import {Reel,importReel} from '../../src/sim/index.ts'
const repeat=Number(process.argv[2]||24), interval=Number(process.argv[3]||47)
const tag=process.argv[4]||'residency'
assert.match(tag,/^[a-z0-9-]+$/i)
const dest=report+'/sessions/'+tag+'.json'
assert.ok(!existsSync(dest))
const hash=b=>createHash('sha256').update(b).digest('hex')
const binary=resolve(pathExe,'../resources/app.asar'),raw=readFileSync('assets/replays/duel.json')
const t=new Reel(importReel(raw.toString()))
const scene=scenes.findIndex(s=>s.id==='duel')
assert.equal(t.rooms.length,18);assert.equal(t.length,293);assert.equal(scenes[scene].from,0)
const result={asar:hash(readFileSync(binary)),tape:hash(raw),started:new Date().toISOString(),
 repeat,interval,steps:0,samples:[],passed:false}
const folder=mkdtempSync(resolve('.tmp/v1','residency-'))
const app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+folder,'--enable-precise-memory-info','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
const page=await app.firstWindow()
const o=result.observation=observe(page)
const start=Date.now()
const flush=()=>writeFileSync(dest,JSON.stringify(result,null,2))
async function storage(){return hash(await page.evaluate(()=>JSON.stringify(localStorage)))}
async function sample(label){
 const v=await app.evaluate(({app})=>{
   const mem=process.memoryUsage()
   const list=app.getAppMetrics().map(m=>({id:m.pid,type:m.type,mb:+((m.memory.privateBytes||0)/1024).toFixed(2)}))
   return {main:Object.fromEntries(Object.entries(mem).map(([k,v])=>[k,+(v/1048576).toFixed(3)])),list}
 })
 const p=await page.evaluate(()=>({used:+(performance.memory.usedJSHeapSize/1048576).toFixed(3),n:document.querySelectorAll('*').length,assets:performance.getEntriesByType('resource').length}))
 const rec={label,s:+((Date.now()-start)/1000).toFixed(2),...v,...p,sum:+v.list.reduce((a,b)=>a+b.mb,0).toFixed(2)}
 result.samples.push(rec)
 console.log(label,rec.main.heapUsed,rec.main.external,rec.used,rec.assets,rec.sum)
 flush()
}
try{
 let request=[1280,720]
 for(let i=0;i<4;i++){
   await app.evaluate(({BrowserWindow},[w,h])=>BrowserWindow.getAllWindows()[0].setContentSize(w,h),request)
   await page.waitForTimeout(180)
   const [w,h]=await page.evaluate(()=>[innerWidth,innerHeight])
   if(w===1280&&h===720)break
   request=[request[0]+1280-w,request[1]+720-h]
 }
 await page.reload()
 await ready(page,'hub')
 result.device=await info(page)
 assert.deepEqual([result.device.width,result.device.height],[1280,720])
 await page.evaluate(()=>performance.setResourceTimingBufferSize(80000))
 await click(page,'role',2);await click(page,'journal')
 result.initial=await storage()
 await sample(0)
 for(let i=1;i<=repeat;i++){
   await click(page,'demo',scene)
   await page.locator('#scrub').waitFor()
   result.steps+=await page.evaluate(async({n,delay})=>{
     const at=()=>Number(document.querySelector('#scrub').value)
     if(at()!==0)throw Error('Opening offset')
     for(let j=1;j<=n;j++){
       for(const type of ['keydown','keyup'])document.body.dispatchEvent(new KeyboardEvent(type,{key:'ArrowRight',code:'ArrowRight',bubbles:true,cancelable:true}))
       if(at()!==j)throw Error('Expected step '+j+', found '+at())
       await new Promise(done=>setTimeout(done,delay))
     }
     return n
   },{n:t.length,delay:interval})
   await ready(page,'victory')
   await click(page,'stopTape')
   await page.locator('[data-do="demo"]').first().waitFor()
   await page.waitForTimeout(1500)
   assert.equal(await storage(),result.initial)
   await sample(i)
   assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
 }
 await page.waitForTimeout(15000);await sample('idle15')
 await page.reload();await ready(page,'hub')
 await page.waitForTimeout(15000);await sample('reloaded15')
 result.final=await storage()
 assert.equal(result.initial,result.final)
 assert.equal(result.steps,repeat*t.length)
 assert.equal(result.asar,hash(readFileSync(binary)))
 assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
 result.ended=new Date().toISOString();result.passed=true
}finally{flush();await app.close()}
