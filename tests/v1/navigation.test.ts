import {expect,it,describe} from 'vitest'
import {createRequire} from 'node:module'
import {encode,newSave,decode,loadSlot,persist,slotKey,type Settings} from '../../src/sim'
import {defaultPad,bind} from '../../src/ui/navigation'

const {limits,validRect}=createRequire(import.meta.url)('../../desktop/window.cjs')
describe('按键映射和阅读偏好',()=>{
 const config:Settings={...newSave().settings,patterns:true,font:2,pad:bind(undefined,0,2),hideLesson:true,rumble:false}
 it('旧版默认值不被写入新可选字段',()=>{
   const x=newSave()
   expect(decode(encode(x))?.settings).toEqual(x.settings)
 })
 it('每一项都能交换，交换和恢复不会影响其余动作',()=>{
   for(const i of defaultPad)for(const k of defaultPad){
     const a=bind(undefined,i,k)
     expect(a[i]).toBe(k);expect(a[k]).toBe(i);expect(bind(a,i,i)).toEqual(defaultPad)
     expect(a.slice().sort((x,y)=>x-y)).toEqual(defaultPad)
   }
 })
 it('不同灯卷具有独立设置，互换后可重开',()=>{
   const data=new Map<string,string>()
   const mem={setItem:(k:string,v:string)=>{data.set(k,v)},getItem:(k:string)=>data.get(k)??null}
   persist(mem,{...newSave(),settings:config})
   persist(mem,{...newSave(),slot:2})
   expect(loadSlot(mem,0).s.settings).toEqual(config)
   expect(loadSlot(mem).s.settings).toEqual(newSave().settings)
   expect(loadSlot(mem,1).empty).toBeTruthy()
   expect(data.get(slotKey(0))).toContain('patterns')
 })
 it.each([['font',3],['font',true],['font',1.5],['patterns',1],['hideLesson','开'],['rumble',null],['pad',{}],['pad',[]],['pad',Array(12).fill(2)],['pad',[12,...defaultPad.slice(1)]],['pad',[-1,...defaultPad.slice(1)]],['pad',[.2,...defaultPad.slice(1)]]])('不接受无效 %s 偏好 %j',(key,value)=>{
   expect(decode(encode({...newSave(),settings:{...config,[key as string]:value}}))).toBeUndefined()
 })
})
describe('窗口恢复与多显示器的工作区',()=>{
 it.each([[0,0,1280,720],[-2560,150,2560,1440],[500,-1000,960,520],[1920,-480,3440,1388],[0,24,1536,880]])('断开上一个显示器时取回棋盘 %i %i %i %i',(x,y,width,height)=>{
    const area={x,y,width,height}
    for(const rect of [undefined,{x:8000,y:-4000,width:100,height:80},{x:-9000,y:5000,width:8000,height:2400}]){
       const r=limits(rect,area)
       expect(r.x).toBeGreaterThanOrEqual(x);expect(r.y).toBeGreaterThanOrEqual(y)
       expect(r.x+r.width).toBeLessThanOrEqual(x+width)
       expect(r.y+r.height).toBeLessThanOrEqual(y+height)
    }
 })
 it('损坏的设置不会生成不可见窗口',()=>{
    for(const r of ['x',null,{}, {x:NaN,y:0,width:10,height:10},{x:1,y:2,width:-1,height:0}])expect(validRect(r)).toBeFalsy()
 })
})
