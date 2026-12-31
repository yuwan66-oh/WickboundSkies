import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium,type Page} from 'playwright'
import {preview as server} from 'vite'
import {click,locate,scene,state,observe,snap,report,shots} from './lab'
import {choose,upgrade,pathFor} from './strategy'
import {demoHard,demoMove} from './routes'
import {pressCell} from './motion'
import {act,bankValue,hero,def,STEP,encode,relics,cards,tags,upgrades,bank,buy,rest,leave,start,take,openChest,visit,type Save} from '../src/sim'

const sv=await server({preview:{host:'127.0.0.1',port:4265}})
const browser=await chromium.launch({channel:'msedge',headless:true})
const results:Record<string,unknown>={}
const url=sv.resolvedUrls!.local[0]
mkdirSync(shots+'/extra',{recursive:true})
const photo=(p:Page,key:string)=>snap(p,'extra/'+key,500)
const compare=async(p:Page,s:Save)=>{
 const a=await state(p)
 assert.equal(encode(a),encode(s))
 return a
}
async function reload(p:Page,s:Save){
 await p.reload()
 await p.locator('#loading').waitFor({state:'detached'})
 await scene(p,s.game?.stage??'hub')
 await compare(p,s)
}
async function menus(p:Page){
 await click(p,'loadout')
 assert.equal(await p.locator('.loadout .card').count(),10)
 await photo(p,'01-start-cards')
 await click(p,'close')
 await click(p,'book')
 const filters:Record<string,number[]>={}
 for(const [id,list] of [cards,relics].entries()){
   await click(p,'tab',id)
   for(const t of tags){
     await p.locator('[data-filter="'+t+'"]').click()
     const shown=await p.locator(id?'.relics-grid > *':'.book .card').count()
     assert.equal(shown,list.filter(c=>c.tags.includes(t)).length)
     ;(filters[t]??=[]).push(shown)
     if(t==='豪赌'&&id===1)await photo(p,'02-wager')
   }
 }
 await p.keyboard.press('Escape')
 results.filters=filters
}
async function turn(p:Page,s:Save){
 const r=s.game!,d=demoMove(r,{rng:667},false,true)
 if(d.op==='end')await p.keyboard.press('e')
 else if(d.op==='surge')await p.keyboard.press('q')
 else{
   await p.keyboard.press(d.i===STEP?'g':String(d.i+1))
   await pressCell(p,d.p)
 }
 assert.ok(act(s,d.op,d.i,d.p))
 await compare(p,s)
 await scene(p,r.stage)
}
async function upgraded(p:Page,s:Save){
 const r=s.game!
 assert.equal(r.stage,'victory')
 await reload(p,s)
 await click(p,'home')
 await p.locator('.panel.quit').waitFor()
 await photo(p,'07-protect-pot')
 await p.keyboard.press('Escape')
 await compare(p,s)
 await click(p,'bank');assert.equal(bank(s),1488)
 assert.equal(s.profile.gold,1500)
 await compare(p,s)
 await click(p,'home');delete s.game
 await click(p,'forge')
 for(const i of upgrades.keys()){
   await click(p,'buy',i)
   assert.equal(buy(s,i),true)
   await compare(p,s)
   assert.ok(await locate(p,'buy',i).isDisabled())
 }
 assert.equal(s.profile.gold,1080)
 await photo(p,'08-all-upgrades')
 await click(p,'close')
 await reload(p,s)
 await p.keyboard.press('Escape')
 await p.locator('input[data-key="seed"]').fill('1506')
 await click(p,'close');await click(p,'start');start(s,s.role,1506)
 await click(p,'enter');visit(s,0)
 await compare(p,s)
 const fresh=(s as Save).game!,b=fresh.battle!
 const entry={max:fresh.max,guard:hero(b).guard,hand:b.hand.length,meter:b.meter}
 assert.deepEqual(entry,{max:46,guard:6,hand:6,meter:30})
 await photo(p,'09-second-journey')
 await click(p,'draw')
 assert.equal(await p.locator('.panel.draw .card').count(),b.draw.length)
 await p.keyboard.press('Escape')
 await p.keyboard.press('e');assert.ok(act(s,'end'))
 assert.equal(fresh.hp,32)
 await compare(p,s)
 let lastHP=fresh.hp
 for(let i=0;i<80&&fresh.stage==='battle';i++){
   lastHP=fresh.hp;await turn(p,s)
 }
 assert.equal(fresh.stage,'chest')
 assert.equal(fresh.hp,Math.min(fresh.max,hero(b).hp+3))
 assert.equal(fresh.pot,17)
 await photo(p,'10-forged-reward')
 results.permanent={entry,level:s.profile.upgrades,gold:s.profile.gold,lastHP,preHeal:hero(b).hp,postHeal:fresh.hp,firstReward:fresh.pot}
}
async function run(mode:'heal'|'thin'|'upgrade'){
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 const log=observe(p)
 results[mode]={log}
 try{
  await p.goto(url)
  await p.locator('#loading').waitFor({state:'detached'})
  await click(p,'role',1)
  if(mode==='heal')await menus(p)
  await p.keyboard.press('Escape')
  await p.locator('input[data-key="seed"]').fill('20261250')
  for(const setting of ['calm','fast','reduced'])await p.locator('button[data-key="'+setting+'"]').click()
  await click(p,'close')
  await click(p,'start')
  const s=await state(p),r=s.game!
  assert.ok(s.settings.calm&&s.settings.fast&&s.settings.reduced)
  for(let i=0;i<100;i++){
    if(r.stage==='battle')await turn(p,s)
    else if(r.stage==='map'){
      if(r.path.length===1&&r.pot){await click(p,'bank');assert.equal(bank(s),12)}
      const id=pathFor(r,demoHard(r))
      await click(p,'node',id);await click(p,'enter')
      assert.ok(visit(s,id))
    }else if(r.stage==='chest'){
      await click(p,'chest')
      assert.ok(openChest(s))
      await compare(p,s)
      if(r.path.length===1){
        assert.equal(r.picks,3)
        await reload(p,s)
        assert.equal(await p.locator('[data-do="take"]').count(),3)
      }else await scene(p,'pick')
    }else if(r.stage==='pick'){
      const idx=choose(r,'tactician')
      await click(p,'take',idx);assert.ok(take(s,idx))
    }else if(r.stage==='rest'){
      const atTea={hp:r.hp,stake:bankValue(r),deck:r.deck.length}
      assert.equal(atTea.hp,28)
      assert.equal(atTea.stake,94)
      await click(p,'leave')
      await p.locator('.panel.leave').waitFor()
      await p.keyboard.press('Escape');await compare(p,s)
      if(mode!=='upgrade'){
        await click(p,'bank');assert.equal(bank(s),94);await compare(p,s)
        assert.equal(r.restAction,'')
      }
      if(mode==='heal'){
        await click(p,'heal');assert.ok(rest(s,'heal'))
        assert.equal(r.hp,40)
        await photo(p,'03-tea-heal')
      }else{
        const idx=mode==='thin'?7:upgrade(r,'tactician')
        await click(p,mode)
        if(mode==='thin'){
           const n=r.deck.filter(c=>def(c).rarity===0).length
           assert.equal(await p.locator('[data-do="service"]').count(),n)
           await photo(p,'04-thin-list')
        }
        await click(p,'service',idx);assert.ok(rest(s,mode,idx))
        if(mode==='thin'){
           assert.equal(r.deck.length,atTea.deck-1)
           assert.ok(!r.deck.includes(3))
           await photo(p,'05-tea-thin')
        }
      }
      await reload(p,s)
      assert.equal(await p.locator('.tea-list').count(),0)
      const after={hp:r.hp,deck:r.deck.length,action:r.restAction,gold:s.profile.gold}
      results[mode]={log,atTea,after,reloadedChest:true,declinedLeave:true}
      await click(p,'leave');assert.ok(leave(s))
      if(mode!=='upgrade'){
        await compare(p,s)
        await p.keyboard.press('Escape')
        await p.locator('.panel.settings [data-do="home"]').click()
        await p.locator('.panel.quit').waitFor()
        await p.keyboard.press('Escape')
        await p.keyboard.press('Escape')
        await compare(p,s)
        await p.keyboard.press('Escape')
        await p.locator('.panel.settings [data-do="home"]').click()
        await click(p,'quitNow')
        delete s.game
        await compare(p,s)
        assert.equal(s.profile.gold,106)
        await reload(p,s)
        break
      }
    }else if(r.stage==='victory'&&mode==='upgrade'){await upgraded(p,s);break}
    else throw Error('unexpected '+r.stage)
    await compare(p,s)
  }
  assert.ok((results[mode] as {after:unknown}).after)
  assert.deepEqual(log.errors,[]);assert.deepEqual(log.outside,[])
  console.log(mode,'verified')
 }finally{await p.close()}
}
try{
 for(const mode of ['heal','thin','upgrade'] as const)await run(mode)
 assert.ok(results.permanent)
 results.passed=true
}finally{
 writeFileSync(report+'/services.json',JSON.stringify(results,null,2))
 await browser.close()
 await sv.close()
}
