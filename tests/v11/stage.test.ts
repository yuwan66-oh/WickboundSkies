import {describe,it,expect} from 'vitest'
import {readFileSync,readdirSync} from 'node:fs'
import {board} from '../fixture'
import {hero,preview,cast,def,Reel,importReel,exportReel} from '../../src/sim'
import {signatures,identify,highlight,prior,timing,bladeStop,cutDuration,climaxStop} from '../../src/view/director'
import {studies} from '../../src/ui/gallery'
import {floating,overlaps} from '../../src/view/annotations'

const tape=(key:string)=>readFileSync('assets/replays/thunder/'+key+'.json','utf8')
const registry=['天罚','万钧临','引雷诀','坠星','赤羽燎原','焚灯','倾油','贯日','断流','飞燕换影','逐风斩','天命轮','双笺','雷牢','转星']
describe('演出时钟独立于战斗结算',()=>{
 it('四系至少覆盖指定十五式与新九式，旧版没有数字牌号也能识别',()=>{
   const keys=Object.keys(signatures).map(Number)
   expect(keys).toHaveLength(33)
   expect(keys.map(i=>def(i).name)).toEqual(expect.arrayContaining(registry))
   expect(keys).toEqual(expect.arrayContaining(Array.from({length:9},(_,i)=>i+84)))
   expect(new Set(keys.map(i=>signatures[i]!.form)).size).toBe(keys.length)
   for(const i of keys){
     expect(identify([{kind:'cast',p:1,msg:def(i).name+'+'}])).toBe(i)
     expect(identify([{kind:'cast',p:1,code:i+100}])).toBe(i)
   }
   expect(identify([{kind:'cast',p:1,msg:'踏步'}])).toBe(-1)
   expect(identify([])).toBe(-1)
 })
 it.each(Object.keys(signatures).map(Number))('第 %i 式在各种速度下时钟单调，收招不超过 650 ms',i=>{
   const spec=signatures[i]!
   for(const fast of [false,true])for(const reduced of [false,true])for(const stamp of [undefined,'绝杀'] as const){
     const t=timing(spec,false,stamp,fast,reduced)
     expect(t.length).toBeGreaterThanOrEqual(350);expect(t.length).toBeLessThanOrEqual(650)
     expect(t.duration).toBe(Math.round(t.length*(fast?.46:1)))
     expect(t.pause).toBe(reduced?0:stamp?120:spec.school==='blade'?55:0)
     const samples=Array.from({length:t.duration+1},(_,x)=>t.clock(x))
     expect(samples.every((v,j)=>isFinite(v)&&v>=0&&(!j||v>=samples[j-1]))).toBe(true)
     expect(Math.abs(samples.at(-1)!-t.length)).toBeLessThan(3)
     if(!reduced&&spec.school==='blade'&&!stamp)expect(t.clock((t.impact+45)*t.rate)).toBeCloseTo(t.impact)
     if(!reduced&&stamp)expect(t.clock((t.impact+100)*t.rate)).toBeCloseTo(t.impact+5.5)
     if(spec.school==='thunder')expect(t.impact).toBe(160)
   }
 })
 it('狂潮固定 450 ms，剑停 55 ms，终击 120 ms，二者不可叠加',()=>{
   expect(timing(undefined,true,undefined,false,false).duration).toBe(450)
   expect([cutDuration,bladeStop,climaxStop]).toEqual([450,55,120])
   expect(timing(signatures[6],false,'碎钟',false,false).pause).toBe(120)
 })
 it('千钧按单击判定，不把多击总和、油瓮和自身误记为触发',()=>{
   const b=board()
   b.effects=[{kind:'hit',p:2,value:199},{kind:'hit',p:2,value:198},{kind:'hit',p:3,value:900,ally:true},{kind:'hit',p:4,value:400,target:'keg'}]
   expect(highlight(b)).toBeUndefined()
   b.effects[0].value=200;expect(highlight(b)).toBe('千钧')
 })
 it('乘风翎在罡风中每回合仅为首张风牌提供护盾，旧战录不变',()=>{
   for(const tier of [undefined,0,10])for(const gust of [undefined,0,2]){
     const b=board();b.relics=[2];b.tier=tier;b.act=gust==null?1:3;b.wind=gust;b.hand=[0,0]
     const expected=tier!=null&&gust!=null?4:0
     for(let j=0;j<2;j++){
       const pre=preview(b,0,16)!
       expect(cast(b,0,16)).toBe(true)
       expect(pre).toEqual(b)
       expect(hero(b).guard).toBe(expected)
     }
   }
 })
})
describe('演武台的真实战录',()=>{
 it('文件列表与菜单逐项吻合',()=>{
   expect(studies.length).toBe(43)
   expect(new Set(studies.map(key=>tape(key))).size).toBe(43)
   expect([...studies].sort()).toEqual(readdirSync('assets/replays/thunder').map(p=>p.split('.')[0]).sort())
 })
 it.each(studies)('%s 从种子正向回放到最后一手并反复查阅',key=>{
   const raw=tape(key),rec=importReel(raw)!
   expect(exportReel(rec)).toBe(raw)
   const reel=new Reel(rec)
   const go=()=>{
     const s=reel.seek(reel.length-1),b=s.game!.battle!
     const old=prior(b)
     const z=reel.seek(reel.length).game!.battle!
     const snapshot=JSON.stringify(z)
     const [kind,i]=key.split('-')
     if(kind==='cast')expect(identify(z.effects)).toBe(+i)
     if(kind==='seal')expect(highlight(z,old)).toBe(['碎钟','破阵','千钧','绝杀'][+i])
     if(kind==='surge'){expect(z.surge).toBe(true);expect(z.role).toBe(+i)}
     if(kind==='rig')expect(z.effects.some(e=>e.kind==='device'&&e.device===i)).toBe(true)
     if(key==='rig-lantern'){
       expect(b.act).toBe(2);expect(b.turn).toBeGreaterThanOrEqual(3)
       expect(z.effects.some(e=>e.kind==='spark'&&b.tiles[e.p].wet)).toBe(true)
       expect(z.effects.filter(e=>e.kind==='kill'&&e.msg!=='keg'&&e.msg!=='hero').length).toBeGreaterThanOrEqual(2)
     }
     if(key==='seal-0')expect(z.effects.filter(e=>e.kind==='kill'&&e.msg==='bell')).toHaveLength(3)
     if(key==='seal-3')expect(z.effects.some(e=>e.kind==='kill'&&e.msg==='dragon')).toBe(true)
     const damage=floating(z.effects).filter(h=>h.kind==='hit')
     expect(damage.reduce((n,a)=>n+a.amount,0)).toEqual(z.effects.filter(h=>h.kind==='hit').reduce((n,a)=>n+a.value!,0))
     expect(damage.some(a=>damage.some(b=>a!==b&&overlaps(a.box,b.box)))).toBe(false)
     expect(JSON.stringify(z)).toBe(snapshot)
     return snapshot
   }
   expect(go()).toBe(go())
 })
})
