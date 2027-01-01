import {describe,it,expect} from 'vitest'
import * as old from '../../archive/v0.2/src/sim'
import {decision,choose,upgrade,pathFor} from '../../archive/v0.2/scripts/strategy'
import {advancePolicy,simulate} from '../../scripts/v1/policy'
import {begin,share,parseShare,departure,togglePact,newSave,start,visit,act,bank,trade,leave,restore,encode,read,persist,loadSlot,slotKey,LEGACY_KEY,SLOT_KEY,hero,available,mapOf,pickLayout,roads,classes,visions,perform,replay,hostile,bankValue,decode,closeRun,validPacts,type Save,type Run} from '../../src/sim'
function store(){
 const m=new Map<string,string>()
 return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}}
}
function normalize(r:Run){
 const {practice,stamp,newBadges,archived,...x}=r
 return JSON.parse(encode({game:x} as Save))
}
describe('三条路径和支线',()=>{
 it('地理与连线确实变化，每条路线可走到最后且必经茶肆',()=>{
  const types=new Set(),pos=new Set()
  for(let layout=0;layout<3;layout++){
    const s=newSave();start(s,0,7)
    const r=s.game!;r.layout=layout
    const seen=new Set<number>(),next=(path:number[])=>{
      const last=path.at(-1)!
      seen.add(last)
      const more=roads(r)[last]
      if(!more.length){expect(last).toBe(10);expect(path).toContain(5);return}
      for(const n of more){expect(path).not.toContain(n);next([...path,n])}
    }
    next([0]);expect(seen.size).toBe(13)
    types.add(JSON.stringify(roads(r)));pos.add(JSON.stringify(mapOf(r).map(n=>[n.x,n.y])))
  }
  expect([types.size,pos.size]).toEqual([3,3])
 })
 it('观星不会改随机流，预测先头敌人与实际入场逐一吻合',()=>{
  const verified=new Set<number>()
  for(let seed=0;seed<50&&verified.size<3;seed++){
   const s=newSave();start(s,1,seed)
   const r=s.game!,bot={rng:2}
   for(let i=0;i<120&&r.stage!=='defeat'&&r.stage!=='stars';i++)expect(perform(s,advancePolicy(r,'tactician',false,bot,true))).toBe(true)
   if(r.stage!=='stars')continue
   const raw=encode(s),list=visions(r)
   expect(encode(s)).toBe(raw)
   expect(list).toHaveLength(2)
   for(const forecast of list){
    const copy=restore(raw);expect(leave(copy)).toBe(true);expect(visit(copy,forecast.id)).toBe(true)
    expect(copy.game!.battle!.units.filter(hostile).slice(0,2).map(u=>u.kind)).toEqual(forecast.kinds)
    expect(copy.game!.stars).toBeUndefined()
   }
   verified.add(r.layout!)
  }
  expect(verified.size).toBe(3)
 })
 for(const method of ['buy','swap','draw'] as const)it('商贩固定库存 · '+method+' 不可重复',()=>{
   const s=newSave();start(s,0,2)
   const r=s.game!;r.layout=0;r.path=[0,1,3,5,6];r.pot=45
   expect(visit(s,12)).toBe(true)
   const old=r.relics.slice(),d=r.shop!
   expect(trade(s,method,0,0)).toBe(true);expect(trade(s,'draw')).toBe(false)
   if(method==='buy'){expect(r.deck.at(-1)).toBe(d.offers[0][0]);expect(r.pot).toBe(33)}
   if(method==='swap'){expect(r.relics).toEqual([d.exchange]);expect(r.pot).toBe(45)}
   if(method==='draw'){expect(r.pot).toBe(27);expect(r.relics).toEqual(d.blind<0?old:[...old,d.blind])}
   expect(leave(s)).toBe(true);expect(r.shop).toBeUndefined();expect(trade(s,'swap')).toBe(false)
 })
})
describe('开局契约与灯码',()=>{
 it('最多两个，影响体力、护盾、抽牌与倍率',()=>{
  const s=newSave();expect(togglePact(s,0)&&togglePact(s,1)).toBe(true)
  expect(togglePact(s,2)).toBe(false);expect(togglePact(s,7)).toBe(false)
  start(s,1,40);visit(s,0);expect(togglePact(s,0)).toBe(false)
  const r=s.game!,b=r.battle!
  expect([b.hand.length,r.max,b.units.filter(hostile).map(u=>u.guard)]).toEqual([6,32,[1,1,1]])
  r.pot=20;r.streak=1;expect(bankValue(r)).toBe(30)
 })
 it('另一组出发条件有代价，单个勾选可撤销',()=>{
   const s=newSave();togglePact(s,0);togglePact(s,0);togglePact(s,2);togglePact(s,3)
   start(s,0,30);visit(s,0)
   expect(s.game!.meter).toBe(45)
   expect(act(s,'play',2,36)).toBe(true);expect(s.game!.meter).toBe(45)
 })
 it('边界与校验码 · 拒绝截断、脏字符、错误版本、非法配置',()=>{
  const s=newSave();s.profile.upgrades=[4,1,2];s.profile.pity=18
  for(let i=0;i<16;i++)if(validPacts(i))for(const role of classes.keys())for(const seed of [0,22,4294967295]){
    s.contracts=i
    const e=departure(s,role,seed),str=share(e)
    expect(parseShare(str)).toEqual(e)
    for(const bad of [str.toLowerCase(),str+'!',str.slice(0,-1),str+'-',str.replace(/WKS-.../,'WKS-000'),str.replace('WKS','ABC'),str+'0','<x>',str.replace('-','--')])
      expect(parseShare(bad)).toBeUndefined()
  }
  for(const n of [NaN,Infinity,-1,.2,0x100000000])expect(start(s,1,n)).toBe(false)
 })
 it('每步存取与复盘保持一致，演练不会写入营地',()=>{
  const stages=new Set<string>()
  for(const role of classes.keys()){
   for(let seed=100;seed<106;seed++){
    const {s}=simulate(seed,role,'tactician',false,true)
    const r=s.game!,actions=r.actions!,entry=parseShare(share(r.entry!))!
    const a=newSave(),before=structuredClone(a.profile);let z=a
    expect(begin(a,entry,true)).toBe(true)
    for(const cmd of actions){
      stages.add(z.game!.stage)
      expect(perform(z,cmd)).toBe(true)
      const raw=encode(z)
      z=restore(raw);expect(encode(z)).toBe(raw)
    }
    expect(normalize(z.game!)).toEqual(normalize(r))
    expect(encode(replay(entry,actions))).toBe(encode(z))
    bank(z);closeRun(z)
    expect(z.profile).toEqual(before);expect(z.profile.history).toBeUndefined();expect(z.last).toBeUndefined()
   }
  }
  for(const n of ['stars','trader','rest','map','battle','chest','pick'])expect(stages).toContain(n)
 },30000)
})
describe('旧旅与独立灯卷',()=>{
 it('三个槽位相互独立，切换记录持久化，坏档局部回滚',()=>{
   const db=store()
   for(const i of [0,1,2]){
     const s=read(db,i);expect(s.game).toBeUndefined()
     s.profile.gold=i*15;persist(db,s);start(s,0,54+i);persist(db,s)
   }
   expect(read(db).slot).toBe(2);expect(db.getItem(SLOT_KEY)).toBe('2')
   db.setItem(slotKey(1),'broken')
   expect(read(db,1).game).toBeUndefined();expect(read(db,1).profile.gold).toBe(15)
   expect(read(db,0).game?.seed).toBe(54);expect(read(db,2).game?.seed).toBe(56)
   expect(()=>read(db,3)).toThrow()
 })
 it('真实 v0.2 路径 · 全阶段迁移 · 前一档回退 · 原字符串保留',()=>{
  const seen=new Set<string>()
  const s=old.newSave(),bot={rng:43};s.settings.volume=.42;s.profile.upgrades=[0,4,5];s.profile.gold=919
  for(let i=1;i<=26&&!seen.has('victory');i++){
    delete s.game
    for(let j=0;j<300;j++){
     const r=(s as old.Save).game,stage=r?.stage??'hub'
     if(!seen.has(stage)){
      const db=store(),src=old.encode(s)
      db.setItem(LEGACY_KEY,'damaged');db.setItem(LEGACY_KEY+'.previous',src)
      const result=loadSlot(db)
      expect(result.damaged&&result.migrated).toBe(true)
      persist(db,result.s)
      const z=read(db)
      expect(z.profile).toEqual(s.profile);expect(z.settings).toEqual(s.settings)
      if(r){
       expect(z.game!.classic).toBe(true)
       const before=JSON.parse(src)
       expect(z.game).toMatchObject(before.game)
      }
      expect(db.getItem(LEGACY_KEY)).toBe('damaged');expect(db.getItem(LEGACY_KEY+'.previous')).toBe(src)
      seen.add(stage)
     }
     if(!r)old.start(s,1,i)
     else if(r.stage==='map')old.visit(s,pathFor(r,false))
     else if(r.stage==='battle'){const d=decision(r.battle!,'tactician',bot);old.act(s,d.op,d.i,d.p)}
     else if(r.stage==='rest'){old.rest(s,'upgrade',upgrade(r,'tactician'));old.leave(s)}
     else if(r.stage==='chest')old.openChest(s)
     else if(r.stage==='pick')old.take(s,choose(r,'tactician'))
     else break
    }
  }
  for(const tag of ['hub','battle','chest','pick','map','rest','victory'])expect(seen).toContain(tag)
  const damaged=store();damaged.setItem(LEGACY_KEY,'{')
  expect(loadSlot(damaged)).toMatchObject({damaged:true,empty:true})
  expect(damaged.getItem(LEGACY_KEY)).toBe('{')
 })
})
