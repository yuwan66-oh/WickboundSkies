import {describe,it,expect} from 'vitest'
import {court,courts,direction,groundChannels,hue,survey,Tracery,warningCaption} from '../../src/view/field'
import {captions} from '../../src/view/notation'
import {nameplates,overlaps} from '../../src/view/annotations'
import {activeWarnings,cells,encode,exposed,hero,incoming,iso,legal,pickCell,preview,STEP,tile,X,Y,type Battle} from '../../src/sim'
import {extras,modes,primary,restore,takes} from '../../scripts/v12/frames'

const examples=takes()
const scene=(key:string)=>restore(examples.find(x=>x.key===key)!).s.game!.battle!
const info=(b:Battle,p:number)=>survey(b).view[p]
describe('绘境重铸 · 同一局面两端共用',()=>{
 it('四景五态及专项回放齐全',()=>{
   expect(primary).toHaveLength(4*5)
   expect(examples.map(e=>e.key)).toEqual([...primary,...extras])
   for(const c of courts)for(const m of modes)expect(examples.some(e=>e.key===c.key+'-'+m)).toBe(true)
 })
 for(const t of examples)it(t.key,()=>{
   const {meta,s,raw}=restore(t),b=s.game!.battle!
   const map=survey(b),data=groundChannels(b,map)
   expect(courts[court(b)].key).toBe(courts[meta.court].key)
   expect(data.length).toBe(324)
   if(meta.mode==='elements')for(const n of [meta.stats.oil,meta.stats.fire,meta.stats.electric])expect(n).toBeGreaterThan(0)
   if(meta.mode==='danger')expect(meta.stats.danger).toBeGreaterThanOrEqual(12)
   if(meta.mode==='drag')expect(t.cmd?.[0]).toBe('play')
   if(meta.mode==='ultimate')expect(meta.before).not.toBe(meta.after)
   for(const {p,broken,hits,caption,mirror,flags,hot} of map.view){
     const z=b.tiles[p],offset=4*((Y(p)+1)*9+X(p)+1)
     expect([...data.slice(offset,offset+4)]).toEqual(broken?[0,0,0,255]:[z.oil?255:0,z.wet?255:0,z.fire?255:hot?188:0,0])
     expect(!!(flags&1024)).toBe(broken)
     expect(!!(flags&1)).toBe(hits.length>0)
     expect(!!(flags&2)).toBe(mirror)
     expect(!!(flags&4)).toBe(!broken&&!!(z.charge||z.trap))
     if(broken){expect(caption).toBe('');continue}
     expect(hits).toEqual(activeWarnings(b).filter(e=>exposed(b,e,p)))
     expect(caption?Number(caption.split('−').at(-1)):0).toBe(incoming(b,p))
   }
   expect(encode(s)).toBe(raw)
 })
 it('雨水、油和火独立存储，外环一圈干燥，缺口无残色',()=>{
   const b=scene('rainfront')
   const data=new Uint8Array(324).fill(255)
   b.tiles[24]={...tile(),gone:true}
   groundChannels(b,survey(b),data)
   expect([...data.slice(160,164)]).toEqual([0,0,0,255])
   for(let i=0;i<81;i++)if(!Math.min(i%9,8-i%9,Math.floor(i/9),8-Math.floor(i/9)))expect(data.slice(i*4,i*4+4).some(Boolean)).toBe(false)
 })
 it('相邻导电格双向接通，不跨行回绕，洞口断开',()=>{
   const b=scene('rainfront')
   for(const t of b.tiles)t.charge=t.trap=0
   for(const p of [6,7,23,24,25,30,31,32])b.tiles[p].charge=2
   expect(info(b,6).flags>>15&15).toBe(0)
   expect(info(b,7).flags>>15&15).toBe(0)
   expect(info(b,24).flags>>15&15).toBe(7)
   expect(info(b,24).flags>>19).toBe(2)
   expect(info(b,31).flags>>19).toBe(8)
   b.tiles[24]={...tile(),gone:true}
   expect(info(b,23).flags>>15&15).toBe(2)
   expect(info(b,31).flags>>15&15).toBe(5)
 })
 it('镜与合优先级、钩线方向与被挡的后段',()=>{
   const b=scene('hover'),hook=activeWarnings(b).find(w=>w.hook)!
   const q=hook.cells[0],p=hook.cells[1]
   b.units.push({...hero(b),kind:'keg',id:6841,pos:q,hp:1})
   expect(exposed(b,hook,p)).toBe(false)
   expect(info(b,p).hits.includes(hook)).toBe(false)
   expect(warningCaption([hook],q)).toBe('钩'+direction(q,hook.from)+' −'+hook.dmg)
   expect(warningCaption([hook,hook],q)).toBe('合 −'+2*hook.dmg)
   expect(warningCaption([hook,{...hook,mirror:0}],q)).toBe('镜 −'+2*hook.dmg)
 })
})
describe('绘境重铸 · 淡入淡出与战术读数',()=>{
 it('待机、悬停、透视、收起、减弱动态',()=>{
   const b=scene('gui-xu-idle'),g=new Tracery(),h=hero(b).pos
   const gain=(p:number)=>g.values[p*4+1]
   g.set(b,survey(b));g.tick(100,false)
   expect(cells.every(p=>!gain(p))).toBe(true)
   g.aim(h);g.tick(116,false)
   expect(gain(h)).toBeGreaterThan(0);expect(gain(h)).toBeLessThan(1)
   g.tick(488,false);expect(gain(h)).toBe(1)
   g.aim(-1);g.tick(504,false)
   expect(gain(h)).toBeLessThan(1);expect(gain(h)).toBeGreaterThan(0)
   g.reveal(true);g.tick(1013,false)
   expect(cells.filter(p=>gain(p)>0)).toEqual(cells.filter(p=>!b.tiles[p].gone))
   g.reveal(false);g.tick(1014,true);expect(g.tilt).toBe(0)
   expect(cells.every(p=>!gain(p))).toBe(true)
   const hole=cells.find(p=>b.tiles[p].gone)!
   g.aim(hole);g.tick(1015,true);expect(g.values[hole*4+2]).toBe(hue.lost)
 })
 for(const t of examples.filter(t=>t.key.endsWith('drag')||t.key==='step'))it(t.key+' 合法范围完全一致',()=>{
   const b=scene(t.key),g=new Tracery()
   const i=t.cmd?.[1]??STEP,all=legal(b,i)
   g.set(b,survey(b));g.aim(-1,undefined,i);g.tick(50,true)
   expect(cells.filter(q=>g.values[4*q+1]>0)).toEqual(all)
   const p=t.cmd?.[2]??all[0]
   g.aim(p,preview(b,i,p),i);g.tick(60,true)
   expect(g.values[4*p+1]).toBe(1)
   expect(g.values[4*p+3]).toBe(1)
 })
 for(const scale of [1,1.12,1.25])for(const patterns of [false,true])it('高密度预警与血条 · '+scale+' · '+patterns,()=>{
   for(const t of examples.filter(t=>t.key.endsWith('danger')||t.key==='edge'||t.key==='patterns')){
     const b=scene(t.key),map=survey(b)
     const boxes=[...captions(b,map,scale,patterns).values()]
     const plates=[...nameplates(b,scale,boxes).values()]
     for(const a of boxes){
       expect(pickCell(a.x,a.y)).toBe(a.p)
       expect(boxes.some(x=>x!==a&&overlaps(a,x,1))).toBe(false)
       expect(plates.some(x=>overlaps(a,x.rect,1))).toBe(false)
       const home=iso(a.p)
       expect(a.x-home.x).toBe(a.dx);expect(a.y-home.y).toBe(a.dy)
     }
   }
 })
})
