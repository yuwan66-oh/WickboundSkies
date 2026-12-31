import {chromium} from 'playwright'
import {readFileSync,existsSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'
import {report,click,state,snap,scene,observe,info} from './lab'
import {listen,verifyMusic} from './soundcheck'
import {pressCell} from './motion'
import {act,encode} from '../src/sim'

const {extracted}=JSON.parse(readFileSync(report+'/archives.json','utf-8'))
const web=join(extracted,'WickboundSkies-Web'),program=join(web,'serve.mjs')
assert.ok(existsSync(program)&&existsSync(join(web,'Play-Web.cmd')))
assert.equal(existsSync(join(web,'node_modules')),false)
const app=spawn(process.execPath,[program],{cwd:web,windowsHide:true,stdio:['ignore','pipe','pipe']})
const readiness=new Promise<void>((ok,fail)=>{
 const timer=setTimeout(()=>fail(Error('Cannot start the extracted offline server')),8000)
 app.stdout.on('data',data=>{
   if(String(data).includes('http://127.0.0.1:4192/')){clearTimeout(timer);ok()}
 })
 app.stderr.once('data',data=>{clearTimeout(timer);fail(Error(String(data)))})
})
const browser=await chromium.launch({channel:'msedge',headless:true})
const data:Record<string,unknown>={web}
try{
 await readiness
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 const log=observe(page)
 data.log=log
 await page.goto('http://127.0.0.1:4192/')
 await scene(page,'hub')
 await page.locator('#loading').waitFor({state:'detached'})
 await listen(page)
 await click(page,'role',1)
 await click(page,'start')
 await click(page,'enter')
 await scene(page,'battle')
 data.info=await info(page)
 data.audio=await verifyMusic(page,'battle')
 const s=await state(page)
 for(let i=0;i<2;i++){
   await page.keyboard.press('1')
   await pressCell(page,32)
   assert.ok(act(s,'play',0,32))
   assert.equal(encode(await state(page)),encode(s))
 }
 await snap(page,'web-zip-1366',650)
 await page.reload()
 await scene(page,'battle')
 assert.equal(encode(await state(page)),encode(s))
 assert.deepEqual(log.errors,[])
 assert.deepEqual(log.outside,[])
 data.stats=s.game!.stats
 assert.equal(s.game!.stats.fire,8)
 data.passed=true
 console.log('Extracted browser package starts, plays music, detonates and restores offline.')
}finally{
 writeFileSync(report+'/portable-web.json',JSON.stringify(data,null,2))
 await browser.close()
 if(app.exitCode===null){
   const done=once(app,'exit');app.kill();await done
 }
}
