import {strict as assert} from 'node:assert'
import type {Page} from 'playwright'
import {iso} from '../src/sim'
import {measure,scene,state} from './lab'

export async function coords(page:Page,p:number){
  const {x,y}=iso(p),r=(await page.locator('#frame').boundingBox())!
  return {x:r.x+x*r.width/1600,y:r.y+y*r.height/900}
}
export async function pressCell(page:Page,p:number){
  const q=await coords(page,p)
  await page.mouse.move(q.x,q.y)
  await page.mouse.click(q.x,q.y)
}
/** Starts with a fresh, fixed-seed lamp hand. All inputs are ordinary pointer/keyboard events. */
export async function busy(page:Page){
  await scene(page,'battle')
  await page.waitForTimeout(550)
  const first=await state(page)
  assert.deepEqual(first.game?.battle?.hand.slice(0,3),[12,13,16])
  const started=performance.now()
  const frames=measure(page,4800)
  const target=await coords(page,32)
  for(let i=0;i<2;i++){
    await page.locator('[data-hand="0"]').hover()
    await page.mouse.down()
    await page.mouse.move(target.x,target.y,{steps:9})
    for(const p of [31,25,26,33,32]){
      const t=await coords(page,p)
      await page.mouse.move(t.x,t.y,{steps:3})
      await page.waitForTimeout(38)
    }
    await page.mouse.up()
    await page.waitForTimeout(550)
  }
  const after=await state(page)
  assert.ok(after.game!.stats.fire>=4)
  await page.keyboard.press('g')
  await pressCell(page,36)
  await page.waitForTimeout(360)
  await page.keyboard.press('e')
  await page.waitForTimeout(490)
  const last=await state(page)
  assert.equal(last.game!.battle!.turn,2)
  await page.keyboard.down('Alt')
  for(const p of [8,9,10,17,25,39,41,42,25,26,4,14]){
    const a=await coords(page,p)
    await page.mouse.move(a.x,a.y,{steps:4})
  }
  await page.keyboard.up('Alt')
  const doneInputs=performance.now()
  // Continue inspecting live threats through the end of the sample instead of idling.
  const sweep=[31,33,9,44,28,16,38,32,19,14,42,10,18,24,30,17,25,48]
  let j=0
  while(performance.now()-started<4850){
    const a=await coords(page,sweep[j++%sweep.length])
    await page.mouse.move(a.x,a.y,{steps:4})
  }
  const inputMs=Math.round(performance.now()-started)
  const r=await frames as {glDrawFrames:{frames:number;fps:number;p95Ms:number;over33:number}}
  return {...r,inputMs,throughAltMs:Math.round(doneInputs-started),hoverTargets:j,turn:last.game!.battle!.turn,fires:after.game!.stats.fire,played:last.game!.stats.plays,
    sequence:['drag oil / sweep over 5 cells','drag fire / sweep over 5 cells','G step','E enemy','Alt terrain sweep']}
}
