import {expect,describe,it} from 'vitest'
import {Rules,at,spawn,predict,resolveIntent,plan,cast,TRIGGER_LIMIT,endTurn,hero,restore,encode,cells,duplicate,preview,def,legendary,relics,classes,cards, type Element} from '../../src/sim'
import {board,game} from '../fixture'
import {readFileSync} from 'node:fs'
describe('篆阵师与符阵安全边界',()=>{
 it('预览和出牌都包含每次位移触发，依次处理右下左上，先消费再连爆',()=>{
  const b=board(),r=new Rules(b,['符印'])
  for(const p of cells)r.mark(p,1)
  r.trigger(24)
  const seq=b.effects.filter(e=>e.kind==='trigger').map(e=>e.p)
  expect(seq.slice(0,5)).toEqual([24,25,31,23,17])
  expect(seq.length).toBe(TRIGGER_LIMIT);expect(new Set(seq).size).toBe(49)
  expect(b.tiles.some(t=>t.rune)).toBe(false)
  r.mark(24,6);r.trigger(24);expect(b.tiles[24].rune).toBeDefined()
 })
 it('移入符阵或冲锋引爆，锁符截断攻击，敌人在出手之前已被眩晕',()=>{
   const b=board();b.units.length=1;hero(b).pos=25
   const fish=spawn(b,'eel',21,100)
   const r=new Rules(b)
   r.mark(23,11,'lock')
   const w=plan(b,fish);w.cells=[22,23,24]
   resolveIntent(b,w)
   expect([fish.pos,fish.stun]).toEqual([23,1]);expect(fish.hp).toBeLessThan(100)
   fish.stun=0;r.mark(23,8,'lock')
   const hp=hero(b).hp;resolveIntent(b,plan(b,fish))
   expect(hero(b).hp).toBe(hp)
 })
 it('敌人换位与连爆只结算一次，读档后不残留队列',()=>{
   const s=game(3,2),r=s.game!,b=r.battle!
   b.hand=[67]
   const p=b.units[1].pos
   const a=preview(b,0,p);expect(a).toBeDefined()
   expect(cast(b,0,p)).toBe(true);expect(b).toEqual(a)
   const seq=b.effects.filter(e=>e.kind==='trigger')
   expect(seq.length).toBe(2)
   r.hp=hero(b).hp
   const raw=encode(s),copy=restore(raw),z=copy.game!.battle!
   expect(z.effects.length).toBe(0)
   expect(z.tiles.filter(t=>t.rune)).toHaveLength(0)
   expect(z.units).toEqual(b.units)
   endTurn(z);endTurn(b);expect(z).toEqual(b)
 })
 it('推撞后敌方回合起爆先加护盾，点睛笔每轮只给一次，连爆有录像事件',()=>{
   const b=board();b.relics=[24];b.enemyPhase=true;b.used=['推撞']
   const r=new Rules(b)
   r.mark(24,10);r.mark(25,10);r.trigger(24)
   expect(b.effects.filter(e=>e.kind==='block')).toHaveLength(1)
   expect(b.effects.find(e=>e.kind==='block')!.value).toEqual(5)
   const early=board();early.relics=[24];early.enemyPhase=true
   const quiet=new Rules(early);quiet.mark(24,10);quiet.trigger(24)
   expect(early.effects.filter(e=>e.kind==='block').length).toBe(1)
   expect(early.effects.some(e=>e.beats?.some(x=>x.label==='点睛笔 ×1.25'))).toBe(false)
   expect(early.effects.some(e=>e.beats?.some(x=>x.label==='点睛笔 +3'))).toBe(true)
   expect(b.effects.some(e=>e.beats?.some(x=>x.label==='点睛笔 ×1.25'))).toBe(true)
   expect(b.effects.filter(e=>e.kind==='trigger')).toHaveLength(2)
 })
})
describe('初始遗物的护身代价',()=>{
 it.each([[1,5],[1.5,5],[6,5],[9,2],[12,2],[36,2],[108,2]])('奖池倍率 %s 时首次引爆获得 %s 护盾', (rate,value)=>{
   const b=board();b.relics=[24];b.stake=rate;b.enemyPhase=true
   const r=new Rules(b)
   r.mark(24,10);r.mark(25,10);r.trigger(24);r.mark(26,10);r.trigger(26)
   expect(b.effects.filter(e=>e.kind==='block').map(e=>e.value)).toEqual([value])
   expect(b.effects.filter(e=>e.kind==='trigger').length).toBe(3)
   expect(b.effects.filter(e=>e.kind==='hit'&&!e.ally).every(e=>e.beats!.some(z=>z.label==='点睛笔 +3')===(rate<=6))).toBe(true)
 })
 it('葫芦自身减伤后扣盾，火场残留的灼烧、敌人和其他属性不变',()=>{
   const b=board();b.relics=[0];const me=hero(b),r=new Rules(b,['火']),foe=b.units[1]
   me.guard=2;r.hit(me,6,'火',{blast:true})
   expect(me.hp).toBe(30)
   expect(b.effects[0].beats?.map(z=>z.amount)).toEqual([6,15,12,10])
   r.hit(me,4,'灼烧');expect(me.hp).toBe(26)
   r.hit(me,7,'雷');expect(me.hp).toBe(19)
   r.hit(foe,6,'火',{blast:true});expect(foe.hp).toBe(480)
 })
})
describe('全图册与新增遗物',()=>{
 it('职业、卡片、徽章和遗物图像各自独立',()=>{
  expect([classes.length,cards.length,relics.length]).toEqual([3,84,42])
  expect(new Set(relics.map(r=>r.name)).size).toBe(42)
  expect(relics.filter((_,n)=>legendary(n))).toHaveLength(6)
  for(const [folder,n] of [['relic',42],['medal',32],['card',84]] as const){
   const content=Array.from({length:n},(_,i)=>readFileSync('assets/'+folder+'/'+i+'.webp').toString('base64'))
   expect(new Set(content).size).toBe(n)
  }
 })
 for(const [id,element] of [[25,'雷'],[26,'火'],[27,'符印'],[28,'火'],[29,'风'],[30,'符印'],[31,'斩'],[32,'穿甲'],[33,'风'],[34,'雷'],[36,'风'],[38,'推撞'],[39,'风'],[40,'符印'],[41,'火']] as const)it(relics[id].name+' 有实际乘区且有明细',()=>{
   const b=board(),u=b.units[1]
   b.relics=[id];b.stepped=true;b.exchanged=true;b.chain=3;b.used=['油','符印','火']
   b.history=b.used.slice();b.tossed=1;b.stake=4;b.surge=true;u.wet=3;u.stun=1;u.charge=2;u.pos=20
   const ref=duplicate(b);ref.relics=[]
   new Rules(b,['符印']).hit(u,10,element)
   new Rules(ref,['符印']).hit(ref.units[1],10,element)
   expect(u.hp).toBeLessThan(ref.units[1].hp)
   expect(b.effects[0].beats?.some(x=>x.label.includes(relics[id].name))).toBe(true)
 })
 it('火灯与忘忧莲只结算每轮第一次反应',()=>{
  const b=board(),r=new Rules(b,['火'])
  b.relics=[35,37];hero(b).hp=10;b.hand=[1,2,3];r.discard(1);r.discard(1)
  r.link('油火');r.link('油火')
  expect([hero(b).hp,hero(b).guard]).toEqual([13,5])
 })
})
