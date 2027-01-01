import {chromium,_electron,type Page,type ElectronApplication,type Browser} from 'playwright'
import {preview} from 'vite'
import {createHash} from 'node:crypto'
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,realpathSync,rmSync} from 'node:fs'
import {resolve,sep,dirname} from 'node:path'
import {strict as assert} from 'node:assert'
import {report,pathExe,observe,shots,version} from '../lab'
import {ready} from '../v1/ui'
import {slotKey,SLOT_KEY,encode,decode,type Save} from '../../src/sim'

export const native=process.argv.includes('--native'),platform=native?'native':'web'
const series=version.replace('.','')
export const work=resolve('.tmp',series)
mkdirSync(work,{recursive:true})
export const tmp=(prefix:string)=>mkdtempSync(resolve(work,prefix+'-'))
export function discard(dir:string){
 const a=realpathSync(dir),root=realpathSync(work)
 assert.equal(dirname(a),root)
 assert.ok(a.startsWith(realpathSync('.')+sep+'.tmp'+sep+series+sep))
 rmSync(a,{recursive:true,force:false,maxRetries:5,retryDelay:220})
}
export async function launch(width=1600,height=900,scale=1,exe=pathExe,extras:string[]=[],user?:string){
 let sv:Awaited<ReturnType<typeof preview>>|undefined
 let page:Page,app:Browser|ElectronApplication
 const dir=user??(native?tmp('desk'):'')
 if(native){
   app=await _electron.launch({executablePath:exe,args:['--user-data-dir='+dir,...extras],timeout:45000})
   page=await app.firstWindow()
 }else{
   sv=await preview({preview:{port:4273,host:'127.0.0.1'}})
   app=await chromium.launch({channel:'msedge',headless:true,args:extras})
   page=await app.newPage({viewport:{width,height},deviceScaleFactor:scale,acceptDownloads:true})
 }
 const checks=observe(page)
 page.setDefaultTimeout(20000)
 const end=async()=>{
    await app.close()
    await sv?.close()
    if(dir&&!user)discard(dir)
 }
 if(sv)await page.goto(sv.resolvedUrls!.local[0])
 return {app,page,checks,end}
}
export async function inject(page:Page,s:Save,id=0){
 const raw=encode(s)
 assert.ok(decode(raw),'fixture did not pass the production decoder')
 await page.evaluate(([key,val,ptr,n])=>{
   localStorage.setItem(key,val);localStorage.setItem(ptr,n)
 },[slotKey(id),raw,SLOT_KEY,String(id)])
 await page.reload({waitUntil:'domcontentloaded'})
 await ready(page,s.game?.stage??'hub')
}
export async function grab(page:Page,label:string,wait=0){
 if(wait)await page.waitForTimeout(wait)
 const base=label.startsWith('_')?work:shots
 const path=base+'/'+label+'.jpg'
 mkdirSync(dirname(path),{recursive:true})
 await page.screenshot({path,type:'jpeg',quality:96})
}
export const buildID=()=>createHash('sha256').update(readFileSync(native?resolve(pathExe,'../resources/app.asar'):'dist/index.html')).digest('hex')
export function record(key:string,stats:object){
 const path=report+'/'+key+'-'+platform+'.json'
 writeFileSync(path,JSON.stringify({...stats,build:buildID()},null,2))
}
