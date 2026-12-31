import type {Page} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {strict as assert} from 'node:assert'
import {SAVE_KEY,SLOT_KEY,type Save} from '../src/sim'
export const version='v'+JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)
export const report='reports/'+version
export const shots='screenshots/'+version+(process.argv.includes('--native')?'/native':'')
mkdirSync(report,{recursive:true});mkdirSync(shots,{recursive:true});mkdirSync('.tmp',{recursive:true})
export const pathExe=resolve('releases/'+version+'/WickboundSkies-win32-x64/WickboundSkies.exe')
export function observe(page:Page){
  page.setDefaultTimeout(9500)
  const errors:string[]=[],warnings:string[]=[],outside:string[]=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,560));if(m.type()==='warning')warnings.push(m.text().slice(0,380))})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(!/^(http:\/\/127\.0\.0\.1|wick:|blob:|data:)/.test(r.url()))outside.push(r.url().slice(0,120))})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  return {errors,warnings,outside}
}
export async function state(page:Page):Promise<Save>{
  return page.evaluate(([key,ptr])=>JSON.parse(localStorage.getItem(key.slice(0,-1)+(localStorage.getItem(ptr)||0))!),[SAVE_KEY,SLOT_KEY])
}
export async function snap(page:Page,name:string,wait=240){
 await page.waitForTimeout(wait)
 await page.screenshot({path:shots+'/'+name+'.jpg',type:'jpeg',quality:95})
}
export async function info(page:Page){
  return page.evaluate(()=>{
    const c=document.querySelector('canvas')!,gl=c.getContext('webgl2')!
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    return {url:location.href,title:document.title,width:innerWidth,height:innerHeight,dpr:devicePixelRatio,
      webgl:gl.getParameter(gl.VERSION),renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
      ua:navigator.userAgent,fonts:['Brush','Title','Song'].map(x=>document.fonts.check('22px '+x)),images:[...document.images].filter(el=>el.complete&&!el.naturalWidth).map(el=>el.src)}
  })
}
export const locate=(page:Page,id:string,i?:number)=>page.locator('[data-do="'+id+'"]'+(i==null?'':'[data-i="'+i+'"]')).first()
export const click=(p:Page,id:string,i?:number)=>locate(p,id,i).click()
export async function scene(page:Page,phase:string){
 await page.locator('#frame[data-scene="'+phase+'"]').waitFor({state:'visible'})
}
export async function measure(page:Page,ms=4500){
 return page.evaluate(`(async ms=>{
   const gl=document.querySelector('canvas').getContext('webgl2')
   const original=gl.drawElements
   let drew=false,total=0
   gl.drawElements=function(...a){drew=true;total++;return original.apply(this,a)}
   const frames=[],paint=[]
   await new Promise(done=>{
     function tick(t){
       frames.push(t)
       if(drew){paint.push(t);drew=false}
       if(t-frames[0]>=ms)done()
       else requestAnimationFrame(tick)
     }
     requestAnimationFrame(tick)
   })
   gl.drawElements=original
   const metrics=(a)=>{
     const time=a[a.length-1]-a[0]
     const deltas=a.slice(1).map((x,i)=>x-a[i]).sort((x,y)=>x-y)
     return {frames:a.length,seconds:+(time/1e3).toFixed(3),fps:+((a.length-1)*1000/time).toFixed(2),
       medianMs:+(deltas[Math.floor(deltas.length*.5)]??0).toFixed(2),p95Ms:+(deltas[Math.floor(deltas.length*.95)]??0).toFixed(2),
       over33:deltas.filter(d=>d>33.34).length}
   }
   return {requestAnimationFrame:metrics(frames),glDrawFrames:metrics(paint),drawCalls:total}
 })(${ms})`)
}
export async function navigate(page:Page,role:number,seed:number,menus=false){
  await scene(page,'hub')
  await click(page,'role',role)
  if(role===1)await snap(page,'01-camp-lamp',430)
  if(menus){
    await snap(page,'01-camp-'+role,440)
    await click(page,'book');await snap(page,'02-cards');await page.locator('.veil .card').first().click();await snap(page,'03-upgrades');await click(page,'back')
    await click(page,'tab',1);await snap(page,'04-relics');await click(page,'close')
    await click(page,'forge');await snap(page,'05-forge');await click(page,'close')
  }
  await page.keyboard.press('Escape')
  await page.locator('input[data-key="seed"]').fill(String(seed))
  await page.locator('button[data-key="calm"]').click()
  if(menus)await snap(page,'06-settings')
  await click(page,'close')
  await click(page,'start')
  await scene(page,'map')
  assert.equal((await state(page)).game!.seed,seed)
}
