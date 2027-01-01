import {it,describe,expect} from 'vitest'
import {board,game} from '../fixture'
import {Rules,axes,at,cast,cells,deviceCells,duplicate,encounter,endTurn,forecast,hero,intact,preview,resolveIntent,spawn,surge,legal,devices,newSave,start,hero as player,encode,decode,visit,legendary,stall,offer,mapOf,deviceLimit,TRIGGER_LIMIT,act,aftermath,type Battle} from '../../src/sim'
const rig=(b:Battle)=>b.effects.filter(e=>e.kind==='device')
describe('悬雷灯',()=>{
 it('空格亦可劈碎，一次放电扫过十字并借湿地连到远处',()=>{
   const b=board()
   b.tiles[23].device='lantern'
   b.tiles[25].wet=2
   b.hand=[0]
   const predicted=preview(b,0,23)!
   expect(b.tiles[23].device).toBe('lantern')
   expect(cast(b,0,23)).toBe(true)
   expect(b).toEqual(predicted)
   expect(b.tiles[23].device).toBeUndefined()
   const sparks=b.effects.filter(e=>e.kind==='spark').map(e=>e.p)
   expect(sparks).toEqual(expect.arrayContaining([23,16,30,22,24,25,26]))
   expect(new Set(sparks).size).toBe(sparks.length)
   expect(hero(b).hp).toBeLessThan(40)
   expect(b.units[2].hp).toBeLessThan(500)
   expect(rig(b)).toHaveLength(1)
 })
 it.each(['撞击','箭雨','冲锋','钩拽'])('%s 同样可触发，不会留在存档里',kind=>{
   const b=board()
   b.tiles[23].device='lantern'
   if(kind==='撞击')new Rules(b).push(b.units[1],axes[2],1)
   else if(kind==='箭雨')resolveIntent(b,{source:b.units[2].id,from:26,cells:[23],dmg:4,name:'追魂矢'})
   else if(kind==='冲锋')resolveIntent(b,{source:b.units[1].id,from:24,cells:[23],dmg:8,name:'穿街潮刃',charge:true})
   else resolveIntent(b,{source:b.units[2].id,from:26,cells:[23,24],dmg:4,name:'夺命钩',hook:true})
   expect(b.tiles[23].device).toBeUndefined()
   expect(rig(b)).toHaveLength(1)
   expect(hero(b).hp).toBeLessThan(40)
 })
 it('雨市三钟在一张落雷牌下各承受原雷与破灯电弧',()=>{
   const r=game(311).game!;r.act=2
   const z=encounter(r,'boss',10,[],3)
   for(const t of z.tiles)delete t.device
   z.tiles[18].device='lantern'
   for(const p of [14,15,16,17,18,19,20]){z.tiles[p].wet=2;z.tiles[p].charge=2}
   z.rainRow=2
   new Rules(z,['雷']).zap(14,4)
   const hits=z.effects.filter(e=>e.target==='bell'&&e.element==='雷')
   expect(hits.map(e=>e.p).sort()).toEqual([14,14,17,17,20,20])
   expect(hits.every(e=>e.beats!.some(v=>v.label.includes('高压雨线')))).toBe(true)
   expect(rig(z)).toHaveLength(1)
 })
})
describe('聚火炉',()=>{
 it.each([true,false])('明火或油海均能点燃，严格结算两轮 · 油 %s',viaOil=>{
   const b=board()
   b.tiles[23].device='kiln'
   const r=new Rules(b,['火'])
   if(viaOil)r.pour([16,23])
   r.ignite(viaOil?16:23,3)
   expect(b.tiles[23].heat).toBe(2)
   b.tiles[30].oil=true;b.tiles[31].oil=true
   for(let i=0;i<3;i++){
     b.warnings=[]
     const prediction=aftermath(b)
     expect(endTurn(b)).toBe(true)
     expect(hero(b).hp).toBe(prediction.endHP)
     expect(b.tiles[23].heat).toBe(Math.max(0,1-i))
     expect(rig(b).filter(e=>e.msg==='炉火四溅')).toHaveLength(i<2?1:0)
     if(!i){
       expect(b.tiles[31].oil).toBe(false)
       expect(b.tiles[31].fire).toBeGreaterThan(0)
     }
   }
 })
 it('相邻两炉不互相无限续火，手动再点可恢复两轮',()=>{
   const b=board()
   for(const p of [15,16]){b.tiles[p].device='kiln';b.tiles[p].heat=1}
   new Rules(b).devices.scatter()
   expect([b.tiles[15].heat,b.tiles[16].heat]).toEqual([0,0])
   new Rules(b,['火']).ignite(16,6)
   expect(b.tiles[16].heat).toBe(2)
 })
})
describe('风车幡',()=>{
 it('按远端到近端推动整排，敌我与油瓮走两格，风场不会多算第三格',()=>{
   const b=board()
   hero(b).pos=21;b.units[1].pos=22;b.units[2].pos=12
   const keg=spawn(b,'keg',25,6)
   b.tiles[24].device='vane';b.wind=0
   new Rules(b,['风']).wind(24,axes[0],1)
   expect([hero(b).pos,b.units[1].pos,keg.pos,b.units[2].pos]).toEqual([23,24,27,12])
   expect(rig(b).map(e=>e.direction)).toEqual([0])
 })
 it('纵向推过风车再走两格，包括油瓮和自己',()=>{
   const b=board(),r=new Rules(b)
   const a=b.units[1]
   a.pos=9;hero(b).pos=2
   b.tiles[16].device='vane'
   r.push(a,axes[1],1)
   expect([a.pos,hero(b).pos]).toEqual([30,16])
   expect(rig(b)).toHaveLength(1)
 })
 it('连环风幡过符阵，预报不消耗机关，队列有上限',()=>{
   const b=board()
   for(const p of cells){b.tiles[p].device='vane';b.tiles[p].rune={mode:'seal',power:1}}
   b.hand=[0]
   const before=structuredClone(b),predicted=preview(b,0,24)!
   expect(b).toEqual(before)
   const f=forecast(b,predicted)
   cast(b,0,24)
   expect(b).toEqual(predicted)
   expect(rig(b).length).toBeGreaterThan(1)
   expect(new Set(rig(b).map(e=>e.p)).size).toBe(rig(b).length)
   expect(rig(b).length).toBeLessThanOrEqual(deviceLimit)
   expect(b.triggers).toBe(TRIGGER_LIMIT)
   expect(f.postHP).toBe(hero(b).hp)
   expect(new Set(b.units.filter(u=>u.hp).map(u=>u.pos)).size).toBe(b.units.filter(u=>u.hp).length)
 })
})
describe('惊雷九式',()=>{
 it.each([84,85,86,87,88,89,90,91,92])('第 %i 式与机关叠用的两级伤害预测',id=>{
   const b=board()
   b.tiles[24].device=id===87||id===88?'kiln':id===84||id===86||id===90?'vane':'lantern'
   b.tiles[23].wet=2
   for(const code of [id,id+100]){
     const next=duplicate(b)
     next.hand=[code,13];next.relics=[42,43,44,45,46,47]
     const expected=preview(next,0,24,true)!
     const projected=forecast(next,expected)
     expect(cast(next,0,24,true)).toBe(true)
     expect(next).toEqual(expected)
     expect(projected.removed).toBe(1000-next.units[1].hp-next.units[2].hp)
     expect(rig(next).length).toBeGreaterThan(0)
   }
 })
 it.each([0,1,2])('第 %i 个职业的商店与战利品只收本门新式',role=>{
   const r=game(2345,role).game!,ids=new Set<number>()
   for(let i=0;i<350;i++){
     offer(r)
     for(const n of [...stall(r).offers.flat(),...r.options])if(n>=84)ids.add(n)
   }
   expect([...ids].sort()).toEqual([84,85,86].map(n=>n+3*role))
 })
 it('悬雷灯和炉幡不可直接相互覆盖',()=>{
   const b=board()
   b.tiles[24].device='lantern'
   b.hand=[84,87]
   expect(legal(b,0)).not.toContain(24);expect(legal(b,1)).not.toContain(24)
 })
})
describe('六件遗物有实际效果',()=>{
 it('鸣霄铎 · 只增幅带电目标',()=>{
   const b=board(),u=b.units[1]
   b.relics=[42]
   const r=new Rules(b,['雷']);r.hit(u,10,'雷')
   expect(u.hp).toBe(490);u.charge=1;r.hit(u,10,'雷')
   expect(u.hp).toBe(475)
 })
 it('凤凰炭 · 首次启炉给盾，邻格溅火加强',()=>{
   const b=board();b.tiles[23].device='kiln';b.tiles[17].device='kiln'
   b.relics=[43]
   for(const p of [23,17])new Rules(b,['火']).devices.kindle(p)
   expect(hero(b).guard).toBe(5)
   new Rules(b).devices.scatter()
   expect(b.units[1].hp).toBe(493)
 })
 it('青鸾毂 · 机关启动后风和撞击同享乘区',()=>{
   const b=board(),r=new Rules(b,['风'])
   b.relics=[44];b.tiles[25].device='kiln';r.devices.kindle(25)
   for(const el of ['风','推撞'] as const)r.hit(b.units[1],10,el)
   expect(b.effects.filter(e=>e.kind==='hit').every(e=>e.beats?.some(z=>z.label==='青鸾毂 ×1.6'))).toBe(true)
   expect(b.units[1].hp).toBe(464)
 })
 it('神机尺 · 同轮不重复，狂潮不能越界',()=>{
   const b=board(),r=new Rules(b);b.relics=[45];b.meter=95
   for(const p of [14,15]){b.tiles[p].device='kiln';r.devices.kindle(p)}
   expect(hero(b).guard).toBe(4);expect(b.meter).toBe(100)
 })
 it('镇星砚 · 只从第二枚起符得到乘区',()=>{
   const b=board(),r=new Rules(b,['符印']);b.relics=[46]
   r.mark(24,10);r.mark(25,10);r.trigger(24)
   expect(b.effects.filter(e=>e.kind==='hit').map(e=>e.beats?.some(t=>t.label.startsWith('镇星砚')))).toEqual([false,true,true])
 })
 it('惊蛰冠 · 额外火与盾只获得一次',()=>{
   const b=board();b.meter=100;b.relics=[47]
   expect(legendary(47)).toBe(true);expect(surge(b)).toBe(true)
   expect(surge(b)).toBe(false)
   expect([b.energy,hero(b).guard]).toEqual([4,8])
 })
})
