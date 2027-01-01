import type {Page} from 'playwright'
import {strict as assert} from 'node:assert'
import {click,scene,state,locate} from '../lab'
import {STEP,iso,perform,encode,type Save,type Command} from '../../src/sim'

export async function point(page:Page,p:number){
 const {x,y}=iso(p),box=(await page.locator('#frame').boundingBox())!
 return {x:box.x+x*box.width/1600,y:box.y+y*box.height/900}
}
export async function ready(page:Page,phase:string){
 await scene(page,phase)
 await page.locator('#loading').waitFor({state:'detached'})
}
export async function journey(page:Page,role:number,seed:number,calendar=false){
 await ready(page,'hub')
 await click(page,'role',role)
 await click(page,'settings')
 const field=page.locator('input[data-key="seed"]')
 assert.equal(await field.isDisabled(),calendar)
 if(!calendar)await field.fill(String(seed))
 for(const key of ['calm','fast']){
  const t=page.locator('button[data-key="'+key+'"]')
  if(await t.getAttribute('aria-pressed')==='false')await t.click()
 }
 await click(page,'close')
 await click(page,'start')
 await scene(page,'map')
 const s=await state(page)
 assert.equal(s.game!.role,role);assert.equal(s.game!.seed,seed)
 return s
}
export async function send(page:Page,s:Save,cmd:Command){
 const [op,i=-1,p=-1]=cmd,r=s.game!
 switch(op){
 case 'tale':await click(page,'tale',i);break
 case 'visit':await click(page,'node',i);await click(page,'enter',i);break
 case 'open':await click(page,'chest');break
 case 'take':await click(page,'take',i);break
 case 'end':await page.keyboard.press('e');break
 case 'play':{
   await page.keyboard.press(i===STEP?'g':String(i+1))
   const t=await point(page,p)
   await page.mouse.click(t.x,t.y)
   break
 }
 case 'upgrade':case 'thin':await click(page,op);await click(page,'service',i);break
 case 'leave':await click(page,r.stage==='rest'?'leave':'go');if(!r.restAction&&r.stage==='rest')await click(page,'go');break
 case 'buy':await click(page,'offer',1);await click(page,'interest',i);await click(page,'order',p);break
 case 'draw':await click(page,'offer',2);await click(page,'blind');break
 case 'swap':await click(page,'offer',0);await click(page,'swap',i);break
 case 'cross':await click(page,i?'wager':'settle');break
 case 'skip':case 'redraw':case 'bank':case 'heal':case 'surge':await click(page,op);break
 default:throw Error('未接入 '+op)
 }
}
export async function sync(page:Page,s:Save,cmd:Command,run=send){
 const stage=s.game!.stage
 await run(page,s,cmd)
 assert.equal(perform(s,cmd),true,cmd.toString())
 if(stage!==s.game!.stage)await scene(page,s.game!.stage)
 const actual=await state(page)
 if(encode(actual)!==encode(s)){
   console.error('状态差异',cmd,s.game?.act,s.game?.stage,s.game?.path,actual.game?.actions?.at(-1))
   assert.deepEqual(JSON.parse(encode(actual)),JSON.parse(encode(s)))
 }
}
export async function resume(page:Page,s:Save){
 await page.reload({waitUntil:'domcontentloaded'})
 await ready(page,s.game?.stage??'hub')
 assert.equal(encode(await state(page)),encode(s))
}
