import {chromium,type Page} from 'playwright'
import {strict as assert} from 'node:assert'
import {preview as server} from 'vite'
import {writeFileSync} from 'node:fs'
import {hero,encode,act,STEP} from '../src/sim'
import {click,info,observe,report,scene,snap,state,version} from './lab'
import {busy,coords} from './motion'
import {listen,verifyMusic} from './soundcheck'
const sv=await server({preview:{host:'127.0.0.1',port:4231}})
const url=sv.resolvedUrls!.local[0]
const browser=await chromium.launch({channel:'msedge',headless:true})
let page:Page
const logs:ReturnType<typeof observe>[]=[]
const results:Record<string,unknown>={version,url,logs}
async function fresh(w=1600,h=900){
 if(page)await page.close()
 page=await browser.newPage({viewport:{width:w,height:h}})
 logs.push(observe(page))
 await page.goto(url)
 await page.waitForSelector('#loading',{state:'detached'})
 await scene(page,'hub')
}
async function join(role:number,calm=false){
 await click(page,'role',role)
 await page.keyboard.press('Escape')
 await page.locator('[data-key="seed"]').fill('1506')
 if(calm)await page.locator('button[data-key="calm"]').click()
 await click(page,'close')
 await click(page,'start')
 await click(page,'enter')
 await scene(page,'battle')
 await page.waitForTimeout(590)
}
type Face={code:number;pad:number;inside:number;title:string;overflow:boolean}
async function metrics():Promise<Face[]>{
 return page.evaluate(`[...document.querySelectorAll('.panel .card')].map(el=>{
   const text=el.querySelector('p'),tag=el.querySelector('.card-tags'),name=el.querySelector('h3')
   const r=text.getBoundingClientRect(),s=tag.getBoundingClientRect(),n=name.getBoundingClientRect()
   const elRect=el.getBoundingClientRect()
   return {code:+el.dataset.code,pad:+(s.top-r.bottom).toFixed(2),inside:+(r.top-n.bottom).toFixed(2),
     title:getComputedStyle(name).color,overflow:text.scrollWidth>text.clientWidth+1||name.scrollWidth>name.clientWidth+1}
 })`)
}
async function book(){
 await fresh(1280,720)
 await click(page,'book')
 await page.evaluate(()=>document.fonts.ready)
 const base=await metrics(),variants:Face[]=[]
 assert.equal(base.length,48)
 await snap(page,'60-book-720p')
 for(const item of base){
   await page.locator('.panel.book .card[data-code="'+item.code+'"]').click()
   const r=await metrics()
   assert.deepEqual(r.map(x=>x.code),[item.code,item.code+100])
   variants.push(...r)
   if(item.code===47)await snap(page,'61-three-tags')
   await click(page,'back')
 }
 const all=base.concat(variants)
 const violations=all.filter(x=>x.pad<.1||x.inside<0||x.title!=='rgb(25, 17, 10)'||x.overflow)
 results.cards={base:base.length,variants:variants.length,violations,minGap:Math.min(...all.map(x=>x.pad)),minHeader:Math.min(...all.map(x=>x.inside))}
 console.log('face inspection',JSON.stringify(results.cards).slice(0,350))
 await click(page,'tab',1)
 assert.equal(await page.locator('.relic-row').count(),24)
 await page.locator('[data-filter="推撞"]').click()
 assert.ok(await page.locator('.relic-row').count()>=3)
 await click(page,'close')
}
async function timing(mode:'perfect'|'miss'|'timeout'|'calm'){
 await fresh()
 await join(0,mode==='calm')
 await page.keyboard.press('5')
 assert.equal((await state(page)).game!.battle!.hand[4],4)
 const q=await coords(page,30)
 await page.mouse.move(q.x,q.y)
 await page.evaluate(`(()=>{
     const watch=new MutationObserver(()=>{
       if(document.querySelector('.timing')){globalThis.__ringSeen=performance.now();watch.disconnect()}
     })
     watch.observe(document.getElementById('modal'),{childList:true})
     addEventListener('keydown',e=>{if(e.code==='Space')globalThis.__pressAt=performance.now()},{capture:true})
 })()`)
 await page.mouse.click(q.x,q.y)
 if(mode==='perfect'){
   await page.locator('.timing').waitFor()
   await snap(page,'62-parry',245)
   await page.waitForFunction('performance.now()-globalThis.__ringSeen>=681')
   await page.keyboard.press('Space')
   await snap(page,'63-perfect',203)
 }else if(mode==='miss')await page.keyboard.press('Space')
 else if(mode==='timeout')await page.locator('.timing').waitFor({state:'detached'})
 else assert.equal(await page.locator('.timing').count(),0)
 const s=await state(page),b=s.game!.battle!,p=mode==='perfect'
 const reading=await page.evaluate(`({ringShown:!!globalThis.__ringSeen,pressedMs:globalThis.__pressAt?+(globalThis.__pressAt-globalThis.__ringSeen).toFixed(2):null})`) as {ringShown:boolean;pressedMs:number|null}
 const sample={...reading,perfect:s.game!.stats.perfect,energy:b.energy,shield:hero(b).guard,parry:b.parry}
 results[mode]=sample
 console.log(mode,sample)
 assert.equal(reading.ringShown,mode!=='calm')
 assert.equal(b.parry,p?18:6)
 assert.equal(b.energy,p?3:2)
 assert.equal(hero(b).guard,p?18:6)
 assert.equal(s.game!.stats.perfect,p?1:0)
}
async function keys(){
 await fresh(1920,800)
 await listen(page)
 await join(0)
 await snap(page,'64-widescreen')
 const first=await state(page)
 await page.keyboard.press('1')
 await page.mouse.click(660,200,{button:'right'})
 assert.equal(await page.locator('.selected').count(),0)
 assert.deepEqual(await state(page),first)
 await page.keyboard.press('1')
 await page.keyboard.press('Escape')
 assert.equal(await page.locator('.panel').count(),0)
 const c=page.locator('[data-hand="0"]')
 await c.hover()
 await page.mouse.down()
 await page.mouse.move(200,90,{steps:5})
 await page.mouse.up()
 assert.deepEqual(await state(page),first)
 await page.locator('.end').hover()
 await page.waitForSelector('.tip .after')
 const incoming=await page.locator('.tip').innerText()
 assert.match(incoming,/30|20/)
 assert.match(incoming,/追魂矢/)
 await snap(page,'65-enemy-preview')
 await click(page,'veil')
 assert.equal(await page.locator('.ground').count(),1)
 await click(page,'veil')
 await page.keyboard.press('g')
 const t=await coords(page,36)
 await page.mouse.move(t.x,t.y)
 await page.waitForSelector('.tip .total')
 await snap(page,'65-path-preview')
 const move=await page.locator('.tip').innerText()
 assert.match(move,/已避险/)
 await page.mouse.click(t.x,t.y)
 assert.ok(act(first,'play',STEP,36))
 assert.equal(encode(await state(page)),encode(first))
 await page.keyboard.press('Escape')
 await page.locator('button[data-key="reduced"]').click()
 await page.locator('button[data-key="fast"]').click()
 await page.locator('button[data-key="mute"]').click()
 results.mute=await verifyMusic(page,'battle',true)
 await page.locator('button[data-key="mute"]').click()
 results.sound=await verifyMusic(page,'battle')
 await page.keyboard.press('Escape')
 const saved=await state(page)
 assert.ok(saved.settings.fast&&saved.settings.reduced)
 await page.reload()
 await scene(page,'battle')
 assert.deepEqual(await state(page),saved)
 results.controls={incoming,pointerCancel:true,escapeCancel:true,step:move,settingsReload:true}
 await page.setViewportSize({width:1024,height:640})
 await snap(page,'66-small-window')
}
try{
 await book()
 await keys()
 for(const mode of ['perfect','miss','timeout','calm'] as const)await timing(mode)
 await fresh()
 await join(1,true)
 results.environment=await info(page!)
 const r=await busy(page!)
 results.busy=r
 console.log('motion',JSON.stringify(r))
 assert.ok(r.glDrawFrames.fps>=60)
 assert.deepEqual((results.cards as {violations:unknown[]}).violations,[])
 assert.deepEqual(logs.flatMap(x=>x.errors.concat(x.outside)),[])
 results.passed=true
}catch(e){
 console.error(e);results.failure=String(e);process.exitCode=1
 if(page!&&!page!.isClosed())await snap(page!,'controls-debug',0).catch(()=>{})
}finally{
 writeFileSync(report+'/controls.json',JSON.stringify(results,null,2))
 await browser.close();await sv.close()
}
