/** No simulation shortcuts. Send key strokes through Playwright or expose a
 * virtual standard HID state to the browser's actual Gamepad polling loop.
 * The page driver never calls a game method or writes the save. */
import {chromium,_electron,type Page,type Browser,type ElectronApplication} from 'playwright'
import {preview} from 'vite'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {strict as assert} from 'node:assert'
import {state,observe,info,report,snap,pathExe,scene} from '../lab'
import {ready,sync} from './ui'
import {filmRoute} from '../v11/route'
import {tmp,discard,buildID} from '../v11/session'
import {STEP,legal,encode,type Save,type Command} from '../../src/sim'
const arg=process.argv.slice(2),native=arg.includes('--native'),dev=arg.includes('--dev'),pad=arg.includes('--pad')
const role=Number(arg.find(x=>x.startsWith('--role='))?.slice(7)??(pad?'2':'0'))
const route=filmRoute(role),seed=route.row.seed,profile=native||dev?tmp('controls'):''
const prefix=(native?'native':dev?'dev':'web')+(pad?'-gamepad':'-keyboard')
const hooks=`(()=>{
 const point=window.__virtual={rumbles:[],on:true,reads:0}
 const state={connected:true,index:0,id:'Virtual Standard Controller',mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0})),axes:[0,0,0,0],
 vibrationActuator:{type:'dual-rumble',playEffect:async(type,params)=>{point.rumbles.push({type,...params});return 'complete'}}}
 Object.defineProperty(navigator,'getGamepads',{value:()=>{point.reads++;return point.on?[state]:[]}})
 const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
 point.press=async(k)=>{
  if(!document.hasFocus())throw Error('手柄窗口失焦')
  if(k<0){state.axes[(-k-1)>>1]=(-k)%2?-.9:.9}
  else{state.buttons[k].pressed=true;state.buttons[k].value=1}
  const at=point.reads
  await tick()
  if(at===point.reads)await tick()
  state.axes.fill(0)
  if(k>=0){state.buttons[k].pressed=false;state.buttons[k].value=0}
  await tick()
 }
})()`
let page:Page,app:Browser|ElectronApplication,sv:Awaited<ReturnType<typeof preview>>|undefined
if(native||dev){
 const a=app=await _electron.launch({...(native?{executablePath:pathExe}:{}),args:['--user-data-dir='+profile,...(dev?[resolve('.')]:[])]})
 page=await a.firstWindow()
 await a.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];w.setContentSize(1280,720);w.focus()})
 if(pad){await page.addInitScript(hooks);await page.reload()}
}else{
 sv=await preview({preview:{port:pad?4298:4297,host:'127.0.0.1'}})
 app=await chromium.launch({channel:'msedge',headless:true})
 page=await app.newPage({viewport:{width:1280,height:720}})
 if(pad)await page.addInitScript(hooks)
}
const o=observe(page),result:any={build:dev?undefined:buildID(),prefix,virtual:pad,role,seed,o,keys:0,actions:[],stages:[],evidence:[],input:{}}
async function press(key:string,id:number){
 result.keys++
 const value=pad?'pad '+id:key
 result.input[value]=(result.input[value]||0)+1
 if(pad)await page.evaluate((code:number)=>(window as any).__virtual.press(code),id)
 else await page.keyboard.press(key)
}
const ok=()=>press('Enter',0),back=()=>press('Escape',1)
async function focus(sel:string){
  for(let i=0;i<12;i++){
     const r=await page.evaluate((target:string)=>{
       const f=document.querySelector('#frame')!,a=f.querySelector('#typer')??f.querySelector('#modal:not(:empty)')??f.querySelector('#reel-bar:not(:empty)')??f.querySelector('#ui')!
       const buttons=[...a.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]),input:not(:disabled):not([hidden])')].filter(e=>!e.closest('[inert]')&&e.getClientRects().length&&getComputedStyle(e).visibility==='visible')
       const found=buttons.findIndex(el=>el.matches(target))
       const from=buttons.indexOf(document.activeElement as HTMLElement)
       return {found,from,n:buttons.length,id:(document.activeElement as HTMLElement).outerHTML.slice(0,100),top:a.id}
     },sel)
     if(r.found<0){throw Error('无法聚焦 '+sel+' '+JSON.stringify(r))}
     if(r.from===r.found)return
     const next=r.from===-1?1:(r.found-r.from+r.n)%r.n
     const steps=r.from===-1?1:next<=r.n-next?next:next-r.n
     for(let k=0;k<Math.abs(steps);k++)await (steps>0?press('Tab',5):press('Shift+Tab',4))
  }
  throw Error('焦点未到达 '+sel)
}
const point=async(sel:string)=>{await focus(sel);await ok()}
const tap=async(id:string,i?:number)=>point('[data-do="'+id+'"]'+(i==null?'':'[data-i="'+i+'"]'))
const evidence=async(name:string)=>{
 if(result.evidence.includes(name))return
 result.evidence.push(name);await snap(page,prefix+'-'+name,240)
}
const cursor=async()=>Number(await page.locator('#frame').getAttribute('data-cursor')??'-1')
async function steer(p:number,b:NonNullable<Save['game']>['battle'],i:number){
 const here=await cursor()
 if(here<0)throw Error('未进入瞄准')
 const list=legal(b!,i),a=list.indexOf(here),j=list.indexOf(p)
 assert.ok(j>=0)
 const delta=(j-a+list.length)%list.length
 const dx=p%7-here%7,dy=Math.floor(p/7)-Math.floor(here/7)
 if(a>=0&&Math.min(delta,list.length-delta)<Math.abs(dx)+Math.abs(dy)){
   const steps=delta<list.length-delta?delta:delta-list.length
   for(let n=0;n<Math.abs(steps);n++)await (steps>0?press('Tab',5):press('Shift+Tab',4))
 }else{
   for(let n=0;n<Math.abs(dx);n++)await (dx>0?press('ArrowRight',15):press('ArrowLeft',14))
   for(let n=0;n<Math.abs(dy);n++)await (dy>0?press('ArrowDown',13):press('ArrowUp',12))
 }
 assert.equal(await cursor(),p)
}
async function input(_:Page,s:Save,cmd:Command){
 const [op,i=-1,p=-1]=cmd,r=s.game!
 if(op==='visit'){await tap('node',i);await tap('enter',i)}
 else if(op==='tale')await tap('tale',i)
 else if(op==='open')await tap('chest')
 else if(op==='take')await tap('take',i)
 else if(op==='end')await press('e',7)
 else if(op==='surge')await press('q',3)
 else if(op==='play'){
   if(i===STEP)await press('g',2)
   else if(pad)await point('[data-hand="'+i+'"]')
   else await pagePressNumber(i)
   await steer(p,r.battle,i)
   if(r.battle!.room==='boss')await evidence('target-'+r.act)
   await ok()
 }else if(op==='upgrade'||op==='thin'){await tap(op);await tap('service',i)}
 else if(op==='leave'){await tap(r.stage==='rest'?'leave':'go');if(r.stage==='rest'&&!r.restAction)await tap('go')}
 else if(op==='buy'){await tap('offer',1);await tap('interest',i);await tap('order',p)}
 else if(op==='draw'){await tap('offer',2);await tap('blind')}
 else if(op==='swap'){await tap('offer',0);await tap('swap',i)}
 else if(op==='cross')await tap(i?'wager':'settle')
 else if(['skip','redraw','bank','heal'].includes(op))await tap(op)
 else throw Error('未接入 '+op)
}
const pagePressNumber=(i:number)=>press(String(i+1),-1)
try{
 if(sv)await page.goto(sv.resolvedUrls!.local[0])
 await page.bringToFront()
 await ready(page,'hub')
 result.device=await info(page)
 await tap('role',role)
 await press('Escape',9)
 await tap('controls')
 await tap('font',2);await point('[data-key="patterns"]')
 if(pad){
    await tap('bind',0);await press('',2)
    assert.deepEqual((await state(page)).settings.pad?.slice(0,4),[2,1,0,3])
    await page.reload();await ready(page,'hub')
    await press('',9)
    await focus('[data-do="controls"]');await press('',2)
    await focus('[data-do="testPad"]');await press('',2)
    await focus('[data-do="resetPad"]');await press('',2)
    result.remap=true
    await press('',-1);await press('',-2);await press('',-3);await press('',-4);await press('',-8)
    await page.evaluate(`window.__virtual.on=false`);await page.waitForTimeout(100)
    await page.evaluate(`window.__virtual.on=true;window.dispatchEvent(new Event('gamepadconnected'))`);await page.waitForTimeout(100)
    result.hotplug=true
 }else{
    await tap('bind',0);await tap('bind',1)
    assert.deepEqual((await state(page)).settings.pad?.slice(0,2),[1,0])
    await tap('resetPad')
 }
 await focus('[data-do="font"][data-i="2"]');await evidence('controls')
 await back()
 for(const k of ['calm','fast'])await point('[data-key="'+k+'"]')
 await focus('[data-key="seed"]')
 if(pad){
    await ok()
    for(const c of String(seed))await tap('type','1234567890'.indexOf(c))
    await evidence('keypad');await tap('type',12)
 }else await page.keyboard.type(String(seed))
 assert.equal(await page.locator('[data-key="seed"]').inputValue(),String(seed))
 await back()
 await tap('start')
 const s=await state(page)
 assert.equal(s.game?.seed,seed);assert.equal(s.game?.role,role)
 assert.ok(s.settings.patterns&&s.settings.fast&&s.settings.font===2&&s.settings.calm)
 const run=route.s.game!
 assert.equal(run.stage,'victory')
 for(const cmd of run.actions!){
   const r=s.game!,name=r.act+'-'+r.stage
   if(!result.stages.includes(name)){
     result.stages.push(name);console.log(name,result.keys)
     if(r.stage==='battle'){
       await press('z',8);assert.ok(await cursor()>=0)
       if(pad)await press('',6);else await page.keyboard.down('Alt')
       await evidence('ground-'+r.act)
       if(pad)await press('',6);else await page.keyboard.up('Alt')
       await back()
     }
     if(r.act===1)await evidence(r.stage)
   }
   await sync(page,s,cmd,input);result.actions.push(cmd)
 }
 assert.equal(s.game?.stage,'victory')
 await evidence('ending')
 await sync(page,s,['bank'],input)
 await tap('home');await ready(page,'hub')
 await tap('trials');await tap('tier',10);await evidence('trial10')
 assert.equal((await state(page)).tier,10)
 await tap('tier',0);await back()
 await tap('book');await tap('tab',3);await tap('study',role)
 await page.locator('#scrub').waitFor()
 await page.waitForFunction(()=>{const e=document.querySelector<HTMLInputElement>('#scrub')!;return e.value===e.max})
 await back();await back()
 const prior=encode(await state(page))
 await tap('journal');await tap('demo',3)
 await page.locator('#scrub').waitFor()
 await tap('nextStep');await back();await back()
 assert.equal(encode(await state(page)),prior)
 if(pad){
   result.rumbles=await page.evaluate(`window.__virtual.rumbles`)
   assert.ok(result.rumbles.length>30&&result.rumbles.every((z:any)=>z.type==='dual-rumble'))
 }
 assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
 result.passed=true
 console.log('通过',prefix,result.keys,result.actions.length,result.rumbles?.length)
}finally{
 if(!result.passed){
    await snap(page,prefix+'-diagnostic',20).catch(()=>{})
    console.log('中断在',result.actions.length,result.actions.at(-1),await page.evaluate(()=>document.activeElement?.outerHTML.slice(0,170)),o)
 }
 writeFileSync(report+'/'+prefix+'.json',JSON.stringify(result,null,2));await app.close();await sv?.close();if(profile)discard(profile)
}
