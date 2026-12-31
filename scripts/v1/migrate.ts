import {_electron,type ElectronApplication} from 'playwright'
import {createRequire} from 'node:module'
import {existsSync,mkdtempSync,writeFileSync,readdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve,join} from 'node:path'
import {strict as assert} from 'node:assert'
import {click,scene,state,snap,info,observe,report,pathExe} from '../lab'
import {ready,point} from './ui'
import {encode,read,LEGACY_KEY} from '../../src/sim'
import * as old from '../../archive/v0.2/src/sim'

const {inheritDatabase}=createRequire(import.meta.url)('../../desktop/migration.cjs')
const root=mkdtempSync(resolve('.tmp/v1/migration-'))
const packaged=process.argv.includes('--packaged')
const from=join(root,'old'),to=join(root,'new'),oldExe=resolve('releases/v0.2/WickboundSkies-win32-x64/WickboundSkies.exe')
const hash=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex').toUpperCase()
const manifest=(dir:string)=>{
 const db=join(dir,'Local Storage','leveldb')
 if(!existsSync(db))return []
 return readdirSync(db).sort().map(file=>({file,Hash:hash(join(db,file))}))
}
const live=resolve('releases/v0.2/WickboundSkies-win32-x64/WickboundData')
const before=manifest(live)
let app:ElectronApplication|undefined
async function run(profile:string,exe?:string){
 app=await _electron.launch({...(exe?{executablePath:exe}:{}),args:['--user-data-dir='+profile,...(exe?[]:[resolve('.')])],timeout:30000})
 const page=await app.firstWindow()
 const observed=observe(page)
 await ready(page,exe===oldExe?'hub':'battle')
 return {page,observed}
}
const reportData:any={packaged,existingLocalFiles:before.length}
try{
 const a=await run(from,oldExe)
 await click(a.page,'role',0);await click(a.page,'start');await click(a.page,'enter')
 await scene(a.page,'battle');await a.page.keyboard.press('1')
 const q=await point(a.page,31)
 await a.page.mouse.click(q.x,q.y)
 const legacy=await a.page.evaluate(k=>localStorage.getItem(k)!,LEGACY_KEY)
 const expected=old.restore(legacy)
 assert.equal(expected.game!.stats.plays,1)
 assert.deepEqual(a.observed.errors,[])
 await app!.close()
 const original=manifest(from)
 assert.equal(inheritDatabase(to,from),true)
 assert.equal(inheritDatabase(to,from),false)
 const z=await run(to,packaged?pathExe:undefined)
 const now=await state(z.page)
 assert.equal(now.schema,2);assert.equal(now.game!.classic,true)
 assert.equal(now.game!.battle!.classic,true)
 assert.deepEqual(now.profile,expected.profile)
 assert.deepEqual(now.settings,expected.settings)
 assert.equal(await z.page.evaluate(k=>localStorage.getItem(k),LEGACY_KEY),legacy)
 await snap(z.page,'legacy-resume')
 await z.page.keyboard.press('e');old.act(expected,'end')
 const after=await state(z.page)
 const strip=(x:any)=>JSON.parse(JSON.stringify(x,(k,v)=>k==='classic'?undefined:k==='effects'?[]:v))
 assert.deepEqual(strip(after.game),strip(expected.game))
 reportData.new=await info(z.page)
 assert.deepEqual(z.observed.errors,[])
 await app!.close()
 assert.deepEqual(manifest(from),original)
 assert.deepEqual(manifest(live),before)
 Object.assign(reportData,{passed:true,realProfileUntouched:true,sourceReadOnly:true,classicStep:true,slot:now.slot,legacyRetained:true})
 console.log('旧版原生→新版原生，战斗读档、精确续步和原件核验通过')
}finally{await app?.close().catch(()=>{});writeFileSync(report+'/migration.json',JSON.stringify(reportData,null,2))}
