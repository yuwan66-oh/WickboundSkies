import {it,expect} from 'vitest'
import {readFileSync,readdirSync} from 'node:fs'
import {act,bank,bankValue,buy,def,encode,finish,hero,lucky,multiplier,newSave,openChest,persist,rand,read,rest,restore,retry,route,SAVE_KEY,start,take,upgrades,visit} from '../src/sim'
import {game} from './fixture'
it('模拟层零浏览器与渲染依赖，不读取系统时间或随机数',()=>{
  for(const file of readdirSync('src/sim',{recursive:true,encoding:'utf8',withFileTypes:true}).filter(f=>f.isFile())){
    const code=readFileSync(file.parentPath+'/'+file.name,'utf8')
    expect(code).not.toMatch(/Math\.random|Date\.now|performance\.|window\.|document\.|localStorage|pixi|from ['"](?!\.\/)/i)
  }
})
it('路线合法性，稳妥路线与危险路线金量之比为 1:3',()=>{
  expect(route).toHaveLength(13)
  const s=newSave();start(s,1,99)
  expect(visit(s,10)).toBe(false)
  for(const i of [1,3,6,8])expect(route[i+1].gold).toBe(route[i].gold*3)
})
function prize(){
  const s=game()
  for(const u of s.game!.battle!.units.slice(1))u.hp=0
  finish(s);return s
}
it('整池倍率递增，主动落袋重置倍率',()=>{
  const s=prize(),r=s.game!
  expect(s.profile.gold).toBe(0);expect(r.pot).toBe(12)
  for(const [i,m] of [1,1.5,2.5,4,6,6].entries()){
    r.streak=i+1;expect(multiplier(r)).toBe(m);expect(bankValue(r)).toBe(12*m)
  }
  expect(bank(s)).toBe(72);expect(bank(s)).toBe(0)
  expect(s.profile.gold).toBe(72);expect(multiplier(r)).toBe(1)
})
it('战败只丢未落袋部分，极速重开无需 IO',()=>{
  const s=game(),r=s.game!
  r.pot=50;r.streak=4;s.profile.gold=32
  expect(bank(s)).toBe(0)
  hero(r.battle!).hp=0;finish(s)
  expect([r.lost,r.pot,s.profile.gold]).toEqual([200,0,32])
  const startTime=performance.now()
  expect(retry(s,505)).toBe(true)
  expect(s.game!.stage).toBe('battle')
  expect(performance.now()-startTime).toBeLessThan(1000)
  expect(s.game!.hp).toBe(40)
})
it('基础概率在 10 万次中接近 5% 且保底独立验证',()=>{
  const meta=newSave().profile,random={rng:1}
  let n=0
  for(let i=0;i<100000;i++){meta.pity=0;n+=Number(lucky(meta,rand(random)))}
  expect(n/100000).toBeGreaterThan(.047);expect(n/100000).toBeLessThan(.053)
  meta.pity=0
  for(let i=0;i<19;i++)expect(lucky(meta,.9)).toBe(false)
  expect(lucky(meta,.9)).toBe(true);expect(meta.pity).toBe(0)
})
it('宝箱不会空，奖励全异主标签，绝品保底提供三连选',()=>{
  const s=prize(),r=s.game!;s.profile.pity=19
  expect(openChest(s)).toBe(true)
  expect(r.prize).toBeGreaterThanOrEqual(21)
  for(let n=3;n>0;n--){
    expect(r.picks).toBe(n)
    expect(new Set(r.options.map(c=>def(c).tags[0])).size).toBe(3)
    expect(take(s,0)).toBe(true)
  }
  expect(r.deck.length).toBe(13);expect(r.stage).toBe('map')
  expect(r.pot).toBeGreaterThan(0);expect(s.profile.gold).toBe(0)
})
it('精英宝箱至少一张绝品，普通宝箱有实用奖励，不能重复开',()=>{
  for(let i=0;i<250;i++){
    const s=prize(),r=s.game!
    r.rng=i*9991003>>>0;r.path=[0,2]
    openChest(s)
    expect(r.prize).toBeGreaterThanOrEqual(0)
    expect(new Set(r.options.map(c=>def(c).tags[0])).size).toBe(3)
    expect(r.options.some(c=>def(c).rarity===2)).toBe(true)
    expect(openChest(s)).toBe(false)
  }
})
it('茶肆三种服务互斥，落袋不消耗服务',()=>{
  for(const action of ['heal','upgrade','thin'] as const){
    const s=prize(),r=s.game!
    r.stage='rest';r.hp=12
    expect(bank(s)).toBe(12)
    expect(rest(s,action,0)).toBe(true)
    expect(rest(s,'upgrade',1)).toBe(false)
    if(action==='heal')expect(r.hp).toBe(32)
    if(action==='upgrade')expect(r.deck[0]).toBe(100)
    if(action==='thin')expect(r.deck.length).toBe(9)
  }
})
it('十五种永久锻造均会扣除秘金，只能购买一次',()=>{
  const s=newSave()
  expect(buy(s,0)).toBe(false)
  s.profile.gold=200000;s.profile.marks=300
  for(const i of upgrades.keys()){expect(buy(s,i)).toBe(true);expect(buy(s,i)).toBe(false)}
  expect(s.profile.gold).toBe(200000-upgrades.reduce((a,g)=>a+g.cost,0))
  start(s,0,88);visit(s,0)
  const b=s.game!.battle!
  expect([hero(b).max,hero(b).guard,b.hand.length,b.meter]).toEqual([50,6,6,30])
  hero(b).hp=10;b.units.slice(1).forEach(u=>u.hp=0);finish(s)
  expect([s.game!.hp,s.game!.pot]).toEqual([13,47])
})
it('存档恢复后重放一致，损坏时回退上一份',()=>{
  const s=game();s.settings.calm=true;s.settings.mute=true;s.settings.volume=.34
  const data=new Map<string,string>(),slot={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)}}
  const copy=restore(encode(s))
  persist(slot,s)
  for(const item of [s,copy]){act(item,'play',0,31);act(item,'play',0,33);act(item,'end')}
  expect(encode(copy)).toBe(encode(s))
  persist(slot,s)
  expect(read(slot).settings).toEqual(s.settings)
  data.set(SAVE_KEY,'{broken')
  expect(read(slot).game!.battle!.turn).toBe(1)
  expect(restore('{"schema":1}')).toEqual(newSave())
})
it('同种子同洗牌，不同种子会改变可变起手',()=>{
  const hands=(n:number)=>game(n).game!.battle!.draw
  expect(hands(172)).toEqual(hands(172))
  expect(hands(101001)).not.toEqual(hands(92))
})
