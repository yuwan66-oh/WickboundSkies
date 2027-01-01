import {strict as check} from 'node:assert'
import {describe,it,expect} from 'vitest'
import {takes,restore} from '../../scripts/v12/frames'
import {cells,iso,tile,pickCell,ring,verifiedBackup,type Battle} from '../../src/sim'
import {nameplates,overlaps,type Box} from '../../src/view/annotations'
import {captions} from '../../src/view/notation'
import {inscriptions} from '../../src/view/inscriptions'
import {survey} from '../../src/view/field'

const scales=[1,1.12,1.25]
const frames=takes()
function fit(b:Battle,scale:number,patterns:boolean){
  const map=survey(b)
  const notes=inscriptions(b,map,patterns)
  const sig=[...captions(b,map,scale,patterns,notes).values()]
  const hp=[...nameplates(b,scale,[...sig,...notes]).values()].map(a=>a.rect)
  const boxes:Box[]=[...notes,...sig,...hp]
  for(const [i,a] of boxes.entries()){
    for(let j=0;j<i;j++)if(overlaps(a,boxes[j],.5))throw Error('叠字 '+JSON.stringify([a,boxes[j]]))
  }
  for(const a of notes)if(a.kind!=='text'||a.text!=='雨')check.equal(pickCell(a.x,a.y),a.p)
  for(const p of cells){
    const v=map.view[p],t=b.tiles[p]
    const placed=notes.filter(a=>a.p===p)
    const positions=placed.flatMap(a=>a.kind==='element'?[a.icon]:[])
    const channels=[t.oil,t.fire||v.hot,t.wet,t.charge||t.trap]
    check.deepEqual(positions,!patterns||v.broken?[]:channels.flatMap((lit,i)=>lit?[i]:[]))
    check.equal(placed.filter(a=>a.kind==='cross').length,Number(patterns&&!!v.caption))
    if(v.broken)check.equal(placed.length,0)
  }
  // When Alt is held, damage moves from the resting position to the cell
  // centre. Keep the entire transition clear of all other inscriptions.
  for(let frame=1;frame<=8;frame++){
    const settled:Box[]=[...notes]
    for(const mark of sig){
       const {x,y}=iso(mark.p)
       const a={...mark,x:x+mark.dx*(1-frame/8),y:y+mark.dy*(1-frame/8)}
       check.equal(pickCell(a.x,a.y),a.p)
       const hit=settled.find(z=>overlaps(a,z,.5))
       if(hit)throw Error('透视叠字 '+frame+' '+JSON.stringify([hit,a]))
       settled.push(a)
    }
  }
  return notes
}

describe('绘境重铸 · 格内文字、辅助图记和血条共用留白',()=>{
 for(const t of frames)it(t.key+' 在三档字号和两种纹样下适配实体与透视',()=>{
    const {s,after,apply}=restore(t)
    const group=[s.game!.battle!]
    if(apply)group.push(verifiedBackup(after)!.game!.battle!)
    for(const board of group){
       const old=JSON.stringify(board)
       for(const factor of scales)for(const patterns of [false,true])fit(board,factor,patterns)
       expect(JSON.stringify(board)).toBe(old)
    }
 })
 for(const scale of scales)it('合成极限 · 49 格五种图记、镜影、大额伤害与断桥 '+scale,()=>{
    const b=restore(frames[0]).s.game!.battle!
    b.act=3;b.cracking=cells.filter(p=>!ring(p))
    b.tiles=cells.map(()=>({...tile(),wet:2,fire:1,charge:1,oil:true}))
    b.warnings=[{source:-1,from:0,cells:[...cells],dmg:231,mirror:21,name:'镜影'}]
    b.shrinkStart=0
    const marks=fit(b,scale,true)
    expect(marks.filter(m=>m.kind==='element')).toHaveLength(49*4)
    expect(marks.filter(m=>m.kind==='cross')).toHaveLength(49)
    expect(marks.filter(m=>m.kind==='text'&&m.text==='裂')).toHaveLength(24)
 })
 it('金羽与斜下方三重元素的左上图记各自留白',()=>{
    const b=restore(frames[0]).s.game!.battle!
    b.act=3;b.refuge=8;b.warnings=[]
    b.tiles[9]={...tile(),oil:true,wet:1,charge:3}
    const notes=fit(b,1.25,true)
    expect(notes.some(a=>a.kind==='text'&&a.text==='金羽')).toBe(true)
 })
 it('交叉纹旁能同时读到符印强度、聚火炉余时和外侧裂隙',()=>{
    const b=restore(frames[0]).s.game!.battle!
    b.act=3;b.cracking=[0]
    b.tiles[0]={...tile(),device:'kiln',heat:2,rune:{mode:'lock',power:18},oil:true,charge:1,wet:1}
    b.warnings=[{source:-1,from:1,cells:[0],dmg:124,name:'敌袭'}]
    const items=fit(b,1.25,true).filter(x=>x.p===0)
    expect(items.flatMap(x=>x.kind==='text'?[x.text]:[])).toEqual(expect.arrayContaining(['裂','锁18','2']))
 })
 it('雨线沿七行推进时，雨字始终留在可走区域之外',()=>{
    const b=restore(frames.find(f=>f.key==='yu-jie-idle')!).s.game!.battle!
    for(let i=0;i<7;i++){
      b.turn=1+2*i
      const badge=fit(b,1.25,true).find(m=>m.kind==='text'&&m.text==='雨')!
      expect(pickCell(badge.x,badge.y)).toBe(-1)
    }
 })
})
