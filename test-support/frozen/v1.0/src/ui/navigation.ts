import {btn, icon} from './art'
import type {Settings} from '../sim'

const commands=['accept','back','step','surge','prev','next','ground','end','board','menu','history','help'] as const
const labels=['确认 / 出牌','返回 / 取消','踏步','极盛狂潮','上项 / 上个目标','下项 / 下个目标','地面透视','结束回合','查看地格','菜单','战报','指南']
export const buttons=['A','B','X','Y','LB','RB','LT','RT','View','Start','LS','RS']
const arrows=['up','down','left','right'] as const
export type Command=typeof commands[number]|typeof arrows[number]|'pageUp'|'pageDown'
export const defaultPad=buttons.map((_,i)=>i)
export function bind(pad:number[]|undefined,action:number,physical:number){
  const map=(pad??defaultPad).slice()
  const other=map.indexOf(physical)
  if(other<0||!buttons[action])return map
  map[other]=map[action];map[action]=physical
  return map
}
export function controls(t:Settings){
 const m=t.pad??defaultPad
 const option=(id:'patterns'|'rumble'|'hideLesson',title:string,small:string)=>{
    const on=id==='rumble'?t.rumble!==false:!!t[id]
    return btn('flag',`<div>${title}<small>${small}</small></div><span>${on?'开':'关'}</span>`,'option '+(on?'on':''),`data-key="${id}" aria-pressed="${on}"`)
 }
 return `<div class="access">
  <div><h3>${icon('Accessibility')} 阅读与辨色</h3>
    <div class="font-options">${['标准 100%','大字 112%','特大 125%'].map((label,i)=>btn('font',label,'',`data-i="${i}" aria-pressed="${(t.font??0)===i}"`)).join('')}</div>
    <p>调整说明、手牌细览与战术信息。聚焦手牌可放大。</p>
    ${option('patterns','地格纹样','油滴、火舌、水波、闪电，敌袭附交叉纹')}
    ${option('rumble','手柄震动','设备支持时，命中和受击会有不同反馈')}
    ${option('hideLesson','隐藏首战提示','可随时恢复，不影响战斗')}
    <h3>${icon('Hand')} 键盘与战场</h3>
    <p>方向键选项，Tab 切换，回车确认，Esc 返回。PgUp / PgDn 翻页，F11 全屏。按 1–9 选手牌，Z 查看地格，G 踏步，Q 狂潮，E 结束回合。按住 Alt 看地面。</p>
    <p>瞄准时 ← → 沿列、↑ ↓ 沿行，Tab 在可用目标间切换，回车出牌。玉环重合时按空格或确认键。</p>
  </div>
  <div><h3>${icon('Gamepad2')} 手柄映射 <small id="pad-status"></small></h3>
    <p>左摇杆或十字键导航，右摇杆翻页。选择指令后按新键，两键互换。键盘可依次选两项，Esc 取消。</p>
    <div class="pad-map">${labels.map((v,i)=>btn('bind',v+'<kbd>'+buttons[m[i]]+'</kbd>','',`data-i="${i}"`)).join('')}</div>
    <div class="pad-foot">${btn('resetPad','恢复默认')}${btn('testPad','试震')}${btn('back','完成','gold-btn')}</div>
  </div>
  </div>`
}
type Point={x:number;y:number}
const center=(el:HTMLElement):Point=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}}
/** All panels share a focus loop. Selection is restored after replacing DOM. */
export class Navigation{
 private history=new Map<string,string>()
 private scroll=new Map<string,number>()
 private kind=''
 private first=''
 private source=''
 private area:HTMLElement
 private padID=-1
 
 private prevDown=new Set<number>()
 private repeatDue=new Map<number,number>()
 private pending=-1
 private listening=false
 private status=''
 private activeLabel=''
 private keyboard?:{panel:HTMLElement;field:HTMLInputElement;entry:string;place:HTMLElement;kind:string}
 constructor(private frame:HTMLElement,private settings:()=>Settings,private input:(key:Command)=>void,
             private rebind:(action:number,button:number)=>void){
    this.area=frame
    frame.addEventListener('focusin',e=>{
      if(!this.source||!(e.target instanceof HTMLElement)||!this.area.contains(e.target))return
      this.history.set(this.kind,this.id(e.target))
      this.ensure(e.target)
    })
    window.addEventListener('gamepadconnected',()=>this.begin())
    window.addEventListener('gamepaddisconnected',()=>this.begin())
    window.addEventListener('focus',()=>this.begin())
    document.addEventListener('visibilitychange',()=>this.begin())
 }
 get visible(){return !!this.source}
 get editing(){return !!this.keyboard}
 get controller(){return this.source==='pad'}
 get binding(){return this.pending>=0}
 private id(e:HTMLElement){
    const {do:action,i,hand,key,filter,tip}=e.dataset
    return [action,i,hand,key,filter,tip,e.id].join('-')
 }
 private items(){
    return [...this.area.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]),input:not(:disabled):not([hidden])')]
      .filter(e=>!e.closest('[inert]')&&e.getClientRects().length&&getComputedStyle(e).visibility==='visible')
 }
 private ensure(el:HTMLElement){
   const pane=el.closest<HTMLElement>('.contents,.results-scroll,.goods')
   if(!pane)return
   const a=pane.getBoundingClientRect(),b=el.getBoundingClientRect(),scale=a.height/pane.offsetHeight
   const top=a.top+(el.closest('.tabs')?0:pane.querySelector<HTMLElement>('.tabs')?.getBoundingClientRect().height??0)
   if(b.top<top+9*scale)pane.scrollTop-=(top-b.top)/scale+13
   else if(b.bottom>a.bottom-9*scale)pane.scrollTop+=(b.bottom-a.bottom)/scale+13
 }
 private focus(el?:HTMLElement){
    if(!el)return
    el.focus({preventScroll:true})
    this.ensure(el)
 }
 private fallback(all:HTMLElement[]){
    const last=this.history.get(this.kind)
    return all.find(e=>this.first&&e.matches(this.first))??all.find(e=>this.id(e)===last)??all.find(e=>e.closest('.contents'))??all[0]
 }
 setArea(area:HTMLElement,kind:string,first='',preserve=false){
    const same=this.kind===kind
    this.area=area;this.kind=kind
    this.first=(preserve||same)&&this.history.has(kind)?'':first
    this.pending=-1
    if(preserve||same){
      const pane=this.area.querySelector('.contents')
      if(pane)pane.scrollTop=this.scroll.get(kind)??0
    }else this.history.delete(kind)
    if(this.source){
      if(!area.contains(document.activeElement))this.focus(this.fallback(this.items()))
    }
    this.padStatus()
 }
 remember(){
    const pane=this.area.querySelector('.contents')
    if(pane)this.scroll.set(this.kind,pane.scrollTop)
 }
 use(action:'keys'|'pad'|''){
   if(!action&&this.source&&(document.activeElement instanceof HTMLElement)&&!document.activeElement.matches('input'))document.activeElement.blur()
   this.source=action
   this.frame.dataset.input=action
 }
 private edit(field:HTMLInputElement){
   if(field.readOnly||this.editing)return
   const seed=field.dataset.key==='seed',keys=seed?'1234567890':'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-'
   const panel=document.createElement('div')
   panel.id='typer'
   panel.innerHTML=`<article role="dialog" aria-label="${seed?'输入种子':'输入灯码'}"><h2>${seed?'下局种子':'同路灯码'}</h2><output></output>
    <section class="${seed?'numbers':'letters'}">${[...keys,'退格','清空','完成'].map((c,i)=>btn('type',c,c==='完成'?'done':'',`data-i="${i}"`)).join('')}</section></article>`
   const ui=panel.querySelector('output')!
   ui.textContent=field.value
   this.keyboard={panel,field,entry:field.value,place:this.area,kind:this.kind}
   field.blur()
   this.area.inert=true
   this.frame.appendChild(panel)
   panel.addEventListener('click',e=>{
     e.stopPropagation()
     const el=(e.target as HTMLElement).closest('button')
     if(!el||!this.keyboard)return
     const c=el.textContent!
     if(c==='完成'){this.finishEdit(true);return}
     const s=this.keyboard.entry
     this.keyboard.entry=c==='清空'?'':c==='退格'?s.slice(0,-1):(s+c).slice(0,field.maxLength)
     ui.textContent=this.keyboard.entry
   })
   this.setArea(panel,'typing','button')
 }
 finishEdit(apply=false){
   if(!this.keyboard)return
   const {field,entry,panel,place,kind}=this.keyboard
   if(apply){
      field.value=entry
      field.dispatchEvent(new Event('input',{bubbles:true}))
   }
   this.keyboard=undefined;panel.remove();place.inert=false
   this.area=place;this.kind=kind;this.focus(field)
 }
 move(k:Command){
   const current=document.activeElement as HTMLElement
   const pane=this.area.querySelector<HTMLElement>('.contents,.results-scroll,.goods')
   if(k==='pageUp'||k==='pageDown'){
     if(pane)pane.scrollTop+=(k==='pageUp'?-1:1)*pane.clientHeight*.72
     return
   }
   const all=this.items(),index=all.indexOf(current)
   if(!all.length)return
   if(index<0){
     const entry=this.fallback(all)
     this.focus(entry)
     return
   }
   if(k==='accept'){
     if(current instanceof HTMLInputElement&&current.type==='text'){
       if(this.controller)this.edit(current)
       else if(current.id==='in-code')this.area.querySelector<HTMLElement>('[data-do="applyCode"]')?.click()
       else this.move('next')
     }
     else current.click()
     return
   }
   if(k==='prev'||k==='next'){this.focus(all[(index+(k==='prev'?-1:1)+all.length)%all.length]);return}
   const horizontal=k==='left'||k==='right',direction=(k==='left'||k==='up')?-1:1
   if(horizontal&&current instanceof HTMLInputElement&&current.type==='range'){
     const change=current.id==='scrub'?1:this.controller?5:1
     current.value=String(Number(current.value)+change*direction)
     current.dispatchEvent(new Event('input',{bubbles:true}));return
   }
   if(horizontal&&current.matches('.hand .card')){
     const hand=all.filter(e=>e.matches('.hand .card')),n=hand.indexOf(current)+direction
     if(hand[n]){this.focus(hand[n]);return}
   }
   const a=center(current)
   let best=Infinity,choice:HTMLElement|undefined
   for(const el of all){
      const b=center(el)
      const dx=b.x-a.x,dy=b.y-a.y,forward=(horizontal?dx:dy)*direction,side=Math.abs(horizontal?dy:dx)
      if(forward<2||side>forward*4)continue
      const score=forward+side*2.3+side**2/forward
      if(score<best){choice=el;best=score}
   }
   if(choice)this.focus(choice)
   else if(!horizontal&&pane)pane.scrollTop+=direction*pane.clientHeight*.65
   else this.focus(all[(index+direction+all.length)%all.length])
 }
 bindKey(action:number){
   if(this.pending>=0){this.finishBinding((this.settings().pad??defaultPad)[action]);return}
   this.pending=action
   this.area.querySelector('[data-do="bind"][data-i="'+action+'"]')?.classList.add('binding')
   this.padStatus()
 }
 cancelBinding(){
   this.pending=-1;this.area.querySelector('.binding')?.classList.remove('binding')
   this.padStatus()
 }
 private finishBinding(index:number){
   const action=this.pending
   this.cancelBinding()
   this.rebind(action,index)
 }
 private padStatus(){
    const el=document.getElementById('pad-status')
    this.status=this.pending>=0?'请按新键 · Esc 取消':this.padID<0?'按手柄任一键连接':this.activeLabel
    if(el&&el.textContent!==this.status)el.textContent=this.status
 }
 private getPads(){
   try{return navigator.getGamepads?.()??[]}catch{return []}
 }
 begin(){
   if(this.listening)return
   this.listening=true
   requestAnimationFrame(this.poll)
 }
 private poll=(now:number)=>{
   const pads=this.getPads()
   const connected=pads.filter((p):p is Gamepad=>!!p?.connected)
   const pad=connected.find(p=>p.index===this.padID)??connected[0]
   if(!pad||pad.index!==this.padID){
     this.padID=pad?.index??-1;this.prevDown.clear();this.repeatDue.clear()
     this.activeLabel=pad?.mapping==='standard'?'标准手柄已接入':'按键序号模式'
     if(!pad&&this.controller)this.use('keys')
     this.cancelBinding()
   }
   if(!pad||document.hidden){
     this.listening=false
     return
   }
   requestAnimationFrame(this.poll)
   const down=new Set<number>()
   pad.buttons.forEach((button,i)=>{if(button.pressed||button.value>.6)down.add(i)})
   const x=pad.axes[0]||0,y=pad.axes[1]||0
   if(Math.max(Math.abs(x),Math.abs(y))>.54)down.add(Math.abs(y)>Math.abs(x)?y<0?12:13:x<0?14:15)
   if(Math.abs(pad.axes[3])>.56)down.add(pad.axes[3]<0?18:19)
   for(const i of this.prevDown)if(!down.has(i))this.repeatDue.delete(i)
   const mapping=this.settings().pad??defaultPad
   for(const i of down){
     const key=i<12?commands[mapping.indexOf(i)]:i===18?'pageUp':i===19?'pageDown':arrows[i-12]
     if(!key)continue
     const repeat=this.prevDown.has(i)
     if(repeat&&(!['up','down','left','right','prev','next','pageUp','pageDown'].includes(key)||now<(this.repeatDue.get(i)??Infinity)))continue
     this.repeatDue.set(i,now+(repeat?118:360))
     if(document.hasFocus()){
       
       this.use('pad')
       if(this.pending>=0&&i<12){if(!repeat)this.finishBinding(i)}
       else this.input(key)
     }
     break
   }
   this.prevDown=down
 }
 buzz(strength:number,duration:number,force=false){
   if(!force&&(!this.controller||this.settings().rumble===false))return false
   const actuator=this.getPads()[this.padID]?.vibrationActuator
   if(!actuator?.playEffect)return false
   try{
     void actuator.playEffect('dual-rumble',{duration,strongMagnitude:strength,weakMagnitude:.32*strength,startDelay:0}).catch(()=>{})
     return true
   }catch{return false}
 }
 hint(aim=false){
   if(!this.controller)return aim?'方向键 移动　Tab 切换　回车 确认　Esc 取消':'方向键 选择　回车 确认　Esc 返回'
   const key=(i:number)=>buttons[(this.settings().pad??defaultPad)[i]]
   return aim?`十字键 移动　${key(4)}/${key(5)} 切换　${key(0)} 确认　${key(1)} 取消`:`${key(0)} 确认　${key(1)} 返回　${key(9)} 菜单`
 }
}
