/** Exercise both inn decisions, all eight tales and all 24 exits in a
 * shipped renderer. Generate every starting point from a legal playthrough. */
import {strict as assert} from 'node:assert'
import {bank,bankValue,choices,decode,encode,perform,projectedRate,SETTLE_MARKS,taleId,tales,verifiedBackup} from '../../src/sim'
import {locate,state} from '../lab'
import {resume,sync,ready} from '../v1/ui'
import {tour} from './route'
import {launch,inject,grab,record} from './session'

const starts=new Map<string,string>()
for(let n=0;n<180&&starts.size<30;n++){
  const role=n%3
  tour({role,seed:170+n,hard:n%2===1,style:'tactician'},(s,c,when)=>{
    const r=s.game!
    if(when!=='before')return
    const mark=(id:string)=>{if(!starts.has(id))starts.set(id,encode(s))}
    if(r.stage==='inn'&&r.pot)mark('inn-'+role+'-'+r.act)
    if(r.stage==='tale'&&r.taleChoice===undefined){
       const id=taleId(r)
       mark(id+'-2')
       for(const [i,offer] of choices(r).entries())if(!offer.blocked)mark(id+'-'+i)
    }
  })
}
assert.equal(starts.size,30,Array.from(starts.keys()).join(','))
const {page,checks,end}=await launch(1600,900)
const rows:unknown[]=[],inns:unknown[]=[]
const result={rows,inns,checks,passed:false}
try{
 await ready(page,'hub')
 for(let role=0;role<3;role++)for(const act of [1,2])for(const carry of [0,1]){
   const saved=starts.get('inn-'+role+'-'+act)!
   const s=verifiedBackup(saved)!
   assert.ok(s)
   await inject(page,s)
   const r=s.game!,avail=bankValue(r),rate=projectedRate(r),before=s.profile.gold,marks=s.profile.marks??0,pot=r.pot
   assert.equal(r.act,act)
   assert.ok((await locate(page,'settle').textContent())!.includes('安心落袋　+'+avail))
   assert.ok((await locate(page,'wager').textContent())!.includes('携金入下幕　×'+rate))
   await sync(page,s,['cross',carry])
   assert.equal(r.act,act+1)
   assert.equal(s.profile.gold,before+(carry?0:avail))
   assert.equal(s.profile.marks??0,marks+(carry?0:SETTLE_MARKS))
   assert.equal(r.locked,carry?pot:0)
   assert.equal(r.pot,carry?pot:0)
   assert.equal(perform(s,['cross',carry]),false)
   assert.equal(bank(s),0)
   if(carry)assert.ok(await locate(page,'bank').isDisabled())
   await resume(page,s)
   assert.ok(verifiedBackup(encode(s)))
   inns.push({role,act,carry,avail,rate,pot,locked:r.locked,seed:r.seed})
 }
 for(const [id,tale] of tales.entries())for(let opt=0;opt<=2;opt++){
   const saved=starts.get(id+'-'+opt)!
   const s=verifiedBackup(saved)!
   assert.ok(s)
   const r=s.game!,branch=choices(r)[opt]
   await inject(page,s)
   assert.equal(await page.locator('.wonder-room h1').textContent(),tale.name)
   assert.equal(await locate(page,'go').textContent(),'揖别离去')
   const old=decode(saved)!.game!
   if(opt!==2){
     assert.equal(branch.blocked,'')
     const button=locate(page,'tale',opt)
     for(const t of [branch.title,branch.cost,branch.reward])assert.ok((await button.textContent())!.includes(t))
     await sync(page,s,['tale',opt])
     assert.equal(r.taleChoice,opt)
     assert.equal(await page.locator('.wonder-earn b').textContent(),branch.reward)
     assert.equal(await page.locator('.wonder-room article p').textContent(),tale.ends[opt])
     await resume(page,s)
     assert.equal(await page.locator('[data-do=tale]').count(),0)
     assert.equal(await page.locator('.wonder-earn b').textContent(),branch.reward)
     assert.equal(perform(s,['tale',1-opt]),false)
     assert.equal(encode(await state(page)),encode(s))
     await page.mouse.move(1,1)
     await grab(page,'choices/tale-'+id+'-'+opt,250)
   }
   await sync(page,s,['leave'])
   assert.equal(r.stage,'map')
   assert.equal(r.locked,old.locked)
   if(opt===2)for(const k of ['pot','meter','deck','relics','hp','max'] as const)assert.deepEqual(r[k],old[k])
   assert.ok(verifiedBackup(encode(s)))
   rows.push({id,opt,choice:branch?.title??'揖别离去',price:branch?.cost,gift:branch?.reward,seed:r.seed,role:r.role,locked:r.locked})
   console.log(id,opt,tale.name,branch?.title??'揖别离去')
 }
 assert.deepEqual(checks.errors,[]);assert.deepEqual(checks.outside,[])
 result.passed=true
 console.log('Passed',rows.length,'choices and',inns.length,'inn crossings')
}finally{
 if(!result.passed)await grab(page,'_choices-error').catch(()=>{})
 record('choices',result)
 await end()
}
