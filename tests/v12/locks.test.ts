import {describe,it,expect} from 'vitest'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {files} from '../../test-support/v1.1/guard.json'
import sharp from 'sharp'
import {courts,court} from '../../src/view/field'
import {ISO,cells,iso,pickCell} from '../../src/sim'

describe('绘境重铸 · 规则与历史测试冻结',()=>{
  const prior=Object.entries(files)
  it('模拟层文件清单逐一对应 v1.1.0，包含旧规则目录',()=>{
    const list=readdirSync('src/sim',{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>(f.parentPath+'/'+f.name).replaceAll('\\','/')).sort()
    expect(list).toEqual(prior.map(([p])=>p).filter(p=>p.startsWith('src/sim/')).sort())
    expect(list).toHaveLength(29)
  })
  for(const [name,hash] of prior)it(name,()=>{
    expect(createHash('sha256').update(readFileSync(name)).digest('hex')).toBe(hash)
  })
})

describe('绘境重铸 · 地面母版',()=>{
 it('云海与山雨分开，雨市和归墟沿用本幕，炼坊借用赤蚀台基',()=>{
    expect(court({room:'fight'})).toBe(0)
    expect(court({room:'elite',act:1})).toBe(1)
    for(const room of ['fight','trial','elite','boss'] as const){
      expect(court({room,act:2})).toBe(1)
      expect(court({room,act:3})).toBe(2)
    }
    for(const room of ['boss','trial'] as const)expect(court({room})).toBe(3)
 })
 it('逆投影在中心与四侧保留落点，包括边角格',()=>{
   expect(ISO).toEqual({x:800,y:352,w:150,h:74})
   for(const p of cells){
     const {x,y}=iso(p)
     for(const [dx,dy] of [[0,0],[74,0],[-74,0],[0,36],[0,-36],[36,18],[-36,18],[36,-18],[-36,-18]])expect(pickCell(x+dx,y+dy)).toBe(p)
   }
 })
 for(const {key,corners} of courts)it(key+' 透明边缘与完整投影面',async()=>{
    const {data,info}=await sharp('assets/art/'+key+'.webp').ensureAlpha().raw().toBuffer({resolveWithObject:true})
    expect([info.width,info.height,info.channels]).toEqual([1586,992,4])
    expect(data[3]).toBe(0)
    let dim=255
    for(let i=0;i<=140;i++)for(let j=0;j<=140;j++){
      const u=i/140,v=j/140
      const at=(k:number)=>Math.round((1-v)*((1-u)*corners[k]+u*corners[k+2])+v*((1-u)*corners[k+4]+u*corners[k+6]))
      dim=Math.min(dim,data[4*(at(1)*1586+at(0))+3])
    }
    expect(dim).toBeGreaterThanOrEqual(250)
 })
})
