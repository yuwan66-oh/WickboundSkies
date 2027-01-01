/** Fresh local launch, using a new isolated folder / browser for each
 * role. Navigation starts at the shipped hub. Only the first save is
 * reloaded, after verifying the tutorial and changing audio preferences. */
import {chromium,_electron} from 'playwright'
import {preview} from 'vite'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {performance} from 'node:perf_hooks'
import {strict as assert} from 'node:assert'
import {observe,report,pathExe,click,info,shots,state} from '../lab.ts'
import {tmp,discard} from '../v11/session.ts'
import {ready,sync,journey,resume} from './ui.ts'
import {encode,classes,label,legal,hero} from '../../src/sim/index.ts'
const native=process.argv.includes('--native'),side=native?'native':'web'
const root=report+'/'+side+'-onboarding.json'
const artifact=native?resolve(pathExe,'../resources/app.asar'):'releases/v1.1/WickboundSkies-Web/dist/index.html'
const sha=b=>createHash('sha256').update(b).digest('hex')
const result={passed:false,side,fingerprint:sha(readFileSync(artifact)),rows:[]}
const folder=shots+'/first'
mkdirSync(folder,{recursive:true})
const slider={volume:72,music:31,sfx:65,ambience:17}
const titles=['逐风斩','倾油','落篆']
const server=native?undefined:await preview({build:{outDir:'releases/v1.1/WickboundSkies-Web/dist'},preview:{host:'127.0.0.1',port:4281}})
try{
 for(const role of [0,1,2]){
   const path=tmp('onboarding')
   const begin=performance.now()
   const app=native?await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+path]}):await chromium.launch({channel:'msedge',headless:true})
   try{
     const page=native?await app.firstWindow():await app.newPage({viewport:{width:1280,height:720}})
     const o=observe(page)
     const row={role,name:classes[role].name,o,checks:[]}
     result.rows.push(row)
     if(server)await page.goto(server.resolvedUrls.local[0])
     await ready(page,'hub')
     await page.locator('[data-do="start"]').waitFor()
     row.launchToHubMs=+(performance.now()-begin).toFixed(1)
     row.device=await info(page)
     row.initial=await page.evaluate(()=>({
        navigation:performance.getEntriesByType('navigation').at(-1)?.type,
        fonts:document.fonts.status,ready:document.querySelector('canvas')?.dataset.fence
     }))
     assert.equal(row.initial.navigation,'navigate')
     assert.equal(row.initial.ready,'ready')
     const s=await journey(page,role,170+role)
     await sync(page,s,['visit',0])
     const tip=page.locator('.lesson')
     await tip.waitFor()
     row.instruction=await tip.locator('p').innerText()
     assert.ok(row.instruction.includes(titles[role]))
     const b=s.game.battle
     const index=b.hand.findIndex(c=>label(c)===titles[role])
     assert.ok(index>=0&&legal(b,index).length>0)
     assert.equal(s.profile.attempts,1)
     const initialState=JSON.stringify(s.game)
     row.checks.push('first hand')
     await click(page,'skipLesson');await tip.waitFor({state:'detached'})
     const after=await state(page)
     assert.equal(after.settings.hideLesson,true)
     assert.equal(JSON.stringify(after.game),initialState)
     row.checks.push('skip without spending')
     await click(page,'settings')
     for(const [key,value] of Object.entries(slider)){
       const field=page.locator('[data-key="'+key+'"][type="range"]')
       await field.fill(String(value))
       assert.equal(await field.inputValue(),String(value))
     }
     await click(page,'controls')
     await click(page,'font',2)
     const patterns=page.locator('button[data-key="patterns"]')
     if(await patterns.getAttribute('aria-pressed')!=='true')await patterns.click()
     await click(page,'close')
     const changed=await state(page)
     for(const [key,value] of Object.entries(slider))assert.equal(changed.settings[key],value/100)
     assert.equal(changed.settings.font,2)
     assert.equal(changed.settings.patterns,true)
     assert.equal(JSON.stringify(changed.game),initialState)
     await resume(page,changed)
     assert.equal(await tip.count(),0)
     row.checks.push('persists after reload')
     row.levels=Object.fromEntries(Object.keys(slider).map(k=>[k,changed.settings[k]]))
     await click(page,'settings')
     await click(page,'controls')
     await page.locator('[data-key="hideLesson"]').click()
     await click(page,'close')
     await tip.waitFor()
     row.restore=await tip.locator('p').innerText()
     assert.equal(row.instruction,row.restore)
     const final=await state(page)
     assert.equal(JSON.stringify(final.game),initialState)
     assert.equal(final.settings.hideLesson,false)
     assert.equal(final.settings.font,2)
     assert.equal(final.settings.patterns,true)
     row.checks.push('restore lesson')
     await page.mouse.move(1,1)
     await page.waitForTimeout(300)
     row.picture=folder+'/'+side+'-lesson-'+role+'.jpg'
     await page.screenshot({path:row.picture,type:'jpeg',quality:95})
     row.digest=sha(readFileSync(row.picture))
     const pos=role===1?legal(b,index).find(p=>b.tiles[p].oil)??legal(b,index)[0]:b.units.find(u=>u.kind==='fox').pos
     assert.ok(legal(b,index).includes(pos))
     await sync(page,final,['play',index,pos,0])
     row.opened={card:titles[role],pos,health:hero(final.game.battle).hp}
     row.checks.push('execute taught move')
     assert.equal(encode(await state(page)),encode(final))
     assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
     console.log(side,row.name,row.launchToHubMs,row.opened,row.checks.length)
   }finally{await app.close();discard(path)}
 }
 result.passed=true
}finally{
 writeFileSync(root,JSON.stringify(result,null,2))
 await server?.close()
}
