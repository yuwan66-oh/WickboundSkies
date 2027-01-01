import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {studies} from '../../src/ui/gallery'
import {signatures,identify,highlight,prior} from '../../src/view/director'
import {importReel,Reel,encode} from '../../src/sim'
import {launch,grab,record} from './session'
import {ready} from '../v1/ui'
import {click,state,locate,info} from '../lab'

const short=process.argv.includes('--quick')
const {page,checks,end}=await launch()
const log:any={checks,study:[],classic:[],passed:false}
async function until(f:()=>boolean){
 await page.waitForFunction(f,undefined,{timeout:6500})
}
try{
 await ready(page,'hub')
 log.device=await info(page)
 await click(page,'role',1)
 const original=encode(await state(page))
 await click(page,'book')
 await grab(page,'camp/book',480)
 await click(page,'tab',3)
 await grab(page,'camp/theatre',450)
 const count=await page.locator('[data-do=study]').count()
 assert.equal(count,studies.length)
 assert.equal(count,43)
 for(const i of short?[0,1,2,3,12,38,42]:[...studies.keys()]){
   const key=studies[i],rec=importReel(readFileSync('assets/replays/thunder/'+key+'.json','utf8'))!
   const reel=new Reel(rec)
   const previous=prior(reel.seek(reel.length-1).game!.battle!)
   const battle=reel.seek(reel.length).game!.battle!
   const spell=identify(battle.effects),finish=highlight(battle,previous)
   await locate(page,'study',i).scrollIntoViewIfNeeded()
   if(i===42)await grab(page,'camp/study-list',275)
   if(i%5===2){
     await locate(page,'study',i).focus();await page.keyboard.press('Enter')
   }else await click(page,'study',i)
   await page.locator('#scrub').waitFor()
   await until(()=>{const el=document.querySelector<HTMLInputElement>('#scrub')!;return el.value===el.max})
   const frame=await page.locator('#world canvas').evaluate((c:HTMLCanvasElement)=>({...c.dataset}))
   assert.equal(frame.spell,signatures[spell]?String(spell):undefined,key)
   assert.equal(frame.finish,finish,key)
   assert.equal(frame.cut,key.startsWith('surge')?String(battle.role):undefined,key)
   if(i===2||i===42){
     await grab(page,'replay/theatre-'+i,145)
     await page.keyboard.press('Space')
     await until(()=>{const el=document.querySelector<HTMLInputElement>('#scrub')!;return el.value===el.max})
     const after=await page.locator('#world canvas').evaluate((c:HTMLCanvasElement)=>({...c.dataset}))
     assert.equal(after.cut,frame.cut);assert.equal(after.finish,frame.finish)
   }
   await page.keyboard.press('Escape')
   await page.locator('.study-spells').waitFor()
   assert.equal(encode(await state(page)),original)
   log.study.push({key,frame})
   console.log(i,key,frame.spell??frame.cut??frame.finish??'rig')
 }
 await click(page,'close')
 await click(page,'journal')
 for(let i=0;i<6;i++){
   await click(page,'demo',i)
   const scrub=page.locator('#scrub')
   await scrub.waitFor()
   await page.keyboard.press('ArrowRight')
   const value=Number(await scrub.inputValue())
   assert.ok(value>0);await page.keyboard.press('Escape')
   assert.equal(encode(await state(page)),original)
   log.classic.push({i,value})
 }
 assert.deepEqual(checks,{errors:[],warnings:[],outside:[]})
 log.passed=true
 console.log('PASS',log.study.length,log.classic.length)
}finally{
 if(!log.passed){console.error(checks);await grab(page,'_stage-error')}
 record(short?'gallery-preview':'theatre',log);await end()
}
