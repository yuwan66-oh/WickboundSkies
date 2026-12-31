import {chromium, _electron, type ElectronApplication,type Page} from 'playwright'
import {strict as assert} from 'node:assert'
import {preview as server} from 'vite'
import {resolve} from 'node:path'
import {writeFileSync,mkdtempSync} from 'node:fs'
import {act,bankValue,def,encode,restore,iso,king,label,nearMiss,risk,route,STEP} from '../src/sim'
import {choose,pathFor,upgrade} from './strategy'
import {listen,verifyMusic,audioState} from './soundcheck'
import {demoHard,demoMove} from './routes'
import {click,info,measure,pathExe,navigate,observe,report,scene,snap,state,version} from './lab'

const native=process.argv.includes('--native')
let shell:ElectronApplication|undefined
const sv=native?undefined:await server({preview:{host:'127.0.0.1',port:4199}})
const url=sv?sv.resolvedUrls!.local[0]:'wick://game/index.html'
const browser=native?undefined:await chromium.launch({channel:'msedge',headless:true})
const results:Record<string,unknown>={version,url}
const only=native?'lamp':process.argv[2]
let page:Page
const numbered=new Set<string>()
async function one(name:string,delay=280){
 if(!numbered.has(name)){
  numbered.add(name);await snap(page,name,delay)
 }
}
const coords=async(p:number)=>{
 const {x,y}=iso(p),box=(await page.locator('#frame').boundingBox())!
 return {x:box.x+x*box.width/1600,y:box.y+y*box.height/900}
}
async function drag(i:number,p:number,name?:string){
 const target=await coords(p),hand=page.locator('[data-hand="'+i+'"]')
 const box=(await hand.boundingBox())!
 await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5)
 if(name==='11-push-preview')await one('10-hover',400)
 await page.mouse.down()
 await page.mouse.move(target.x,target.y,{steps:name?11:3})
 if(name){
  await page.waitForSelector('.tip .total')
  await one(name,200)
  const preview=await page.locator('.tip').innerText()
  if(name==='11-push-preview')assert.match(preview,/借刀/)
  if(name==='15-fire-preview')assert.match(preview,/爆燃/)
 }
 await page.mouse.up()
}
async function run(role:number,seed:number,lose=false,blitz=false,fullHand=false){
 const mode=fullHand?'fullHand':lose?'defeat':blitz?'blitz':role?'lamp':'sword',bot={rng:667}
 console.log(mode,'begin',seed)
 if(!browser){
   shell=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp','native-'))]})
   page=await shell.firstWindow()
 }else page=await browser.newPage({viewport:{width:1600,height:900}})
 const log=observe(page),trace:unknown[]=[]
 const music:Record<string,unknown>={}
 const data:Record<string,unknown>={seed,role,lose,blitz,log,trace,music}
 const track=async(name:string)=>{
   if(mode==='lamp'&&!music[name])music[name]=await verifyMusic(page,name)
 }
 results[mode]=data
 if(!native)await page.goto(url)
 await scene(page,'hub')
 await page.waitForSelector('#loading',{state:'detached'})
 data.environment=await info(page)
 assert.match(await page.title(),/烬海悬灯/)
 assert.equal(await page.locator('vite-error-overlay').count(),0)
 await one('00-hub',400)
 if(mode==='lamp')await listen(page)
 await navigate(page,role,seed,mode==='sword')
 await track('hub')

 await one('07-map')
 let count=0
 while(++count<300){
   const s=await state(page),r=s.game!,b=r.battle
   assert.equal(encode(restore(encode(s))),encode(s),'invalid snapshot after UI action '+count)
   const item={stage:r.stage,node:r.path.at(-1),hp:r.hp,boss:b&&king(b)?.hp,turn:b?.turn,stake:bankValue(r)}
   trace.push(item)
   if(r.stage==='battle'&&b){
     if(count===2){
       await one(role?'13-lamp-open':'09-battle',540)
       if(!role&&!lose)data.fps=await measure(page,4200)
     }
     if(count===2)await track('battle')
     if(b.room==='boss')await track('boss')
     if(fullHand&&b.room==='boss'){
       for(const name of ['偷天','添芯+']){
         const before=await state(page)
         assert.equal(label(before.game!.battle!.hand[0]),name)
         await page.keyboard.press('1')
         const q=await coords(30);await page.mouse.move(q.x,q.y)
         await page.mouse.click(q.x,q.y)
         assert.ok(act(before,'play',0,30))
         assert.equal(encode(await state(page)),encode(before))
       }
       const nine=await state(page)
       const codes=nine.game!.battle!.hand
       assert.equal(codes.length,9)
       await one('50-full-hand',530)
       for(let i=1;i<=9;i++){
         await page.keyboard.press(String(i))
         assert.equal(await page.locator('.card.selected').getAttribute('data-hand'),String(i-1))
         if(i===9)await one('51-shortcut-9',330)
         await page.keyboard.press('Escape')
         assert.equal(await page.locator('.selected').count(),0)
       }
       assert.deepEqual(await state(page),nine)
       data.nineCards=codes.map(label);data.shortcuts='123456789'
       assert.deepEqual(log.errors,[]);assert.deepEqual(log.outside,[])
       data.passed=true
       break
     }
     const d=demoMove(r,bot,lose,blitz||role===0)
     const code=b.hand[d.i]
     const expected=structuredClone(s)
     assert.equal(act(expected,d.op,d.i,d.p),true)
     Object.assign(item,{...d,card:d.i===STEP?'踏步':code==null?'':label(code)})
     if(b.room==='boss'){
       if(blitz){
         await one('40-blitz-start',650)
         assert.equal(b.turn,1)
         await one('41-blitz-'+b.history.length+'-'+d.op,430)
       }
       await one('26-boss-arrival',640)
       if(!blitz&&b.turn===1&&!b.history.length&&!b.surge){
         await page.keyboard.down('Alt')
         await one('26-ground-view',160)
         await page.keyboard.up('Alt')
       }
       if(blitz&&expected.game!.stage==='victory')data.finish={hp:king(b)?.hp,events:expected.game!.battle!.effects}
       if(native&&b.phase2&&!data.bossFPS){
         data.bossFPS=await measure(page,3900)
       }
       if(b.phase2)await one('27-phase-two',655)
       if(b.shrinkStart&&b.turn>=b.shrinkStart)await one('28-shrinking',1070)
       if(b.turn===3)await one('29-summon',1150)
       if(lose&&b.phase2&&Math.ceil(king(b)!.hp/king(b)!.max*100)===11)await one('31-last-chance',690)
     }
     if(b.room==='trial'&&b.turn>=2)await one('24-trial',720)
     if(b.room==='elite')await one('21-elite',340)
     if(d.op==='surge'){
       await click(page,'surge');await one('25-surge',385)
       await track('surge')
     }else if(d.op==='end')await page.keyboard.press('e')
     else if(d.i===STEP){
       await click(page,'step')
       const q=await coords(d.p);await page.mouse.move(q.x,q.y)
       await page.mouse.click(q.x,q.y)
     }else{
       const name=r.path.length===1&&b.turn===1&&!lose?
          !role&&b.history.length===0?'11-push-preview':
          role&&b.history.length===0?'14-oil-preview':role&&b.history.length===1?'15-fire-preview':undefined:undefined
       if(name)await drag(d.i,d.p,name)
       else{
         await page.keyboard.press(String(d.i+1))
         const q=await coords(d.p)
         await page.mouse.move(q.x,q.y)
         await page.mouse.click(q.x,q.y)
       }
       if(name==='15-fire-preview'){
         await one('16-detonation',155)
         await one('16-multiplied',515)
         if(expected.game?.stage==='battle'){
           await page.keyboard.press('l');await one('16-ledger');await page.keyboard.press('Escape')
         }
       }
       if(blitz&&expected.game!.stage==='victory'){
         const duration=Math.max(...expected.game!.battle!.effects.map(e=>e.beats?.length||0))*176
         await one('42-one-turn-kill',duration+35)
       }
     }
     const actual=await state(page)
     if(b.room==='boss'){
        Object.assign(item,{remaining:king(actual.game!.battle!)?.hp,impacts:expected.game!.battle!.effects.filter(e=>e.target==='king')})
     }
     if(encode(actual)!==encode(expected)){
        console.log('mismatch',item,JSON.stringify(actual.game?.battle?.hand),JSON.stringify(expected.game?.battle?.hand))
        writeFileSync(report+'/divergence.json',JSON.stringify({actual,expected},null,2))
        throw Error('UI and sim diverged on action '+count)
     }
     if(actual.game!.stage==='battle'&&b.room==='boss'&&expected.game!.battle!.effects.some(e=>e.kind==='summon')){
       await one('29-fresh-summon',430)
     }
     if(expected.game!.stats.friendly>r.stats.friendly)await one('12-friendly-fire',230)
     const hits=expected.game!.battle!.effects.filter(e=>e.kind==='hit'&&!e.ally&&e.target!=='keg').sort((a,z)=>z.value!-a.value!)
     if(expected.game!.stats.bestHit>=80&&expected.game!.stats.bestHit>r.stats.bestHit)await one('30-multipliers',Math.max(460,(hits[0]?.beats?.length||0)*176+45))
     if(hits[0]?.beats&&hits[0].beats.length>=6&&hits[0].value!>=100&&actual.game!.stage==='battle'){
        await one('30-great-hit',hits[0].beats.length*176+100)
        if(!data.ledger){
          await page.keyboard.press('l');await one('30-history');await page.keyboard.press('Escape');data.ledger=true
        }
     }
     if(actual.game!.stage!=='battle')await scene(page,actual.game!.stage)
     if(count%20===0)console.log(mode,'action',count,item.node,b.turn)
   }else if(r.stage==='map'){
     if(r.path.length===1&&r.pot){
       await one('18-bank-before')
       await click(page,'bank')
       const banked=await state(page)
       assert.equal(banked.profile.gold,bankValue(r))
       assert.equal(banked.game!.streak,0)
       await one('19-bank-after')
     }
     const id=pathFor(r,demoHard(r))
     await click(page,'node',id)
     if(risk(route[id]))await one('08-branch')
     if(r.path.length===2)await one('20-gamble')
     await click(page,'enter')
     assert.equal((await state(page)).game!.path.at(-1),id)
     if(id===0&&!role&&!lose){
        const before=await state(page)
        await page.reload()
        await scene(page,'battle')
        assert.deepEqual(await state(page),before);data.resume=true
     }
   }else if(r.stage==='chest'){
     await one('17-chest')
     await click(page,'chest')
     if((await state(page)).game!.jackpot)await one('17-suspense',1390)
     await scene(page,'pick')
   }else if(r.stage==='pick'){
     assert.equal(new Set(r.options.map(id=>def(id).tags[0])).size,3)
     await one(r.jackpot?'17-legendary':'17-three-choices')
     const prioritized=fullHand?r.options.findIndex(c=>[39,37].includes(c)):-1
     await click(page,'take',prioritized<0?choose(r,'tactician'):prioritized)
   }else if(r.stage==='rest'){
     await track('rest')
     await one('22-tea',365);await click(page,'upgrade')
     await one('23-engrave')
     const id=fullHand?r.deck.indexOf(15):upgrade(r,'tactician')
     await click(page,'service',id)
     assert.equal((await state(page)).game!.deck[id],r.deck[id]+100)
     await one('23-engraved')
     await click(page,'leave')
   }else{
     console.log(mode,'ending',count,r.stage)
     assert.equal(r.stage,lose?'defeat':'victory')
     if(mode==='lamp'){
       assert.equal(Object.keys(music).length,5)
       data.audio=await audioState(page)
     }
     data.stats=r.stats;data.pot=bankValue(r);data.route=r.path;data.hp=r.hp
     if(lose){
       assert.equal(r.pot,0);assert.ok(r.lost>0)
       assert.equal(s.profile.gold,r.saved)
       data.nearMiss=nearMiss(r);assert.match(nearMiss(r),/11%/);await one('32-defeat')
       const then=performance.now()
       await page.keyboard.press('r');await scene(page,'battle')
       await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
       const ms=performance.now()-then
       data.retryMs=+ms.toFixed(1);assert.ok(ms<1000)
       assert.equal((await state(page)).game!.path.length,1)
       await one('33-retry')
     }else{
       assert.ok(bankValue(r)>0)
       await one('30-victory-'+mode)
       await page.locator('.results-scroll').evaluate(el=>{el.scrollTop=el.scrollHeight})
       await one('30-build-'+mode)
       if(blitz){
          await click(page,'history')
          assert.match(await page.locator('.ledger').innerText(),/196/)
          await one('43-blitz-history')
          await click(page,'close')
       }
       await click(page,'bank')
       assert.equal((await state(page)).profile.gold,s.profile.gold+bankValue(r))
       await click(page,'home')
       await click(page,'forge');await click(page,'buy',0)
       assert.deepEqual((await state(page)).profile.upgrades,[0])
       await one('34-permanent')
     }
     assert.deepEqual(log.errors,[]);assert.deepEqual(log.outside,[])
     data.passed=true
     break
   }
 }
 assert.ok(count<300)
 if(shell){await shell.close();shell=undefined}else await page.close()
}
try{
 if(!only||only==='sword')await run(0,20261254)
 if(!only||only==='lamp')await run(1,20261250)
 if(!only||only==='defeat')await run(0,20261335,true)
 if(!only||only==='blitz')await run(1,20261250,false,true)
 if(!only||only==='hand')await run(1,4415,false,false,true)
}catch(e){
 console.error(e)
 results.failure=String(e)
 if(page!&&!page!.isClosed())await snap(page!,'debug',0)
 process.exitCode=1
}finally{
 writeFileSync(report+'/play'+(native?'-native':only?'-'+only:'')+'.json',JSON.stringify(results,null,2))
 if(shell)await shell.close()
 await browser?.close()
 await sv?.close()
}
