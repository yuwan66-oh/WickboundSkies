import {describe,expect,it} from 'vitest'
import {Reel,exportReel,importReel,newSave,begin,start,perform,encode,decode,visit,cells,Rules,cast,hero,imprintText,king,predict,exposed,STEP,encounter,endTurn,projectedRate,nextValue,mapOf,multiplier,trade,relics,stall,collect,forgeBadges,upgrades,buy,bankValue,bank,crossAct,legendary,type Run} from '../../src/sim'
import {simulate} from '../../scripts/v1/policy'
import {game} from '../fixture'

describe('录像与断点',()=>{
 it.each([0,1,2])('职业 %i 每一步从战录正放、乱序寻址、向前向后跳场都保持确定性',role=>{
   let seed=170,f=simulate(seed,role,'navigator',false,true)
   while(!f.row.win&&seed<210)f=simulate(++seed,role,'navigator',false,true)
   expect(f.row.win).toBe(true)
   const r=f.s.game!,data={entry:r.entry!,actions:r.actions!}
   const raw=exportReel(data),rec=importReel(raw)!
   expect(rec).toEqual(data)
   const s=newSave();begin(s,r.entry!,true)
   const frame=(r:Run)=>JSON.stringify({...r,actions:[]},(k,v)=>k==='effects'?[]:v)
   const list=[frame(s.game!)]
   for(const a of rec.actions){
     expect(perform(s,a)).toBe(true)
     list.push(frame(s.game!))
   }
   const play=new Reel(rec)
   const cases=[...list.keys(),...Array.from({length:50},(_,i)=>i*173%list.length),...list.keys()].reverse()
   for(const i of cases)expect(frame(play.seek(i).game!)).toBe(list[i])
   expect(play.rooms).toHaveLength(18)
   play.seek(0)
   for(const start of play.rooms){
     const z=play.jump(1)
     expect(play.index).toBe(start)
     expect(z.game!.stage).toBe('battle')
   }
   for(const prev of play.rooms.slice(0,-1).reverse()){
     play.jump(-1);expect(play.index).toBe(prev)
   }
   expect(play.view.profile).toEqual(newSave().profile)
   expect(raw).toBe(exportReel(rec))
   expect(importReel(raw.replace('WKS-','WKK-'))).toBeUndefined()
   expect(importReel(raw.replace('"visit"','"broken"'))).toBeUndefined()
   expect(()=>new Reel({...data,actions:[['visit',10]]})).toThrow()
 },30000)
})
describe('预告和经济的边界',()=>{
 it('双笺只留下同向两格的影子，既能用单点收尾，也允许不喂招',()=>{
   const s=newSave();start(s,2,6);const r=s.game!;r.act=3
   const b=encounter(r,'boss',10,[],6);b.hand=[65,2,3];b.energy=5
   expect(cast(b,0,24)).toBe(true)
   expect(b.imprint?.offsets.length).toBe(2)
   expect(imprintText(b)).toContain('2 格')
   cast(b,0,17);cast(b,0,hero(b).pos);expect(imprintText(b)).toContain('单点')
   predict(b);expect(b.warnings.find(w=>w.mirror!=null)!.cells.length).toBe(1)
   predict(b);expect(b.warnings.some(w=>w.mirror!=null)).toBe(false)
 })
 it('即使最后一战前落过袋，下一幕六胜后入账倍率也必须与驿站预告相符',()=>{
   for(const a of [1,2,3])for(const extra of [1,2,6,12,18])for(const streak of [1,2,6,8]){
      const s=newSave();start(s,0,3);const r=s.game!
      Object.assign(r,{act:a,streak,bonus:extra,pot:900,stage:'inn'})
      const future=projectedRate(r)
      expect(crossAct(s,true)).toBe(true)
      r.streak+=6;r.bonus=Math.min(18,r.bonus!*r.pending!)
      expect(multiplier(r)).toBe(future)
   }
 })
 it('全图鉴已集齐时不能继续买空暗匣',()=>{
    const s=newSave();start(s,0,1);const r=s.game!
    r.relics=relics.map((_,i)=>i);r.pot=20;r.stage='trader';r.shop=stall(r)
    expect(trade(s,'draw')).toBe(false)
    expect(r.pot).toBe(20)
 })
 it('锻造徽章在第六项买入时点亮，不需要再战一场',()=>{
   const s=newSave()
   s.profile.marks=500;s.profile.gold=1e6
   for(let i=0;i<5;i++)expect(buy(s,i)).toBe(true)
   expect(s.profile.badges??[]).not.toContain(25)
   expect(buy(s,5)).toBe(true)
   expect(s.profile.badges).toContain(25)
   forgeBadges(s);expect(s.profile.badges).toHaveLength(1)
 })
 it.each(['claim','clock','state','badge','pot','relic','effects','board','marks','archive','campaign','slot','rune','pity','menu'])('损坏快照不能回写 · %s',key=>{
   const s=game(163,2),r=s.game!,p=s.profile
   expect(decode(encode(s))?.game?.stage).toBe('battle')
   switch(key){
    case 'claim':r.stage='victory';break
    case 'clock':r.battle!.enemyPhase=true;break
    case 'state':r.battle!.triggers=50;break
    case 'badge':p.badges=[5,5];break
    case 'pot':r.locked=1;break
    case 'relic':r.relics.push(24);break
    case 'effects':r.stats.peal=-1;break
    case 'board':p.board=[{day:20260231,seed:0,role:0,turns:1,score:0,floor:1,won:false}];break
    case 'marks':p.marks=-1;break
    case 'archive':Object.assign(r,{archived:'no'});break
    case 'campaign':r.act=2;break
    case 'slot':s.slot=3;break
    case 'rune':r.battle!.tiles[23].rune={mode:'storm',power:-5};break
    case 'pity':r.drawPity=20;break
    case 'menu':s.settings.ambience=2;break
   }
   expect(decode(encode(s))).toBeUndefined()
 })
})
