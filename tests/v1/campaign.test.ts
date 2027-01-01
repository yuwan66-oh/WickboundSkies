import {expect,it,describe} from 'vitest'
import {simulate,advancePolicy} from '../../scripts/v1/policy'
import {badges,act,bank,bankValue,begin,closeRun,crossAct,dailyEntry,dailySeed,departure,encode,expedition,hero,learned,multiplier,newSave,openChest,parseShare,perform,replay,restore,retry,share,start,take,upgrades,visit,buy,type Save,type Command} from '../../src/sim'
// These fixed success/failure seeds encode v1.0 draws. Exercise the exact
// compatibility path with untouched seeds, command policy and expected acts.
function start100(s:Save,role:number,seed:number,mode:'story'|'endless'='story'){
 const {tier,...old}=departure(s,role,seed)
 expect(begin(s,{...old,mode})).toBe(true)
}
describe('跨幕奖池和营地',()=>{
 it.each([171,172,173,174,175,176])('两次押池连续结算，未到驿站不可收回，闯过后不可重复领取 · %i',seed=>{
   const s=newSave();start100(s,2,seed)
   const bot={rng:8},seen=new Set()
   for(let i=0;i<700&&s.game!.stage!=='victory';i++){
     const r=s.game!
     if(r.stage==='inn'){
       seen.add(r.act);const amount=r.pot
       expect(bank(s)).toBe(0);expect(crossAct(s,true)).toBe(true);expect(crossAct(s,true)).toBe(false)
       expect(bank(s)).toBe(0);expect(r.locked).toBe(amount)
       const clone=restore(encode(s));expect(clone.game?.locked).toBe(amount)
       continue
     }
     expect(perform(s,advancePolicy(r,'tactician',false,bot))).toBe(true)
   }
   expect(seen.size).toBe(2);const r=s.game!
   expect(multiplier(r)).toBe(36);const gold=r.pot*36
   expect(bank(s)).toBe(gold);expect(bank(s)).toBe(0)
   expect(s.profile.gold).toBe(gold);expect(s.profile.history).toHaveLength(1)
   expect(s.profile.history![0].gold).toBe(gold)
   closeRun(s);expect(s.profile.history).toHaveLength(1)
   expect(buy(s,14)).toBe(false)
 })
 it('驿站奖励跟随实收进度，押入、演练和每日都不会重复记功',()=>{
    for(const mode of ['story','daily','practice','carry']){
      const s=newSave();s.profile.clears=1
      if(mode==='daily')expedition(s,'daily',2,0,20261231)
      else begin(s,departure(s,2,1),mode==='practice')
      Object.assign(s.game!,{stage:'inn',pot:120,streak:6})
      expect(crossAct(s,mode==='carry')).toBe(true)
      expect(crossAct(s,false)).toBe(false)
      expect(s.profile.marks??0).toBe(mode==='story'?12:0)
      expect(s.profile.gold).toBe(mode==='story'?720:0)
    }
 })
 it('两种通关后模式必须解锁，分享演练不能解锁',()=>{
   const s=newSave();expect(expedition(s,'daily',0,5,20261231)).toBe(false)
   expect(expedition(s,'endless',1,2)).toBe(false)
   const e=dailyEntry(20261231,0)
   expect(parseShare(share(e))).toEqual(e)
   expect(begin(s,e,true)).toBe(true);closeRun(s);expect(s.profile.clears).toBeUndefined()
   for(const day of [20260229,20261300,20260431,0])expect(begin(s,dailyEntry(day,0),true)).toBe(false)
   expect(begin(s,{...e,seed:e.seed+1},true)).toBe(false)
   expect(begin(s,{...e,upgrades:[1]},true)).toBe(false)
   expect(begin(s,dailyEntry(20280229,0),true)).toBe(true)
 })
 it('每日同日同职业、全新锻造与保底，录入本地榜单，热重开保持日期',()=>{
   const s=newSave();s.profile.clears=1;s.profile.pity=18;s.profile.upgrades=[0,1];s.contracts=2
   expect(expedition(s,'daily',1,452,20261231)).toBe(true)
   const e=s.game!.entry!
   expect(e).toEqual(dailyEntry(20261231,1));expect(e.seed).not.toBe(dailySeed(20261230))
   visit(s,0)
   for(let i=0;i<20&&s.game!.stage==='battle';i++)act(s,'end')
   expect(s.game!.stage).toBe('defeat')
   expect(s.profile.board).toHaveLength(1);expect(s.profile.pity).toBe(18)
   retry(s,12);expect(s.game!.entry).toEqual(e);expect(s.profile.board).toHaveLength(1)
 })
 it.each([[173,'flame',3],[207,'oil',2],[177,'oil',3],[1827501613,'current',1],[263,'current',2],[3524535806,'current',3],[2214778530,'current',3]] as const)('战败反例 %i · 存回后不可越过失败推进层数', (seed,frozen,actId)=>{
   const s=newSave();s.profile.clears=1;start100(s,0,seed,'endless')
   if(frozen!=='current')s.game!.deck=[0,2,1,3,10,2,4,55,frozen==='oil'?57:13,33]
   const bot={rng:19}
   for(let i=0;i<900&&s.game!.stage!=='defeat'&&s.game!.lands!<3;i++){
     expect(perform(s,advancePolicy(s.game!,'tactician',false,bot))).toBe(true)
   }
   expect(s.game!.stage).toBe('defeat')
   const x=restore(encode(s))
   expect(x.game?.act).toBe(actId)
   expect(crossAct(x,true)).toBe(false)
   expect(x.game?.lands).toBe(actId-1)
   expect(x.profile.history?.[0].status).toBe('defeat')
 })
 it.each([177,178])('篆阵师 · 第一幕败退不能结算，存回也不能领奖 · %i',seed=>{
    const s=newSave(),bot={rng:8}
    start100(s,2,seed)
    const r=s.game!
    for(let n=0;n<700&&r.stage!=='defeat'&&r.stage!=='inn';n++)expect(perform(s,advancePolicy(r,'tactician',false,bot))).toBe(true)
    const copy=restore(encode(s))
    expect(copy.game?.stage).toBe('defeat');expect(copy.game?.act).toBe(1)
    expect(bank(copy)).toBe(0);expect(crossAct(copy,true)).toBe(false)
    expect(copy.profile.gold).toBe(0)
 })
 it.each([[174,'flame'],[174,'oil'],[173,'oil'],[172,'oil'],[172,'current'],[173,'current'],[174,'current']] as const)('无尽模式 %i · 从第三幕返回更难的第一幕并保留构筑',(seed,frozen)=>{
  const s=newSave();s.profile.clears=1;start100(s,0,seed,'endless')
  if(frozen!=='current')s.game!.deck=[0,2,1,3,10,2,4,55,frozen==='oil'?57:13,33]
  const bot={rng:19}
  for(let i=0;i<900&&s.game!.lands!<3;i++){
    const r=s.game!
    const c=advancePolicy(r,'tactician',false,bot)
    expect(perform(s,c)).toBe(true)
    expect(s.game!.stage).not.toBe('victory')
  }
  const r=s.game!;expect(r.act).toBe(1);expect(r.books).toHaveLength(3)
  expect(r.relics.length).toBeGreaterThanOrEqual(16)
  expect(restore(encode(s)).game?.lands).toBe(3)
  visit(s,0)
  expect(r.battle!.units[1].max).toBeGreaterThan(12)
 })
})
