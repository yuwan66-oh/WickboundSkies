import { describe, expect, it } from 'vitest'
import { activeWarnings, act, at, burnedRings, cast, cells, chainAmp, dir, duplicate, endTurn, hero, incoming, iso, king, near, nextRing, pickCell, plan, preview, reach, Rules, spawn, STEP, surge, valid, xy } from '../src/sim'
import {board,game} from './fixture'

describe('棋盘与碰撞',()=>{
  it('49 个菱形格投影、逆投影与边界',()=>{
    for(const p of cells){
      const {x,y}=iso(p)
      for(const [a,z] of [[0,0],[-72,0],[0,34],[35,-16]])expect(pickCell(x+a,y+z)).toBe(p)
      for(const q of near[p])expect(near[q]).toContain(p)
    }
    expect(pickCell(0,0)).toBe(-1)
    expect(near[6]).not.toContain(7)
    expect(xy(7,0)).toBe(-1)
  })
  it('双方碰撞均受伤并眩晕，不穿透',()=>{
    const b=board(),[,a,c]=b.units
    new Rules(b).push(a,[1,0],3)
    expect([a.pos,c.pos,a.hp,c.hp,a.stun,c.stun]).toEqual([25,26,494,494,1,1])
  })
  it('撞墙不越界，眩晕打断攻击',()=>{
    const b=board(),u=b.units[2]
    b.warnings=[plan(b,u)]
    new Rules(b).push(u,[1,0],6)
    expect(u.pos).toBe(27);expect(u.hp).toBe(494);expect(activeWarnings(b)).toEqual([])
  })
  it('锁格而非跟随目标，推狐进盾扫并踏步躲开',()=>{
    const s=game(),b=s.game!.battle!,p=hero(b).pos
    const locked=structuredClone(b.warnings)
    expect(incoming(b,p)).toBe(20)
    expect(act(s,'play',0,31)).toBe(true)
    expect(b.units[1].pos).toBe(33)
    expect(b.warnings).toEqual(locked)
    expect(act(s,'play',STEP,xy(1,5))).toBe(true)
    expect(valid(b,STEP,p)).toBe(false)
    act(s,'end')
    expect(hero(b).hp).toBe(40)
    expect(s.game!.stats.friendly).toBe(1)
    expect(b.units.find(u=>u.kind==='fox')).toBeUndefined()
    expect(b.warnings.at(-1)?.cells).toEqual([p])
  })
  it('风推赤狐后，雷击经金属盾与桶跳跃',()=>{
    const s=game(),b=s.game!.battle!
    act(s,'play',0,31);act(s,'play',0,33)
    expect(b.effects.some(e=>e.kind==='spark'&&e.p===34)).toBe(true)
    expect(s.game!.stats.jumps).toBeGreaterThan(0)
  })
  it('当回合重复主标签不叠倍率，交替有效，次回合清空',()=>{
    const b=board();b.hand=[3,3,2]
    cast(b,0,22);cast(b,0,22)
    expect(chainAmp(b)).toBe(1)
    cast(b,0,24);expect(chainAmp(b)).toBeGreaterThan(1)
    endTurn(b);expect(b.chain).toBe(0);expect(hero(b).guard).toBe(0)
  })
})
describe('全局元素',()=>{
  it('连片爆燃，断油不串火，地块与单位均可导火',()=>{
    const b=board(),r=new Rules(b)
    b.units[1].oil=true
    r.pour([23,25,26,28]);r.ignite(23,4)
    expect([23,24,25,26].map(i=>b.tiles[i].fire)).toEqual([3,3,3,3])
    expect(b.tiles[28].fire).toBe(0)
    expect(b.units[1].hp).toBe(490);expect(b.units[2].hp).toBe(490)
    expect(b.units[1].oil).toBe(false)
  })
  it('同一批范围泼油每格只爆一次',()=>{
    const b=board(),r=new Rules(b)
    for(const p of [23,24,25])b.tiles[p].fire=2
    r.pour([23,24,25])
    expect(b.effects.filter(e=>e.kind==='blast')).toHaveLength(3)
    expect(b.units[1].hp).toBe(485)
  })
  it('油污随移动附着，英雄减速并可引爆自身',()=>{
    const b=board(),r=new Rules(b)
    r.oil(23);r.move(hero(b),23)
    expect(reach(b,1)).toBe(2)
    b.tiles[22].fire=2;r.move(hero(b),22)
    expect(hero(b).hp).toBe(25)
  })
  it('风传油与火，触碰立刻反应',()=>{
    const b=board(),r=new Rules(b)
    r.oil(17);r.wind(17,[1,0],2)
    expect(b.tiles[19].oil).toBe(true)
    b.tiles[16].fire=2;r.wind(16,[1,0],2)
    expect(b.tiles[19].fire).toBe(3)
  })
  it('木桶破裂泼油，火源会引燃邻格',()=>{
    const b=board(),r=new Rules(b),k=spawn(b,'keg',25,5)
    r.ignite(25,4)
    expect(k.hp).toBe(0)
    expect(b.units[1].hp).toBeLessThan(500)
    expect(b.units[2].hp).toBeLessThan(500)
  })
  it('湿地、金属及相邻单位导电，每单位至多被同一束击中一次',()=>{
    const b=board(),r=new Rules(b)
    r.rain(24);b.units[2].metal=true
    r.rain(23);r.zap(24,8)
    expect(b.units.map(u=>u.hp)).toEqual([28,492,488])
    expect(b.effects.filter(e=>e.kind==='hit')).toHaveLength(3)
    expect(b.tiles[23].charge).toBe(2)
  })
  it('陷阱只触发一次，移动进电场会被击中',()=>{
    const b=board(),r=new Rules(b)
    b.hand=[30];cast(b,0,25);r.move(b.units[1],25)
    expect(b.tiles[25].trap).toBe(0)
    expect(b.units[1].hp).toBeLessThan(500)
  })
  it('预览不污染随机数与手牌，伤害、移动与实打完全一致',()=>{
    const s=game(502,1),b=s.game!.battle!,copy=structuredClone(b)
    const before=preview(b,0,31)!
    expect(b).toEqual(copy);cast(b,0,31);expect(b).toEqual(before)
    const after=preview(b,0,31)!
    cast(b,0,31);expect(after).toEqual(b);expect(b.effects.some(e=>e.msg==='爆燃')).toBe(true)
  })
})
describe('强度与阶段',()=>{
  it('极盛狂潮只维持本回合，敌军恐惧且费用下降',()=>{
    const b=board();b.hand=[2];b.meter=100
    expect(surge(b)).toBe(true);expect(surge(b)).toBe(false)
    expect(b.units[1].fear).toBe(true)
    cast(b,0,24);expect(b.energy).toBe(3);expect(b.units[1].hp).toBe(486)
    endTurn(b);expect(b.surge).toBe(false);expect(b.units[1].fear).toBe(false)
  })
  it('空手也可付费踏步，油污缩短距离',()=>{
    const b=board();b.hand=[];hero(b).oil=true
    expect(valid(b,STEP,xy(1,5))).toBe(false)
    expect(cast(b,STEP,23)).toBe(true);expect(b.energy).toBe(2)
  })
  it('归巢不能取回本回合已经使用的零费牌',()=>{
    const b=board();b.meter=100;surge(b)
    b.hand=[14,42];b.discard=[2]
    cast(b,0,22);cast(b,0,22)
    expect(b.spent).toEqual([14,42]);expect(b.hand).toEqual([2])
  })
  it('首领三式、半血召唤、火雷抗性、缩圈预告和实伤',()=>{
    const b=board(),k=spawn(b,'king',18,100),r=new Rules(b)
    const moves=[1,2,3].map(turn=>{b.turn=turn;return plan(b,k)})
    expect(new Set(moves.map(m=>m.name)).size).toBe(3)
    expect(moves[2].summon).toBe(true)
    r.hit(k,50,'斩')
    expect(b.phase2).toBe(true);expect(b.units.some(u=>u.kind==='wolf')).toBe(true)
    r.hit(k,8,'雷');expect(k.hp).toBe(44)
    expect(nextRing(b)).toBe(0)
    b.turn++;expect(burnedRings(b)).toBe(1)
    hero(b).pos=0;endTurn(b)
    expect(hero(b).hp).toBe(28)
    expect(nextRing(b)).toBe(1)
  })
})
