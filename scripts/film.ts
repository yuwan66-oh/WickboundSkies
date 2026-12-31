/** Capture live Edge compositing and the game's master Web Audio bus on the same
 * wall clock. There is no simulated state injection, music replacement or time skip. */
import {chromium} from 'playwright'
import {preview as server} from 'vite'
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {strict as assert} from 'node:assert'
import {act,bankValue,encode,hero,iso,king,label,STEP} from '../src/sim'
import {click,observe,report,scene,state} from './lab'
import {demoHard,demoMove} from './routes'
import {choose,pathFor,upgrade} from './strategy'
const dir=mkdtempSync(resolve('.tmp','capture-'))
const out=resolve('media')
mkdirSync(out,{recursive:true})
const sv=await server({preview:{host:'127.0.0.1',port:4279}})
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-timer-throttling']})
const page=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1})
const log=observe(page),client=await page.context().newCDPSession(page)
const seed=20261250,bot={rng:667},frames:number[]=[],chapters:Record<string,number>={}
const wait=(ms:number)=>page.waitForTimeout(ms)
const trail:unknown[]=[]
let recording=false
async function mark(name:string){
  const t=await page.evaluate(()=>performance.timeOrigin+performance.now())
  chapters[name]=t
  console.log(name,frames.length,Math.round((t-chapters.start)/1000)+'s')
}
async function endAudio(){
  const r=await page.evaluate(`(async()=>{
    const a=globalThis.__mixRecord
    const stopped=new Promise(done=>a.rec.addEventListener('stop',done,{once:true}))
    const end=performance.timeOrigin+performance.now()
    a.rec.stop()
    await stopped
    const data=await new Promise(done=>{
      const file=new FileReader()
      file.onload=()=>done(file.result.split(',')[1])
      file.readAsDataURL(new Blob(a.parts,{type:'audio/webm'}))
    })
    return {start:a.start,end,data}
  })()`) as {start:number;end:number;data:string}
  writeFileSync(dir+'/output.webm',Buffer.from(r.data,'base64'))
  return {start:r.start,end:r.end}
}
try{
 await page.goto(sv.resolvedUrls!.local[0])
 await scene(page,'hub')
 await page.locator('#loading').waitFor({state:'detached'})
 await page.evaluate(`(()=>{
   const original=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(...args){
     const value=original.apply(this,args)
     if(args[0] instanceof AudioDestinationNode){
       const tap=this.context.createMediaStreamDestination()
       original.call(this,tap)
       const rec=new MediaRecorder(tap.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
       const parts=[]
       rec.ondataavailable=ev=>{if(ev.data.size)parts.push(ev.data)}
       globalThis.__mixRecord={rec,parts,start:performance.timeOrigin+performance.now()}
       rec.start(500)
     }
     return value
   }
 })()`)
 await page.keyboard.press('Escape')
 await page.locator('[data-key="seed"]').fill(String(seed))
 await page.locator('button[data-key="calm"]').click()
 await click(page,'close')
 await page.mouse.move(720,530)
 client.on('Page.screencastFrame',evt=>{
    void client.send('Page.screencastFrameAck',{sessionId:evt.sessionId}).catch(()=>{})
    if(!recording)return
    const stamp=evt.metadata.timestamp?evt.metadata.timestamp*1000:Date.now()
    if(frames.length&&stamp-frames[frames.length-1]<20)return
    writeFileSync(dir+'/'+frames.length+'.jpg',Buffer.from(evt.data,'base64'))
    frames.push(stamp)
 })
 recording=true
 await client.send('Page.startScreencast',{format:'jpeg',quality:95,maxWidth:1600,maxHeight:900,everyNthFrame:1})
 await wait(420)
 await mark('start')
 await wait(1680)
 await click(page,'role',1)
 await wait(1650)
 await click(page,'start')
 await wait(940)
 let final=false
 for(let i=0;i<250;i++){
   const s=await state(page),r=s.game!
   const node=r.path.at(-1),b=r.battle
   if(r.stage==='map'){
     if(r.path.length===1&&r.pot){await click(page,'bank');await wait(1200)}
     const id=pathFor(r,demoHard(r))
     await click(page,'node',id)
     await wait(id===2||id===10?1470:765)
     await click(page,'enter')
     await scene(page,id===5?'rest':'battle')
     await mark('room'+id)
     await page.mouse.move(1367,472)
     await wait(id===10?1780:id===0?1190:870)
   }else if(r.stage==='battle'&&b){
     const d=demoMove(r,bot,false,true),boss=b.room==='boss',opening=b.turn===1&&b.node===0
     const before=structuredClone(s)
     const name=d.op==='play'?d.i===STEP?'踏步':label(b.hand[d.i]):d.op
     if(boss)await mark('boss'+b.history.length+'-'+name)
     if(d.op==='end'){
       await page.locator('.end').hover();await wait(355)
       await page.keyboard.press('e')
       await page.mouse.move(1360,516)
     }else if(d.op==='surge'){
       await click(page,'surge')
     }else{
       const p=iso(d.p)
       if(d.i===STEP){
         await click(page,'step')
         await page.mouse.move(p.x,p.y,{steps:10})
         await wait(290);await page.mouse.click(p.x,p.y)
       }else if(opening||boss){
         const c=page.locator('[data-hand="'+d.i+'"]')
         await c.hover()
         await wait(boss?445:575)
         await page.mouse.down()
         await page.mouse.move(p.x,p.y,{steps:18})
         await wait(boss?875:725)
         await page.mouse.up()
       }else{
         await page.keyboard.press(String(d.i+1))
         await wait(195)
         await page.mouse.move(p.x,p.y,{steps:8})
         await wait(268)
         await page.mouse.click(p.x,p.y)
       }
     }
     assert.ok(act(before,d.op,d.i,d.p))
     const actual=await state(page)
     assert.equal(encode(actual),encode(before),'Input mismatch '+name)
     trail.push({node,card:name,turn:b.turn,cell:d.p,hp:actual.game!.hp,king:king(actual.game!.battle!)?.hp,bankable:bankValue(actual.game!)})
     if(actual.game!.stage!=='battle'){
       await scene(page,actual.game!.stage)
       if(boss){assert.equal(b.turn,1);await mark('victory')}
       await wait(470)
     }else{
       const events=before.game!.battle!.effects
       const beats=Math.max(0,...events.map(e=>e.beats?.length||0))
       await wait(boss?Math.max(1110,beats*176+400):opening?Math.max(855,beats*176+290):Math.max(418,beats*145))
     }
   }else if(r.stage==='chest'){
     await click(page,'chest')
     await scene(page,'pick')
     await wait(415)
   }else if(r.stage==='pick'){
     const idx=choose(r,'tactician')
     await page.locator('[data-do="take"][data-i="'+idx+'"]').hover()
     await wait(r.jackpot?850:730)
     await click(page,'take',idx);await wait(511)
   }else if(r.stage==='rest'){
     await wait(480)
     await click(page,'upgrade')
     const idx=upgrade(r,'tactician')
     await page.locator('[data-do="service"][data-i="'+idx+'"]').hover()
     await wait(1080);await click(page,'service',idx)
     await wait(930);await click(page,'leave')
   }else{
     assert.equal(r.stage,'victory')
     await wait(1870)
     const sc=page.locator('.results-scroll')
     await sc.hover()
     for(let j=0;j<23;j++){await page.mouse.wheel(0,39);await wait(43)}
     await wait(1240)
     await click(page,'bank')
     await wait(1740)
     await mark('finish')
     final=true;break
   }
 }
 assert.ok(final)
 recording=false;await client.send('Page.stopScreencast')
 const sound=await endAudio()
 assert.deepEqual(log.errors,[]);assert.deepEqual(log.outside,[])
 const raw={dir,seed,sound,chapters,log,trail,frames}
 writeFileSync(dir+'/index.json',JSON.stringify(raw))
 writeFileSync(report+'/capture.json',JSON.stringify({dir,seed,sound,chapters,log,trail,frameCount:frames.length},null,2))
 console.log('capture',dir,frames.length,frames[0]-chapters.start,frames.at(-1)!-chapters.finish)
}catch(error){
 await page.screenshot({path:dir+'/failed.jpg'})
 console.log('capture failed',dir)
 throw error
}finally{
 await browser.close();await sv.close()
}
