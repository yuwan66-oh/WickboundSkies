import {expect,it,describe} from 'vitest'
import {advancePolicy} from '../../scripts/v1/policy'
import {start,visit,perform,bank,closeRun,begin,encode,decode,chooseTale,newSave,tales,taleId,mapOf,roads,available,choices,share,parseShare,departure,validTier,setTier,dailyEntry,verifiedBackup,Reel,importReel,exportReel,persist,read,loadSlot,collect,forgeBadges,spendable,leave,innHeal,teaHeal,multiplier,trials,encounter,hero,king,plan,cracks,fatigue,ringPace,badges,bankValue,act,has,hostile,deviceCells,TRIGGER_LIMIT,Rules,cast,type Save,type Run} from '../../src/sim'
import * as old from '../../archive/v1.0/src/sim'
import {advancePolicy as oldPolicy} from '../../archive/v1.0/scripts/v1/policy'

function scene(index:number){
 for(let z=11;z<500;z++){
   const item=newSave();start(item,1,z)
   const r=item.game!
   if(taleId(r,13)===index){
     r.path=[0,1,3];r.pot=70;r.locked=30;r.pending=2;r.hp=22;r.meter=50
     expect(visit(item,13)).toBe(true)
     return item
   }
 }
 throw Error('奇遇不可达')
}
describe('八则悬灯奇遇',()=>{
 it.each(tales.map((t,i)=>[i,t.name] as const))('%i · %s 有选择，代价与回报均只结一次',id=>{
   for(const i of [0,1]){
     const s=scene(id),r=s.game!,options=choices(r)
     expect(options).toHaveLength(2)
     const {price:p,gift:g,blocked,cost,reward}=options[i]
     expect(blocked).toBe('');expect(cost.length).toBeGreaterThan(0)
     const old=structuredClone(r)
     expect(chooseTale(s,i)).toBe(true)
     expect(r.taleGift).toBe(reward)
     expect(r.pot).toBe(old.pot+(g.gold??0)-(p.gold??0))
     expect(r.meter).toBe(old.meter+(g.meter??0)-(p.meter??0))
     expect(r.hp).toBe(old.hp+(g.heal??0)+(g.max??0)-(p.hp??0))
     expect(r.max).toBe(old.max+(g.max??0)-(p.max??0))
     if(g.upgrade!=null)expect(r.deck[g.upgrade]).toBe(old.deck[g.upgrade]+100)
     if(g.relic!=null)expect(r.relics).toContain(g.relic)
     if(g.card!=null)expect(r.deck.at(-1)).toBe(g.card)
     if(p.relic!=null)expect(r.relics).not.toContain(old.relics[p.relic])
     expect(r.deck.length).toBe(old.deck.length-Number(p.card!=null)+Number(g.card!=null))
     expect(spendable(r)).toBeGreaterThanOrEqual(0)
     const raw=encode(s)
     for(const n of [i,1-i,-1,1.5,9])expect(chooseTale(s,n)).toBe(false)
     expect(encode(s)).toBe(raw)
     expect(leave(s)).toBe(true);expect(chooseTale(s,i)).toBe(false)
     expect(available(r)).toEqual([5])
   }
 })
 it('跨幕封存本金、最后一点体力与牌组下限都受保护',()=>{
   for(const id of [0,1,5,6,7]){
     const s=scene(id),r=s.game!
     r.locked=r.pot;r.meter=0;r.hp=1;r.deck.length=5
     const raw=encode(s)
     expect(choices(r).every(c=>c.blocked)).toBe(true)
     expect(chooseTale(s,0)||chooseTale(s,1)).toBe(false)
     expect(leave(s)).toBe(true)
     expect(r.pot).toBe(r.locked)
   }
 })
 it('三幕有六种不同奇遇，每种骨架在每一幕都能遇到八景，旧旅保留十三站',()=>{
   const seen=Array.from({length:9},()=>new Set<number>())
   for(let seed=0;seed<150;seed++){
     const s=newSave();start(s,0,seed);const r=s.game!,found=new Set<number>()
     for(let i=0;i<3;i++){
       r.act=i+1;r.lands=i
       for(let k=0;k<3;k++){
         r.layout=k
         for(const id of [13,14]){
           const t=taleId(r,id)
           seen[k*3+i].add(t);found.add(t)
           expect(mapOf(r)[id].name).toBe(tales[t].name)
         }
       }
     }
     expect(found.size).toBe(6)
     delete r.entry!.tier
     expect(mapOf(r)).toHaveLength(13);expect(roads(r)).toHaveLength(13)
   }
   expect(seen.map(x=>x.size)).toEqual(Array(9).fill(8))
 })
 it('真实路线在奇遇两侧逐步导入，保存结果后不可重复结算',()=>{
   const s=newSave();start(s,1,171);const r=s.game!,bot={rng:321}
   let count=0
   for(let j=0;j<160&&count<2;j++){
     if(r.stage==='tale'){
       const prior=encode(s)
       expect(encode(verifiedBackup(prior)!)).toBe(prior)
       const i=choices(r).findIndex(o=>!o.blocked)
       expect(chooseTale(s,i)).toBe(true)
       const raw=encode(s),copy=verifiedBackup(raw)!
       expect(encode(copy)).toBe(raw)
       expect(chooseTale(copy,1-i)).toBe(false)
       expect(leave(s)).toBe(true);count++;continue
     }
     expect(perform(s,advancePolicy(r,'navigator',false,bot,true))).toBe(true)
   }
   expect(count).toBe(2)
   const reel=new Reel({entry:r.entry!,actions:r.actions!})
   expect(reel.captions.join('')).toContain('·')
   expect(reel.seek(reel.length).game!.deck).toEqual(r.deck)
   expect(reel.seek(0).game!.path).toEqual([])
 })
})
describe('劫数层叠与徽章',()=>{
 it.each(trials.map(([name],i)=>[i+1,name] as const))('第 %i 阶 · %s',n=>{
   const s=newSave()
   expect(setTier(s,n)).toBe(false)
   expect(begin(s,{...departure(s,0,21),tier:n})).toBe(false)
   s.profile.clears=1
   expect(setTier(s,n)).toBe(true)
   const e=departure(s,1,66)
   expect(parseShare(share(e))).toEqual(e)
   expect(start(s,1,66)).toBe(true)
   expect(setTier(s,0)).toBe(false)
   const r=s.game!
   expect(multiplier(r)).toBeCloseTo(1+n*.1)
   expect(r.entry!.tier).toBe(n)
   expect(teaHeal(r)).toBe(n>=2?15:20)
   expect(innHeal(r)).toBe(n>=6?14:20)
   const b=encounter(r,'elite',2,[],1),u=b.units[1]
   expect(u.max).toBe(22+10+6)
   expect(u.guard).toBe(n>=3?2:0)
   expect(plan(b,u).dmg).toBe(15+(n>=7?3:0))
   b.turn=6
   expect(fatigue(b)).toBe(n>=10?3:0)
   expect(ringPace(b)).toBe(n>=5?1:2)
   r.act=3;r.lands=2
   const boss=encounter(r,'boss',10,[],1),k=king(boss)!
   expect(cracks(boss).length).toBe(n>=8?2:0)
   expect(k.max).toBe(n>=9?Math.ceil(579*1.15):579)
   boss.phase2=true
   expect(plan(boss,k).dmg).toBe(n>=4?26:23)
   r.stats.bosses=3;r.stage='victory';collect(s)
   expect(s.profile.badges!.filter(i=>i>=28).length).toBe([1,4,7,10].filter(rank=>n>=rank).length)
 })
 it('精确计价，不把 1.4 倍乘 90 错算为 125',()=>{
   const s=newSave();s.profile.clears=1;setTier(s,4);start(s,0,170);s.game!.pot=90
   expect(bankValue(s.game!)).toBe(126);expect(bank(s)).toBe(126)
   expect(bank(s)).toBe(0)
 })
 it('每日固定零阶，拒绝越界与缺失校验',()=>{
   const s=newSave();s.profile.clears=1;setTier(s,10)
   for(const v of [1.25,-1,11,NaN,Infinity])expect(setTier(s,v)).toBe(false)
   expect(dailyEntry(20270101,2).tier).toBe(0)
   expect(begin(s,{...dailyEntry(20270101,2),tier:10})).toBe(false)
   const code=share(departure(s,1,12))
   expect(parseShare(code.replace('110','100'))).toBeUndefined()
   expect(parseShare(code+'-0')).toBeUndefined()
   expect(setTier(s,0)).toBe(true)
 })
 it('初篇灯海仍可获得，十劫徽章也不会误补旧成就',()=>{
   const s=newSave();s.profile.upgrades=[0,1,2,3,4,5]
   s.profile.badges=Array.from({length:27},(_,i)=>i);forgeBadges(s)
   expect(s.profile.badges).toContain(27)
   s.profile.badges=s.profile.badges.filter(i=>i!==3&&i!==27).concat(29);forgeBadges(s)
   expect(s.profile.badges).not.toContain(27)
   expect(badges.length).toBe(32)
 })
})
describe('旧版严格复盘与存档',()=>{
 it.each([0,1,2])('1.0 第 %i 卷在多种模式、锻造及契约下逐步对拍',role=>{
   for(const mode of ['story','daily','endless'] as const){
     const prev=old.newSave();prev.slot=role
     Object.assign(prev.profile,{clears:1,gold:7321,marks:256,badges:[0,1,2,3,25,27],upgrades:[0,1,2,3,5,9,11],pity:19})
     prev.contracts=mode==='daily'?0:3
     old.expedition(prev,mode,role,255+role,20261231)
     const orig=old.encode(prev)
     const next=verifiedBackup(orig)!
     expect(encode(next)).toBe(orig)
     const e=prev.game!.entry!
     expect(share(next.game!.entry!)).toBe(old.share(e))
     expect(parseShare(old.share(e))).toEqual(e)
     let bot={rng:16}
     for(let step=0;step<580;step++){
       const r=prev.game!
       if(['victory','defeat'].includes(r.stage)||r.lands!>=4)break
       const action=oldPolicy(r,'navigator',false,bot,true)
       expect(old.perform(prev,action)).toBe(true)
       expect(perform(next,action)).toBe(true)
       expect(encode(next)).toBe(old.encode(prev))
       if(r.stage==='battle')expect(next.game!.battle!.effects).toEqual(r.battle!.effects)
       if(step%50===0)expect(encode(verifiedBackup(old.encode(prev))!)).toBe(old.encode(prev))
     }
     const rec={entry:e,actions:prev.game!.actions!}
     const text=old.exportReel(rec)
     expect(exportReel(importReel(text)!)).toBe(text)
     expect(new Reel(importReel(text)!).length).toBe(rec.actions.length)
     old.closeRun(prev);closeRun(next)
     expect(encode(next)).toBe(old.encode(prev))
     expect(start(next,role,1)).toBe(true);expect(next.game!.entry!.tier).toBe(0)
   }
 },30000)
 it('炉火、动作与劫数串改无法读回',()=>{
   const s=newSave();start(s,1,250);visit(s,0)
   const a=encode(s)
   for(const edit of [(z:Save)=>{z.game!.battle!.tiles[4].device='kiln';z.game!.battle!.tiles[4].heat=3},(z:Save)=>{z.game!.actions!.push(['tale',2])},(z:Save)=>{z.game!.battle!.tier=10},(z:Save)=>{z.tier=8}]){
     const z=JSON.parse(a);edit(z)
     expect(decode(encode(z))).toBeUndefined()
   }
 })
})
