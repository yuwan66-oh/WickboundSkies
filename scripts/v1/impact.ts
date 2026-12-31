/** Public replay UI. Check the new hit receipts against a separate simulation. */
import {chromium,_electron,type Browser,type ElectronApplication,type Page} from 'playwright'
import {preview} from 'vite'
import {strict as assert} from 'node:assert'
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {click,observe,report,info,snap,shots,pathExe} from '../lab'
import {ready} from './ui'
import {Reel,importReel} from '../../src/sim'
import {scenes} from '../../src/ui/chronicle'
const native=process.argv.includes('--native'),draft=process.argv.includes('--pilot')
const tag=(native?'native':'web')+'-impacts'+(draft?'-pilot':'')
const root=report+'/'
const mark=JSON.parse(readFileSync(root+'showcase.json','utf8')).best
mark['high-voltage']=JSON.parse(readFileSync(root+'high-voltage.json','utf8')).chosen
const rows:any[]=[]
let sv:Awaited<ReturnType<typeof preview>>|undefined
let app:Browser|ElectronApplication,page:Page
if(native){
 app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp/v1','receipts-'))]})
 page=await app.firstWindow()
}else{
 sv=await preview({preview:{host:'127.0.0.1',port:4255}})
 app=await chromium.launch({channel:'msedge',headless:true})
 page=await app.newPage({viewport:{width:1600,height:900}})
}
const o=observe(page),name=(n:string)=>(draft?'pilot-':'')+n
const result:any={o,rows}
try{
 if(sv)await page.goto(sv.resolvedUrls!.local[0])
 await ready(page,'hub')
 result.info=await info(page)
 await click(page,'role',2)
 const data=()=>page.evaluate(()=>JSON.stringify(localStorage))
 const initial=await data()
 await click(page,'journal')
 await snap(page,name('25-selection'))
 for(const [i,scene] of scenes.entries()){
   const file='replays/'+scene.id+'.json'
   assert.equal(readFileSync(root+file,'utf8'),readFileSync('assets/'+file,'utf8'))
   const q=new Reel(importReel(readFileSync(root+file,'utf8'))!)
   assert.equal(q.rec.entry.role,scene.role)
   assert.equal(q.rooms.length,18)
   await click(page,'demo',i)
   const scrub=page.locator('#scrub')
   await scrub.waitFor()
   assert.equal(+await scrub.inputValue(),scene.from)
   const target=mark[scene.id]
   assert.equal(target.seed,q.rec.entry.seed)
   const row:any={id:scene.id,from:scene.from,to:target.step,total:q.length}
   rows.push(row)
   if(target.step){
      assert.ok(target.step>scene.from&&target.step<=scene.from+6)
      const end=q.seek(target.step).game!.battle!
      const hits=end.effects.filter(e=>e.kind==='hit'&&!e.ally&&e.target!=='keg')
      const main=hits.slice().sort((a,b)=>b.value!-a.value!)[0]
      const total=hits.reduce((t,e)=>t+e.removed!,0)
      for(let j=scene.from+1;j<=target.step;j++){
        if(j===target.step)await snap(page,name('26-'+scene.id+'-before'),570)
        await page.keyboard.press('ArrowRight')
        assert.equal(+await scrub.inputValue(),j)
        if(j!==target.step)await page.waitForTimeout(340)
      }
      const stamp=page.locator('.impact-seal')
      await stamp.waitFor()
      row.removed=+(await stamp.locator('b').innerText())
      assert.equal(row.removed,total)
      row.seal=await stamp.locator('strong').innerText()
      const hit=page.locator('.gauge .thump b')
      await page.waitForFunction(v=>document.querySelector('.gauge .thump b')?.textContent===String(v),main.value)
      row.displayed=+(await hit.innerText())
      assert.equal(row.displayed,main.value)
      row.single=await page.locator('.gauge .thump em').innerText()
      assert.ok(row.single.includes(String(main.removed)))
      await snap(page,name('27-'+scene.id),176)
      const counts=await page.locator('.calculation .steps>div').count()
      assert.equal(counts,main.beats!.length)
      const boxes=await page.locator('.impact-seal,.calculation').evaluateAll(items=>items.map(el=>{
          const frame=document.querySelector('#frame')!.getBoundingClientRect()
          const r=el.getBoundingClientRect()
          return {top:(r.top-frame.top)/frame.height,bottom:(r.bottom-frame.top)/frame.height,left:(r.left-frame.left)/frame.width,right:(r.right-frame.left)/frame.width}
      }))
      row.boxes=boxes
      assert.equal(boxes.length,2)
      assert.ok(boxes.every(b=>b.top>0&&b.bottom<.91&&b.left>-.009&&b.right<1.001))
      console.log(row.id,row.seal,row.displayed,row.single,row.removed)
      if(q.scenes[target.step]==='victory')await ready(page,'victory')
   }else{
      assert.equal(scene.from,0)
      for(const ix of [0,5,11,17]){
         await scrub.fill(String(q.rooms[ix]))
         await ready(page,'battle')
         await snap(page,name('28-duel-'+ix))
      }
   }
   await scrub.fill(String(q.length))
   await ready(page,'victory')
   await click(page,'stopTape')
   assert.equal(await data(),initial)
 }
 assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
 result.passed=true
}finally{
 if(!result.passed){
   await page.screenshot({path:shots+'/'+tag+'-diagnostic.jpg'}).catch(()=>{})
   console.log('at',rows.at(-1),o)
 }
 writeFileSync(root+tag+'.json',JSON.stringify(result,null,2))
 await app.close()
 await sv?.close()
}
