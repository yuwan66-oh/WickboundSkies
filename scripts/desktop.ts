import { _electron, type ElectronApplication, type Page } from 'playwright'
import { mkdtempSync,writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
import {click,info,measure,observe,pathExe,report,scene,snap,state,version} from './lab'
import {listen,verifyMusic,audioState} from './soundcheck'
import {busy} from './motion'
import {iso} from '../src/sim'
const userData=mkdtempSync(resolve('.tmp','electron-test-'))
const exe=process.argv[2]||pathExe
const results:Record<string,unknown>={exe,version}
let app:ElectronApplication,page:Page
async function boot(){
 app=await _electron.launch({executablePath:exe,args:['--user-data-dir='+userData],timeout:30000})
 page=await app.firstWindow({timeout:15000})
 const report=observe(page)
 await page.waitForSelector('#loading',{state:'detached',timeout:20000})
 return report
}
const coords=async(p:number)=>{
 const {x,y}=iso(p),box=(await page.locator('#frame').boundingBox())!
 return {x:box.x+x*box.width/1600,y:box.y+y*box.height/900}
}
try{
 const log=await boot();results.log=log
 await scene(page!,'hub')
 await snap(page!,'desktop-hub')
 results.env=await info(page!)
 await listen(page!)
 await click(page!,'role',0)
 results.hubAudio=await verifyMusic(page!,'hub')
 await click(page!,'start');await click(page!,'enter')
 await scene(page!,'battle')
 await page!.waitForTimeout(1150)
 await snap(page!,'desktop-battle')
 results.battleAudio=await verifyMusic(page!,'battle')
 results.frame=await measure(page!,5000)
 await page!.keyboard.press('1')
 await page!.waitForSelector('.card.selected')
 const q=await coords(31)
 await page!.mouse.move(q.x,q.y)
 await page!.mouse.click(q.x,q.y)
 const played=await state(page!)
 assert.equal(played.game!.battle!.units[1].pos,33)
 await page!.keyboard.down('Alt')
 assert.equal(await page!.locator('#frame.ground').count(),1)
 await page!.keyboard.up('Alt')
 await page!.keyboard.press('l')
 await page!.locator('.ledger article').waitFor()
 await page!.keyboard.press('Escape')
 await page!.keyboard.press('e')
 assert.equal((await state(page!)).game!.battle!.turn,2)
 await page!.keyboard.press('Escape')
 await page!.locator('button[data-key="mute"]').click()
 results.muted=await verifyMusic(page!,'battle',true)
 await page!.locator('input[data-key="volume"]').focus()
 await page!.keyboard.press('Home')
 await page!.keyboard.press('ArrowRight')
 await page!.keyboard.press('Escape')
 await page!.keyboard.press('F11')
 await page!.waitForFunction(async()=>await window.wickDesktop!.isFull())
 await snap(page!,'desktop-fullscreen',520)
 results.fullscreen=await info(page!)
 await page!.keyboard.press('F11')
 await page!.waitForFunction(async()=>!(await window.wickDesktop!.isFull()))
 const checkpoint=await state(page!)
 results.audio=await audioState(page!)
 assert.ok((results.audio as {sfx:number[]}).sfx.length>=3)
 await app!.close()
 results.resumeLog=await boot()
 await scene(page!,'battle')
 assert.deepEqual(await state(page!),checkpoint)
 assert.equal(checkpoint.settings.mute,true)
 assert.equal(checkpoint.settings.volume,.01)
 results.restart=true
 // Check continuous pointer aiming and an actual detonation in the same packaged executable.
 await page!.keyboard.press('Escape')
 await click(page!,'home')
 await click(page!,'quitNow')
 await scene(page!,'hub')
 await click(page!,'role',1)
 await page!.keyboard.press('Escape')
 await page!.locator('input[data-key="seed"]').fill('1506')
 await click(page!,'close')
 await click(page!,'start')
 await click(page!,'enter')
 const active=await busy(page!)
 results.busy=active
 assert.ok(active.glDrawFrames.fps>=60)
 assert.deepEqual((results.resumeLog as {errors:string[]}).errors,[])
 results.keys=['1','Alt','L','Esc','E','Esc','F11','F11']
 assert.deepEqual(log.errors,[])
 assert.deepEqual(log.outside,[])
 results.passed=true
}catch(e){
 console.error(e);results.failure=String(e);process.exitCode=1
 if(page!&&!page!.isClosed())await snap(page!,'desktop-debug').catch(()=>{})
}finally{
 if(app!)await app!.close().catch(()=>{})
 console.log(JSON.stringify(results,null,2))
 writeFileSync(report+'/'+(process.argv[2]?'portable':'desktop')+'.json',JSON.stringify(results,null,2))
}
