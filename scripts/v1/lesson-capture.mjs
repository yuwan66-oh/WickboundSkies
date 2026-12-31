/** Exercise both branches of each short training encounter with actual
 * public replay files. The engine has to accept and reconstruct each file
 * before seeking or advancing. No write access to the live player folder.
 */
import {chromium,_electron} from 'playwright'
import {preview} from 'vite'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {strict as check} from 'node:assert'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {observe,report,pathExe,click,info,shots} from '../lab.ts'
import {ready} from './ui.ts'
import {Reel,importReel,hero,iso} from '../../src/sim/index.ts'
const native=process.argv.includes('--native')
const channel=native?'native':'web'
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const read=p=>readFileSync(p,'utf8')
const path=report+'/lessons/'
const deck=JSON.parse(read(path+'review.json'))
const folder=shots+'/lessons'
mkdirSync(folder,{recursive:true})
const source=native?resolve(pathExe,'../resources/app.asar'):'releases/v1.0/WickboundSkies-Web/dist/index.html'
const log={passed:false,targets:{},channel,fingerprint:sha(readFileSync(source)),states:0,rows:[],shots:[],steps:0}
let app,server
if(!native)server=await preview({build:{outDir:'releases/v1.0/WickboundSkies-Web/dist'},preview:{host:'127.0.0.1',port:4205}})
try{
 app=native?await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp/v1','lesson-'))]}):await chromium.launch({channel:'msedge',headless:true})
 const page=native?await app.firstWindow():await app.newPage({viewport:{width:1600,height:900}})
 log.o=observe(page)
 if(server)await page.goto(server.resolvedUrls.local[0])
 await ready(page,'hub')
 log.device=await info(page)
 await click(page,'role',2)
 await click(page,'journal')
 const memory=()=>page.evaluate(()=>JSON.stringify(localStorage))
 const expected=await memory()
 const grab=async(file,pause)=>{
   await page.waitForTimeout(pause)
   await page.mouse.move(1,1)
   const name=folder+'/'+file
   await page.screenshot({path:name,type:'jpeg',quality:96,animations:'allow'})
   log.shots.push({path:name,sha256:sha(readFileSync(name))})
 }
 for(const c of deck.lessons){
   const initial=[]
   for(const [n,t] of c.variants.entries()){
      const raw=read(path+t.file)
      check.equal(t.sha256,sha(raw))
      const tape=new Reel(importReel(raw))
      check.equal(tape.length,t.at)
      const first=tape.seek(c.step).game.battle
      initial.push(sha(JSON.stringify(first)))
      const modal=page.waitForEvent('filechooser')
      await click(page,'loadTape')
      await (await modal).setFiles(resolve(path+t.file))
      const scrub=page.locator('#scrub')
      await scrub.waitFor()
      check.equal(Number(await scrub.getAttribute('max')),tape.length)
      await scrub.fill(String(c.step))
      await ready(page,'battle')
      check.equal(Number(await scrub.inputValue()),c.step)
      const rect=await page.locator('canvas').first().boundingBox()
      check.ok(rect?.width>0&&rect?.height>0)
      const {x,y}=iso(tape.rec.actions[c.step][2])
      const point={x:rect.x+x*rect.width/1600,y:rect.y+y*rect.height/900,unit:rect.width/1600}
      check.ok(point.x>0&&point.x<log.device.width&&point.y>0&&point.y<log.device.height)
      const target=log.targets[c.id]??={width:log.device.width,height:log.device.height,choices:[]}
      target.choices.push(point)
      if(!n)await grab(c.before,710)
      for(let j=c.step+1;j<=tape.length;j++){
        await page.keyboard.press('ArrowRight')
        await page.waitForFunction(x=>Number(document.querySelector('#scrub')?.value)===x,j)
        check.equal(await page.locator('.transport label span').textContent(),tape.captions[j])
        if(j!==tape.length)await page.waitForTimeout(320)
        log.steps++
      }
      await ready(page,'battle')
      const b=tape.seek(tape.length).game.battle
      check.equal(hero(b).hp,t.hero)
      await grab(t.frame,t.captions.length===2?930:660)
      const index=await page.locator('.transport b').innerText()
      check.equal(index,t.at+' / '+t.at)
      await click(page,'stopTape')
      await page.locator('[data-do="loadTape"]').waitFor()
      check.equal(await memory(),expected)
      log.states+=t.at
      log.rows.push({name:c.id,variant:n,record:t.file,sha256:t.sha256,decision:c.step,index:t.at,hero:t.hero,value:t.value})
   }
   check.equal(initial[0],initial[1])
   console.log(c.id,c.step,log.steps)
 }
 check.equal(log.states,deck.verifiedActions);check.equal(log.rows.length,12);check.equal(log.shots.length,18)
 check.equal(log.fingerprint,sha(readFileSync(source)))
 check.deepEqual(log.o.errors,[]);check.deepEqual(log.o.outside,[])
 if(native)writeFileSync('docs/v1/targets.js','window.WICK_SPOTS='+JSON.stringify(log.targets)+';\n')
 log.passed=true
}finally{
 writeFileSync(report+'/'+channel+'-lessons.json',JSON.stringify(log,null,2))
 await app?.close()
 await server?.close()
}
