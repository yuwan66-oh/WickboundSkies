import {describe,it,expect} from 'vitest'
import {recordRun} from '../archive/v0.2/scripts/match'
describe('保留 v0.2 从零强化的新档按合法输入重放',()=>{
 it('御风客逐风破阵，跳电单击 246，追电收尾',()=>{
   const m=recordRun(20261254,0,true)
   expect(m.stage).toBe('victory')
   expect(m.route).toEqual([0,2,3,5,6,9,10])
   expect(m.bossTurns).toBe(2)
   expect(m.bankable).toBe(1488)
   expect(m.bossActions.slice(-3).map(a=>a.card)).toEqual(['逐风斩','引雷诀','追电'])
   expect(m.bossActions.at(-2)).toMatchObject({king:299,after:53,ward:false})
   expect(m.stats.bestHit).toBe(246)
 })
 it('同种子不先拆钟座，分支和构筑完全相同，结局不同',()=>{
   const a=recordRun(20261254,0,true),b=recordRun(20261254,0,false)
   expect([a.deck,a.relics,a.route]).toEqual([b.deck,b.relics,b.route])
   expect(b.stage).toBe('defeat')
 })
 it('提灯使在同一副牌下，对照快攻与六回合二阶路线',()=>{
   const a=recordRun(20261250,1,true),b=recordRun(20261250,1,false)
   expect([a.deck,a.relics,a.route]).toEqual([b.deck,b.relics,b.route])
   expect([a.bossTurns,b.bossTurns]).toEqual([1,6])
   expect(a.stage).toBe('victory');expect(b.stage).toBe('victory')
   expect(a.stats.perfect).toBe(0)
   expect(a.bossActions.map(x=>x.card)).toEqual(['玄沥','surge','余烬衣','倾油','逐风斩','坠星'])
   expect(a.bossActions.map(x=>x.after)).toEqual([303,303,303,227,193,0])
   expect(b.bossActions.some(x=>x.phase2)).toBe(true)
   expect(b.bossActions.filter(x=>x.summons).length).toBeGreaterThan(0)
 })
 it('可复核的近失记录，未落袋奖池归零，余血确实是 31',()=>{
   const x=recordRun(20261335,0,true,true)
   expect(x.stage).toBe('defeat');expect(x.bankable).toBe(0)
   expect(x.bossActions.at(-1)?.after).toBe(31)
 })
})
