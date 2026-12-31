/** Public UI round trip from a copied lamp code and one portable JSON.
 * No storage writes from the driver. Only the game may write localStorage.
 */
import {receive} from './exports'
import {chromium,_electron,type Page,type Browser,type ElectronApplication} from 'playwright'
import {preview} from 'vite'
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {resolve} from 'node:path'
import {click,scene,state,observe,info,report,snap,pathExe} from '../lab'
import {ready,sync,resume} from './ui'
import {slotKey,share,parseShare,encode,def,verifiedBackup,type Save} from '../../src/sim'
const native=process.argv.includes('--native'),name=native?'native':'web'
let page:Page,app:Browser|ElectronApplication,sv:Awaited<ReturnType<typeof preview>>|undefined
if(native){
 app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp/v1','handoff-'))]})
 page=await app.firstWindow()
}else{
 sv=await preview({preview:{port:4639,host:'127.0.0.1'}})
 app=await chromium.launch({channel:'msedge',headless:true})
 page=await app.newPage({viewport:{width:1440,height:900}})
}
const o=observe(page),result:any={name,o}
const slots=async()=>{await click(page,'settings');await page.locator('#modal [data-do=slots]').click()}
const db=async()=>await page.evaluate((keys)=>keys.map(k=>localStorage.getItem(k)),[0,1,2].map(slotKey))
const choose=async(raw:string)=>{
 const input=page.waitForEvent('filechooser')
 await click(page,'importSave')
 await (await input).setFiles({name:'Wickbound-auto.json',mimeType:'application/json',buffer:Buffer.from(raw)})
}
const bookmark=async()=>await page.locator('#out-code').inputValue()
const retreat=async()=>{await click(page,'settings');await click(page,'home');await click(page,'quitNow');await ready(page,'hub')}
try{
 if(sv)await page.goto(sv.resolvedUrls!.local[0])
 await ready(page,'hub')
 result.device=await info(page)
 await click(page,'role',2)
 await click(page,'contracts');await click(page,'pact',0);await click(page,'pact',1);await click(page,'pact',3)
 assert.equal((await state(page)).contracts,3)
 await snap(page,'20-charter');await click(page,'close')
 await click(page,'share')
 const code=await bookmark();result.code=code
 assert.equal(parseShare(code)?.contracts,3)
 await snap(page,'21-preview-code');await click(page,'close')
 await click(page,'start');await ready(page,'map')
 const s=await state(page)
 assert.equal(share(s.game!.entry!),code)
 await sync(page,s,['visit',0])
 const r=s.game!,b=r.battle!,enemy=b.units[1]
 assert.equal(def(b.hand[0]).name,'落篆')
 await sync(page,s,['play',0,enemy.pos,0])
 assert.ok(b.tiles[enemy.pos].rune)
 await slots()
 const file=resolve(report,name+'-slot1.json')
 await receive(app,page,'exportSave',file)
 const raw=readFileSync(file,'utf8')
 assert.equal(raw,encode(s))
 assert.equal(encode(verifiedBackup(raw)!),raw)
 result.bytes=Buffer.byteLength(raw)
 const invalid=JSON.parse(raw)
 invalid.game.pot+=12
 const st=await db()
 await choose(JSON.stringify(invalid))
 await page.locator('#toast').filter({hasText:'存档数据'}).waitFor()
 assert.deepEqual(await db(),st)
 await choose(raw)
 await page.locator('#modal .panel').waitFor({state:'detached'})
 const moved=await state(page)
 assert.equal(moved.slot,1)
 assert.equal(encode(moved),encode({...s,slot:1}))
 await resume(page,moved)
 await sync(page,moved,['end'])
 assert.ok((moved.game!.stats.seals??0)>=1)
 await resume(page,moved)
 result.once=moved.game!.stats.seals
 assert.equal((await db())[0],raw)
 await slots();await snap(page,'22-transferred');await click(page,'slot',2)
 await ready(page,'hub')
 const blank=await state(page)
 assert.equal(blank.slot,2)
 await click(page,'share')
 for(const bad of [code+'A',code.slice(1),'WKS-999-'+code.slice(8),' '+code.slice(3)]){
    await page.locator('#in-code').fill(bad)
    await click(page,'applyCode');assert.equal(encode(await state(page)),encode(blank))
 }
 await page.locator('#in-code').fill(code);await click(page,'applyCode')
 await ready(page,'map')
 const practice=await state(page)
 assert.ok(practice.game!.practice)
 await sync(page,practice,['visit',0]);await sync(page,practice,['play',0,enemy.pos,0])
 assert.deepEqual(JSON.parse(encode(practice)).game.battle,JSON.parse(encode(s)).game.battle)
 await retreat()
 assert.deepEqual((await state(page)).profile,blank.profile)
 await click(page,'role',1)
 await click(page,'slots')
 const full=await db()
 await choose(raw);await page.locator('#toast').filter({hasText:'空白灯卷'}).waitFor()
 assert.deepEqual(await db(),full)
 await click(page,'slot',0);await ready(page,'battle')
 assert.equal(encode(await state(page)),raw)
 await sync(page,s,['end'])
 assert.equal(encode({...s,slot:1}),encode(moved))
 await resume(page,s)
 assert.ok(o.outside.length===0&&o.errors.length===0,JSON.stringify(o))
 result.passed=true
 console.log('PASS',result)
}finally{
 if(!result.passed)await snap(page,'handoff-diagnostic').catch(()=>{})
 writeFileSync(report+'/'+name+'-handoff.json',JSON.stringify(result,null,2))
 await app.close();await sv?.close()
}
