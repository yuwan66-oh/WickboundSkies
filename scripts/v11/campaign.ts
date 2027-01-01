import {receive} from '../v1/exports'
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {journey,ready,sync,resume,send} from '../v1/ui'
import {click,state,info,report,scene,locate} from '../lab'
import {launch,native,platform,grab,record} from './session'
import {branch,filmRoute} from './route'
import {exportReel,importReel,Reel,encode,decode,parseShare,perform,hero,bankValue,king,taleId,mapOf,newSave,start,verifiedBackup,type Save,type Command} from '../../src/sim'
const {page,checks,app,end}=await launch()
const trial=process.argv.includes('--trial')
const seen=new Set<string>(),rows:any[]=[],result:any={checks,rows}
const proof=async(name:string,ms=400)=>{
 if(seen.has(name))return
 seen.add(name);await grab(page,name,ms)
}
const replayDir=report+'/replays'
mkdirSync(replayDir,{recursive:true})
async function watch(role:number,tier:number){
 const before=await state(page),last=before.last!
 const bytes=encode(before)
 const reel=new Reel(last),path=replayDir+'/story-'+role+'-'+tier+'-'+platform+'.json'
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
 await proof('replay/recording',500)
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

async function checkStory(role:number,tier=0){
 const initial=await state(page)??newSave()
 let seed=filmRoute(role,tier).row.seed
 const hard=role!==0&&!tier
 let target:Save|undefined
 for(;seed<1200;seed++){
   const sim=decode(encode(initial))!,bot={rng:(seed^0x11223344)>>>0}
   assert.ok(start(sim,role,seed))
   const r=sim.game!
   for(let k=0;k<1100&&!['victory','defeat'].includes(r.stage);k++){
     const cmd=branch(r,{role,hard,seed,style:'tactician',tier},bot)
     assert.ok(perform(sim,cmd))
   }
   if(r.stage==='victory'){target=sim;break}
 }
 assert.ok(target)
 const plan=target.game!.actions!
 const s=await journey(page,role,seed)
 assert.equal(s.profile.upgrades.length,0)
 assert.equal(s.game!.entry!.tier,tier)
 const reloads:string[]=[],stages=new Set<string>(),events:number[]=[],gifts:number[]=[],rigs=new Set<string>(),spells=new Set<number>()
 const reload=async(k:string)=>{if(reloads.includes(k))return;await resume(page,s);reloads.push(k)}
 let carry=0,casts=0,turns=0,surges=0
 for(const [pos,cmd] of plan.entries()){
   const r=s.game!,a=r.act!,stage=r.stage,b=r.battle
   const tag=a+'-'+stage
   if(!stages.has(tag)){stages.add(tag);console.log(role,tier,seed,tag,r.hp)}
   if(stage==='map'){
     if(!r.path.length)await proof(tier?'trials/route-'+a:'story/map-'+a,430)
     if(r.pot&&cmd[0]==='visit'&&mapOf(r)[cmd[1]!].gold){
       await click(page,'node',cmd[1])
       const el=locate(page,'enter',cmd[1])
       assert.equal((await el.textContent())!.trim(),'携金前往')
       assert.ok(!(await page.locator('#ui').innerText()).includes('再赌一把'))
       carry++
       await proof('story/carry-'+a)
     }
   }else if(stage==='battle'){
     if(b!.node===0&&b!.turn===1)await proof(tier?'trials/opening-'+a:'story/opening-'+a+'-'+role,690)
     if(b!.room==='boss'){
       await proof((tier?'trials/':'story/')+'boss-'+a,630)
       await reload('boss'+a)
       if(b!.phase2&&king(b!)?.hp)await proof('story/phase-'+a,466)
       if(b!.refuge!=null){await proof('story/mirror',640);await reload('mirror')}
       if(b!.rainRow!=null)await proof('story/rain',571)
     }
     if(cmd[0]==='play'&&cmd[1]!>=0){
        spells.add(b!.hand[cmd[1]!]%100);casts++
     }
     if(cmd[0]==='end')turns++
     if(cmd[0]==='surge')surges++
   }else if(stage==='tale'){
     const id=taleId(r)
     if(r.taleChoice===undefined){
       events.push(id)
       await proof('tales/'+id,370)
       if(events.length===1)await reload('tale-before')
     }else{
       gifts.push(2*id+r.taleChoice)
       await proof('tales/'+id+'-after',240)
       if(gifts.length===1)await reload('tale-after')
     }
   }else if(['stars','trader','chest','pick','rest','inn'].includes(stage)){
     await proof('story/'+stage+(stage==='inn'?'-'+a:''),310)
     if(stage==='inn'||stage==='pick'&&a===1)await reload(tag)
   }
   result.last=[role,tier,a,stage,r.path.slice(),pos,cmd]
   await sync(page,s,cmd,async(p,z,c)=>{if(c[0]==='surge')await p.keyboard.press('q');else await send(p,z,c)})
   if(stage==='battle'){
     for(const e of b!.effects)if(e.kind==='device'&&e.device)rigs.add(e.device)
     if(r.stage==='battle'&&rigs.size)await reload('device-'+a)
   }
 }
 assert.equal(s.game!.stage,'victory')
 assert.equal(s.game!.stats.bosses,3)
 assert.equal(events.length,6);assert.equal(new Set(events).size,6)
 assert.ok(carry>0&&gifts.length>0&&surges>0)
 assert.ok(verifiedBackup(encode(s)))
 await proof(tier?'trials/ending':'story/ending-'+role,680)
 await reload('victory')
 await click(page,'share')
 const shared=await page.locator('#out-code').inputValue()
 assert.deepEqual(parseShare(shared),s.game!.entry);await click(page,'close')
 await sync(page,s,['bank'])
 await resume(page,s)
 assert.equal(s.profile.gold,initial.profile.gold+s.game!.saved)
 if(tier===10)for(const i of [28,29,30,31])assert.ok(s.profile.badges?.includes(i))
 const completed={role,tier,seed,steps:plan.length,carry,events,gifts,rigs:[...rigs],spells:[...spells],casts,turns,surges,stats:s.game!.stats,reloads,hp:s.game!.hp,stages:[...stages],gold:s.profile.gold,share:shared}
 rows.push(completed)
 console.log('Victory',role,tier,seed,plan.length,s.game!.hp,s.profile.gold)
 await click(page,'home');await ready(page,'hub')
 await click(page,'journal');await proof('replay/journal');await watch(role,tier);await click(page,'sheet',0);await proof('replay/detail')
 assert.equal(await page.locator('#out-code').inputValue(),shared)
 await click(page,'close')
 await click(page,'badges')
 await page.locator('.achievement').last().scrollIntoViewIfNeeded()
 await proof(tier?'trials/badges':'story/badges')
 await click(page,'close')
}
try{
 await ready(page,'hub');result.device=await info(page)
 await proof('camp/welcome')
 await click(page,'trials')
 assert.equal(await page.locator('.trial-levels button:disabled').count(),10)
 await proof('camp/locked');await click(page,'close')
 await click(page,'book');await click(page,'tab',2);await proof('camp/mechanisms')
 await click(page,'close')
 for(const role of trial?[2]:[2,0,1]){
  if(role!==2){await click(page,'slots');await click(page,'slot',role?2:1)}
  await checkStory(role)
  if(role===2&&!trial){
   await click(page,'trials')
   for(let i=1;i<=10;i++){
     await click(page,'tier',i)
     assert.equal((await state(page)).tier,i)
     assert.equal(await page.locator('.trial-levels .active').count(),i)
   }
   await proof('trials/unlocked');await click(page,'back')
   await ready(page,'hub')
   await proof('trials/camp')
   await checkStory(role,10)
   await click(page,'trials');await click(page,'tier',0);await click(page,'close')
  }
  if(!trial){
   for(const mode of [2,1]){
    await click(page,'modes');await click(page,'mode',mode);await click(page,'start');await ready(page,'map')
    const e=(await state(page)).game!.entry!
    assert.equal(e.mode,mode===2?'daily':'endless')
    await click(page,'settings');await click(page,'home');await click(page,'quitNow')
   }
   await click(page,'modes');await click(page,'mode',0)
  }
 }
 if(!trial)assert.equal(new Set(rows.flatMap(r=>r.events)).size,8)
 assert.deepEqual(checks.errors,[]);assert.deepEqual(checks.outside,[]);assert.deepEqual(checks.warnings,[])
 result.passed=true
 console.log(platform,'PASS',rows.map(r=>[r.seed,r.steps,r.hp,r.gold]),checks)
}finally{
 if(!result.passed){console.error('stopped at',result.last,checks);await grab(page,'_campaign-error-'+platform,100).catch(()=>{})}
 record(trial?'trial':'campaign',result)
 await end()
}
