import 'pixi.js/unsafe-eval'
import './ui/base.css'
import './ui/combat.css'
import './ui/menu.css'
import './ui/expansion.css'
import './ui/campaign.css'
import './ui/access.css'
import './ui/thunder.css'
import {taleScreen} from './ui/thunder'
import {chooseTale,setTier} from './sim'
import {Navigation,bind, type Command} from './ui/navigation'
import {classes,X,Y,xy,at,hostile} from './sim'
import {studies} from './ui/gallery'
import {innScreen,endScreen,modeNames,scenes} from './ui/chronicle'
import {expedition,skip,redraw,crossAct} from './sim'
import {eventScreen} from './ui/events'
import {trade,begin,slotKey,parseShare,closeRun,togglePact,loadSlot,slots,encode,verifiedBackup,seedOK} from './sim'
import {act,available,bank,bankValue,buy,cost,def,hero,iso,label,leave,legal,newSave,openChest,perfectAt,persist,pickCell,preview,read,rest,retry,start,STEP,take,valid,visit,type Save} from './sim'
import {Stage} from './view/board'
import {Soundscape} from './view/sound'
import {boardUI,chestScreen,hub,mapScreen,pickScreen,resultScreen,teaScreen} from './ui/views'
import {panel,type Panel} from './ui/overlays'
import {sceneFx,tip,enemyTip,logAction,beatTime,type TurnRecord} from './ui/feedback'
import {cardArt,useClassicRules} from './ui/art'
import {exportReel,importReel,Reel,type Recording} from './sim'
import {transport} from './ui/playback'

const get=(id:string)=>document.getElementById(id)!
const frame=get('frame'),world=get('world'),fx=get('fx'),aim=get('aim'),modal=get('modal')
let ui=get('ui'),standby:HTMLElement=document.createElement('div')
standby.id='boarding';standby.inert=true
ui.after(standby)
let reserve=''
let s:Save,notice='',protectedSlot=-1
try{
  const m=loadSlot(localStorage);s=m.s
  if(m.damaged&&m.empty){protectedSlot=s.slot!;notice='存档受损，原件已保留。请切换灯卷以保存新进度。'}
  else if(m.damaged)notice='已回退到上一次完整记录'
  else if(m.migrated)notice='旧档已复制至灯卷一 · 旧旅沿用 v0.2 规则'
}catch{s=newSave();notice='无法访问本地存储，本局只在内存保留'}
let saved:string|null=null
let pending=false
try{saved=localStorage.getItem(slotKey(s.slot??0))}catch{pending=true}
function recordWarning(msg:string){
  pending=true;frame.dataset.backup='pending';toast(msg)
}
window.addEventListener('beforeunload',e=>{if(pending&&ready){e.preventDefault();e.returnValue=true}})
window.addEventListener('storage',e=>{
 if(e.key===slotKey((film?.original??s).slot??0)&&saved!==e.newValue)recordWarning('另一窗口已写入灯卷，本窗口暂停保存。可在灯卷中导出备份。')
})
const stage=new Stage(),sound=new Soundscape(s.settings)
const today=()=>{const d=new Date();return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()}
const pref={pendingSeed:randomSeed(),mode:'story' as keyof typeof modeNames,record:0,day:today(),filter:'全部',tab:0,code:0,seed:'',offer:0,interest:0}
const records:TurnRecord[]=[]
const reelBar=document.createElement('div')
reelBar.id='reel-bar';frame.appendChild(reelBar)
let film:{original:Save;reel:Reel;timer:number;running:boolean;speed:number;study?:number}|undefined
let arena:Save['game']|undefined,arenaKey=-1,veil=false,held=false
function groundView(){
  const visible=!!combat()&&(held||veil)
  stage.focus(visible)
  frame.classList.toggle('ground',visible)
  ui.querySelector('.veil-toggle')?.setAttribute('aria-pressed',String(visible))
}
let selected:number|undefined, node=-1,hover=-1,cursor=-1
const nav=new Navigation(frame,()=>s.settings,drive,(i,n)=>{
 s.settings.pad=bind(s.settings.pad,i,n);save();show();toast('按键设置已更新')
})
function accessibility(){
 const level=s.settings.font??0
 frame.dataset.font=String(level)
 frame.classList.toggle('patterns',!!s.settings.patterns)
 frame.style.setProperty('--reading',String([1,1.12,1.25][level]))
 stage.patterns=!!s.settings.patterns
 stage.reading=[1,1.12,1.25][level]
}
function focusUI(restore=false){
 const scene=s.game?.stage||'hub'
 const first=({hub:'.brush-btn',map:'.current',battle:'.hand .card',chest:'.box',pick:'.choice .card',
  victory:'[data-do="bank"],[data-do="home"]',defeat:'[data-do="retry"]',inn:'.safe',rest:'.tea-list button,[data-do="leave"]',
  tale:'[data-do="tale"]:not([disabled]),[data-do="go"]',stars:'[data-do="go"]',trader:'[data-do="offer"]'} as Record<string,string>)[scene]
 nav.setArea(ui,scene,first,restore)
}
let dragging:{i:number;x:number;y:number;pointer:number;drag:boolean}|undefined
let queue:Panel[]=[]
let ready=false,lock=false,anim=0,toastTimer=0
let trial:{time:number;i:number;p:number}|undefined
function resize(){
  const factor=Math.min(innerWidth/1600,innerHeight/900)
  frame.style.transform='translate(-50%,-50%) scale('+factor+')'
}
resize()
window.addEventListener('resize',resize)
function toast(msg:string){
  get('toast').textContent=msg;clearTimeout(toastTimer)
  toastTimer=window.setTimeout(()=>get('toast').textContent='',2100)
}
function save(){
  if(film)return false
  if(protectedSlot===s.slot)return false
  try{
    const key=slotKey(s.slot??0)
    if(localStorage.getItem(key)!==saved){recordWarning('灯卷已在其他窗口更新，此处可导出备份');return false}
    persist(localStorage,s);saved=localStorage.getItem(key);pending=false;delete frame.dataset.backup;return true
  }catch{recordWarning('存档空间不可用，本局暂存内存 · 可导出灯卷');return false}
}
function randomSeed(){return crypto.getRandomValues(new Uint32Array(1))[0]||1}
const combat=()=>s.game?.stage==='battle'?s.game.battle:undefined
function cancel(){
  selected=undefined;hover=-1;cursor=-1;delete frame.dataset.cursor;dragging=undefined;aim.replaceChildren()
  frame.classList.remove('aiming','casting')
  ui.querySelectorAll('.selected,.dragging,.lifted').forEach(el=>el.classList.remove('selected','dragging','lifted'))
  stage.aim(-1)
}
// Keep the strategic simulation pure. A separately cloned path preview only
// warms screen resources. The actual click always visits the live run once.
let arriving=0
const readoutBounds=new ResizeObserver(entries=>{
  for(const {target} of entries){
     const el=target as HTMLElement
     if(el.isConnected&&el.closest('#ui')){
       frame.style.setProperty('--readout-top',Math.max(191,el.offsetTop+el.offsetHeight+7)+'px')
       fitTip()
     }
  }
})
function token(save:Save){
 return JSON.stringify([save.game,save.settings,save.profile.gold,save.profile.attempts])
}
function primeRoute(){
 const room=s.game
 if(!room||film||room.stage!=='map'||[5,11,12].includes(node))return
 const target=node
 arriving=requestAnimationFrame(()=>{
   if(room!==s.game||room.stage!=='map'||target!==node||film||frame.classList.contains('device-lost'))return
   const copy=structuredClone(s)
   if(visit(copy,target)&&copy.game?.stage==='battle'){
      stage.prepare(copy.game.battle!,s.settings.reduced,s.settings.fast)
      // Rasterize the real hand, HUD, shadows and glyphs in an inert layer.
      // Keep the layer in the compositor so no duplicate controls are clickable.
      standby.innerHTML=boardUI(copy)
      reserve=token(copy)
      performance.mark('room-prepared')
   }
 })
}
function paint(refresh=false){
  cancelAnimationFrame(arriving);readoutBounds.disconnect()
  cancel();accessibility()
  const r=s.game
  const painting=r?r.stage==='victory'?'ending':r.act===3?'abyss':r.act===2?'rain':'cloudsea':['sword','lamp','scribe'][s.role]
  if(document.body.dataset.land!==painting)document.body.dataset.land=painting
  useClassicRules(!!r?.classic,!!r&&r.entry?.tier===undefined)
  frame.classList.toggle('reduced',s.settings.reduced)
  const b=combat(),entered=!!b&&(arena!==r||arenaKey!==b.node)
  if(entered||!b){
    arena=r;arenaKey=b?.node??-1
    if(entered)records.length=0
    veil=false;held=false;fx.replaceChildren()
  }
  const reuse=!!(b&&reserve&&entered&&!film&&reserve===token(s))
  if(reuse){
    const old=ui;ui=standby;standby=old
    standby.id='boarding';standby.inert=true
    ui.id='ui';ui.inert=false;ui.after(standby)
    performance.mark('room-revealed')
  }
  if(reserve){standby.replaceChildren();reserve=''}
  world.hidden=!b
  if(b)stage.draw(b,s.settings.reduced,s.settings.fast,refresh)
  else stage.hide()
  if(!r)ui.innerHTML=hub(s,pref.mode)
  else if(r.stage==='map'){
    const choices=available(r)
    if(!choices.includes(node))node=choices[0]
    ui.innerHTML=mapScreen(s,node)
    void prepareCards(r.deck)
    primeRoute()
  }else if(b){if(!reuse)ui.innerHTML=boardUI(s)}
  else if(r.stage==='chest')ui.innerHTML=chestScreen(s)
  else if(r.stage==='pick')ui.innerHTML=pickScreen(s)
  else if(r.stage==='rest')ui.innerHTML=teaScreen(s)
  else if(r.stage==='stars'||r.stage==='trader')ui.innerHTML=eventScreen(s,pref.offer,pref.interest)
  else if(r.stage==='tale')ui.innerHTML=taleScreen(s)
  else if(r.stage==='inn')ui.innerHTML=innScreen(s)
  else if(r.stage==='victory'&&!r.classic)ui.innerHTML=endScreen(s)
  else ui.innerHTML=resultScreen(s)
  if(b){
    readoutBounds.observe(ui.querySelector('.boss-info')!)
  }
  if(!records.length)ui.querySelector('.final-log')?.remove()
  frame.dataset.scene=r?.stage??'hub'
  if(b&&!film){
    const pilot=document.createElement('div')
    pilot.className='hand-pilot'
    pilot.textContent=nav.hint()+'　·　Esc 操控与辅助'
    ui.appendChild(pilot)
  }
  groundView()
  if(entered)ui.querySelector('.hand')?.classList.add('deal')
  sound.scene(s)
  if(!film&&!queue.length)focusUI()
}
function show(page?:Panel,replace=false){
  cancel();nav.remember()
  if(page&&!replace)queue.push(page)
  const key=queue.at(-1);pref.day=today()
  modal.innerHTML=key?panel(s,key,pref,records):''
  ui.inert=!!key
  if(key)nav.setArea(modal,'panel-'+key,'.contents button,.contents input',!page||replace)
  else if(!film)focusUI(true)
}
function close(){queue=[];show()}
function full(){
  if(window.wickDesktop)void window.wickDesktop.toggle()
  else if(document.fullscreenElement)void document.exitFullscreen()
  else void document.documentElement.requestFullscreen().catch(()=>toast('浏览器未允许全屏'))
}
function fitTip(){
 const card=aim.querySelector<HTMLElement>('.tip')
 if(!card)return
 const available=(card.classList.contains('left')?811:706)-card.offsetTop
 card.style.transform=available>0&&card.offsetHeight>available?'scale('+(available/card.offsetHeight)+')':''
}
function aimAt(p:number,force=false){
  const b=combat()
  if(!b||(!force&&hover===p))return
  hover=p
  const i=selected
  const self=i!=null&&i!==STEP&&def(b.hand[i]).aim==='self'
  if(self&&p>=0)p=hero(b).pos
  const expected=i!=null&&p>=0?preview(b,i,p):undefined
  frame.classList.toggle('aiming',i!=null&&p>=0)
  stage.aim(p,expected,i)
  const target=aim.querySelector('.readout')??aim.appendChild(document.createElement('div'))
  target.className='readout'
  target.innerHTML=p>=0?tip(b,p,expected,i):i==null?'':`<div class="focus-note">${i===STEP?'选择空格踏步':label(b.hand[i])+' · '+(self?'点击棋盘施放':'选择目标')}　右键取消</div>`
  fitTip()
}
function select(i:number){
  const b=combat()
  if(!b||i!==STEP&&b.hand[i]==null)return false
  if(i!==STEP&&cost(b,b.hand[i])>b.energy){toast('灵火不足');return false}
  if(!legal(b,i).length){toast('当前没有合适的目标');return false}
  cancel()
  selected=i;frame.classList.add('casting')
  ui.querySelector(i===STEP?'.step':'[data-hand="'+i+'"]')?.classList.add('selected')
  aimAt(-1,true);sound.play('paper',.16,1.55)
  return true
}
function advance(kind:'end'|'surge'|'play',i=-1,p=-1,perfect=false){
  const b=combat(),turn=b?.turn
  if(!b||lock||!act(s,kind,i,p,perfect))return
  const hits=b.effects.filter(e=>e.kind==='hit')
  if(hits.length)nav.buzz(hits.some(e=>e.ally)?.74:.2+.45*Math.min(1,Math.max(...hits.map(e=>e.value||0))/70),hits.some(e=>e.ally)?165:78)
  records.unshift(logAction(b,turn!));records.splice(20)
  cancel();save()
  if(!combat()){
    lock=true
    stage.draw(b,s.settings.reduced,s.settings.fast)
    ui.innerHTML=boardUI(s)
    readoutBounds.disconnect()
    readoutBounds.observe(ui.querySelector('.boss-info')!)
    window.setTimeout(()=>{
      fx.replaceChildren();lock=false;paint()
    },Math.max(s.settings.fast?440:1080,...b.effects.map(e=>(e.beats?.length||0)*beatTime(s.settings)+(s.settings.fast?235:650))))
  }else paint()
  if(kind==='end'&&combat())ui.querySelector('.hand')?.classList.add('deal')
  sceneFx(fx,b,sound,s.settings,(p,v)=>stage.pulse(p,v))
}
function concludeTiming(){
  if(!trial)return
  const {i,p,time}=trial
  trial=undefined;cancelAnimationFrame(anim);modal.innerHTML='';ui.inert=false
  advance('play',i,p,perfectAt(performance.now()-time))
}
function play(i:number,p:number){
  const b=combat()
  if(!b||lock||trial||queue.length)return
  if(i!==STEP&&def(b.hand[i]).aim==='self'&&p>=0)p=hero(b).pos
  if(!valid(b,i,p)){toast('落点无效，换一格试试');return}
  if(i!==STEP&&def(b.hand[i]).timed&&!s.settings.calm){
    cancel()
    modal.innerHTML=`<div class="timing"><div class="ring"><h2>${label(b.hand[i])}</h2><p>玉环重合时</p><p>${nav.controller?'按确认键':'点击或按空格'}</p></div></div>`
    ui.inert=true
    const mark=modal.querySelector<HTMLElement>('.timing')!
    trial={i,p,time:performance.now()}
    const tick=()=>{
      if(!trial)return
      const delta=performance.now()-trial.time
      mark.style.setProperty('--size',String(1.69-Math.min(1.5,delta/700)))
      mark.classList.toggle('on',perfectAt(delta))
      if(delta>=965)concludeTiming()
      else anim=requestAnimationFrame(tick)
    }
    tick()
  }else advance('play',i,p)
}
function again(){
  if(!retry(s,randomSeed()))return
  node=-1;fx.replaceChildren();close();paint();save();sound.deal()
}
function replaceSlot(z:Save){
  try{persist(localStorage,z)}catch{toast('不能写入灯卷，仍保留当前进度');return}
  s=z;saved=localStorage.getItem(slotKey(z.slot!));pending=false;delete frame.dataset.backup;pref.seed='';pref.pendingSeed=randomSeed();pref.mode='story';node=-1;records.length=0;close();paint()
}
function snapshot(filename:string,content:string){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([content],{type:'application/json'}))
 a.download=filename;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function playStudy(id:number){
 const name=studies[id],start=s
 if(!name||s.game||film||queue.at(-1)!=='book'||pref.tab!==3)return
 try{
   const res=await fetch('./replays/thunder/'+name+'.json')
   const rec=importReel(await res.text())
   if(!rec)throw Error('study')
   if(s===start&&!film&&queue.at(-1)==='book'&&pref.tab===3)openTape(rec,rec.actions.length-1,id)
 }catch{toast('这段战录未能打开，请核对发行包')}
}
async function playDemo(i:number){
 const demo=scenes[i],initial=s
 if(!demo||film||s.game)return
 try{
   const res=await fetch('./replays/'+demo.id+'.json')
   const rec=importReel(await res.text())
   if(!rec)throw new Error('version')
   if(s===initial&&queue.at(-1)==='journal')openTape(rec,demo.from)
 }catch{toast('名局战录未能打开，请核对发行包')}
}
let lastBlow=0
function openTape(rec:Recording,from=0,study?:number){
 if(s.game||film||!rec.actions.length)return
 try{
  const reel=new Reel(rec,s.settings)
  reel.seek(from)
  film={original:s,reel,timer:0,running:study!=null,speed:1,study}
  close()
  ui.inert=true
  frame.classList.add('playback')
  tape()
  if(study!=null){
    clearTimeout(film.timer)
    film.timer=window.setTimeout(()=>tape('tick'),s.settings.fast?278:544)
  }
 }catch{toast('战录与当前版本不符，或其中一步无效')}
}
function tape(key='',target?:number){
 const f=film
 if(!f)return
 const reel=f.reel
 clearTimeout(f.timer)
 if(lastBlow){
   clearTimeout(lastBlow);lastBlow=0;fx.replaceChildren();paint()
 }
 const active=reelBar.querySelector<HTMLButtonElement>('button:focus')?.dataset.do
 const position=reel.index
 const before=reel.view.game?.stage
 switch(key){
   case 'stopTape':
     s=f.original;film=undefined;frame.classList.remove('playback')
     ui.inert=false;reelBar.replaceChildren();fx.replaceChildren()
     arena=undefined;records.length=0;paint()
     if(f.study!=null){
       pref.tab=3;show('book')
       const last=modal.querySelector<HTMLButtonElement>('[data-do="study"][data-i="'+f.study+'"]')
       last?.scrollIntoView({block:'nearest'});last?.focus({preventScroll:true})
     }else show('journal')
     return
   case 'prevBattle':f.running=false;reel.jump(-1);break
   case 'nextBattle':f.running=false;reel.jump(1);break
   case 'prevStep':f.running=false;reel.seek(position-1);break
   case 'nextStep':f.running=false;reel.seek(position+1);break
   case 'tick':reel.seek(position+1);break
   case 'seek':f.running=false;reel.seek(target!);break
   case 'runTape':
     if(position===reel.length&&f.study!=null){
       tape('seek',position-1);f.running=true
       reelBar.querySelector('.tape-toggle')!.textContent='暂停'
       f.timer=window.setTimeout(()=>tape('tick'),s.settings.fast?90:168)
       return
     }
     if(position===reel.length)reel.seek(0)
     f.running=!f.running;break
   case 'rate':f.speed=f.speed===4?.5:f.speed*2;break
 }
 if(reel.index===reel.length)f.running=false
 s=reel.view
 const moved=!key||position!==reel.index
 let beat=0
 if(moved){
   const b=s.game?.battle,step=key!=='seek'&&reel.index===position+1&&before==='battle'&&b
   if(!step)fx.replaceChildren()
   if(step&&!combat()){
     stage.draw(step,s.settings.reduced,s.settings.fast)
     ui.innerHTML=boardUI(s)
     readoutBounds.disconnect()
     readoutBounds.observe(ui.querySelector('.boss-info')!)
     beat=Math.max(s.settings.fast?550:1260,...step.effects.map(e=>(e.beats?.length||0)*beatTime(s.settings)+(s.settings.fast?300:790)))
     lastBlow=window.setTimeout(()=>{lastBlow=0;paint()},beat)
   }else paint(!step)
   if(step)sceneFx(fx,step,sound,s.settings,(p,v)=>stage.pulse(p,v))
 }
 if(key==='seek'){
    const el=reelBar.querySelector<HTMLInputElement>('#scrub')!
    el.value=String(reel.index)
    el.previousElementSibling!.textContent=reel.captions[reel.index]
    reelBar.querySelector('b')!.textContent=reel.index+' / '+reel.length
    reelBar.querySelector('.tape-toggle')!.textContent=reel.index===reel.length?'重播':'播放'
    for(const button of reelBar.querySelectorAll<HTMLButtonElement>('button'))if(button.dataset.do?.match(/^(prev|next)/)){
       button.disabled=button.dataset.do.startsWith('prev')?reel.index===0:reel.index===reel.length
    }
 }else{
   reelBar.innerHTML=transport(reel,f.running,f.speed)
   if(active)reelBar.querySelector<HTMLElement>('[data-do="'+active+'"]')?.focus({preventScroll:true})
 }
 nav.setArea(reelBar,'replay','.tape-toggle')
 if(f.running)f.timer=window.setTimeout(()=>tape('tick'),beat+(combat()?950:1300)/f.speed)
}
async function loadTape(file:File){
 if(file.size>4_000_000){toast('战录过大');return}
 try{
   const rec=importReel(await file.text())
   if(!rec||!rec.actions.length){toast('战录无效或版本不同');return}
   openTape(rec)
 }catch{toast('无法打开战录')}
}
async function loadBackup(file:File){
  if(file.size>4_000_000){toast('文件过大，无法载入');return}
  try{
    const z=verifiedBackup(await file.text())
    if(!z){toast('存档数据或规则版本无效');return}
    if(s.slot!==protectedSlot&&!save())return
    const id=slots.find(i=>{
      const m=loadSlot(localStorage,i)
      return s.slot!==i&&!m.damaged&&(m.empty||encode(m.s)===encode({...newSave(),slot:i}))
    })
    if(id==null){toast('需要一卷空白灯卷。原进度未更改。');return}
    z.slot=id;replaceSlot(z)
  }catch{toast('读取失败，已保留原进度')}
}
function go(action:string,el:HTMLElement){
  if(film){tape(action);return}
  const i=Number(el.dataset.i),r=s.game
  if(['node','enter','take','leave','start','home','quitNow','chest'].includes(action)){
    clearTimeout(toastTimer);get('toast').textContent=''
  }
  sound.ring(0,.035)
  switch(action){
    case 'controls':show('controls');return
    case 'skipLesson':s.settings.hideLesson=true;break
    case 'bind':nav.bindKey(i);return
    case 'testPad':toast(nav.buzz(.76,320,true)?'已发送试震信号':'未检测到支持震动的手柄');return
    case 'resetPad':delete s.settings.pad;save();show();return
    case 'font':s.settings.font=i as 0|1|2;paint(true);save();show();return
    case 'role':s.role=i;break
    case 'sheet':pref.record=i;show('sheet');return
    case 'mode':{
      const next=(['story','endless','daily'] as const)[i]
      if(next&&(i===0||s.profile.clears)){pref.mode=next;close();paint()}
      return
    }
    case 'settle':case 'wager':if(!crossAct(s,action==='wager'))return
      sound.play(action==='wager'?'gust':'toll',.4);node=-1;break
    case 'skip':skip(s);break
    case 'redraw':redraw(s);sound.deal();break
    case 'tier':if(setTier(s,i)){paint();save();show();sound.play('toll',.23,1+i*.035)}return
    case 'tale':if(!chooseTale(s,i))return
      sound.play('sigil',.65);break
    case 'trials':case 'modes':case 'rank':case 'journal':case 'badges':
    case 'slots':case 'contracts':case 'share':show(action);return
    case 'pact':if(!togglePact(s,i)){toast('至多两份契约，请先解约');return}save();paint();show();return
    case 'slot':{
      if(s.slot===i){close();return}
      if(s.slot!==protectedSlot&&!save())return
      const m=loadSlot(localStorage,i)
      if(m.damaged&&m.empty){toast('存档受损，已保护原件');return}
      replaceSlot(m.s);return
    }
    case 'exportSave':snapshot('Wickbound-'+(s.slot!+1)+'-'+Date.now()+'.json',encode(s));return
    case 'study':void playStudy(i);return
    case 'demo':void playDemo(i);return
    case 'watch':if(s.last)openTape(s.last);return
    case 'exportTape':if(s.last)snapshot('Wickbound-replay-'+s.last.entry.seed+'.json',exportReel(s.last));return
    case 'loadTape':{
      const input=modal.querySelector<HTMLInputElement>('#reel-file')!
      input.onchange=()=>{if(input.files?.[0])void loadTape(input.files[0])}
      input.click();return
    }
    case 'importSave':{
      const input=modal.querySelector<HTMLInputElement>('#backup')!
      input.onchange=()=>{if(input.files?.[0])void loadBackup(input.files[0])}
      input.click();return
    }
    case 'copy':{
      const out=modal.querySelector<HTMLInputElement>('#out-code')!
      out.select()
      try{toast(document.execCommand('copy')?'灯码已复制':'请按 Ctrl+C 复制')}catch{toast('请按 Ctrl+C 复制')}
      return
    }
    case 'applyCode':{
      const e=parseShare(modal.querySelector<HTMLInputElement>('#in-code')!.value.trim())
      if(!e||!begin(s,e,true)){toast('灯码错误或版本不符，请核对完整灯码');return}
      node=0;close();break
    }
    case 'offer':pref.offer=i;paint();return
    case 'interest':pref.interest=i;paint();return
    case 'swap':trade(s,'swap',i);break
    case 'order':trade(s,'buy',pref.interest,i);break
    case 'blind':trade(s,'draw');sound.play('chest');break
    case 'start':
      if(!expedition(s,pref.mode,s.role,pref.seed?Number(pref.seed):pref.pendingSeed,today())){toast('种子应在 0 到 4294967295 之间');return}
      pref.pendingSeed=randomSeed();pref.seed='';node=0;break
    case 'node':node=i;break
    case 'enter':if(visit(s,i)){pref.offer=0;pref.interest=0;if(combat())sound.deal();node=-1}break
    case 'veil':veil=!veil;groundView();return
    case 'history':show('history');return
    case 'step':if(nav.visible)choice(STEP);else if(selected===STEP)cancel();else select(STEP);return
    case 'surge':advance('surge');return
    case 'end':advance('end');return
    case 'retry':again();return
    case 'bank':{const a=bank(s);if(a)toast(r?.practice?'演练 · 模拟落袋 '+a:r?.entry?.mode==='daily'?'试炼积分 · 落袋 '+a:'秘金 +'+a+' 已存入营地');break}
    case 'chest':{
      if(!openChest(s))return
      lock=true;sound.play('chest',.65)
      ui.querySelector('.prize')?.classList.add('opening')
      // Save the rolled outcome before the suspense animation so reloading cannot reroll it.
      save()
      setTimeout(()=>{lock=false;paint();sound.ring(s.game?.jackpot?11:5)},s.settings.fast?385:2000)
      return
    }
    case 'take':take(s,i);sound.play('paper');break
    case 'heal':rest(s,'heal');break
    case 'service':if(rest(s,queue.at(-1)==='upgrade'?'upgrade':'thin',i))close();break
    case 'leave':if(!r?.restAction){show('leave');return}leave(s);break
    case 'go':leave(s);close();break
    case 'home':if(r&&(bankValue(r)||!['victory','defeat'].includes(r.stage))){show('quit');return}
      closeRun(s);close();break
    case 'quitNow':closeRun(s);fx.replaceChildren();close();break
    case 'buy':if(buy(s,i)){paint();save();show();sound.play('steel',.4)}return
    case 'flag':{
      const key=el.dataset.key as 'mute'|'calm'|'reduced'|'fast'|'patterns'|'rumble'|'hideLesson'
      s.settings[key]=key==='rumble'?s.settings.rumble===false:!s.settings[key]
      if(key==='patterns'||key==='hideLesson')paint(true)
      if(key==='reduced'&&s.settings.reduced){stage.calm();fx.querySelector('.surge-band')?.remove();world.classList.remove('shake')}
      sound.apply();save();show()
      frame.classList.toggle('reduced',s.settings.reduced);stage.reduced=s.settings.reduced
      return
    }
    case 'tab':pref.tab=i;show();return
    case 'filter':pref.filter=el.dataset.filter!;show();return
    case 'inspect':pref.code=Number(el.dataset.code);show('inspect');return
    case 'fullscreen':full();return
    case 'back':queue.pop();show(undefined,true);return
    case 'close':close();return
    case 'book':pref.filter='全部';pref.tab=0;show('book');return
    case 'settings':case 'loadout':case 'forge':case 'help':case 'draw':case 'discard':case 'deck':case 'thin':case 'upgrade':show(action);return
    default:return
  }
  paint();save()
}
function cell(x:number,y:number){
  const b=combat(),p=pickCell(x,y)
  // Centres always refer to their own floor cell. Only snap the body between
  // centres, for aimed casts or inspection. Alt always addresses the floor.
  if(!b||held||veil||selected===STEP)return p
  if(selected!=null&&!['foe','wind','any'].includes(def(b.hand[selected]).aim))return p
  if(p>=0){
    const mid=iso(p)
    if(Math.abs(mid.x-x)/75+Math.abs(mid.y-y)/37<=.48)return p
  }
  const hit=stage.bodyCell(x,y)
  if(hit!==-1&&(selected==null||valid(b,selected,hit)))return hit
  return p
}
function local(e:PointerEvent){
  const r=frame.getBoundingClientRect()
  return {x:(e.clientX-r.left)*1600/r.width,y:(e.clientY-r.top)*900/r.height}
}
for(const type of ['keydown','pointerdown','pointerup','click','pointermove'] as const){
 frame.addEventListener(type,e=>{if(frame.classList.contains('device-lost')){e.stopImmediatePropagation();e.preventDefault()}},{capture:true})
}
frame.addEventListener('contextmenu',e=>{e.preventDefault();cancel()})
frame.addEventListener('dragstart',e=>e.preventDefault())
frame.addEventListener('pointerdown',e=>{
  if(!ready||lock)return
  nav.use('');sound.unlock()
  if(e.button!==0)return
  if(trial){e.preventDefault();concludeTiming();return}
  if(!combat()||queue.length||film)return
  const target=e.target as HTMLElement
  const card=target.closest<HTMLElement>('[data-hand]')
  const {x,y}=local(e)
  if(card){
    e.preventDefault()
    const i=Number(card.dataset.hand)
    if(selected===i){cancel();return}
    if(!select(i))return
    dragging={i,x,y,pointer:e.pointerId,drag:false}
    frame.setPointerCapture(e.pointerId)
  }else if(!target.closest('button')&&selected!=null){
    const p=cell(x,y)
    if(p>=0)play(selected,p);else cancel()
  }
})
frame.addEventListener('pointermove',e=>{
  if(nav.visible&&(e.movementX||e.movementY)){
    nav.use('');cursor=-1;delete frame.dataset.cursor;aim.querySelector('.aim-keys')?.remove()
  }
  const b=combat()
  if(!ready||!b||lock||trial||queue.length||film||nav.visible)return
  const {x,y}=local(e)
  stage.pointer.x=x/800-1;stage.pointer.y=y/450-1
  if(dragging&&e.pointerId===dragging.pointer){
    if(!dragging.drag&&Math.hypot(dragging.x-x,dragging.y-y)>9){
      dragging.drag=true
      ui.querySelector('[data-hand="'+dragging.i+'"]')?.classList.add('dragging')
      const ghost=document.createElement('div')
      ghost.innerHTML=cardArt(b.hand[dragging.i])
      const c=ghost.firstElementChild!
      c.classList.add('dragcopy');aim.appendChild(c)
    }
    const ghost=aim.querySelector<HTMLElement>('.dragcopy')
    if(ghost){ghost.hidden=cell(x,y)>=0;ghost.style.left=x+27+'px';ghost.style.top=y-37+'px'}
  }
  if(!dragging&&selected==null&&(e.target as HTMLElement).closest('.end')){
    if(hover!==-3){hover=-3;stage.aim(-1);aim.innerHTML=`<div class="readout">${enemyTip(b)}</div>`;fitTip()}
    return
  }
  const p=cell(x,y)
  aimAt(p)
})
frame.addEventListener('pointerup',e=>{
  if(!dragging||dragging.pointer!==e.pointerId)return
  const {i,drag}=dragging
  dragging=undefined
  if(frame.hasPointerCapture(e.pointerId))frame.releasePointerCapture(e.pointerId)
  if(!drag)return
  const {x,y}=local(e),p=cell(x,y)
  cancel()
  if(p>=0)play(i,p)
})
frame.addEventListener('pointercancel',cancel)
// A pointer can leave a letterboxed stage or the entire window without
// passing another cell. Retain keyboard focus and any captured drag.
function leaveBoard(){
  stage.pointer.x=stage.pointer.y=0
  if(ready&&!dragging&&!nav.visible&&!film&&!trial&&!lock&&!queue.length&&combat()&&hover!==-1)aimAt(-1)
}
frame.addEventListener('pointerleave',leaveBoard)
frame.addEventListener('click',e=>{
  if(!ready||lock||trial)return
  const hand=(e.target as HTMLElement).closest<HTMLElement>('[data-hand]')
  if(hand&&e.detail===0&&nav.visible){choice(Number(hand.dataset.hand));return}
  const el=(e.target as HTMLElement).closest<HTMLElement>('[data-do]')
  if(el&&!el.hasAttribute('disabled'))go(el.dataset.do!,el)
  else if((e.target as HTMLElement).classList.contains('veil'))close()
})
frame.addEventListener('input',e=>{
  const el=e.target as HTMLInputElement
  if(film){if(el.id==='scrub')tape('seek',Number(el.value));return}
  if(el.dataset.key==='seed'){pref.seed=el.value.replace(/\D/g,'').slice(0,10);el.value=pref.seed;return}
  const key=el.dataset.key as 'volume'|'music'|'ambience'|'sfx'
  if(['volume','music','ambience','sfx'].includes(key)){
    s.settings[key]=Number(el.value)/100;el.nextElementSibling!.textContent=el.value+'%'
    sound.apply();save()
  }
})
function field(p:number){
 const b=combat()
 if(!b||p<0||p>=49)return
 if(selected!=null&&selected!==STEP&&def(b.hand[selected]).aim==='self')p=hero(b).pos
 cursor=p
 frame.dataset.cursor=String(p)
 aimAt(p,true)
 let guide=aim.querySelector('.aim-keys')
 if(!guide){guide=document.createElement('div');guide.className='aim-keys';aim.appendChild(guide)}
 guide.textContent=(X(p)+1)+' 列 '+(Y(p)+1)+' 行　·　'+nav.hint(true)
}
function choice(i:number){
 const b=combat()
 if(!b)return
 if(i===selected){cancel();return}
 const prior=cursor
 if(!select(i))return
 const spots=legal(b,i)
 const first=spots.find(x=>at(b,x)&&hostile(at(b,x)!))
 field(spots.includes(prior)?prior:first??spots.find(p=>p===hero(b).pos)??spots[0])
}
function focusGrid(m:Command){
 const b=combat()!
 if(m==='accept'){
   if(selected!=null)play(selected,cursor)
   else cancel()
 }else if(m==='next'||m==='prev'){
   const ps=selected==null?b.units.filter(u=>u.hp).map(u=>u.pos):legal(b,selected)
   const n=ps.indexOf(cursor)
   if(ps.length)field(ps[n<0?0:(n+ps.length+(m==='next'?1:-1))%ps.length])
 }else field(xy(X(cursor)+Number(m==='right')-Number(m==='left'),Y(cursor)+Number(m==='down')-Number(m==='up')))
}
function back(){
 if(nav.editing){nav.finishEdit();return}
 if(nav.binding){nav.cancelBinding();return}
 if(film){tape('stopTape');return}
 if(queue.length){queue.pop();show(undefined,true);return}
 if(selected!=null||cursor!==-1){cancel();return}
 show('settings')
}
function drive(key:Command){
 if(!ready||lock||frame.classList.contains('device-lost'))return
 const pilot=ui.querySelector('.hand-pilot')
 if(pilot&&nav.controller)pilot.textContent=nav.hint()
 sound.unlock()
 if(trial){if(key==='accept')concludeTiming();return}
 if(key==='back'){back();return}
 if(nav.editing){
   if(key==='menu')nav.finishEdit(true)
   else if(['accept','prev','next','up','down','left','right'].includes(key))nav.move(key)
   return
 }
 if(film){
   if(key==='menu'){tape('stopTape');return}
   if(key==='step'||key==='surge'){tape(key==='step'?'prevStep':'nextStep');return}
   if(key==='ground'||key==='end'){tape(key==='ground'?'prevBattle':'nextBattle');return}
   nav.move(key);return
 }
 if(key==='menu'){if(queue.length)close();else show('settings');return}
 if(key==='help'){if(queue.at(-1)==='help')back();else show('help');return}
 if(!queue.length&&combat()){
   switch(key){
     case 'ground':veil=!veil;groundView();return
     case 'step':choice(STEP);return
     case 'end':advance('end');return
     case 'surge':advance('surge');return
     case 'history':show('history');return
     case 'board':if(cursor!==-1)cancel();else field(hero(combat()!).pos);return
   }
   if(cursor!==-1){focusGrid(key);return}
 }
 if(['up','down','left','right','prev','next','pageDown','pageUp','accept'].includes(key))nav.move(key)
}
window.addEventListener('keydown',e=>{
 if(!ready||lock||e.isComposing||frame.classList.contains('device-lost'))return
 if(e.code==='F11'){e.preventDefault();if(!e.repeat)full();return}
 if(e.ctrlKey||e.metaKey||e.altKey&&e.key!=='Alt')return
 sound.unlock()
 if(trial){e.preventDefault();if(!e.repeat&&(e.code==='Space'||e.key==='Enter'))concludeTiming();return}
 const el=e.target as HTMLElement
 if(el.matches('input[type="text"], input:not([type])')&&!['Escape','Tab','Enter','ArrowUp','ArrowDown'].includes(e.key))return
 nav.use('keys')
 if(film){
   if(el.id==='scrub'&&e.key.startsWith('Arrow'))return
   const action=({Escape:'stopTape',ArrowLeft:'prevStep',ArrowRight:'nextStep',Space:'runTape',PageDown:'nextBattle',PageUp:'prevBattle'} as Record<string,string>)[e.code]
   if(action){e.preventDefault();if(!e.repeat||e.key.startsWith('Arrow'))tape(action);return}
 }
 if(!film&&!queue.length){
    if(s.game?.stage==='defeat'&&e.code==='KeyR'){e.preventDefault();if(!e.repeat)again();return}
    const b=combat()
    if(b){
      if(e.key==='Alt'){e.preventDefault();held=true;groundView();return}
      if(/^[1-9]$/.test(e.key)){e.preventDefault();if(!e.repeat)choice(Number(e.key)-1);return}
      const action=({KeyL:'history',KeyE:'end',KeyQ:'surge',KeyG:'step',KeyZ:'board'} as Record<string,Command>)[e.code]
      if(action){e.preventDefault();if(!e.repeat)drive(action);return}
    }
 }
 const cmd=({Escape:'back',Tab:e.shiftKey?'prev':'next',Enter:'accept',NumpadEnter:'accept',Space:'accept',
   ArrowLeft:'left',ArrowUp:'up',ArrowDown:'down',ArrowRight:'right',PageUp:'pageUp',PageDown:'pageDown',F1:'help'} as Record<string,Command>)[e.code]
 if(cmd){
   e.preventDefault()
   if(!e.repeat||!['back','accept','help'].includes(cmd))drive(cmd)
 }
})
window.addEventListener('keyup',e=>{if(e.key==='Alt'){held=false;groundView()}})
window.addEventListener('blur',()=>{held=false;groundView();if(dragging)cancel();leaveBoard()})
const sprites=new Map<string,HTMLImageElement>()
async function prepareCards(ids:number[]){
 const urls=new Set([
  'orb','deck','life','frame0','frame1','frame2','gold','red','black','label','face0','face1','face2'
 ].map(p=>'props/'+p).concat(ids.map(c=>'card/'+c%100)))
 await Promise.all([...urls].map(async name=>{
   if(sprites.has(name))return
   const img=new Image()
   img.src='./'+name+'.webp';sprites.set(name,img)
   await img.decode()
 }))
}
window.addEventListener('wick-lost',()=>{
 if(ready&&!film)save()
 if(film?.running)tape('runTape')
 frame.classList.add('device-lost')
})
window.addEventListener('wick-restored',()=>{
 frame.classList.remove('device-lost')
 if(ready&&!lock&&(!film||!lastBlow)){paint(true);toast('画面已恢复 · 进度保留')}
})
window.wickDesktop?.notice(toast)
window.wickDesktop?.pause(()=>{
 if(!film&&!lock&&ready)save()
 if(film?.running)tape('runTape')
 if(sound.ctx?.state==='running')void sound.ctx.suspend()
 stage.app.stop()
})
window.wickDesktop?.awake(()=>{
 if(!ready)return
 if(sound.ctx?.state==='suspended')void sound.ctx.resume()
 if(combat())stage.app.start()
 toast('已续上灯火')
})
// WebGL is only one half of the first frame. The route SVG, HUD and
// enlarged hand each use different raster programs in the compositor.
// Prepare one of each under the loading screen without touching a live slot.
async function primeInterface(route:string,turn:string){
  const raster=()=>new Promise<void>(resolve=>{
    const limit=window.setTimeout(resolve,300) // a background tab may not receive rAF
    requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(limit);resolve()}))
  })
  try{
    for(const [id,markup] of [['route',route],['turn',turn],['card','<div class="hand">'+cardArt(classes[0].deck[0])+'</div>']]){
      standby.dataset.prime=id
      standby.innerHTML=markup
      await raster()
    }
    performance.mark('panels-ready')
  }finally{
    standby.replaceChildren()
    delete standby.dataset.prime
  }
}
async function init(){
  accessibility()
  const preview=newSave()
  start(preview,s.role,730)
  const route=mapScreen(preview,0)
  visit(preview,0)
  await Promise.all([stage.init(world),primeInterface(route,boardUI(preview)),sound.primeDevice(),
    prepareCards(classes.flatMap(c=>c.deck).concat(s.game?.deck??[])),
    document.fonts.load('40px Brush'),document.fonts.load('20px Song'),document.fonts.load('22px Title')])
  stage.prepare(preview.game!.battle!,s.settings.reduced,s.settings.fast)
  await stage.finishPrepare()
  paint();ready=true;get('loading').remove();nav.begin()
  if(s.game||notice)save()
  if(notice)toast(notice)
  if(await window.wickDesktop?.directory()==='WickboundSkies-Data')toast('备用灯卷位置 · 相邻目录 WickboundSkies-Data')
}
init().catch(e=>{console.error(e);get('loading').textContent='点灯失败 · '+String(e)})
