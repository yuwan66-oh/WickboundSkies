import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
import {report,shots} from '../lab'
const quick=process.argv.includes('--proof')
const data=JSON.parse(readFileSync(report+(quick?'/film-proof.json':'/film.json'),'utf8'))
const app=await chromium.launch({channel:'msedge',headless:true})
const page=await app.newPage({viewport:{width:1520,height:921}})
page.setDefaultTimeout(10000)
const errors:string[]=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.url())})
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
const result:any={errors,tabs:[],alternatives:0,before:0,native:0,samples:0,modes:0}
const sample=async(k:string)=>{
 if(k==='film')assert.equal(await page.locator('video').getAttribute('poster'),'ultimates/surge-0.jpg')
 else{
    const picture=page.locator('#picture')
    await picture.waitFor({state:'visible'})
    await picture.evaluate((img:HTMLImageElement)=>img.decode())
    assert.equal(await picture.getAttribute('alt'),await page.locator('#title').innerText())
    if(k==='lightning')assert.equal(await picture.getAttribute('src'),'ultimates/cast-35.jpg')
 }
 await page.evaluate(()=>{window.scrollTo(0,0);return new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))})
 await page.screenshot({path:(quick?'.tmp/v11':shots)+'/album-'+k+'.jpg',type:'jpeg',quality:92,fullPage:true})
}
try{
 await page.goto(pathToFileURL(resolve(shots,'index.html')).href)
 await page.waitForFunction(()=>document.querySelector('video')!.readyState>1)
 const tabs=page.locator('nav button'),list=page.locator('#list button'),pair=page.locator('#pair'),win=page.locator('#where')
 await page.evaluate(()=>document.fonts.ready)
 assert.equal(await tabs.count(),6)
 assert.equal(await list.count(),data.shots.length)
 await sample('film')
 if(!quick){
   assert.equal(await list.count(),43)
   assert.equal(await page.locator('#short').getAttribute('href'),'../../media/v1.1/WickboundSkies-Highlights.mp4')
   for(let i=0;i<data.shots.length;i++){
     await list.nth(i).click()
     await page.waitForFunction((t:number)=>{const v=document.querySelector('video')!;return v.readyState>1&&!v.seeking&&Math.abs(v.currentTime-t)<1.2},+data.media.chapters[i].start_time)
     await page.locator('video').evaluate((v:HTMLVideoElement)=>v.pause())
     assert.equal(await page.locator('#title').innerText(),data.shots[i].name)
   }
   result.chapters=data.shots.length
   const short=JSON.parse(readFileSync(report+'/highlights.json','utf8'))
   assert.equal(short.shots.length,13)
   const clip=await app.newPage({viewport:{width:1280,height:720}})
   try{
     await clip.goto(pathToFileURL(resolve(shots,'index.html')).href)
     await clip.evaluate(()=>{
       const movie=document.createElement('video')
       movie.id='excerpt';movie.preload='auto';movie.src=(document.getElementById('short') as HTMLAnchorElement).href
       document.body.appendChild(movie)
     })
     await clip.waitForFunction(()=>(document.querySelector('#excerpt') as HTMLVideoElement).readyState>=2)
     const shotsInBrief=clip.locator('#excerpt')
     for(const [i,marker] of short.media.chapters.entries()){
       const time=+marker.start_time+short.shots[i].impactOffset+.23
       assert.ok(time<+marker.end_time)
       await shotsInBrief.evaluate((v:HTMLVideoElement,t)=>{v.currentTime=t},time)
       await clip.waitForFunction(t=>{
         const v=document.querySelector('#excerpt') as HTMLVideoElement
         return v.videoWidth===1920&&v.videoHeight===1080&&v.readyState>=2&&!v.seeking&&Math.abs(v.currentTime-t)<.11
       },time)
     }
     result.highlights=short.media.chapters.length
   }finally{await clip.close()}
 }
 for(const i of [1,2,3,4,5]){
   await tabs.nth(i).click()
   const total=await list.count()
   result.tabs.push(total)
   for(let j=0;j<total;j++){
     await list.nth(j).click()
     const verify=async()=>{
       const img=await page.locator('#picture').evaluate(async(v:HTMLImageElement)=>{await v.decode();return [v.naturalWidth,v.naturalHeight,v.getAttribute('src')]})
       assert.ok(+img[0]!>=1250)
       assert.equal(await page.locator('#open').getAttribute('href'),img[2])
       result.samples++
     }
     const modes=async(isNative:boolean)=>{
       if(quick||i>2)return
       assert.equal(await page.locator('#settings').isVisible(),true)
       const base=(await page.locator('#picture').getAttribute('src'))!
       const original=await page.locator('#stats').innerText()
       const ms=Number(original.match(/(\d+) ms/)![1])
       for(const [btn,kind] of [['fast','fast'],['calm','combined'],['fast','reduced'],['calm','']]){
         await page.locator('#'+btn).click()
         await verify()
         const file=kind?(isNative?'native/':'')+'modes/'+kind+'-'+base.split('/').at(-1):base
         assert.equal(await page.locator('#picture').getAttribute('src'),file)
         const stats=await page.locator('#stats').innerText()
         const fast=kind==='fast'||kind==='combined'
         assert.ok(stats.includes((fast?Math.round(ms*.46):ms)+' ms'))
         if(kind==='reduced'||kind==='combined')assert.ok(!stats.includes('顿帧'))
         if(!kind)assert.equal(stats,original)
         result.modes++
       }
     }
     await verify()
     await modes(false)
     if(await pair.isVisible()){
       result.before++;await pair.click();await verify()
       if(i===4){
          const second=page.locator('#answer')
          assert.equal(await second.isVisible(),true)
          assert.ok((await page.locator('#picture').getAttribute('src'))!.endsWith('/tale-'+j+'-0.jpg'))
          await second.click();await verify()
          assert.ok((await page.locator('#picture').getAttribute('src'))!.endsWith('/tale-'+j+'-1.jpg'))
          result.alternatives++
       }
     }
     if(await win.isVisible()){
       await win.click();result.native++
       await verify()
       await modes(true)
       if(await pair.isVisible()){
          await pair.click();await verify()
          if(i===4){await pair.click();await verify()}
       }
       await win.click()
     }
     if(quick&&j>=1)break
   }
   if(i===1){
     await list.first().click();await sample('lightning')
     await page.locator('#picture').click()
     assert.ok(await page.locator('dialog').isVisible());await page.keyboard.press('Escape')
     await page.locator('#watch').click()
     await page.waitForFunction(()=>!document.querySelector('video')!.paused)
     await page.locator('video').evaluate((v:HTMLVideoElement)=>v.pause())
   }
   if(i===3)await sample('device')
 }
 if(!quick)assert.equal(result.modes,320)
 assert.equal(result.tabs.reduce((a:number,b:number)=>a+b,0),61)
 if(!quick){assert.equal(result.before,12);assert.equal(result.alternatives,8)}
 for(const [width,height] of [[1280,720],[1920,1080],[1440,900],[390,844]]){
   await page.setViewportSize({width,height})
   const scroll=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
   assert.ok(scroll<2)
 }
 assert.deepEqual(errors,[])
 result.passed=true;console.log('PASS',result)
}finally{
 writeFileSync(report+(quick?'/preview-album.json':'/album.json'),JSON.stringify(result,null,2))
 await app.close()
}
