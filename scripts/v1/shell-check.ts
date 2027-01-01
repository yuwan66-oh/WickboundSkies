import { _electron, type ElectronApplication,type Page } from 'playwright'
import {deepEqual,strictEqual,ok} from 'node:assert/strict'
import {tmp,discard,buildID} from '../v11/session'
import {readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {spawn} from 'node:child_process'
import {createRequire} from 'node:module'
import {scene,state,click,info,observe,report,snap,pathExe} from '../lab'
import {ready,journey,sync} from './ui'
import {encode} from '../../src/sim'

const argv=process.argv.slice(2)
const prod=argv.includes('--native')
const executable=prod?pathExe:createRequire(import.meta.url)('electron') as string
const out=prod?'shell':'shell-dev'
const folder=tmp(out)
const args=['--user-data-dir='+folder,...(prod?[]:[resolve('.')])]
const result:any={build:prod?buildID():undefined,passes:[],prod,observations:[]}
let app:ElectronApplication|undefined,page:Page
const wait=async(n=120)=>new Promise(resolve=>setTimeout(resolve,n))
const launch=async(phase:string)=>{
  app=await _electron.launch({executablePath:executable,args,timeout:25000})
  page=await app.firstWindow()
  result.observations.push(observe(page))
  page.on('requestfailed',req=>console.log('资源请求失败',req.url(),req.failure()?.errorText,req.headers().range))
  page.on('console',m=>{if(m.type()==='error')console.log('渲染错误',m.location().url,m.text())})
  await ready(page,phase)
  const where=await app.evaluate(({app})=>[app.getPath('userData'),app.getPath('sessionData'),app.isPackaged])
  deepEqual(where,[folder,folder,prod])
}
const close=async()=>{await app?.close();app=undefined}
const bounds=async()=>app!.evaluate(({BrowserWindow})=>{
   const w=BrowserWindow.getAllWindows()[0]
   return {normal:w.getNormalBounds(),content:w.getContentSize(),full:w.isFullScreen(),max:w.isMaximized()}
})
const alive=async()=>page.evaluate(()=>document.querySelector('canvas')!.getContext('webgl2')!.isContextLost()===false)
async function shell(){
 await launch('hub')
 result.device=await info(page)
 console.log('ready',result.device.width,result.device.height)
 await app!.evaluate(({BrowserWindow})=>{
    const w=BrowserWindow.getAllWindows()[0]
    w.setContentSize(1232,718)
    w.center()
 })
 await wait(650)
 result.before=await bounds()
 const s=await journey(page,2,170)
 await sync(page,s,['visit',0])
 await sync(page,s,['play',0,s.game!.battle!.units[1].pos,0])
 const raw=encode(s)
 await click(page,'settings');await page.locator('#modal [data-do=slots]').click()
 const got=page.waitForEvent('download',{timeout:3500}).catch(()=>undefined)
 await click(page,'exportSave')
 const file=await got
 await wait(500)
 const exp=join(folder,'Exports')
 const files=existsSync(exp)?readdirSync(exp):[]
 console.log('download event',!!file,'disk exports',files)
 result.export={event:!!file,files}
 if(file){
    await file.saveAs(join(folder,'download.json'))
    strictEqual(readFileSync(join(folder,'download.json'),'utf8'),raw)
 }else{
    strictEqual(files.length,1)
    strictEqual(readFileSync(join(exp,files[0]),'utf8'),raw)
 }
 await click(page,'close')
 result.passes.push('backup')
 await close()
 await launch('battle')
 result.resumed=await bounds()
 deepEqual(result.resumed.normal,result.before.normal)
 strictEqual(encode(await state(page)),raw)
 result.passes.push('window','midrun')
 await app!.evaluate(({powerMonitor})=>{powerMonitor.emit('suspend')})
 await wait(150)
 await app!.evaluate(({powerMonitor})=>{powerMonitor.emit('resume')})
 await page.locator('#toast').filter({hasText:'续上'}).waitFor()
 strictEqual(encode(await state(page)),raw)
 result.passes.push('suspend-event')
 const partial=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas')!,gl=canvas.getContext('webgl2')!
    const test=gl.getExtension('WEBGL_lose_context')
    if(!test)return false
    canvas.addEventListener('webglcontextlost',()=>{setTimeout(()=>test.restoreContext(),420)},{once:true})
    test.loseContext()
    return true
 })
 ok(partial)
 await page.locator('#world[data-device=lost]').waitFor()
 await page.keyboard.press('e')
 await page.locator('#world[data-device=ready]').waitFor()
 ok(await alive());strictEqual(encode(await state(page)),raw)
 await snap(page,'desktop-recovered')
 await sync(page,s,['end'])
 strictEqual(s.game?.stats.seals,1)
 result.passes.push('webgl-restore')
 const second=spawn(executable,args,{windowsHide:true,stdio:'ignore'})
 const outcome=await new Promise(resolve=>{const timer=setTimeout(()=>resolve('timeout'),12000);second.once('exit',code=>{clearTimeout(timer);resolve(code)})})
 result.second=outcome;strictEqual(outcome,0)
 strictEqual(encode(await state(page)),encode(s))
 result.passes.push('single-instance')
 await page.keyboard.press('F11');await wait(550)
 strictEqual((await bounds()).full,true)
 await close();await launch('battle')
 await wait(400)
 strictEqual((await bounds()).full,true)
 await page.keyboard.press('F11');await wait(550)
 result.exited=await bounds()
 strictEqual(result.exited.full,false)
 deepEqual(result.exited.normal,result.before.normal)
 result.passes.push('fullscreen')
 await close()
 writeFileSync(join(folder,'window.json'),JSON.stringify({rect:{x:-50000,y:81349,width:19000,height:10900}}))
 await launch('battle');await wait(240)
 const okArea=await app!.evaluate(({BrowserWindow,screen})=>{
   const b=BrowserWindow.getAllWindows()[0].getBounds()
   const w=screen.getDisplayMatching(b).workArea
   return {b,w,valid:b.x>=w.x-2&&b.y>=w.y-2&&b.width<=w.width+2&&b.height<=w.height+2}
 })
 result.clamped=okArea;ok(okArea.valid)
 strictEqual(encode(await state(page)),encode(s))
 result.passes.push('clamp')
 for(const o of result.observations){deepEqual(o.errors,[]);deepEqual(o.outside,[])}
 result.passed=true
 console.log('通过',result.passes)
}
try{await shell()}finally{
 if(!result.passed){console.log(JSON.stringify(result).slice(-1600));if(app)await snap(page!,out+'-diagnostic').catch(()=>{})}
 writeFileSync(report+'/'+out+'.json',JSON.stringify(result,null,2))
 await close();discard(folder)
}
