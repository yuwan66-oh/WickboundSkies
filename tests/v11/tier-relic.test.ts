import {describe,it,expect} from 'vitest'
import {board} from '../fixture'
import {newSave,start,Rules,multiplier,setTier,penGuard} from '../../src/sim'
describe('点睛笔区分劫数奖励和携金风险',()=>{
 it.each(Array.from({length:11},(_,i)=>i))('第 %i 阶的普通连胜保留加成，携金过幕仍有取舍',tier=>{
  const s=newSave()
  s.profile.clears=1
  expect(setTier(s,tier)).toBe(true)
  expect(start(s,2,54)).toBe(true)
  s.game!.streak=6
  for(const bonus of [1,2,3]){
   const b=board()
   s.game!.bonus=bonus
   b.stake=multiplier(s.game!)
   expect(b.stake).toBeCloseTo(6*bonus*(1+tier/10))
   b.tier=tier;b.relics=[24];b.enemyPhase=true
   const r=new Rules(b)
   r.mark(24,9);r.mark(25,9);r.trigger(24)
   expect(b.effects.filter(e=>e.kind==='block').map(e=>e.value)).toEqual([bonus===1?5:2])
   const hits=b.effects.filter(e=>e.kind==='hit'&&!e.ally)
   expect(hits.length).toBeGreaterThan(0)
   for(const hit of hits)expect(hit.beats!.some(z=>z.label==='点睛笔 +3')).toBe(bonus===1)
   expect(penGuard(b)).toBe(bonus===1)
  }
 })
})
