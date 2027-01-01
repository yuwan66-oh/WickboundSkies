/** Display-only tests use canonical replay-verified snapshots. Full campaign
 * checks are separate and never write to public storage from the driver. */
import {chromium,_electron,type Page,type Browser,type ElectronApplication} from 'playwright'
import {preview} from 'vite'
import {tmp,discard} from '../v11/session'
import {writeFileSync,readFileSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {strict as check} from 'node:assert'
import {click,observe,info,report,snap,pathExe,state} from '../lab'
import {SAVE_KEY,encode,hero,STEP,legal,at,hostile,type Save} from '../../src/sim'
import {fixtureData,withSettings} from './fixtures'
import {ready,point} from './ui'

const argv=process.argv.slice(2),native=argv.includes('--native'),dev=argv.includes('--dev'),quick=argv.includes('--quick')
const group=(native?'native':dev?'dev':'web')+'-display'+(quick?'-pilot':'')
const dpr=Number(argv.find(v=>v.startsWith('--scale='))?.slice(8)||0)
const asar=native?createHash('sha256').update(readFileSync(resolve(pathExe,'../resources/app.asar'))).digest('hex'):''
const name=group+(dpr?'-'+dpr*100:'')
const shapes=[
 [1280,720,1],[1280,800,1],[2560,1080,1],[1536,864,1.25],
 [1280,720,1.5],[1097,617,1.75],[960,540,2],[1720,720,2],[1920,1080,1]
]
const candidate=quick?[0,2,6]:Array.from(shapes.keys())
if((native||dev)&&!dpr){
 const samples:any[]=[],failures:any[]=[],images:string[]=[],observed:any[]=[],devices=[]
 let fixtures,controls=0,cards=0
 for(const ratio of new Set(candidate.map(i=>shapes[i][2]))){
   const path=report+'/'+group+'-'+ratio*100+'.json'
   const prior=argv.includes('--resume')&&existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null
   if(!prior?.passed||prior.asar!==asar){
     console.log('DPR',ratio)
     const child=spawnSync(process.execPath,['--import','tsx','scripts/v1/display.ts',...argv,'--scale='+ratio],{stdio:'inherit',windowsHide:true})
     if(child.status!==0)throw child.error||Error('桌面缩放失败 '+ratio)
   }
   const clip=JSON.parse(readFileSync(path,'utf8'))
   check.ok(clip.passed&&clip.device.dpr===ratio&&clip.asar===asar)
   check.deepEqual(clip.o.errors,[]);check.deepEqual(clip.o.outside,[])
   for(const row of clip.samples)check.deepEqual(row.viewport,shapes[row.index])
   for(const index of candidate.filter(i=>shapes[i][2]===ratio)){
      for(const label of Object.keys(clip.fixtures))for(const size of quick?[2]:[0,1,2])
       check.ok(clip.samples.some((a:any)=>a.label===label&&a.index===index&&a.font===size))
   }
   if(fixtures)check.deepEqual(fixtures,clip.fixtures)
   fixtures=clip.fixtures
   controls+=clip.controls;cards+=clip.cards
   samples.push(...clip.samples);failures.push(...clip.failures);images.push(...clip.images)
   observed.push(clip.o);devices.push(clip.device)
 }
 const o={errors:observed.flatMap(x=>x.errors),outside:observed.flatMap(x=>x.outside),warnings:observed.flatMap(x=>x.warnings)}
 const joined={name,asar,o,shapes,samples,views:samples.length,failures,images,fixtures,controls,cards,devices,capture:'Electron force-device-scale-factor per process, CDP logical viewport, assert actual measured DPR for every view',passed:true}
 writeFileSync(report+'/'+name+'.json',JSON.stringify(joined,null,2))
 console.log('全部桌面',devices.length,samples.length,controls,cards)
 process.exit(0)
}
const cases=[...fixtureData()],profile=native||dev?tmp('layout'):''
const indices=candidate.filter(i=>!dpr||shapes[i][2]===dpr),base=indices[0]
let page:Page,app:ElectronApplication|Browser,sv:Awaited<ReturnType<typeof preview>>|undefined
if(native||dev){
 app=await _electron.launch({...(native?{executablePath:pathExe}:{}),args:['--force-device-scale-factor='+dpr,'--user-data-dir='+profile,...(dev?[resolve('.')]:[])]})
 page=await app.firstWindow()
}else{
 sv=await preview({preview:{port:4236,host:'127.0.0.1'}})
 app=await chromium.launch({channel:'msedge',headless:true})
 page=await app.newPage({viewport:{width:1280,height:720}})
}
const o=observe(page)
const rec:any={name,asar,o,shapes,samples:[],failures:[],images:[],fixtures:{},capture:'CDP device metrics, CSS viewport and DPR measured per render'}
const cdp=await page.context().newCDPSession(page)
const checkDOM=`(()=>{
 const failures=[],hits=[],label=el=>(el.dataset.do||el.dataset.key||el.className)+' '+(el.dataset.i??el.dataset.hand??'')
 const bounds=el=>el.getBoundingClientRect()
 const frame=document.querySelector('#frame'),a=bounds(frame)
 const check=(el,kind)=>{
   const b=bounds(el)
   if(b.width<1||getComputedStyle(el).visibility==='hidden')return
   if(b.left<a.left-2||b.right>a.right+2||b.top<a.top-2||b.bottom>a.bottom+2){
     failures.push([kind+' overflow',label(el),...[b.x,b.y,b.right,b.bottom].map(Math.round)])
   }
 }
 const overlay=document.querySelector('#modal:not(:empty)')
 const area=overlay||document.querySelector('#ui')
 if(Math.abs(a.x-innerWidth/2+a.width/2)>2||Math.abs(a.y-innerHeight/2+a.height/2)>2)failures.push('center')
 if(a.left<-1||a.right>innerWidth+1||a.top<-1||a.bottom>innerHeight+1)failures.push('frame')
 if(!overlay){
   for(const box of area.querySelectorAll('.boss-info,.roomname,.profile,.route-info,.combo,.lesson,.end-reward,.incoming,.stake,.character,.tagpicker,.predictions,.program,.lodge,.journey-type,.rite,.reward-relic,.atlas-label,.top .bar,.vault,.pass,.hand-pilot,.wonder-room article,.wonder-money,.wonder-earn,.compact-choice'))check(box,'scene')
   for(const box of document.querySelectorAll('.tip,.aim-keys,.calculation'))check(box,'preview')
 }else{
   check(overlay.firstElementChild.firstElementChild,'dialog')
   const pane=overlay.querySelector('.contents')
   if(pane&&pane.scrollWidth>pane.clientWidth+2)failures.push(['horizontal scroll',pane.scrollWidth,pane.clientWidth])
 }
 const cards=area.querySelectorAll('.card')
 for(const c of cards){
    if(!c.getClientRects().length)continue
    const p=c.querySelector('p'),t=c.querySelector('.card-tags')
    if(t&&p&&p.offsetTop+p.offsetHeight>t.offsetTop+1)failures.push(['card text',Number(c.dataset.code),p.offsetTop+p.offsetHeight,t.offsetTop])
 }
 for(const e of area.querySelectorAll('button:enabled:not([tabindex="-1"]),input:enabled:not([hidden])')){
    const b=bounds(e)
    if(!b.width||getComputedStyle(e).visibility==='hidden')continue
    const pane=e.closest('.contents,.goods,.results-scroll')
    if(pane){
       const clip=bounds(pane)
       if(b.top<clip.top+1||b.bottom>clip.bottom-1)continue
       if(pane.querySelector('.tabs')&&!e.closest('.tabs')&&b.top<bounds(pane.querySelector('.tabs')).bottom)continue
    }
    if(!e.closest('.hand'))check(e,'control')
    if(e.closest('.hand')&&frame.dataset.cursor)continue
    let hit=0
    for(const u of [.1,.25,.5,.75,.9])for(const v of [.2,.49,.75]){
       const element=document.elementFromPoint(b.x+b.width*u,b.y+b.height*v)
       if(e.contains(element))hit++
    }
    if(!hit)failures.push(['covered',label(e),b.width,b.height])
    hits.push(hit)
 }
 const overlap=(sa,sb)=>{
   const a=document.querySelector(sa),b=document.querySelector(sb)
   if(!a||!b||!a.offsetWidth||!b.offsetWidth||getComputedStyle(a).visibility==='hidden'||getComputedStyle(b).visibility==='hidden')return
   const p=bounds(a),q=bounds(b)
   if(Math.min(p.right,q.right)-Math.max(p.left,q.left)>2&&Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top)>2)
     failures.push(['overlap',sa,sb])
 }
 if(!overlay){
   overlap('.tip:not(.left)','.boss-info')
   overlap('.lesson','.boss-info')
   overlap('.route-go','.bank-line')
   overlap('.choice','.bank-line')
   overlap('.choice','.pick-other')
   overlap('.end-tools','.end-reward')
   overlap('.top .bar','.roomname')
   overlap('.hand-pilot','.step')
   overlap('.aim-keys','.step')
   overlap('.stake','.end')
   overlap('.character','.brush-btn')
   overlap('.wonder-money','.compact-choice')
   overlap('.wonder-earn','.wonder-room .red-btn')
   overlap('.wonder-money','.wonder-earn')
 }
 return {failures,viewport:[innerWidth,innerHeight,devicePixelRatio],frame:[a.left,a.top,a.width,a.height],hits:hits.length,cards:cards.length,min:Math.min(...hits,15)}
})()`
const inspect=async(label:string,font:number,index:number,image=false)=>{
 const probe=await page.evaluate(checkDOM) as any
 const row={label,font,index,...probe}
 rec.samples.push(row)
 if(probe.failures.length){
    rec.failures.push(row)
    if(rec.failures.length<9)console.error(label,font,index,JSON.stringify(probe.failures).slice(0,400))
 }
 check.deepEqual(probe.viewport,shapes[index])
 if(image||probe.failures.length&&rec.failures.length<=4){
   const key=group+'-'+label+'-'+font+'-'+index
   await snap(page,key,130);rec.images.push(key)
 }
}
const resize=async(i:number)=>{
 const [width,height,deviceScaleFactor]=shapes[i]
 await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false})
 await page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
}
const restore=async(s:Save,font:0|1|2)=>{
  const data=withSettings(s,{font,reduced:true,patterns:font>0})
  await page.evaluate(([key,data])=>localStorage.setItem(key,data),[SAVE_KEY,data])
  await page.reload({waitUntil:'domcontentloaded'})
  await ready(page,s.game?.stage??'hub')
  await page.evaluate('Promise.all([document.fonts.ready,...Array.from(document.images,i=>i.decode())])')
  check.equal(encode(await state(page)),data)
}
try{
 if(sv){
   const response=await page.goto(sv.resolvedUrls!.local[0])
   check.ok(response && response.ok())
   const body=await response.body()
   check.ok(body.equals(readFileSync('dist/index.html')),'The browser must display the packaged index')
   rec.web=createHash('sha256').update(body).digest('hex')
 }
 await ready(page,'hub')
 rec.device=await info(page)
 if(dpr)check.equal(rec.device.dpr,dpr)
 for(const [label,s] of cases){
   rec.fixtures[label]={stage:s.game?.stage??'hub',seed:s.game?.seed,step:s.game?.actions?.length,node:s.game?.path.at(-1),act:s.game?.act,hand:s.game?.battle?.hand.length}
   console.log(label)
   for(const font of quick?[2] as const:[0,1,2] as const){
    await resize(base)
    await restore(s,font)
    for(const index of indices){
      if(index!==base)await resize(index)
      const proof=(font===2&&index===0&&['nine','mirror','four','pick','market','victory','tale-0','tale-2','tale-done'].includes(label))
          ||(font===0&&index===2&&['hub','boss-2','boss-3'].includes(label))
          ||(font===1&&index===1&&['boss-1','map-3','inn-1'].includes(label))
          ||(font===2&&index===6&&['boss-2','sigil'].includes(label))
          ||(font===0&&index===7&&['map-2','boss-3'].includes(label))
      await inspect(label,font,index,proof)
    }
    await resize(base)
    if(label==='tier10'){
       await click(page,'trials')
       await inspect('panel-tier10',font,base,font===2)
       await click(page,'close')
    }
    if(label==='hub'){
      for(const action of ['settings','trials','contracts','badges','book','journal','modes','forge','help','loadout','slots','share']){
        await click(page,action)
        await inspect('panel-'+action,font,base)
        if(action==='settings'){
           await click(page,'controls');await inspect('panel-controls',font,base,font===2)
        }
        if(action==='book'){
          for(const [id,name] of ['cards','relics','devices','theatre'].entries()){
            if(!id)continue
            await click(page,'tab',id)
            await inspect('panel-'+name,font,base,font===2)
          }
        }
        await click(page,'close')
      }
    }
    if(label==='market'){
      await click(page,'offer',1);await inspect('buy',font,base)
      await click(page,'offer',2);await inspect('blind',font,base)
    }
    if(['boss-1','boss-2','rain','boss-3','mirror','sigil','nine'].includes(label)){
       const b=s.game!.battle!
       for(const i of b.hand.keys()){
          if(!legal(b,i).length)continue
          await page.keyboard.press(String(i+1))
          await inspect(label+'-aim'+i,font,base)
          await page.keyboard.press('Escape')
       }
       await page.keyboard.press('l');await inspect('history-'+label,font,base)
       await page.keyboard.press('Escape')
    }
   }
 }
 rec.views=rec.samples.length
 rec.controls=rec.samples.reduce((sum:number,r:any)=>r.hits+sum,0)
 rec.cards=rec.samples.reduce((sum:number,r:any)=>r.cards+sum,0)
 console.log('显示',rec.views,'控件',rec.controls,'卡面',rec.cards,'异常',rec.failures.length)
 check.equal(rec.failures.length,0)
 check.deepEqual(o.errors,[]);check.deepEqual(o.outside,[])
 rec.passed=true
}finally{
 writeFileSync(report+'/'+name+'.json',JSON.stringify(rec,null,2))
 await app.close()
 await sv?.close();if(profile)discard(profile)
}
