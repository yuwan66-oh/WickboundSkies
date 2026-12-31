import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdirSync,existsSync,writeFileSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import '../docs/playbook-data.js'

const runs=globalThis.WICK_ROUTES
const trace=JSON.parse(readFileSync('reports/v0.2/play.json','utf8'))
const file=pathToFileURL(resolve('docs/PLAYBOOK.html')).href
const browser=await chromium.launch({channel:'msedge',headless:true})
const result={steps:0,targets:0,keys:0,choices:0,rooms:0,images:0,widths:[],errors:[],passed:false}
const images=new Set()
mkdirSync('.tmp',{recursive:true})
try {
 const page=await browser.newPage({viewport:{width:1440,height:880}})
 page.setDefaultTimeout(4500)
 page.on('console',m=>{if(m.type()==='error')result.errors.push(m.text())})
 page.on('requestfailed',r=>{if(r.failure().errorText!=='net::ERR_ABORTED')result.errors.push(r.url())})
 page.on('pageerror',e=>result.errors.push(e.message))
 page.on('request',r=>{if(!r.url().startsWith('file:'))result.errors.push(r.url())})
 await page.goto(file+'#sword-61')
 assert.equal(await page.locator('#pos').inputValue(),'60')
 assert.match(await page.locator('#formula').textContent(),/246/)
 await page.evaluate(()=>document.fonts.ready)
 await page.screenshot({path:'.tmp/guide-sword.jpg',quality:94})
 for(const [j,r] of runs.entries()){
   await page.locator('#tabs button').nth(j).click()
   await page.locator('#boss').click()
   assert.equal(Number(await page.locator('#pos').inputValue()),r.steps.findIndex(x=>x.before&&x.room===10))
   for(const entry of r.route){
     await page.locator('[data-id="'+entry.id+'"]').click()
     assert.equal(await page.locator('[aria-current=true]').textContent(),entry.name)
     result.rooms++
   }
   await page.locator('#path button').first().click()
   assert.ok(await page.locator('#back').isDisabled())
   for(const [i,s] of r.steps.entries()){
     if(i)await page.keyboard.press('ArrowRight')
     const u=await page.evaluate(()=>({
       seq:+document.querySelector('#pos').value,p:document.querySelector('#target')?.dataset.p,
       action:document.querySelector('#action').textContent,key:document.querySelector('kbd')?.textContent,
       hexes:document.querySelectorAll('[data-cell]').length,
       selected:document.querySelector('#hand .chosen,figure.chosen')?.textContent,
       images:[...document.querySelectorAll('image,img')].map(el=>new URL(el.getAttribute('src')||el.getAttribute('href'),location.href).href),
       extra:document.documentElement.scrollWidth-innerWidth
     }))
     assert.equal(u.extra,0)
     assert.equal(u.seq,i);assert.equal(u.action,(s.key||'')+s.action);assert.equal(u.key,s.key)
     assert.equal(u.hexes,s.before?49:0)
     const t=trace[r.key].trace[i]
     if(s.key){result.keys++;assert.equal(s.key,t.op==='end'?'E':t.op==='surge'?'Q':t.i===-2?'G':String(t.i+1))}
     if(t.p>=0){assert.equal(Number(u.p),t.p);result.targets++}
     if(t.i>=0)assert.ok(u.selected.includes(t.card),t.card)
     if(s.stage==='pick'){assert.equal(u.selected,s.action.slice(2));result.choices++}
     result.steps++;for(const href of u.images)images.add(href)
     if(j===0&&[9,43,46,48].includes(i)){await page.waitForTimeout(100);await page.screenshot({path:'.tmp/guide-'+i+'.jpg',quality:93})}
   }
   assert.ok(await page.locator('#forward').isDisabled())
   await page.locator('#back').click()
   await page.keyboard.press('ArrowLeft')
   assert.equal(Number(await page.locator('#pos').inputValue()),r.steps.length-3)
   await page.locator('#forward').click()
 }
 for(const href of images)assert.ok(existsSync(fileURLToPath(href)))
 result.images=images.size
 await page.goto(file+'#blitz-47')
 await page.waitForSelector('#target[data-p="24"]')
 for(const width of [1280,1024,800,390]){
   await page.setViewportSize({width,height:width===1280?720:844})
   const size=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,
     bottom:Math.round(document.querySelector('.actions').getBoundingClientRect().bottom)}))
   result.widths.push(size);assert.equal(size.scroll,width)
   await page.screenshot({path:'.tmp/guide-width-'+width+'.jpg',quality:93})
 }
 assert.deepEqual(result.errors,[]);assert.equal(result.steps,183)
 result.passed=true
 console.log(result)
}finally{
 writeFileSync('reports/v0.2/playbook.json',JSON.stringify(result,null,2))
 await browser.close()
}
