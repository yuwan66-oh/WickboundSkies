import type { Page } from 'playwright'
import {strict as assert} from 'node:assert'
import {point} from '../v1/ui'
import {state} from '../lab'
import {inject} from '../v11/session'
import {digest,restore,type Take} from './frames'
import {encode} from '../../src/sim'
import {courts} from '../../src/view/field'

export const dragModes=['drag','lantern','vane','kiln']
export async function selectCard(page:Page,i:number){
 const el=page.locator('.hand [data-hand="'+i+'"]')
 const loc=await el.boundingBox()
 assert.ok(loc)
 // Centre the press in the unobscured, lower part of the card.
 await page.mouse.move(loc.x+loc.width*.48,loc.y+loc.height*.59)
 await page.mouse.down()
 await page.locator('.hand [data-hand="'+i+'"].selected').waitFor()
}
export async function stageFrame(page:Page,take:Take,version:'v1.1'|'v1.2',font:0|1|2=0,patterns=take.patterns||false){
 const {s,meta,apply}=restore(take)
 if(font)s.settings.font=font
 if(patterns!==!!take.patterns)s.settings.patterns=patterns
 const save=encode(s)
 const {key,mode,cmd,at,ms=0}=meta
 const [op,i=-1,p=-1]=cmd??[]
 await page.mouse.move(9,325)
 await inject(page,s)
 const stored=encode(await state(page))
 assert.equal(digest(stored),digest(save),key+' start')
 if(!font&&patterns===!!take.patterns)assert.equal(digest(stored),meta.before)
 await page.evaluate(()=>document.fonts.ready.then(()=>{}))
 await page.waitForTimeout(180)
 await page.evaluate(`(()=>{
   // Fix only the presentation clock for matched frames. rAF still drives
   // real Pixi draws. Performance measurements use a separate page.
   const clock=window
   clock.__probeMs=0
   Object.defineProperty(performance,'now',{configurable:true,value:()=>8570+clock.__probeMs})
 })()`)
 const drag=dragModes.includes(mode)
 let target:number|undefined
 if(op==='play'){
   const pos=await point(page,p)
   if(drag)await selectCard(page,i)
   else await page.keyboard.press(String(i+1))
   await page.mouse.move(pos.x,pos.y,{steps:4})
   await page.locator('#aim .tip').waitFor({timeout:3500})
   if(drag)await page.locator('.hand [data-hand="'+i+'"].dragging').waitFor({timeout:3500})
   target=p
   if(apply)await page.mouse.click(pos.x,pos.y)
 }else if(mode==='vision')await page.keyboard.down('Alt')
 else if(mode==='step')await page.keyboard.press('g')
 else if(mode==='hover'&&at!=null){
   const pos=await point(page,at)
   await page.mouse.move(pos.x,pos.y)
   target=at
   await page.locator('#aim .tip').waitFor()
 }else if(op==='end'){
   await page.locator('[data-do=end]').click()
   await page.mouse.move(9,325)
 }
 await page.evaluate(async ([ms,apply])=>{
   ;(window as any).__probeMs=ms
   await new Promise<void>(done=>requestAnimationFrame(()=>done()))
   for(const a of document.getAnimations()){
     a.pause()
     const node=(a.effect as KeyframeEffect)?.target
     const dynamic=node instanceof Element&&node.closest('#fx, .hand.deal')
     a.currentTime=apply&&dynamic?ms:8570+ms
   }
   await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
 },[ms||360,Number(apply)] as const)
 const final=encode(await state(page))
 if(!font&&patterns===!!take.patterns)assert.equal(digest(final),meta.after,key+' after')
 else if(!apply)assert.equal(digest(final),digest(save))
 const data=await page.locator('#world canvas').evaluate((el:HTMLCanvasElement)=>{
   const gl=el.getContext('webgl2')!
   const info={...el.dataset}
   return {info,error:gl.getError(),clock:performance.now(),frame:document.getElementById('frame')!.className,
     target:document.querySelector('#aim .tip h3')?.textContent?.trim(),dragging:!!document.querySelector('.hand .dragging')}
 })
 assert.ok(data.info.api?.includes('WebGL 2.0'))
 assert.equal(data.info.fence,'ready')
 assert.equal(data.error,0)
 assert.equal(data.dragging,drag)
 if(version==='v1.2')assert.equal(data.info.scenery,courts[meta.court].key)
 if(mode==='vision')assert.match(data.frame,/ground/)
 if(mode==='step'||drag)assert.match(data.frame,/casting/)
 if(apply&&op==='play')assert.equal(data.info.spell,String(s.game!.battle!.hand[i]%100))
 return {meta,before:digest(stored),after:digest(final),tile:target,...data}
}
export async function releaseFrame(page:Page,take:Take){
 if(take.key==='vision')await page.keyboard.up('Alt')
 if(dragModes.some(k=>take.key.endsWith(k))){
   await page.mouse.move(9,325)
   await page.mouse.up()
 }
}
