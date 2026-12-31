import {it,expect} from 'vitest'
import {newSave,start,visit,hero,plan,spawn,Rules,resolveIntent,endTurn,at,cast,predict,preview,duplicate} from '../../src/sim'
function scene(){
 const s=newSave();start(s,0,17);visit(s,0)
 const b=s.game!.battle!
 b.units.length=1;hero(b).pos=29
 for(const t of b.tiles)Object.assign(t,{wet:0,oil:false})
 return b
}
it('持伞者代金猊卫截断一条次级弧，先手直接雷击仍有效',()=>{
 const b=scene(),g=spawn(b,'guard',24,100),u=spawn(b,'umbrella',25,100)
 new Rules(b).zap(23,10)
 expect(g.hp).toBe(100);expect(u.canopy).toBe(false);expect(b.intercepts).toBe(1)
 new Rules(b).zap(23,10);expect(g.hp).toBe(85)
 u.canopy=true;new Rules(b).zap(25,10);expect(u.hp).toBeLessThanOrEqual(90)
})
it('持伞者向金猊卫靠拢，下一回合再次张伞',()=>{
 const b=scene();spawn(b,'guard',30,99);const u=spawn(b,'umbrella',9,50);u.canopy=false;b.warnings=[]
 endTurn(b);expect(u.canopy).toBe(true);expect(u.pos).toBe(16)
})
it('钩线优先拖中间的赤尾，踩雷后借刀，英雄不受钩伤',()=>{
 const b=scene(),h=hero(b);h.pos=27
 const u=spawn(b,'hook',21,77),v=spawn(b,'fox',25,69)
 const w=plan(b,u);expect(w.hook).toBe(true);expect(w.cells).toEqual([22,23,24,25,26,27])
 b.hand=[30];const before=duplicate(b),z=preview(b,0,24)!
 expect(cast(b,0,24)).toBe(true);expect(b).toEqual(z);expect(before.tiles[24].trap).toBe(0)
 resolveIntent(b,w);expect(h.hp).toBe(40);expect(at(b,22)).toBe(v)
 expect(b.effects.some(e=>e.kind==='spark')).toBe(true);expect(b.effects.some(e=>e.msg==='借刀')).toBe(true)
})
it('引火瓮能替身吃钩，直接点燃受击油瓮留下的油',()=>{
 const b=scene();hero(b).pos=27
 const u=spawn(b,'hook',21,77);predict(b)
 b.hand=[18,13];expect(cast(b,0,25)).toBe(true)
 const w=plan(b,u);resolveIntent(b,w)
 expect(hero(b).hp).toBe(40);expect(at(b,22)).toBeUndefined();expect(b.tiles[21].oil).toBe(true)
 expect(cast(b,0,22)).toBe(true);expect(u.hp).toBeLessThan(77)
})
