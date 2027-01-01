import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {encode,perform,preview,forecast,hero,iso,type Battle} from '../../src/sim'
import {signatures,timing} from '../../src/view/director'
import {grab,inject,launch,platform,record,native} from './session'
import {point,ready} from '../v1/ui'
import {info,state} from '../lab'
import {authoring,checkpoint,directory,seals,subset,type Take} from './sequences'
const fast=process.argv.includes('--fast'),reduced=process.argv.includes('--reduced')
const trial=process.argv.includes('--trial')
const mode=fast&&reduced?'combined':fast?'fast':reduced?'reduced':'effects'
const requested=process.argv.find(z=>z.startsWith('--names='))?.slice(8).split(',')
const {page,checks,end}=await launch(1920,1080)
const {index}=JSON.parse(readFileSync(directory+'/index.json','utf8')) as {index:Record<string,Take>}
const samples:any[]=[]
const stats:any={checks,samples,fast,reduced}
const names=requested??(trial?['cast-2','cast-22','cast-6','cast-47','surge-1','surge-2','seal-0','seal-2','seal-3','aim-vane','aim-kiln','aim-lantern']:
  [...subset.map(i=>'cast-'+i),...authoring.filter(i=>!subset.includes(i)).map(i=>'cast-'+i),...seals.map((_,i)=>'seal-'+i),
    'surge-0','surge-1','surge-2','aim-vane','aim-kiln','aim-lantern','rig-kiln'])
const base=trial?'_probe':fast||reduced?'modes/'+mode+'-':'ultimates/'
try{
 await ready(page,'hub')
 stats.device=await info(page)
 for(const name of names){
   const z=index[name]
   console.log(name,z.title,z.seed,z.command.join(','))
   const {s,cmd}=checkpoint(name),[op,i=-1,p=-1]=cmd
   s.settings.fast=fast;s.settings.reduced=reduced
   await inject(page,s)
   await page.waitForTimeout(251)
   assert.equal(encode(await state(page)),encode(s))
   const b=s.game!.battle!
   let expected='',target={x:0,y:0}
   if(op==='play'){
     const predicted=preview(b,i,p)!
     const math=forecast(b,predicted)
     await page.mouse.move(55,270)
     await page.keyboard.press(String(i+1))
     target=await point(page,p)
     await page.mouse.move(target.x,target.y,{steps:4})
     const el=page.locator('#aim .tip')
     await page.waitForFunction(()=>!document.querySelector('#frame')!.hasAttribute('data-cursor'))
     expected=await el.innerText()
     assert.ok(expected.includes('预计伤害 '+math.damage),'TS '+math.damage+' '+expected)
     if(name.startsWith('aim-')){
       assert.ok(expected.includes(z.title))
       await grab(page,base+name,289)
     }
   }else if(op==='end'){
     await page.locator('#ui [data-do=end]').hover()
     expected=await page.locator('#aim .tip').innerText()
     await grab(page,base+name+'-before',250)
   }
   // Freeze only the presentation clock for the still. Each state above is an
   // independently replayed, fully validated game. FPS runs use the native clock.
   await page.evaluate(`(()=>{
     const origin=performance.now()
     window.__shot=0
     Object.defineProperty(performance,'now',{value:()=>origin+window.__shot})
   })()`)
   if(op==='play')await page.mouse.click(target.x,target.y)
   else await page.keyboard.press(op==='end'?'e':'q')
   assert.ok(perform(s,cmd))
   const actual=await state(page)
   assert.equal(encode(actual),encode(s))
   const shot=page.locator('#world canvas')
   const frame=await shot.evaluate((c:HTMLCanvasElement)=>({...c.dataset}))
   const sig=signatures[z.id]
   const score=timing(sig,op==='surge',z.stamp,fast,reduced)
   assert.equal(frame.spell,sig?String(z.id):undefined)
   assert.equal(frame.finish,z.stamp)
   assert.equal(frame.cut,!reduced&&op==='surge'?String(z.role):undefined)
   if(score.length){
     assert.equal(+(frame.stop!),Math.round(score.pause*score.rate))
     assert.equal(+(frame.duration!),score.duration)
   }
   const selected=op==='surge'?214:z.stamp?score.impact+158:sig?.school==='blade'?score.impact+98:
      sig?.school==='thunder'?score.impact+91:sig?.school==='flame'?score.impact+148:sig?.school==='seal'?score.impact+96:139
   const t=Math.round(selected*score.rate)
   const seek=async(ms:number)=>{
     await page.evaluate(`(async()=>{
       window.__shot=${ms}
       for(const a of document.querySelector('#fx').getAnimations({subtree:true})){
         a.pause();a.currentTime=${ms}
       }
       await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
     })()`)
   }
   await seek(t)
   const file=base+(name.startsWith('aim-')?name+'-after':name)
   await grab(page,file)
   if(reduced)assert.equal(await page.locator('.surge-band').count(),0)
   // Compare the exact serialized game across all four presentation modes,
   // excluding only the two display preferences selected by this very test.
   const normalized=structuredClone(actual)
   normalized.settings.fast=false
   normalized.settings.reduced=false
   const stateHash=createHash('sha256').update(encode(normalized)).digest('hex')
   samples.push({...z,name,expected,frame,file,captureMs:t,stateHash})
   await seek(Math.max(811,score.duration+5))
   const settled=await shot.evaluate((c:HTMLCanvasElement)=>({...c.dataset}))
   assert.equal(settled.spell,undefined);assert.equal(settled.finish,undefined);assert.equal(settled.cut,undefined)
 }
 assert.deepEqual(checks.errors,[]);assert.deepEqual(checks.warnings,[]);assert.deepEqual(checks.outside,[])
 stats.passed=true
 console.log('PASS',platform,names.length)
}finally{
 if(!stats.passed){console.error(checks);await grab(page,'_vfx-error').catch(()=>{})}
 record(trial?'sample':mode,stats)
 await end()
}
