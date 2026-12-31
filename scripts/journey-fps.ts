import {chromium,_electron,type Page} from 'playwright'
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {preview as server} from 'vite'
import {report,observe,scene,click,pathExe,state,info} from './lab'
import {act,encode,STEP,route} from '../src/sim'
import {demoHard,demoMove} from './routes'
import {choose,pathFor,upgrade} from './strategy'
import {coords} from './motion'

/** One full, non-speedrun lamp trip, sampled from first draw until each room
 * closes. No snapshots during the measurement. Include board rebuilds, all
 * effects, enemy animations, phase two and the end-of-fight lock. Report the
 * slowest interval too, not just the total average. */
async function instrument(p:Page){
 await p.evaluate(`(()=>{
  const frame=document.getElementById('frame')
  const gl=document.querySelector('canvas').getContext('webgl2')
  const actual=gl.drawElements
  let count=0,clickAt=0,active,prior=0
  window.wickSamples=[]
  gl.drawElements=function(...args){count++;return actual.apply(this,args)}
  frame.addEventListener('click',e=>{if(e.target.closest('[data-do="enter"]'))clickAt=performance.now()},true)
  function tick(t){
    if(frame.dataset.scene==='battle'){
      if(count){
        if(!active){
          active={fromClick:performance.now()-clickAt,frames:0,calls:0,intervals:[]}
          window.wickSamples.push(active)
        }else active.intervals.push(+(t-prior).toFixed(2))
        active.frames++;active.calls+=count;prior=t
      }
    }else active=null
    count=0;requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
 })()`)
}
function stats(intervals:number[]){
 const time=intervals.reduce((a,x)=>a+x,0)
 const a=intervals.slice().sort((x,y)=>x-y)
 const round=(v:number)=>+v.toFixed(2)
 return {seconds:+(time/1000).toFixed(3),intervals:a.length,fps:round(a.length*1000/time),
  p95:a[Math.floor(a.length*.95)],p99:a[Math.floor(a.length*.99)],maximum:a.at(-1),over33:a.filter(x=>x>33.34).length}
}
type Section={fromClick:number;frames:number;calls:number;intervals:number[]}
async function play(p:Page,isNative:boolean,url:string){
 const log=observe(p)
 if(!isNative)await p.goto(url)
 await scene(p,'hub')
 await p.waitForSelector('#loading',{state:'detached'})
 const env=await info(p)
 await instrument(p)
 await click(p,'role',1);await p.keyboard.press('Escape')
 await p.locator('[data-key="seed"]').fill('20261250')
 await p.locator('button[data-key="calm"]').click()
 await click(p,'close');await click(p,'start')
 const rooms:string[]=[],bot={rng:667}
 for(let i=0;i<150;i++){
   const s=await state(p),r=s.game!
   if(r.stage==='map'){
     if(r.path.length===1&&r.pot)await click(p,'bank')
     const id=pathFor(r,demoHard(r))
     await click(p,'node',id);await click(p,'enter')
     if(id!==5){
       rooms.push(route[id].name)
       console.log(isNative?'Desktop':'Edge',route[id].name)
       await scene(p,'battle');await p.waitForTimeout(670)
     }
   }else if(r.stage==='chest'){
     await click(p,'chest');await scene(p,'pick')
   }else if(r.stage==='pick')await click(p,'take',choose(r,'tactician'))
   else if(r.stage==='rest'){
     await click(p,'upgrade');await click(p,'service',upgrade(r,'tactician'));await click(p,'leave')
   }else if(r.stage==='battle'){
     const b=r.battle!,d=demoMove(r,bot,false,false)
     if(d.op==='end'){
       await p.locator('[data-do="end"]').hover()
       await p.waitForTimeout(260);await p.keyboard.press('e')
     }else if(d.op==='surge')await p.keyboard.press('q')
     else{
       const q=await coords(p,d.p)
       if(d.i===STEP)await p.keyboard.press('g')
       else{
          const area=await p.locator('[data-hand="'+d.i+'"]').boundingBox()
          assert.ok(area)
          await p.mouse.move(area.x+area.width*.5,area.y+area.height*.5)
          await p.waitForTimeout(120);await p.mouse.down()
       }
       await p.mouse.move(q.x,q.y,{steps:10})
       await p.waitForTimeout(115)
       if(d.i===STEP)await p.mouse.click(q.x,q.y)
       else await p.mouse.up()
     }
     assert.ok(act(s,d.op,d.i,d.p))
     assert.equal(encode(await state(p)),encode(s))
     if(r.stage!=='battle')await scene(p,r.stage)
     else await p.waitForTimeout(Math.max(b.room==='boss'?600:370,...b.effects.map(e=>(e.beats?.length||0)*177+80)))
   }else break
 }
 const final=(await state(p)).game!
 assert.equal(final.stage,'victory')
 const base=JSON.parse(readFileSync(report+'/play.json','utf8')).lamp
 assert.deepEqual(final.stats,base.stats)
 assert.deepEqual(final.path,base.route)
 assert.equal(final.hp,base.hp)
 assert.deepEqual(log.errors,[]);assert.deepEqual(log.outside,[])
 const samples=await p.evaluate('window.wickSamples') as Section[]
 assert.equal(samples.length,6)
 const records=samples.map((s,i)=>({room:rooms[i],firstFrameMs:+s.fromClick.toFixed(1),frames:s.frames,calls:s.calls,...stats(s.intervals)}))
 const overall=stats(samples.flatMap(s=>s.intervals))
 console.table(records);console.log(overall)
 return {log,env,stats:final.stats,records,overall,intervalsMs:samples.map(s=>s.intervals)}
}
mkdirSync('.tmp',{recursive:true})
const native=process.argv.includes('--native')
const session=await (async()=>{
 if(native){
   const shell=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp','journey-'))],timeout:30000})
   try{return await play(await shell.firstWindow({timeout:15000}),true,'')}
   finally{await shell.close()}
 }
 const sv=await server({preview:{host:'127.0.0.1',port:4266}})
 const browser=await chromium.launch({headless:true,channel:'msedge'})
 try{return await play(await browser.newPage({viewport:{width:1600,height:900}}),false,sv.resolvedUrls!.local[0])}
 finally{await browser.close();await sv.close()}
})()
const passed=session.overall.fps>=60&&session.records.every(x=>x.fps>=60)
writeFileSync(report+'/journey-fps-'+(native?'desktop':'web')+'.json',JSON.stringify({...session,passed},null,2))
assert.ok(passed)
