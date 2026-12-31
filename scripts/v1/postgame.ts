/** Test post-clear flows through import, the ordinary menu and actual inputs.
 * Start with a separately simulated 18-room clear. Do not set storage or
 * expose internal game methods. Check a second career with all 28 badges. */
import {chromium,_electron,type Browser,type ElectronApplication,type Page} from 'playwright'
import {preview} from 'vite'
import {strict as assert} from 'node:assert'
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {click,observe,report,info,state,snap,pathExe} from '../lab'
import {ready,sync,journey,resume} from './ui'
import {simulate,advancePolicy} from './policy'
import {verifiedBackup,encode,perform,expedition,bank,closeRun,multiplier,share,exportReel,dailySeed,type Save,type Command} from '../../src/sim'
const native=process.argv.includes('--native')
const name=(native?'native':'web')+'-postgame'
let sv:Awaited<ReturnType<typeof preview>>|undefined
let app:Browser|ElectronApplication,page:Page
if(native){
 app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp/v1','after-'))]})
 page=await app.firstWindow()
}else{
 sv=await preview({preview:{host:'127.0.0.1',port:4262}})
 app=await chromium.launch({channel:'msedge',headless:true})
 page=await app.newPage({viewport:{width:1600,height:900}})
}
const o=observe(page),result:any={o,actions:0,reloads:0}
const wait=async(ms:number)=>await page.waitForTimeout(ms)
async function recover(raw:string,slot:number){
 const z=verifiedBackup(raw)!
 assert.ok(z)
 await click(page,'slots')
 const input=page.waitForEvent('filechooser')
 await click(page,'importSave')
 await (await input).setFiles({name:'Wickbound-backup.json',mimeType:'application/json',buffer:Buffer.from(raw)})
 await page.locator('#modal .panel').waitFor({state:'detached'})
 const s=await state(page)
 assert.equal(encode({...z,slot}),encode(s))
 await resume(page,s)
 return s
}
function search(original:Save,mode:'daily'|'endless',date:number){
 for(const seed of (mode==='daily'?[0]:[171,172,173,174,175]))for(const hard of [false,true])for(const tour of [false,true])for(const role of [2,0,1])for(const style of ['tactician','navigator'] as const){
   const s=structuredClone(original),bot={rng:13}
   assert.ok(expedition(s,mode,role,seed,date))
   const r=s.game!
   for(let j=0;j<900&&!['victory','defeat'].includes(r.stage)&&r.lands!<3;j++){
      const cmd=advancePolicy(r,style,hard,bot,tour)
      if(mode==='endless'&&cmd[0]==='cross')cmd[1]=1
      assert.ok(perform(s,cmd))
   }
   if(mode==='daily'?r.stage==='victory':r.lands===3)return {seed:r.seed,role,style,hard,tour,commands:r.actions!,code:share(r.entry!)}
 }
 throw Error('样例选择失败')
}
async function travel(mode:'daily'|'endless',date:number){
 const initial=await state(page)
 const plan=search(initial,mode,date)
 await click(page,'modes')
 await click(page,'mode',mode==='daily'?2:1)
 const s=await journey(page,plan.role,plan.seed,mode==='daily')
 const r=s.game!,gold=s.profile.gold,pity=s.profile.pity,marks=s.profile.marks
 assert.equal(share(r.entry!),plan.code)
 const proof:any=result[mode]={...plan,before:{gold,pity,marks},journey:[],steps:0}
 if(mode==='daily'){
   assert.equal(r.seed,dailySeed(date));assert.equal(r.entry?.contracts,0)
   assert.deepEqual(r.entry?.upgrades,[]);assert.equal(r.entry?.pity,0)
 }
 for(const cmd of plan.commands){
    if(cmd[0]==='cross'){
       proof.journey.push({act:r.act,hp:r.hp,multiplier:multiplier(r),pot:r.pot,choice:cmd[1]})
       if(r.act===3)await snap(page,'34-endless-inn')
       await resume(page,s)
       result.reloads++
    }
    await sync(page,s,cmd)
    proof.steps++;result.actions++
    if(cmd[0]==='cross'){
       await resume(page,s)
       result.reloads++
    }
 }
 if(mode==='daily'){
   assert.equal(r.stage,'victory')
   await snap(page,'31-daily-victory')
   await sync(page,s,['bank'])
   assert.equal(s.profile.gold,gold);assert.equal(s.profile.pity,pity);assert.equal(s.profile.marks,marks)
   assert.equal(s.profile.board!.length,1)
   assert.equal(s.profile.board![0].won,true)
   assert.equal(s.profile.board![0].seed,r.seed)
   proof.leader=s.profile.board![0]
   await click(page,'home');await ready(page,'hub')
   await click(page,'journal');await click(page,'rank')
   await snap(page,'32-daily-rank')
   assert.equal(await page.locator('.score-line').count(),1)
   await click(page,'close')
 }else{
   assert.equal(r.stage,'map')
   assert.equal(r.act,1);assert.equal(r.lands,3)
   assert.equal(r.books?.length,3)
   await snap(page,'35-endless-map')
   await sync(page,s,['visit',0])
   await resume(page,s);result.reloads++
   assert.equal(r.battle?.lands,3)
   await snap(page,'36-endless-reentry',520)
   proof.relics=r.relics.length;proof.cards=r.deck.length
   await click(page,'settings');await click(page,'home');await click(page,'quitNow');await ready(page,'hub')
   const q=(await state(page)).profile
   assert.equal(q.endlessBest,18)
   assert.equal(q.history?.[0].status,'retired')
   assert.equal(q.history?.[0].survived,3)
   assert.equal(q.board!.length,1)
   proof.history=q.history![0]
 }
 writeFileSync(report+'/'+name+'-'+mode+'.json',exportReel({entry:r.entry!,actions:r.actions!}))
 proof.after={gold:s.profile.gold,pity:s.profile.pity,marks:s.profile.marks}
 console.log(mode,plan.seed,plan.role,proof.steps,proof.after)
}
try{
 if(sv)await page.goto(sv.resolvedUrls!.local[0])
 await ready(page,'hub')
 result.info=await info(page)
 // The import chooser takes the first unused slot, including a pristine
 // initial slot. Reserve the first by choosing a different starting role.
 await click(page,'role',1)
 const reserved=encode(await state(page))
 const known=simulate(171,0,'tactician',false,true).s
 assert.ok(known.game?.stage==='victory'&&bank(known)>0&&closeRun(known))
 const entered=await recover(encode(known),1)
 assert.equal(entered.profile.clears,1)
 const date=await page.evaluate(()=>{const d=new Date();return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()})
 await travel('daily',date)
 await travel('endless',0)
 const complete=await recover(readFileSync(report+'/lifetime/profile.json','utf8'),2)
 await click(page,'badges')
 result.badges=await page.locator('.achievement.lit').count()
 assert.equal(result.badges,28)
 await snap(page,'37-achievements')
 await click(page,'close')
 await click(page,'forge')
 assert.equal(complete.profile.upgrades.length,15)
 await snap(page,'38-forge')
 await click(page,'close')
 await click(page,'journal');await click(page,'rank')
 result.top=await page.locator('.score-line').count();assert.equal(result.top,10)
 await snap(page,'39-top-ten')
 await click(page,'close')
 await click(page,'slots');await click(page,'slot',0)
 await ready(page,'hub')
 assert.equal(encode(await state(page)),reserved)
 assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
 result.passed=true
 console.log(name,'PASS',result.actions,result.badges,result.top)
}finally{
 if(!result.passed){console.log('中止',result.actions,o);await snap(page,name+'-diagnostic',100).catch(()=>{})}
 writeFileSync(report+'/'+name+'.json',JSON.stringify(result,null,2))
 await app.close();await sv?.close()
}
