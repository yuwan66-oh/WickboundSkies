/** Boot both released programs. All data used here is generated from real
 * v1.1 rules, and every default-path boot lives inside a new throwaway tree. */
import {chromium,_electron,type Page} from 'playwright'
import {once} from 'node:events'
import type {Server} from 'node:http'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {join,resolve,dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {cpSync,readFileSync,writeFileSync,readdirSync,realpathSync,existsSync,mkdirSync} from 'node:fs'
import * as local from '../../src/sim'
import {tour} from '../v11/route'
import {advancePolicy} from '../v1/policy'
import {files} from '../../test-support/v1.1/guard.json'
import {encode,slotKey,slots,SLOT_KEY,verifiedBackup,importReel,Reel,share,parseShare} from '../../src/sim'
import {report,click,state,observe,info} from '../lab'
import {ready,sync} from '../v1/ui'
import {work,tmp,discard,grab} from '../v11/session'

const hash=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex')
// Prefer the independently preserved source. A checkout can exercise the
// same recorder because its entire ruleset is byte-locked against v1.1.
const reference=existsSync('archive/v1.1/src/sim/index.ts')?'archive/v1.1/':''
for(const [file,sha] of Object.entries(files))if(file.startsWith('src/sim/')){
  assert.equal(hash(readFileSync(file)),sha)
  assert.equal(hash(readFileSync(reference+file)),sha)
}
const old:typeof local=reference?await import(pathToFileURL(resolve(reference,'src/sim/index.ts')).href):local
const args=process.argv.slice(2),fromZip=args.find(a=>a.startsWith('--extracted='))?.slice(12)
const root=fromZip?realpathSync(fromZip):tmp('bridge')
assert.equal(dirname(root),realpathSync(work))
assert.equal(realpathSync(work),resolve('.tmp/v12'))
const bundle='WickboundSkies-win32-x64',exe='WickboundSkies.exe',web='WickboundSkies-Web'
const oldBase=resolve('releases/v1.1'),previous=join(root,'v1.1',bundle,'WickboundData')
const base=join(root,'v1.2'),desk=join(base,bundle),profile=join(desk,'WickboundData')
const result:any={rulesVerified:true,sourceVersion:'1.1.0',targetVersion:'1.2.0',fromZip:!!fromZip,slots:[],oldExe:hash(readFileSync(join(oldBase,bundle,exe))),sessions:[]}
const stored:Record<string,string>={[SLOT_KEY]:'2'}
assert.equal(SLOT_KEY,old.SLOT_KEY)
const backups=slots.map(i=>{
  let seed=1205+i*20,out
  do{out=tour({seed:seed++,role:i,style:'tactician',hard:i===1,curate:true})}while(!out.row.win&&seed<1411)
  assert.ok(out.row.win)
  const s=old.newSave()
  const run=out.s.game!
  assert.ok(old.begin(s,run.entry!))
  for(const cmd of run.actions!)assert.ok(old.perform(s,cmd))
  assert.equal(old.encode(s),encode(out.s))
  s.slot=i;s.settings.fast=true;s.settings.calm=true
  assert.ok(old.bank(s));assert.ok(old.closeRun(s))
  for(let j=0;j<=i;j++)assert.ok(old.buy(s,j))
  stored[slotKey(i)+'.previous']=old.encode(s)
  if(i===0)assert.ok(old.togglePact(s,1))
  else {
    assert.ok(old.start(s,i,101+i))
    if(i===2){
      const bot={rng:120}
      for(let j=0;j<3;j++)assert.ok(old.perform(s,advancePolicy(s.game!,'tactician',false,bot)))
      assert.equal(s.game!.stage,'battle')
    }
  }
  const raw=old.encode(s),loaded=verifiedBackup(raw)!
  assert.ok(loaded);assert.equal(encode(loaded),raw)
  assert.equal(old.slotKey(i),slotKey(i))
  stored[slotKey(i)]=raw
  const tape=old.exportReel(s.last!)
  assert.deepEqual(importReel(tape),s.last)
  const reel=new Reel(loaded.last!)
  assert.equal(reel.length,s.last!.actions.length)
  const code=old.share(s.last!.entry)
  assert.equal(share(loaded.last!.entry),code);assert.deepEqual(parseShare(code),s.last!.entry)
  result.slots.push({i,phase:s.game?.stage??'hub',hash:hash(raw),previous:hash(stored[slotKey(i)+'.previous']),profile:hash(JSON.stringify(s.profile)),badges:s.profile.badges,forge:s.profile.upgrades,history:s.profile.history?.length,actions:reel.length,tape:hash(tape),code})
  return raw
})
const before=async(page:Page)=>{
 await ready(page,'hub')
 await page.evaluate(values=>{for(const [k,v] of Object.entries(values))localStorage.setItem(k,v)},stored)
 await page.reload()
 await ready(page,'battle')
 await exact(page,stored)
}
async function exact(page:Page,values:Record<string,string>){
 const hashes=await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),Object.keys(values))
 for(const [i,k] of Object.keys(values).entries()){
   assert.ok(hashes[i],k)
   assert.equal(hash(hashes[i]!),hash(values[k]),k)
 }
}
function watch(page:Page,label:string){
 const journal=observe(page);page.setDefaultTimeout(20000)
 result.sessions.push({label,journal})
 return ()=>assert.deepEqual(journal,{errors:[],warnings:[],outside:[]})
}
async function verify(page:Page,mode:string){
 await ready(page,'battle')
 await exact(page,stored)
 const data:any=result[mode]={device:await info(page)}
 const select=async(i:number)=>{
   await click(page,'settings')
   await page.locator('#modal [data-do=slots]').click()
   if(i===0)await grab(page,'migration/'+mode+'-slots',280)
   await click(page,'slot',i)
   await ready(page,result.slots[i].phase)
   assert.equal(hash(encode(await state(page))),hash(backups[i]))
 }
 await select(0)
 await click(page,'journal')
 await click(page,'watch')
 const scrub=page.locator('#scrub')
 await scrub.focus()
 await page.keyboard.press('End')
 await ready(page,'victory')
 data.replayed=Number(await scrub.inputValue())
 assert.equal(data.replayed,result.slots[0].actions)
 await grab(page,'migration/'+mode+'-replay',420)
 await page.keyboard.press('Escape')
 await click(page,'close')
 await select(1);await select(2)
 await exact(page,stored)
 const expected=old.restore(backups[2]),current=verifiedBackup(backups[2])!
 assert.ok(old.perform(expected,['end']))
 await sync(page,current,['end'])
 assert.equal(hash(encode(await state(page))),hash(old.encode(expected)))
 const after={...stored,[slotKey(2)+'.previous']:backups[2],[slotKey(2)]:old.encode(expected)}
 await exact(page,after)
 await grab(page,'migration/'+mode+'-resume',450)
 data.next=hash(old.encode(expected))
 return after
}
async function browser(){
 const browser=await chromium.launch({channel:'msedge',headless:true})
 const page=await browser.newPage({viewport:{width:1600,height:900}})
 const check=watch(page,'web')
 let server:Server|undefined
 const load=async(home:string,port:number)=>{
  const {serve}=await import(pathToFileURL(join(home,web,'serve.mjs')).href)
  server=serve(port)
  await once(server!,'listening')
  const address=server!.address()!
  assert.ok(typeof address==='object'&&address.address==='127.0.0.1')
  await page.goto('http://127.0.0.1:'+address.port+'/')
  return address.port
 }
 const shutdown=async()=>{if(server){server.closeAllConnections();await new Promise<void>((ok,fail)=>server!.close(e=>e?fail(e):ok()));server=undefined}}
 try{
   const port=await load(oldBase,0)
   await before(page)
   await page.goto('about:blank')
   await shutdown()
   await load(base,port)
   const after=await verify(page,'web')
   await page.reload();await ready(page,'battle');await exact(page,after)
   check()
 }finally{await browser.close();await shutdown()}
}
async function desktop(){
 assert.equal(existsSync(previous),false);assert.equal(existsSync(profile),false)
 mkdirSync(previous,{recursive:true})
 const db=join(previous,'Local Storage','leveldb')
 const snapshot=()=>readdirSync(db).sort().map(n=>[n,hash(readFileSync(join(db,n)))])
 const original=await _electron.launch({executablePath:join(oldBase,bundle,exe),args:['--user-data-dir='+previous]})
 try{
   assert.equal(await original.evaluate(({app})=>app.getPath('userData')),previous)
   const page=await original.firstWindow(),check=watch(page,'1.1')
   await before(page);check()
 }finally{await original.close()}
 const source=snapshot()
 let after=stored
 assert.equal(realpathSync(desk),desk);assert.equal(realpathSync(join(desk,exe)),join(desk,exe))
 result.newExe=hash(readFileSync(join(desk,exe)))
 result.newAsar=hash(readFileSync(join(desk,'resources','app.asar')))
 for(let i=0;i<2;i++){
   const app=await _electron.launch({executablePath:join(desk,exe),args:[],timeout:35000})
   try{
     assert.equal(await app.evaluate(({app})=>app.getPath('userData')),profile)
     const page=await app.firstWindow(),check=watch(page,'1.2-'+i)
     if(!i)after=await verify(page,'native')
     else{await ready(page,'battle');await exact(page,after)}
     check()
   }finally{await app.close()}
   assert.deepEqual(snapshot(),source)
 }
 result.unchangedSourceFiles=source.length
}
try{
 if(!fromZip)for(const dir of [web,bundle]){
   const folder=resolve('releases/v1.2',dir)
   assert.ok(readdirSync(folder).every(x=>!/WickboundData|WickboundSkies-Data|Exports|logs/i.test(x)))
   cpSync(folder,join(base,dir),{recursive:true})
 }
 await browser();console.log('WEB OK',result.web.replayed)
 await desktop();console.log('NATIVE OK',result.native.replayed,result.unchangedSourceFiles)
 assert.equal(result.native.next,result.web.next)
 result.passed=true
}finally{
 writeFileSync(report+'/migration'+(fromZip?'-zip':'')+'.json',JSON.stringify(result,null,2))
 if(!fromZip)discard(root)
}
