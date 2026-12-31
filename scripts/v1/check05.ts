import {chromium} from 'playwright'
import {preview as server} from 'vite'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {ready,journey,sync,resume} from './ui'
import {click,state,observe,info,report,scene,snap} from '../lab'
import {simulate} from './policy'
import {encode,share,parseShare,perform,hero,bankValue,pickLayout} from '../../src/sim'
const sv=await server({preview:{port:4218,host:'127.0.0.1'}})
const browser=await chromium.launch({channel:'msedge',headless:true})
const page=await browser.newPage({viewport:{width:1600,height:900}})
const o=observe(page),rows:any[]=[],seen=new Set<string>(),result:any={o,rows}
const proof=async(name:string)=>{
 if(seen.has(name))return
 seen.add(name);await snap(page,name,340)
}
try{
 await page.goto(sv.resolvedUrls!.local[0]);await ready(page,'hub');result.device=await info(page)
 await proof('00-hub')
 await click(page,'contracts');await click(page,'pact',0);await click(page,'pact',3);await proof('01-pacts')
 await click(page,'pact',1);assert.equal((await state(page)).contracts,9)
 await click(page,'pact',0);await click(page,'pact',3);await click(page,'back')
 await click(page,'slots');await click(page,'slot',2)
 await click(page,'role',1)
 await click(page,'slots');await click(page,'slot',0)
 assert.equal((await state(page)).role,0)
 let shared=''
 for(const role of [0,1]){
  if(role){await click(page,'slots');await click(page,'slot',2)}
  let seed=170
  for(;seed<500;seed++){
    if(pickLayout(seed)!==1+role)continue
    const s=simulate(seed,role,'tactician',!!role,true)
    if(s.row.win&&s.s.game!.path.includes(12)&&(role===1||s.s.game!.path.includes(11)))break
  }
  assert.ok(seed<500)
  const plan=simulate(seed,role,'tactician',!!role,true).s.game!.actions!
  const s=await journey(page,role,seed)
  await proof('02-map-'+role)
  let saved=false
  for(const cmd of plan){
    const r=s.game!
    if(r.stage==='battle'){
      for(const k of ['hook','umbrella'])if(r.battle!.units.some(u=>u.kind===k&&u.hp))await proof('08-'+k)
      if(r.battle!.room==='boss')await proof('09-boss-'+role)
      if(!saved&&r.battle!.node>0&&r.battle!.history.length){await resume(page,s);saved=true}
    }else if(r.stage==='stars'){await resume(page,s);await proof('03-stars')}
    else if(r.stage==='trader'&&!r.shop!.done){
     await proof('04-exchange');await click(page,'offer',2);await proof('05-dark');await click(page,'offer',1);await proof('06-goods')
     await resume(page,s)
    }else if(r.stage==='trader')await proof('07-paid')
    await sync(page,s,cmd)
  }
  assert.equal(s.game!.stage,'victory')
  await proof('10-win-'+role)
  await click(page,'settings');await click(page,'share')
  shared=await page.locator('#out-code').inputValue()
  assert.deepEqual(parseShare(shared),s.game!.entry)
  await proof('11-lamp-code')
  await click(page,'close')
  rows.push({seed,role,saved,path:s.game!.path,plan,stats:s.game!.stats,hp:s.game!.hp,payout:bankValue(s.game!)})
  await sync(page,s,['bank']);await click(page,'home');await ready(page,'hub')
 }
 await click(page,'slots');await proof('12-slots');await click(page,'slot',1)
 await click(page,'share')
 await page.locator('#in-code').fill(shared+'X');await click(page,'applyCode');await page.locator('#in-code').fill(shared);await click(page,'applyCode');await scene(page,'map')
 assert.equal((await state(page)).game!.practice,true)
 await click(page,'settings');await click(page,'slots');await click(page,'slot',0)
 assert.ok((await state(page)).profile.gold>0)
 assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
 result.passed=true
 console.log('M1 UI PASS',rows.map(r=>[r.seed,r.plan.length,r.hp]),o)
}finally{
 if(!result.passed)await snap(page,'diagnostic',100).catch(()=>{})
 writeFileSync(report+'/web.json',JSON.stringify(result,null,2))
 await browser.close();await sv.close()
}
