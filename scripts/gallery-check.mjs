import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdirSync,existsSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'

const file=pathToFileURL(resolve('screenshots/compare.html')).href
const browser=await chromium.launch({channel:'msedge',headless:true})
const result={links:[],tabs:[],sizes:[],errors:[],passed:false}
const seen=new Set()
function local(href) {
  assert.equal(new URL(href).protocol,'file:')
  const path=fileURLToPath(href)
  assert.ok(path.startsWith(resolve('.')+'\\')||path.startsWith(resolve('.')+'/'))
  assert.ok(existsSync(path),href)
  seen.add(decodeURIComponent(href.slice(file.lastIndexOf('/screenshots/'))))
}
mkdirSync('.tmp',{recursive:true})
try {
 const page=await browser.newPage({viewport:{width:1440,height:960}})
 page.setDefaultTimeout(5000)
 page.on('console',m=>{if(m.type()==='error')result.errors.push(m.text())})
 page.on('pageerror',e=>result.errors.push(e.message))
 page.on('request',r=>{if(!r.url().startsWith('file:'))result.errors.push(r.url())})
 await page.goto(file)
 await page.evaluate(()=>document.fonts.ready)
 const tabs=page.locator('#tabs button')
 assert.equal(await tabs.count(),10)
 for(let i=0;i<10;i++) {
   await tabs.nth(i).click()
   const pair=await page.evaluate(async()=>{
     const old=document.querySelector('#old'),now=document.querySelector('#new')
     await Promise.all([old.decode(),now.decode()])
     return {title:document.querySelector('#headline').textContent,old:old.src,new:now.src,
       width:[old.naturalWidth,now.naturalWidth],active:[...document.querySelectorAll('nav button')].map(el=>el.getAttribute('aria-pressed'))}
   })
   assert.deepEqual(pair.active,Array.from({length:10},(_,j)=>String(i===j)))
   assert.deepEqual(pair.width,[1600,1600])
   for(const key of ['old','new'])local(pair[key])
   const [left,right]=await page.locator('.control a').evaluateAll(nodes=>nodes.map(n=>n.href))
   assert.equal(left,pair.old);assert.equal(right,pair.new)
   result.tabs.push(pair.title)
 }
 await tabs.first().click()
 const area=page.locator('#ratio'),box=await area.boundingBox()
 const y=box.y+box.height*.51
 await page.mouse.move(box.x+box.width*.43,y)
 await page.mouse.down()
 result.drag=[]
 for(const f of [.85,.18,.43]){
   await page.mouse.move(box.x+box.width*f,y,{steps:8})
   const v=Number(await area.inputValue())
   assert.ok(Math.abs(v-f*100)<=2)
   assert.equal(await page.locator('#duel').evaluate(el=>el.style.getPropertyValue('--p')),v+'%')
   result.drag.push(v)
 }
 await page.mouse.up()
 for(const key of ['End','Home','ArrowRight'])await area.press(key)
 assert.equal(await area.inputValue(),'1')
 await page.mouse.click(box.x+box.width*.43,y)
 const grid=page.locator('.grid img')
 result.thumbnails=await grid.count()
 assert.equal(result.thumbnails,30)
 for(const image of await grid.all()){
   await image.scrollIntoViewIfNeeded()
   assert.ok(await image.evaluate(async el=>{await el.decode();return el.naturalWidth>=1000&&el.src===el.parentElement.href}))
 }
 for(const href of await page.locator('a').evaluateAll(nodes=>nodes.map(n=>n.href)))local(href)
 result.links=[...seen].sort()
 assert.equal(seen.size,59)
 for(const [width,height] of [[1440,960],[800,840],[390,844]]){
   await page.setViewportSize({width,height})
   await page.evaluate(()=>window.scrollTo(0,0))
   await page.waitForTimeout(200)
   const layout=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,loaded:[...document.images].filter(i=>i.naturalWidth).length}))
   assert.equal(layout.width,layout.scroll);assert.equal(layout.loaded,32)
   result.sizes.push(layout)
   await page.screenshot({path:'.tmp/gallery-'+width+'.jpg',quality:93})
 }
 assert.deepEqual(result.errors,[])
 result.passed=true
 console.log('Gallery checked',JSON.stringify({tabs:result.tabs.length,links:seen.size,drag:result.drag,thumbnails:result.thumbnails,sizes:result.sizes}))
}finally{
 writeFileSync('reports/v0.2/gallery.json',JSON.stringify(result,null,2))
 await browser.close()
}
