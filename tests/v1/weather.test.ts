import {it,expect} from 'vitest'
import {newSave, start, encounter, king, hero, bells, endTurn, duplicate, cast, predict, Rules, step, cells, exposed, intact, xy, STEP,valid, rainIndex, pushPath,axes,ravine,spawn,at,plan,resolveIntent,preview,remember,dragonMirror,warded,type Battle} from '../../src/sim'
function field(act:number,node=10){
 const s=newSave();start(s,0,311);const r=s.game!
 r.act=act
 return encounter(r,node===10?'boss':'fight',node,[],3)
}
it('每两轮推进一行雨，雨前扑灭，当前带电街道串穿三钟',()=>{
 const b=field(2)
 // Isolate a single arc. With a lamp in the street a second arc is expected
 // and verified independently by the v1.1 fixture tests.
 for(const t of b.tiles)delete t.device
 expect(king(b)!.kind).toBe('regent');expect(warded(b)).toBe(false)
 expect(bells(b)).toHaveLength(3)
 b.warnings=[];endTurn(b)
 expect(b.rainRow).toBeUndefined()
 b.tiles[16].fire=3;b.warnings=[];endTurn(b)
 expect(b.rainRow).toBe(2)
 for(let x=0;x<7;x++){
   const t=b.tiles[xy(x,2)]
   expect([t.fire,t.wet,t.charge]).toEqual([0,2,2])
 }
 const before=bells(b).map(u=>u.hp)
 new Rules(b,['雷']).zap(14,8)
 expect(bells(b).every((u,i)=>u.hp<before[i])).toBe(true)
 const strikes=b.effects.filter(e=>e.target==='bell'&&e.element==='雷')
 expect(strikes.map(q=>q.p)).toEqual([14,17,20])
 expect(b.effects.filter(e=>e.element==='分担').map(q=>q.p)).toEqual([14,17,20])
 expect(strikes.every(e=>e.beats?.some(q=>q.label.includes('高压雨线')))).toBe(true)
 b.warnings=[];endTurn(b);b.warnings=[];endTurn(b)
 expect(b.rainRow).toBe(3)
})
it('三钟按四分之一分担，击晕和拆钟释放分担，碎钟反震',()=>{
 const b=field(2),k=king(b)!,r=new Rules(b,['风']),before=k.hp,z=bells(b)
 r.hit(k,40,'斩');expect(k.hp).toBe(before-10)
 expect(z.map(a=>a.max-a.hp)).toEqual([10,10,10])
 r.stun(z[0]);r.hit(k,40,'斩');expect(k.hp).toBe(before-30)
 r.hit(z[0],100,'推撞');expect(k.hp).toBe(before-58)
 for(const a of z)r.hit(a,99,'火')
 expect(bells(b)).toHaveLength(0);expect(b.phase2).toBe(true)
 const after=k.hp;r.hit(k,20,'斩');expect(k.hp).toBe(after-20)
})
it('风向改写顺逆与侧推，断桥禁行，提前标出且保留合法占格',()=>{
 const b=field(3);b.wind=0
 expect(pushPath(b,24,axes[0],2)).toEqual([25,26,27])
 expect(pushPath(b,24,axes[2],2)).toEqual([23])
 expect(pushPath(b,24,axes[1],3)).toEqual([31,32,39])
 b.tiles[16].oil=true;b.tiles[11].fire=3
 b.turn=2;predict(b)
 expect(b.cracking?.length).toBe(2)
 const pair=b.cracking!.slice(),target=pair.find(p=>!at(b,p))!
 const v=spawn(b,'guard',target,12)
 ravine(new Rules(b));expect(b.wind).toBe(1)
 expect(b.tiles[17].oil).toBe(true);expect(b.tiles[12].fire).toBeGreaterThan(0)
 expect(v.hp).toBe(6)
 for(const p of pair){
  expect(b.tiles[p].gone).toBe(true);expect(at(b,p)).toBeUndefined()
  b.hand=[18];expect(valid(b,0,p)).toBe(false)
 }
})
it('镜影只取最后一张攻击形状，有完整的一轮预告，金羽格可达并避险',()=>{
 const b=field(3)
 b.hand=[17,2,3];b.energy=5
 expect(cast(b,0,24)).toBe(true)
 expect(b.imprint!.offsets.length).toBe(5)
 expect(cast(b,0,11)).toBe(true);expect(cast(b,0,hero(b).pos)).toBe(true)
 expect(b.imprint!.code).toBe(2);expect(b.warnings.some(w=>w.mirror!=null)).toBe(false)
 b.warnings=[];endTurn(b)
 const echo=b.warnings.find(w=>w.mirror!=null)!
 expect(echo.cells).toEqual([hero(b).pos]);expect(echo.mirror).toBe(2)
 expect(valid(b,STEP,b.refuge!)).toBe(true)
 const hp=hero(b).hp;cast(b,STEP,b.refuge!);endTurn(b)
 expect(hero(b).hp).toBe(hp);expect(b.effects.some(e=>e.kind==='mirror')).toBe(true)
 expect(b.warnings.some(w=>w.mirror!=null)).toBe(false)
})
it('四面布满陷阱且金羽正好压在断桥时，避险跟随强制移位直到整轮结束',()=>{
 const b=field(3)
 b.units.length=2
 b.turn=2;predict(b)
 const h=hero(b)
 h.hp=1;h.pos=b.cracking![0];h.oil=true
 for(const t of b.tiles){if(!t.gone){t.trap=9;t.charge=3;t.fire=2}}
 remember(b,17,h.pos,24);predict(b)
 expect(b.refuge).toBe(h.pos)
 expect(b.warnings.some(w=>w.cells.includes(h.pos))).toBe(false)
 const p=h.pos
 endTurn(b)
 expect(h.hp).toBe(1);expect(h.pos).not.toBe(p)
 expect(b.tiles[p].gone).toBe(true)
 expect(b.effects.some(e=>e.kind==='hit'&&e.ally&&e.p!==p)).toBe(true)
 expect(b.sheltered).toBeUndefined()
})
it('敌方出招前 48 枚雷符反杀烛龙，终局无残留预警和强制结算',()=>{
 const b=field(3),h=hero(b)
 b.relics=[];b.turn=5;b.wind=3;b.energy=2;b.phase2=true
 king(b)!.hp=150;h.hp=1;h.oil=true;h.pos=0
 delete b.tiles[0].gone
 b.echo=h.pos
 const place=new Rules(b,['符印'])
 for(const q of cells)if(intact(b,q))place.mark(q,1,'storm')
 remember(b,0,12,15);predict(b)
 expect(b.refuge).toBe(h.pos)
 expect(b.warnings.some(w=>w.mirror===0)).toBe(true)
 expect(endTurn(b)).toBe(true)
 expect(h.hp).toBe(1);expect(king(b)!.hp).toBe(0)
 expect(b.triggers).toBe(48)
 expect(b.warnings).toEqual([]);expect(b.refuge).toBeUndefined()
 const done=structuredClone(b)
 expect(endTurn(b)).toBe(false)
 expect(b).toEqual(done)
})
it('镜影严苛边界 · 49 个英雄格 × 多种形状，均有未被攻击标记的有效落脚点',()=>{
 let count=0
 for(const p of cells)for(const code of [2,17,34,52,7,33,54,59]){
   const b=field(3);b.units.length=2
   if(p===king(b)!.pos)king(b)!.pos=5
   hero(b).pos=p;hero(b).oil=true;delete b.tiles[p].gone
   remember(b,code,p,p<42?p+7:p-7);predict(b)
   const target=b.refuge!
   expect(target===p||valid(b,STEP,target)).toBe(true)
   expect(b.warnings.some(w=>w.cells.includes(target))).toBe(false)
   count++
 }
 expect(count).toBe(392)
})
