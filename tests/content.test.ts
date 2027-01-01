import {expect,it,describe} from 'vitest'
import {readFileSync} from 'node:fs'
import {classes, type Battle, cards, def, label, legal, cast, hero, perfectAt, preview, relics, rules, Rules, singleUse, surge, type Tag, xy, type Element } from '../src/sim'
import {board} from './fixture'
const impact=[
 'wind','move','spark','block','block','wind','hit','spark','move','move','stun','spark',
 'oil','blast','block','draw','move','blast','oil','stun','wind','heal','blast','blast',
 'hit','buff','stun','move','move','spark','trap','block','draw','wind','hit','hit',
 'hit','draw','hit','draw','block','energy','block','heal','blast','hit','hit','spark',
 'blast','block','draw','wind','wind','hit','hit','move','buff','oil','buff','wind',
 'rune','move','rune','hit','block','trigger','hit','move','rune','oil','rune','trigger',
 'hit','move','oil','blast','buff','blast','energy','hit','move','block','blast','blast',
 'device','hit','wind','device','blast','spark','rune','rune','trigger'
]
describe('93 个独立卡面与行动',()=>{
  it('名与素材唯一，九类标签均有跨类配合',()=>{
    expect(new Set(cards.map(c=>c.name)).size).toBe(93)
    expect(new Set(cards.flatMap(c=>c.tags)).size).toBe(9)
    const unique=new Set(cards.map((_,i)=>readFileSync('assets/card/'+i+'.webp').toString('base64')))
    expect(unique.size).toBe(93)
    expect(cards.filter(c=>c.rarity===2&&c.tags.length>1&&c.desc.includes('×')).length).toBeGreaterThanOrEqual(8)
  })
  for(const [id,c] of cards.entries())for(const upgrade of [false,true]){
    const code=id+(upgrade?100:0)
    it(label(code)+' · 目标、费用、描述、效果和确定性预测',()=>{
      const b=board()
      hero(b).hp=26
      b.hand=[code,13,15,7];b.discard=[1,3];b.tiles[24].oil=true;b.units[1].oil=true
      const target=c.aim==='self'?22:c.aim==='move'?8:c.aim==='empty'||id===5||id===28?25:24
      expect(legal(b,0)).toContain(target)
      const copy=structuredClone(b),projected=preview(b,0,target)!
      expect(copy).toEqual(b)
      expect(cast(b,0,target)).toBe(true)
      expect(b).toEqual(projected)
      const gain=b.effects.filter(e=>e.kind==='energy').reduce((n,e)=>n+e.value!,0)
      expect(b.energy).toBe(3-c.cost+gain)
      expect((singleUse.has(id)?b.out:b.spent).includes(code)).toBe(true)
      expect(b.effects.map(f=>f.kind)).toContain(impact[id])
      expect(rules(code)).not.toContain('[')
      expect(rules(id)).not.toBe(rules(id+100))
      expect(b.units.every(u=>Number.isFinite(u.hp)&&u.hp>=0&&u.hp<=u.max)).toBe(true)
      expect(new Set(b.units.filter(u=>u.hp).map(u=>u.pos)).size).toBe(b.units.filter(u=>u.hp).length)
    })
  }
  it('100 毫秒窗口为半开区间，静思时基础效果保留',()=>{
    expect([649.999,650,700,749.999,750].map(perfectAt)).toEqual([false,true,true,true,false])
    const b=board();b.hand=[22]
    const normal=preview(b,0,24)!,perfect=preview(b,0,24,true)!
    expect(500-perfect.units[1].hp).toBe((500-normal.units[1].hp)*3)
    expect(perfect.energy).toBe(1)
    b.hand=[3];expect(preview(b,0,22,true)).toEqual(preview(b,0,22,false))
  })
})
describe('初版 24 枚遗物的实际规则',()=>{
  const multipliers:[number,Element,Tag[],number,('jump'|'blast'|'stun'|'oil'|'chain'|'discard'|'gamble'|'four')?][]=[
    [0,'火',[],30,'blast'],[1,'火',[],20,'discard'],[2,'雷',['风'],15],[3,'雷',[],23,'jump'],
    [4,'推撞',[],15],[6,'火',[],22,'chain'],[8,'风',['油'],20],[9,'火',[],50,'blast'],
    [10,'雷',['推撞'],20],[11,'推撞',[],20],[14,'斩',[],18,'stun'],[15,'火',[],16,'gamble'],
    [18,'火',['风'],20],[19,'雷',[],20,'oil'],[21,'雷',[],20,'four'],[22,'火',['雷'],25],[23,'雷',['推撞'],30]
  ]
  for(const [id,el,used,expected,state] of multipliers)it(relics[id].name+' 数值',()=>{
    const b=board(),u=b.units[1]
    b.relics=[id];b.used=used
    if(state==='discard')b.tossed=1
    if(state==='chain')b.chain=3
    if(state==='stun')u.stun=1
    if(state==='gamble')b.stake=1.5
    if(state==='oil')u.oil=true
    if(state==='four')b.history=['连携','风','雷','火']
    new Rules(b,['风']).hit(u,10,el,{blast:state==='blast',jump:state==='jump'})
    expect(500-u.hp).toBe(expected)
    expect(b.effects[0].beats?.some(v=>v.label.includes(relics[id].name))).toBe(true)
  })
  it('飞鸿书每回合只回能一次，续灯线按弃牌张数结算',()=>{
    const b=board();b.relics=[5,13];const r=new Rules(b)
    b.hand=[1,2,3];r.discard(1);r.discard(2)
    expect(b.energy).toBe(4);expect(hero(b).guard).toBe(9)
  })
  it('买命钱每战只触发一次',()=>{
    const b=board();b.relics=[7];b.hand=[38,38];cast(b,0,24);cast(b,0,24);expect(b.energy).toBe(4)
  })
  it('避雷杵保护自己，雷仍会跳过玩家',()=>{
    const b=board();b.relics=[12];new Rules(b).zap(22,9);expect(hero(b).hp).toBe(40)
  })
  it('麒麟镜、无字天书回合开始和首次弃牌',async()=>{
    const {endTurn}=await import('../src/sim')
    const b=board();b.relics=[16,20];b.draw=[1,2,3,1,2,3,4];endTurn(b)
    expect(hero(b).guard).toBe(5);expect(b.hand.length).toBe(6)
    new Rules(b).discard(1);expect(b.hand.length).toBe(6)
  })
  it('金羽履覆盖油污减速并增加射程',()=>{
    const b=board();b.hand=[1];hero(b).oil=true
    expect(legal(b,0)).not.toContain(xy(5,2))
    b.relics=[17];expect(legal(b,0)).toContain(xy(5,2))
  })
  it('多枚遗物与油火连乘按步结算，只有最后数值取整',()=>{
    const b=board();b.hand=[13];b.relics=[0,9,18];b.used=['风'];b.units[1].oil=true
    cast(b,0,24)
    const hit=b.effects.find(e=>e.kind==='hit')!
    expect(hit.beats!.map(s=>s.label)).toEqual(['基础','碧油葫芦 +2','连携 ×1.15','回火凤 ×2','丹枫扇 ×2','油火爆燃 ×2.5'])
    expect(hit.value).toBe(92)
  })
})
