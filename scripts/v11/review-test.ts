import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
import {report,shots} from '../lab'
const proof=process.argv.includes('--proof')
const json=(name:string)=>JSON.parse(readFileSync(report+'/'+name+'.json','utf8'))
const app=await chromium.launch({channel:'msedge',headless:true})
const page=await app.newPage({viewport:{width:1520,height:930}})
page.setDefaultTimeout(7000)
const errors:string[]=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.url())})
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
const result:any={errors,pairs:0,tables:0,tiers:0,series:0,widths:[],passed:false}
const shot=async(key:string)=>page.screenshot({path:shots+'/review-'+key+'.jpg',type:'jpeg',quality:92,fullPage:true})
const pick=async(id:string,i:number)=>page.locator(id+' button').nth(i).click()
const check=async()=>{
 const full=await page.evaluate(()=>document.body.innerText)
 assert.ok(!/undefined|NaN|Infinity|\[object|__REVIEW__/.test(full))
 const error=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
 assert.ok(error<=1,'页面溢出 '+error)
}
try{
 await page.goto(pathToFileURL(resolve(shots,'review.html')).href)
 await page.evaluate(()=>document.fonts.ready)
 const images=json('comparison-web').entries
 assert.equal(await page.locator('nav button').count(),4)
 for(const [i,z] of images.entries()){
   await pick('#examples',i)
   const dim=await page.locator('.viewer img').evaluateAll(async nodes=>Promise.all((nodes as HTMLImageElement[]).map(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight,img.getAttribute('src')]})))
   assert.deepEqual(dim,['after','before'].map(k=>[1920,1080,'contrast/'+k+'-'+z.key+'.jpg']))
   assert.ok((await page.locator('#title').innerText()).includes(z.name))
   if(i===1)await shot('compare')
   for(const pos of [0,2,1]){
    await pick('#presets',pos)
    assert.equal(await page.locator('#split').inputValue(),String([100,50,0][pos]))
   }
   await page.locator('#split').press('ArrowRight')
   assert.equal(await page.locator('#split').inputValue(),'51')
   result.pairs++
 }
 await pick('nav',1)
 for(let s=0;s<2;s++)for(let r=0;r<2;r++)for(let t=0;t<5;t++){
   await pick('#stops',s);await pick('#risk',r);await pick('#strategy',t)
   await check()
   const rates=await page.locator('#wins strong').allTextContents()
   assert.equal(rates.length,3)
   assert.ok(rates.every((rate:string)=>t>=3?rate==='0.00%':parseFloat(rate)>0))
   if(s===0&&r===1&&t===0){assert.deepEqual(rates,['75.10%','75.13%','75.77%']);await shot('routes')}
   if(s===1&&r===1&&t===0)assert.deepEqual(rates,['77.83%','75.34%','83.20%'])
   result.tables++
 }
 await pick('nav',2)
 for(let i=0;i<=10;i++){
   await pick('#stars',i)
   assert.equal(await page.locator('#tierRows strong').count(),6)
   assert.ok((await page.locator('#level').innerText()).includes('×'+(1+i/10).toFixed(1)))
   await check()
   result.tiers++
 }
 await shot('tiers')
 await pick('nav',3)
 for(const [i,file] of (proof?['first-idle-native']:['burst-native','burst-web']).entries()){
   await pick('#side',i)
   const p=json(file)
   assert.equal((await page.locator('#summary b').first().textContent()),p.during.fps.toFixed(2))
   for(const [k,v] of p.sessions.entries()){
     await page.selectOption('#series',String(k))
     assert.equal(await page.locator('#graph circle').count(),v.burst.n)
     assert.ok((await page.locator('#measure').innerText()).includes(v.burst.fps.toFixed(2)+' FPS'))
     await check()
     if(i===0&&v.name==='cast-35')await shot('performance')
     result.series++
   }
 }
 for(const width of [390,768,1024,1280,1600,2560]){
   await page.setViewportSize({width,height:860})
   for(let n=0;n<4;n++){await pick('nav',n);await check()}
   result.widths.push(width)
 }
 assert.deepEqual(errors,[])
 result.passed=true
 console.log(result)
}finally{
 writeFileSync(report+(proof?'/review-proof.json':'/review.json'),JSON.stringify(result,null,2)+'\n')
 await app.close()
}
