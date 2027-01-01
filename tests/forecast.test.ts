import {describe,it,expect} from 'vitest'
import {aftermath,ALTAR,burnedRings,cards,cast,duplicate,encounter,endTurn,forecast,hero,hostile,king,legal,newSave,nextRing,preview,Rules,start,STEP,warded,won} from '../src/sim'
import {board,game} from './fixture'

function throne(){
  const s=newSave();start(s,1,7)
  return encounter(s.game!,'boss',10,[],1)
}

describe('分人预测与命中口径',()=>{
  it.each([[100,10,30],[110,6,34]])('点燃八格，显示 26 伤害与实扣 12 体力，计入敌袭和葫芦护盾 · %i',(rules,take,hp)=>{
    const b=game(20261250,1).game!.battle!
    if(rules===100)delete b.tier
    cast(b,0,32)
    const after=preview(b,0,32)!,data=forecast(b,after)
    expect(after.effects.filter(e=>e.msg==='爆燃')).toHaveLength(8)
    expect(data.damage).toBe(26)
    expect(data.removed).toBe(12)
    expect(data.hits).toHaveLength(1)
    expect(data.hits[0]).toMatchObject({uid:1,before:12,after:0,amount:26})
    expect(hero(after).guard).toBe(rules===100?0:4)
    expect(data.take).toBe(take)
    expect(data.endHP).toBe(hp)
    endTurn(after)
    expect(hero(after).hp).toBe(hp)
    expect(data.self).toBe(0)
  })
  it('区分立即伤害和结束回合的盾扫借刀，随后可踏步完全规避',()=>{
    const b=game().game!.battle!,a=preview(b,0,31)!
    const v=forecast(b,a)
    expect(v.hits[0]).toMatchObject({oldPos:31,pos:33,before:12,after:7})
    expect(v.assists).toEqual([{uid:1,damage:13}])
    expect(v.danger).toBe(20)
    const z=preview(a,STEP,36)!
    expect(aftermath(z).take).toBe(0)
    expect(forecast(a,z).assists).toEqual(v.assists)
    endTurn(z)
    expect(hero(z).hp).toBe(40)
    expect(z.units.find(u=>u.id===1)).toBeUndefined()
  })
  it('同一招对自身的误伤与战后敌袭使用不同栏',()=>{
    const b=board();b.hand=[2]
    const reply=preview(b,0,hero(b).pos)!
    expect(forecast(b,reply)).toMatchObject({self:7,damage:0,take:0,postHP:33,endHP:33})
  })
  it('护盾、钟尽、火海与禁区分开计算，禁区不能用盾抵销',()=>{
    const b=board();b.turn=9;b.shrinkStart=2
    const h=hero(b);h.pos=0;h.guard=99;b.tiles[0].fire=2
    const a=aftermath(b)
    expect(a.take).toBe(18)
    expect(a.events.filter(e=>e.ally).map(e=>[e.element,e.value])).toEqual([['灼烧',0],['禁区',12],['钟尽',6]])
    expect(h.hp).toBe(40);expect(h.guard).toBe(99)
  })
  it('敌方前一招击杀后一名攻击者时预览正确取消后招',()=>{
    const b=board()
    b.units[2].hp=4
    b.warnings=[{from:24,source:b.units[1].id,cells:[26],dmg:5,name:'甲'},{from:26,source:b.units[2].id,cells:[22],dmg:17,name:'乙'}]
    expect(aftermath(b).take).toBe(0)
    const reversed=duplicate(b);reversed.warnings=[...b.warnings].reverse()
    expect(aftermath(reversed).take).toBe(17)
    expect(aftermath(b).events.filter(e=>e.kind==='hit').map(e=>e.cause)).toEqual(['甲'])
  })
  it('已经清场时，预览绝不多走一轮灼烧',()=>{
    const b=board()
    b.units[1].hp=b.units[2].hp=1;b.hand=[35];b.tiles[22].fire=3
    const reply=preview(b,0,22)!
    expect(won(reply)).toBeTruthy()
    expect(forecast(b,reply).take).toBe(0)
  })
  it('施放 96 张卡的所有合法落点后，死亡、剩余体力、伤害与实结算一致',()=>{
    let count=0
    for(const base of cards.keys())for(const offset of [0,100]){
      const code=base+offset,b=throne()
      b.hand=[code,3,36,31];b.energy=4
      const untouched=JSON.stringify(b)
      for(const p of legal(b,0)){
        const planned=preview(b,0,p)!,f=forecast(b,planned),actual=duplicate(b)
        cast(actual,0,p)
        const damage=actual.effects.filter(e=>e.kind==='hit'&&!e.ally&&e.target!=='keg').reduce((sum,e)=>sum+e.value!,0)
        expect(f.damage).toBe(damage)
        expect(f.removed).toBeLessThanOrEqual(damage)
        if(!won(actual)&&hero(actual).hp)endTurn(actual)
        expect(f.endHP).toBe(hero(actual).hp)
        count++
      }
      expect(JSON.stringify(b)).toBe(untouched)
    }
    expect(count).toBeGreaterThan(1400)
  })
})

describe('钟座有可操作的克制关系',()=>{
  it('茶肆之后暮钟明确锁定出生格，踏步躲避，不追踪当前坐标',()=>{
    const b=throne(),dst=22
    const bell=b.warnings.find(w=>w.source===-1)
    expect(bell).toMatchObject({name:'暮钟',dmg:24,cells:[30]})
    expect(aftermath(b).endHP).toBe(0)
    expect(cast(b,STEP,dst)).toBe(true)
    expect(aftermath(b).endHP).toBe(40)
    endTurn(b)
    expect(b.warnings.find(w=>w.source===-1)).toMatchObject({name:'余钟',dmg:18,cells:[30]})
    expect(game().game!.battle!.warnings.some(w=>w.source===-1)).toBe(false)
  })
  it('一阶钟座实际承受 20%，不能直接将倍率当做免疫',()=>{
    const b=throne(),k=king(b)!
    expect(warded(b)).toBe(true)
    new Rules(b,['火']).hit(k,100,'火')
    expect(k.hp).toBe(285)
    expect(b.effects.at(-1)?.beats?.at(-1)).toEqual({label:'护钟阵 ×0.2',amount:20})
  })
  it('推离、眩晕立即破阵。精英阶段不再获得钟座保护',()=>{
    const b=throne(),k=king(b)!,r=new Rules(b)
    r.stun(k);expect(warded(b)).toBe(false)
    k.stun=0;r.push(k,[1,0],1)
    expect(k.pos).toBe(19);expect(warded(b)).toBe(false)
    r.hit(k,160,'斩');expect(b.phase2).toBe(true)
    k.pos=ALTAR
    expect(warded(b)).toBe(false)
  })
  it('护卫尽灭后，烬君下座追击，空出的同回合仍可用风破阵',()=>{
    const b=throne(),k=king(b)!
    for(const u of b.units)if(hostile(u)&&u!==k)u.hp=0
    expect(warded(b)).toBe(true)
    expect(cast(b,STEP,22)).toBe(true)
    endTurn(b)
    expect(hero(b).hp).toBe(40)
    expect(k.pos).not.toBe(ALTAR)
    expect(warded(b)).toBe(false)
  })
  it('敌方结算中灼烧进二阶，下一回合先看到金框，再下一回合缩圈',()=>{
    const b=throne(),k=king(b)!
    k.hp=153;b.tiles[k.pos].fire=3
    hero(b).guard=999
    endTurn(b)
    expect(b.phase2).toBe(true);expect(b.turn).toBe(2)
    expect(burnedRings(b)).toBe(0);expect(nextRing(b)).toBe(0)
    hero(b).guard=999;endTurn(b)
    expect(burnedRings(b)).toBe(1)
  })
  it('玩家行动中打进二阶，当前回合已能看见外环警报',()=>{
    const b=throne(),k=king(b)!,r=new Rules(b)
    k.stun=1;r.hit(k,153,'穿甲')
    expect(nextRing(b)).toBe(0);expect(burnedRings(b)).toBe(0)
    expect(b.effects.some(e=>e.kind==='summon')).toBe(true)
    hero(b).guard=999;endTurn(b)
    expect(burnedRings(b)).toBe(1)
  })
  it('不锁半血，破阵后的充分伤害能直接结束首领战',()=>{
    const b=throne(),k=king(b)!
    new Rules(b).push(k,[1,0],1)
    new Rules(b).hit(k,305,'斩')
    expect(won(b)).toBe(true);expect(b.phase2).toBe(false)
  })
})
