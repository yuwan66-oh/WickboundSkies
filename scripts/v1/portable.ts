/** Run only inside the temporary tree from archive.ps1. Keep the actual player's
 * data directory out of all child processes. Exercise automatic (untargeted)
 * profile selection on the extracted executable. */
import {chromium,_electron,type ElectronApplication} from 'playwright'
import type {Server} from 'node:http'
import {once} from 'node:events'
import {strict as check} from 'node:assert'
import {readFileSync,writeFileSync,existsSync,readdirSync,mkdirSync,realpathSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {click,info,observe,scene,state,report} from '../lab'
import {journey,resume,point,ready,sync} from './ui'
import {receive} from './exports'
import {LEGACY_KEY,encode,verifiedBackup} from '../../src/sim'
import * as old from '../../archive/v0.2/src/sim'
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
const {ticket,checksums,packages}=read(report+'/archives.json')
const action=process.argv[2]
check.match(ticket,/^[a-f0-9]{32}$/)
const root=resolve('.tmp/v1/portable-'+ticket)
check.equal(realpathSync(root),root)
const exeDir='WickboundSkies-win32-x64',entry='WickboundSkies.exe'
const desk=join(root,'v1.0',exeDir),web=join(root,'v1.0','WickboundSkies-Web')
const exe=join(desk,entry),classic=resolve('releases/v0.2',exeDir,entry)
const oldProfile=join(root,'v0.2',exeDir,'WickboundData')
const primary=join(desk,'WickboundData'),alt=join(desk,'..','WickboundSkies-Data')
const hash=(s:Buffer|string)=>createHash('sha256').update(s).digest('hex').toUpperCase()
const path=join(root,'test.json')
const result:any=existsSync(path)?read(path):{ticket,steps:[],checksums,profiles:[],checks:[]}
check.deepEqual(result.checksums,checksums)
check.equal(hash(readFileSync(exe)),checksums[exeDir+'/'+entry])
const db=(dir:string)=>{
 const d=join(dir,'Local Storage','leveldb')
 return readdirSync(d).sort().map(x=>[x,hash(readFileSync(join(d,x)))])
}
function same(){
 check.deepEqual(db(oldProfile),result.old)
 for(const p of packages)for(const e of p.manifest)check.equal(hash(readFileSync(join(root,'v1.0',p.product,e.file))),e.sha256)
}
async function browser(){
 const {serve}=await import(pathToFileURL(join(web,'serve.mjs')).href)
 const sv=serve(0) as Server
 await once(sv,'listening')
 const app=await chromium.launch({channel:'msedge',headless:true})
 const page=await app.newPage({viewport:{width:1280,height:720}})
 const o=observe(page)
 try{
  const addr=sv.address()
  check.ok(addr&&typeof addr==='object'&&addr.address==='127.0.0.1')
  await page.goto('http://127.0.0.1:'+addr.port+'/')
  await ready(page,'hub')
  const device=await info(page)
  check.deepEqual(device.images,[])
  await click(page,'role',2);await click(page,'journal');await click(page,'demo',0)
  const scrub=page.locator('#scrub')
  await scrub.waitFor()
  const step=+await scrub.inputValue()
  check.ok(step>60)
  await page.keyboard.press('ArrowRight')
  check.equal(+await scrub.inputValue(),step+1)
  await click(page,'stopTape');await click(page,'close')
  const s=await journey(page,2,170)
  await sync(page,s,['visit',0])
  await sync(page,s,['play',0,s.game!.battle!.units[1].pos,0])
  await resume(page,s)
  await sync(page,s,['end'])
  await resume(page,s)
  check.equal(s.game!.stats.seals,1)
  check.deepEqual(o.errors,[]);check.deepEqual(o.outside,[])
  result.web={device,o,step,host:addr.address,resumes:2,seals:s.game!.stats.seals}
 }finally{
   await app.close();sv.closeAllConnections();sv.close()
 }
}
async function legacy(){
 check.ok(!existsSync(oldProfile))
 mkdirSync(oldProfile,{recursive:true})
 const app=await _electron.launch({executablePath:classic,args:['--user-data-dir='+oldProfile]})
 try{
   const page=await app.firstWindow()
   const o=observe(page)
   await ready(page,'hub')
   check.equal(await app.evaluate(({app})=>app.getPath('userData')),oldProfile)
   await click(page,'role',0);await click(page,'start');await click(page,'enter')
   await scene(page,'battle');await page.keyboard.press('1')
   const q=await point(page,31);await page.mouse.click(q.x,q.y)
   const raw=await page.evaluate(k=>localStorage.getItem(k)!,LEGACY_KEY)
   const s=old.restore(raw)
   check.equal(s.game!.stats.plays,1)
   writeFileSync(join(root,'old.json'),raw)
   result.oldHash=hash(raw)
   check.deepEqual(o.errors,[]);check.deepEqual(o.outside,[])
 }finally{await app.close()}
 result.old=db(oldProfile)
}
async function launch(x:string){
 let app:ElectronApplication|undefined
 try{
   app=await _electron.launch({executablePath:exe,args:[],timeout:30000})
   const page=await app.firstWindow(),o=observe(page)
   const profile=await app.evaluate(({app})=>app.getPath('userData'))
   check.ok(profile===primary||profile===alt,'系统目录意外 '+profile)
   const label=profile===primary?'primary':'alternate'
   result.profiles.push({x,label})
   console.log('profile',x,label)
   await ready(page,'battle')
   const saved=await state(page)
   check.ok(saved.game?.classic&&saved.game?.battle?.classic&&saved.slot===0)
   const raw=readFileSync(join(root,'old.json'),'utf8')
   check.equal(await page.evaluate(k=>localStorage.getItem(k),LEGACY_KEY),raw)
   const expected=old.restore(raw)
   const strip=(obj:any)=>JSON.parse(JSON.stringify(obj,(key,value)=>key==='classic'?undefined:key==='effects'?[]:value))
   const sfile=join(root,'after.json')
   if(x==='normal'){
     check.equal(label,'primary')
     check.deepEqual(strip(saved.game),strip(expected.game))
     check.deepEqual(saved.profile,expected.profile)
     check.deepEqual(saved.settings,expected.settings)
     result.device=await info(page)
     await page.keyboard.press('e');old.act(expected,'end')
     const moved=await state(page)
     check.deepEqual(strip(moved.game),strip(expected.game))
     writeFileSync(sfile,encode(moved))
   }else{
     const exact=readFileSync(sfile,'utf8')
     const details={x,actual:hash(encode(saved)),expected:hash(exact)}
     result.checks.push(details)
     check.equal(details.actual,details.expected,'启动没有拾取最新进度 '+x)
     check.equal(label,'alternate')
     if(x==='locked'){
       old.act(expected,'end')
       const p=old.legal(expected.game!.battle!,old.STEP)[0]
       await page.keyboard.press('g')
       const q=await point(page,p)
       await page.mouse.click(q.x,q.y)
       check.ok(old.act(expected,'play',old.STEP,p))
       const moved=await state(page)
       check.deepEqual(strip(moved.game),strip(expected.game))
       const next=encode(moved)
       check.notEqual(next,exact)
       await click(page,'settings');await page.locator('#modal [data-do=slots]').click()
       const file=join(root,'export.json')
       await receive(app,page,'exportSave',file)
       check.equal(readFileSync(file,'utf8'),next)
       check.equal(encode(verifiedBackup(next)!),next)
       writeFileSync(sfile,next)
       result.exported=hash(next)
     }
   }
   check.deepEqual(o.errors,[]);check.deepEqual(o.outside,[])
 }finally{await app?.close()}
 same()
}
try{
 if(action==='first'){
  check.deepEqual(result.steps,[])
  check.ok(!existsSync(alt)&&!existsSync(primary))
  await browser()
  await legacy()
  await launch('normal')
  result.primary=db(primary)
 }else if(action==='locked'){
   check.deepEqual(result.steps,['first'])
   await launch('locked')
   await launch('locked-restart')
   check.deepEqual(result.primary,db(primary))
 }else if(action==='restored'){
   check.deepEqual(result.steps,['first','locked'])
   await launch('unlocked')
   check.deepEqual(result.primary,db(primary))
   result.passed=true
 }else throw Error('请通过 portable.ps1 运行。')
 result.steps.push(action)
 console.log('PASS',action)
}finally{
 writeFileSync(path,JSON.stringify(result,null,2))
 writeFileSync(report+'/portable.json',JSON.stringify(result,null,2))
}
