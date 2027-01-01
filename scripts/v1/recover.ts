import {chromium,_electron,type Page,type Browser,type ElectronApplication} from 'playwright'
import {preview} from 'vite'
import {writeFileSync} from 'node:fs'
import {tmp,discard,buildID} from '../v11/session'
import {strict as assert} from 'node:assert'
import {click,state,observe,info,report,scene,snap,pathExe} from '../lab'
import {ready,journey,sync,resume} from './ui'
import {simulate} from './policy'
import {encode,bankValue,hero,perform} from '../../src/sim'

const native=process.argv.includes('--native'),samples=Number(process.argv.find(a=>a.startsWith('--n='))?.slice(4)||5)
const where=native?'native':'web',profile=tmp('recover')
let p!:Page,app:Browser|ElectronApplication,sv:Awaited<ReturnType<typeof preview>>|undefined
const runs:any[]=[],observations:any[]=[],device:any[]=[],ms:number[]=[]
const result:any={build:buildID(),runs,observations,device,ms,native}
if(!native)sv=await preview({preview:{port:4260,host:'127.0.0.1'}})
async function openApp(){
 if(native){
   app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+profile]})
   p=await app.firstWindow()
 }else{
   const context=await chromium.launchPersistentContext(profile,{channel:'msedge',headless:true,viewport:{width:1280,height:720}})
   app=context.browser()!
   p=context.pages()[0]||await context.newPage()
 }
 observations.push(observe(p))
 if(sv)await p.goto(sv.resolvedUrls!.local[0])
 await p.locator('#loading').waitFor({state:'detached'})
 device.push(await info(p))
}
const quit=async()=>{if(native)await app.close();else await p.context().close()}
async function fail(){
 for(let j=0;j<21;j++){
   const current=await state(p)
   if(current.game!.stage==='defeat'){await scene(p,'defeat');return current}
   assert.equal(current.game!.stage,'battle')
   await sync(p,current,['end'])
 }
 throw Error('战败路径超时')
}
async function hot(){
 await p.evaluate(`(()=>{
   const st=window.__restart={start:0,gl:0,input:0}
   const c=document.querySelector('canvas').getContext('webgl2'),old=c.drawElements
   document.addEventListener('keydown',function begin(e){if(e.code==='KeyR'){st.start=performance.now();document.removeEventListener('keydown',begin,true)}},true)
   c.drawElements=function(...a){
     const res=old.apply(this,a)
     if(st.start&&!st.gl&&document.getElementById('frame').dataset.scene==='battle'){
       st.gl=performance.now()-st.start
       c.drawElements=old
       requestAnimationFrame(()=>{st.input=performance.now()-st.start})
     }
     return res
   }
 })()`)
 await p.keyboard.press('r')
 await ready(p,'battle')
 await p.evaluate('new Promise((resolve,reject)=>{const t=performance.now();function ready(){if(window.__restart.input>0)resolve();else if(performance.now()-t>6000)reject(Error(\'no restart\'));else requestAnimationFrame(ready)}ready()})')
 return p.evaluate<{input:number;gl:number}>('window.__restart')
}
try{
 await openApp()
 for(const a of [1,2,3]){
   if(a!==1){await click(p,'slots');await click(p,'slot',a-1)}
   const role=a-1
   let seed=220
   while(!simulate(seed,role,'tactician',true).row.win&&seed<750)seed++
   const plan=simulate(seed,role,'tactician',true).s.game!.actions!
   const s=await journey(p,role,seed)
   for(const c of plan){
     await sync(p,s,c)
     if(s.game!.act===a&&s.game!.stage==='battle')break
   }
   const key=encode(s),r=s.game!,debt=bankValue(r),current=await state(p)
   assert.equal(r.act,a)
   await quit()
   await openApp()
   await ready(p,'battle')
   assert.equal(encode(await state(p)),key)
   await snap(p,'recover-act-'+a)
   const failed=await fail()
   assert.equal(failed.game!.lost,debt)
   assert.equal(failed.profile.gold,s.profile.gold)
   assert.equal(failed.profile.history?.[0].act,a)
   await snap(p,'defeat-act-'+a)
   await resume(p,failed)
   const times=[]
   for(let k=0;k<samples;k++){
      const t=await hot(),z=await state(p);ms.push(t.input);times.push(t)
      assert.equal(z.game?.stage,'battle')
      assert.equal(z.game?.act,1);assert.equal(z.game?.path.join(''),'0');assert.equal(z.game?.role,role)
      assert.equal(z.game!.hp,z.game!.max);assert.equal(z.profile.gold,s.profile.gold)
      assert.equal(z.game?.pot,0);assert.equal(z.game?.battle?.turn,1)
      if(k<samples-1)await fail()
   }
   runs.push({a,role,seed,stage:r.stage,entered:r.path.length,steps:r.actions!.length,owed:debt,bank:s.profile.gold,reloadExact:true,hot:times})
   console.log(where,a,seed,debt,times.map(x=>x.input))
   await click(p,'settings');await click(p,'home');await click(p,'quitNow');await ready(p,'hub')
 }
 const sorted=ms.slice().sort((x,y)=>x-y)
 result.p95=sorted[Math.ceil(ms.length*.95)-1]
 result.max=sorted.at(-1)
 result.mean=ms.reduce((x,y)=>x+y,0)/ms.length
 result.under=ms.filter(n=>n<1000).length
 assert.ok(result.p95<1000)
 assert.ok(observations.every(o=>!o.errors.length&&!o.outside.length))
 result.passed=true
}finally{
 if(!result.passed)await snap(p!,'recover-diag').catch(()=>{})
 writeFileSync(report+'/'+where+'-recovery.json',JSON.stringify(result,null,2))
 await quit().catch(()=>{});await sv?.close();discard(profile)
}
