import {receive} from './exports'
import {chromium,_electron,type Page,type ElectronApplication,type Browser} from 'playwright'
import {preview as server} from 'vite'
import {writeFileSync,mkdtempSync,mkdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {strict as assert} from 'node:assert'
import {ready,journey,sync,resume,send} from './ui'
import {click,state,observe,info,report,scene,snap,pathExe} from '../lab'
import {simulate} from './policy'
import {exportReel,importReel,Reel,encode,share,parseShare,perform,hero,bankValue,pickLayout,king,type Save,type Command} from '../../src/sim'
const native=process.argv.includes('--native'),trial=process.argv.includes('--trial')
let sv:Awaited<ReturnType<typeof server>>|undefined
let page:Page,app:Browser|ElectronApplication
if(native){
 app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp/v1','game-'))],timeout:45000})
 page=await app.firstWindow()
}else{
 sv=await server({preview:{port:4218,host:'127.0.0.1'}})
 app=await chromium.launch({channel:'msedge',headless:true})
 page=await app.newPage({viewport:{width:1600,height:900}})
}
const o=observe(page),rows:any[]=[],seen=new Set<string>(),result:any={o,rows}
const proof=async(name:string,ms=500)=>{
 if(seen.has(name))return
 seen.add(name);await snap(page,name,ms)
}
const replayDir=report+'/replays'
mkdirSync(replayDir,{recursive:true})
async function watch(role:number){
 const before=await state(page),last=before.last!
 const bytes=encode(before)
 const reel=new Reel(last),path=replayDir+'/story-'+role+'.json'
 await receive(app,page,'exportTape',path)
 const raw=readFileSync(path,'utf8')
 assert.equal(raw,exportReel(last));assert.deepEqual(importReel(raw),last)
 await click(page,'watch')
 await click(page,'nextBattle')
 assert.equal(await page.locator('#scrub').inputValue(),String(reel.rooms[0]))
 await ready(page,'battle')
 await page.keyboard.press('ArrowRight')
 await page.keyboard.press('ArrowLeft')
 assert.equal(await page.locator('#scrub').inputValue(),String(reel.rooms[0]))
 await page.keyboard.press('Space')
 await page.waitForTimeout(1300)
 await page.keyboard.press('Space')
 assert.ok(+(await page.locator('#scrub').inputValue())>reel.rooms[0])
 const scrub=page.locator('#scrub')
 await scrub.focus();await page.keyboard.press('End')
 await ready(page,'victory')
 assert.equal(await scrub.inputValue(),String(reel.length))
 await click(page,'prevBattle')
 assert.equal(await scrub.inputValue(),String(reel.rooms.at(-1)))
 await proof('17-replay',500)
 await page.keyboard.press('Escape')
 assert.equal(encode(await state(page)),bytes)
 const input=page.waitForEvent('filechooser')
 await click(page,'loadTape')
 await (await input).setFiles(path)
 await page.locator('#scrub').waitFor()
 await click(page,'rate');await click(page,'nextBattle')
 await click(page,'stopTape')
 assert.equal(encode(await state(page)),bytes)
}
const stamp=trial?'trial-web':native?'native':'web'
try{
 if(sv)await page.goto(sv.resolvedUrls!.local[0])
 await ready(page,'hub');result.device=await info(page)
 await click(page,'role',2);await proof('00-scribe')
 for(const menu of ['modes','forge','settings','badges','book','help','loadout']){
   await click(page,menu);await proof('01-'+menu,200);await click(page,'close')
 }
 let shared=''
 for(const role of trial?[2]:[2,0,1]){
  const hard=role!==0,tour=true
  if(role!==2){await click(page,'slots');await click(page,'slot',role?2:1)}
  let seed=170
  for(;seed<600;seed++){
    const z=simulate(seed,role,'tactician',hard,tour)
    if(z.row.win&&z.row.reflections.length&&z.row.bossTurns[1]>=2&&z.row.bossTurns[2]>=2)break
  }
  assert.ok(seed<600)
  const {s:final,row}=simulate(seed,role,'tactician',hard,tour)
  const plan=final.game!.actions!
  const s=await journey(page,role,seed)
  assert.equal(s.profile.upgrades.length,0)
  const reloads:string[]=[],stages=new Set<string>()
  const reload=async(k:string)=>{if(reloads.includes(k))return;await resume(page,s);reloads.push(k)}
  for(const cmd of plan){
    const r=s.game!,a=r.act!
    const tag=a+'-'+r.stage
    if(!stages.has(tag)){stages.add(tag);console.log(role,seed,tag,r.hp)}
    if(r.stage==='battle'){
      const b=r.battle!
      if(b.node===0){await proof('03-opening-'+a+(a===1?'-'+role:''),710)}
      if(b.room==='boss'){
        await proof('08-boss-'+a,690)
        await reload('boss'+a)
        if(b.turn===2)await proof('09-turn2-'+a,550)
        if(b.rainRow!=null)await proof('10-rain',520)
        if(b.refuge!=null){await proof('10-mirror',520);await reload('mirror')}
        if(b.phase2&&king(b)?.hp)await proof('11-second-'+a,430)
      }else if(b.node!==0&&b.history.length)await reload('battle'+a)
    }else if(r.stage==='map'&&r.path.length===0)await proof('02-map-'+a,360)
    else if(['stars','trader','chest','pick','rest','inn'].includes(r.stage)){
      await proof('04-'+r.stage+(r.stage==='inn'?'-'+a:''),330)
      if(r.stage==='inn'||r.stage==='pick'||r.stage==='rest')await reload(tag)
    }
    result.last=[role,a,r.stage,r.path,cmd]
    await sync(page,s,cmd)
  }
  assert.equal(s.game!.stage,'victory')
  await proof('12-ending-'+role,640)
  await reload('end')
  await click(page,'share')
  shared=await page.locator('#out-code').inputValue()
  assert.deepEqual(parseShare(shared),s.game!.entry);await click(page,'close')
  await sync(page,s,['bank'])
  await resume(page,s)
  assert.equal(s.profile.gold,s.game!.saved)
  rows.push({...row,plan,reloads,stages:[...stages],gold:s.profile.gold,share:shared})
  await click(page,'home');await ready(page,'hub')
  await click(page,'journal');await proof('13-journal');await watch(role);await click(page,'sheet',0);await proof('14-detail')
  assert.equal(await page.locator('#out-code').inputValue(),shared)
  await click(page,'close')
  await click(page,'badges');await proof('15-badges');await click(page,'close')
  await click(page,'modes');await proof('16-modes');await click(page,'mode',2)
  await click(page,'start');await ready(page,'map')
  const daily=await state(page)
  assert.equal(daily.game!.entry!.mode,'daily')
  await click(page,'settings');await click(page,'home');await click(page,'quitNow')
  await click(page,'modes');await click(page,'mode',1);await click(page,'start');await ready(page,'map')
  assert.equal((await state(page)).game!.entry!.mode,'endless')
  await click(page,'settings');await click(page,'home');await click(page,'quitNow')
  await click(page,'modes');await click(page,'mode',0)
 }
 assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
 result.passed=true
 console.log(stamp,'PASS',rows.map(r=>[r.seed,r.plan.length,r.hp,r.gold]),o)
}finally{
 if(!result.passed)await snap(page,stamp+'-diagnostic',100).catch(()=>{})
 writeFileSync(report+'/'+stamp+'.json',JSON.stringify(result,null,2))
 await app.close();await sv?.close()
}
