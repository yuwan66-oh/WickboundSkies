import {strict as assert} from 'node:assert'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium,type Page} from 'playwright'
import sharp from 'sharp'
import {iso} from '../../src/sim'
import {primary,extras,digest,folder} from './frames'

const movie=pathToFileURL(resolve('media/v1.2/WickboundSkies-Reforged.mp4')).href
const dir=resolve('screenshots/v1.2')
mkdirSync(dir+'/viewer',{recursive:true})
const file=dir+'/compare.html',address=pathToFileURL(file).href
const browser=await chromium.launch({channel:'msedge',headless:true})
const errors:string[]=[],outside:string[]=[]
const all=[...primary,...extras]
const report:any={sha256:digest(readFileSync(file)),errors,outside,edge:browser.version(),pairs:0,layouts:[],cells:0,images:{}}
function view(p:Page){
 p.setDefaultTimeout(6500)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(r.url()!==movie&&!r.url().startsWith(pathToFileURL(dir+'/').href))outside.push(r.url())})
 p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text())})
}
async function wait(page:Page,key:string){
 await page.locator('#stage[data-key="'+key+'"] #wait').waitFor({state:'attached'})
 await page.locator('#wait').waitFor({state:'hidden'})
 const urls=await page.locator('.layer img').evaluateAll(imgs=>imgs.map(n=>{
   const i=n as HTMLImageElement
   return [i.getAttribute('src'),i.complete,i.naturalWidth,i.naturalHeight]
 }))
 assert.deepEqual(urls,['v1.2','v1.1'].map(tag=>[tag+'/'+key+'.jpg',true,1920,1080]))
}
async function photo(p:Page,id:string){
 const data=await p.screenshot({path:dir+'/viewer/'+id+'.jpg',fullPage:true,type:'jpeg',quality:95})
 report.images[id]=digest(data)
}
async function layout(page:Page){
 const box=await page.evaluate(`(()=>{
   const stage=document.getElementById('stage').getBoundingClientRect();
   const clips=[...document.querySelectorAll('button,a')].filter(e=>{
     if(!e.clientWidth)return false
     const a=e.getBoundingClientRect()
     return a.left< -1||a.right>innerWidth+1||e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2
   }).map(e=>e.textContent?.trim())
   return {w:innerWidth,h:innerHeight,dpr:devicePixelRatio,scroll:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,clips,
    width:stage.width,bottom:stage.bottom,aspect:stage.width/stage.height}
 })()`) as any
 report.layouts.push(box)
 assert.equal(box.scroll,box.w)
 assert.ok(Math.abs(box.aspect-16/9)<.003)
 assert.ok(box.bottom<box.h+1)
 assert.deepEqual(box.clips,[],'controls at '+box.w+' '+JSON.stringify(box.clips))
}
try{
 const page=await browser.newPage({viewport:{width:1600,height:900},offline:true})
 view(page)
 await page.goto(address)
 await wait(page,all[0])
 const stage=page.locator('#stage')
 const box=(await stage.boundingBox())!
 const range=page.locator('#scrub')
 const take=async()=>await sharp(await stage.screenshot()).removeAlpha().raw().toBuffer({resolveWithObject:true})
 const mid=await take()
 await page.mouse.move(box.x+box.width*.5,box.y+box.height*.32)
 await page.mouse.down()
 await page.mouse.move(box.x+box.width*.23,box.y+box.height*.63,{steps:8})
 await page.mouse.up()
 const pos=Number(await range.inputValue())
 assert.ok(Math.abs(pos-230)<5)
 await page.keyboard.press('ArrowRight')
 assert.equal(Number(await range.inputValue()),pos+16)
 await page.keyboard.press('Home');assert.equal(await range.inputValue(),'0')
 const fresh=await take()
 await page.keyboard.press('End');assert.equal(await range.inputValue(),'1000')
 const old=await take()
 let left=0,right=0,different=0,n=0
 const {width,height}=mid.info
 for(let y=5;y<height-5;y+=2)for(let x=6;x<width-6;x+=2){
   if(Math.abs(x-width/2)<48)continue
   const i=(x+y*width)*3
   for(let c=i;c<i+3;c++){
     const a=old.data[c],b=fresh.data[c]
     different+=Math.abs(a-b)
     if(x<width/2)left+=Math.abs(mid.data[c]-a)
     else right+=Math.abs(mid.data[c]-b)
     n++
   }
 }
 report.pixels={left:left/n,right:right/n,difference:different/n,channels:n}
 assert.ok(left/n<.3&&right/n<.3&&different/n>2,'clipping did not show the two independent renders')
 await page.keyboard.press('r');assert.equal(await range.inputValue(),'500')
 await photo(page,'compare')
 await page.getByRole('button',{name:'验格',exact:true}).click()
 for(let p=0;p<49;p++){
   const {x,y}=iso(p)
   await page.mouse.move(box.x+box.width*x/1600,box.y+box.height*y/900)
   assert.equal(await page.locator('#subject').textContent(),'第 '+(Math.floor(p/7)+1)+' 行 '+(p%7+1)+' 列')
   report.cells++
 }
 await page.keyboard.press('i')
 await page.getByRole('button',{name:'敌袭密集'}).click()
 await wait(page,'wen-zhong-danger')
 await page.getByRole('button',{name:'烛龙归墟'}).click()
 await wait(page,'gui-xu-danger')
 await page.locator('#zoom').click()
 await page.locator('#inspect').click()
 await page.mouse.move(box.x+box.width*.5,box.y+box.height*(315+37*1.46)/900)
 assert.equal(await page.locator('#subject').textContent(),'第 4 行 4 列')
 await photo(page,'inspection')
 await page.locator('#proof').click();await page.locator('dialog code').first().waitFor()
 assert.equal(await page.locator('dialog code').count(),2)
 if(await page.locator('#measures').isVisible()){
   await page.locator('#measures').click()
   const picker=page.locator('#traces')
   // The 26-cell mirror encounter belongs specifically to the long sweep.
   assert.equal(await picker.inputValue(),'hold-gui-xu-danger')
   await page.locator('#peak').focus()
   await page.keyboard.press('Enter')
   await picker.waitFor({state:'visible'})
   await photo(page,'measurement')
   const rows=await picker.locator('option').evaluateAll(a=>a.map(o=>(o as HTMLOptionElement).value))
   assert.equal(new Set(rows).size,64)
   const sources=await page.evaluate<Record<string,string>>('data.meters.files')
   assert.equal(Object.keys(sources).length,6)
   for(const [name,hash] of Object.entries(sources)){
     assert.match(name,/^(surfaces|burst|sustained)-(native|web)$/)
     assert.equal(digest(readFileSync(folder+'/'+name+'.json')),hash)
   }
   for(const id of rows){
     await picker.selectOption(id)
     const path=await page.locator('#charts svg path').evaluateAll(elements=>elements.map(e=>e.getAttribute('d')))
     assert.equal(path.length,2)
     for(const d of path)assert.ok(d&&d.length>90&&!/NaN|Infinity/.test(d))
     assert.equal(await page.locator('#charts output').count(),2)
     const start=page.locator('#scrutiny')
     await start.focus()
     await start.press('Home')
     assert.equal(await start.inputValue(),'0')
     await start.press('ArrowRight')
     assert.ok(Number(await start.inputValue())>0)
   }
   await picker.selectOption('hold-storm')
   await page.locator('#peak').click()
   const position=+(await page.locator('#scrutiny').inputValue())
   assert.ok(position>0&&position<20000)
   await page.locator('#charts').hover({position:{x:12,y:100}})
   assert.ok(+(await page.locator('#scrutiny').inputValue())<450)
   await page.locator('#jumpPair').click()
   await wait(page,'storm')
   await page.keyboard.press('t')
   assert.equal(await picker.inputValue(),'scene-storm')
   report.traces={rows,sources}
 }
 await page.keyboard.press('Escape');await page.keyboard.press('z');await page.keyboard.press('i')
 await page.locator('#extra').click()
 assert.equal(await page.locator('#choices button').count(),extras.length)
 await page.locator('#choices .row').first().click()
 await wait(page,extras[0])
 if(await page.locator('#film').isVisible()){
   const log=JSON.parse(readFileSync(folder+'/reel-web.json','utf8'))
   const shots=log.shots,chapters=log.media.chapters
   const verify=async(i:number)=>{
     const chapter=chapters[i]
     await page.waitForFunction(({i,t})=>{
       const v=document.querySelector('video')!
       return v.readyState>=2&&!v.seeking&&v.videoWidth===1920&&v.videoHeight===1080&&
         Math.abs(v.currentTime-t)<.05&&(document.getElementById('chapter') as HTMLSelectElement).selectedIndex===i
     },{i,t:Number(chapter.start_time)+.035})
     assert.equal(await page.locator('#reel').evaluate(v=>(v as HTMLVideoElement).currentSrc),movie)
   }
   await page.locator('#film').click()
   assert.equal(await page.locator('#chapter option').count(),16)
   await verify(shots.findIndex((s:any)=>s.key===extras[0]))
   // Let the browser paint the decoded still and clear its buffering spinner.
   await page.waitForFunction(()=>document.querySelector('video')!.readyState===4)
   await page.waitForTimeout(1950)
   await photo(page,'film')
   const decoded=[]
   for(let j=0;j<shots.length;j++){
     await page.locator('#chapter').selectOption(String(j))
     await verify(j)
     decoded.push(shots[j].key)
   }
   await page.locator('#reel').evaluate(async v=>{const t=v as HTMLVideoElement;t.muted=true;await t.play()})
   await page.waitForFunction(t=>document.querySelector('video')!.currentTime>t,+chapters.at(-1).start_time+.36)
   await page.locator('#still').click()
   await page.locator('#reel').waitFor({state:'detached'})
   await wait(page,shots.at(-1).key)
   report.reel={sha256:log.sha256,decoded,playing:true}
 }
 await page.locator('#full').click()
 await page.waitForFunction(()=>!!document.fullscreenElement)
 await page.keyboard.press('f')
 await page.waitForFunction(()=>!document.fullscreenElement)
 for(const key of all){
   await page.evaluate(k=>{location.hash=k},key)
   await wait(page,key)
   report.pairs++
   assert.equal(await page.locator('#from').getAttribute('href'),'v1.1/'+key+'.jpg')
   assert.equal(await page.locator('#to').getAttribute('href'),'v1.2/'+key+'.jpg')
 }
 await page.locator('#next').click();await wait(page,all[0])
 await page.keyboard.press('PageUp');await wait(page,all.at(-1)!)
 await page.keyboard.press('PageDown');await wait(page,all[0])
 for(const [width,height,dpr] of [[1280,720,1],[1920,1080,1],[2560,1080,1],[1280,800,1],[1152,648,1],[1024,768,1],[960,540,2],[768,1024,1],[390,844,2],[360,740,1]]){
   const other=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,offline:true})
   view(other)
   await other.goto(address+'#yu-jie-elements')
   await wait(other,'yu-jie-elements')
   if(width===1280||width===390||width===960)await photo(other,'view-'+width+'x'+height)
   await layout(other)
   if([390,960,1280].includes(width)&&await other.locator('#film').isVisible()){
      await other.locator('#film').click()
      await other.waitForFunction(()=>document.querySelector('video')!.readyState>=2)
      const ok=await other.locator('dialog').evaluate(v=>v.scrollWidth<=v.clientWidth+1&&v.scrollHeight<=v.clientHeight+1)
      assert.ok(ok,'film layout '+width+' × '+height)
      await other.keyboard.press('Escape')
      await other.locator('video').waitFor({state:'detached'})
      await wait(other,'yu-jie-elements')
   }
   if([390,960,1280].includes(width)&&report.traces){
      await other.keyboard.press('t')
      await other.locator('#traces').selectOption('hold-storm')
      assert.ok(await other.locator('dialog').evaluate(v=>v.scrollWidth<=v.clientWidth+1))
      await other.keyboard.press('Escape')
      await wait(other,'yu-jie-elements')
   }
   await other.close()
 }
 assert.deepEqual(errors,[])
 assert.deepEqual(outside,[])
 report.passed=true
 console.log(report.pairs,'pairs,',report.layouts.length,'layouts,',report.cells,'cells; raw pixel check',report.pixels)
}finally{
 writeFileSync(folder+'/viewer.json',JSON.stringify(report,null,2))
 await browser.close()
}
