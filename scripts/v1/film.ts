/** Two local recordings of the packaged Web client. The full run starts
 * from an empty profile. The reel uses only the game's import command to cue
 * verified checkpoints and real input after each cut. Video is piped to H.264.
 */
import {chromium,type Page} from 'playwright'
import {preview} from 'vite'
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {click,observe,report,state,info,snap} from '../lab'
import {sync,point,ready,send} from './ui'
import {Reel,importReel,perform,begin,encode,verifiedBackup,newSave,share,classes,STEP,hero,king,type Save,type Command} from '../../src/sim'
import {camera,audioCapture,assemble} from './capture'
const flags=process.argv.slice(2)
const trial=flags.includes('--trial'),full=flags.includes('--full')
const slug=trial?'camera-test':full?'FullRun':'Highlights'
const temp=mkdtempSync(resolve('.tmp/v1','film-'+slug+'-'))
const processed=resolve('media/v1.0')
mkdirSync(processed,{recursive:true})
const dest=trial?join(temp,'small.mp4'):join(processed,'WickboundSkies-'+slug+'.mp4')
if(existsSync(dest))throw Error('录像已存在，请先归档')
const source='releases/v1.0/WickboundSkies-Web/dist'
const sv=await preview({build:{outDir:source},preview:{host:'127.0.0.1',port:4265}})
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']})
const log:any={source,slug,temp,clips:[],errors:[],passed:false,realInputs:0,drags:0,previews:0}
const parts:Awaited<ReturnType<Awaited<ReturnType<typeof camera>>['stop']>>[]=[]
const destJson=report+'/film-'+slug+'.json'
const save=()=>writeFileSync(destJson,JSON.stringify(log,null,2))
const slash=(f:string)=>f.replaceAll('\\','/')
const checksum=(f:string)=>createHash('sha256').update(readFileSync(f)).digest('hex')
type Segment=[string,number,number,string]
const load=(key:string)=>new Reel(importReel(readFileSync(report+'/replays/'+key+'.json','utf8'))!)
const film:Segment[]=trial?[['high-voltage',134,137,'雨市 · 三钟尽碎']]:full?[['story-2',0,load('story-2').length,'篆阵师 · 从营地到结局']]:[
 ['story-2',0,6,'提灯出发 · 笔锋引阵'],
 ['duel',83,87,'逆流天阶 · 破钟座'],
 ['high-voltage',131,137,'倒悬雨市 · 一雷三钟'],
 ['duel',262,268,'烛龙归墟 · 镜影换招'],
 ['signature-2',249,254,'篆阵师 · 以身引阵'],
 ['signature-0',264,268,'御风客 · 连携万钧'],
 ['signature-1',227,230,'提灯使 · 倾油燎原'],
 ['breakthrough',225,229,'赤羽燎原 · 一击跨阶']
]
async function section([key,from,to,title]:Segment,part:number){
 const page=await browser.newPage({viewport:{width:1600,height:900}})
 const observed=observe(page)
 page.setDefaultTimeout(15000)
 await page.addInitScript(audioCapture)
 const q=load(key)
 const entry=q.rec.entry
 const trace:any={title,key,from,to,seed:entry.seed,role:entry.role,code:share(entry),observed,actions:[]}
 log.clips.push(trace)
 assert.ok(from>=0&&from<to&&to<=q.length)
 await page.goto(sv.resolvedUrls!.local[0]);await ready(page,'hub')
 log.device??=await info(page)
 const wait=(ms:number)=>page.waitForTimeout(ms)
 const inspect=async()=>await page.evaluate(()=>({now:performance.now(),ready:document.querySelector('#frame')?.getAttribute('data-scene'),text:document.querySelector('.tip')?.textContent,tab:document.visibilityState}))
 const snapAt=async(label:string)=>{if(!trial&&!full)await snap(page,label,50)}
 let s:Save
 if(!from){
   await click(page,'settings')
   await page.locator('input[data-key=seed]').fill(String(entry.seed))
   await page.locator('button[data-key=calm]').click()
   if(full)await page.locator('button[data-key=fast]').click()
   await click(page,'close')
   await click(page,'role',0)
   s=await state(page)
 }else{
   const checkpoint=newSave()
   checkpoint.settings.calm=true
   assert.ok(begin(checkpoint,entry))
   for(const cmd of q.rec.actions.slice(0,from))assert.ok(perform(checkpoint,cmd))
   const raw=encode(checkpoint)
   assert.ok(verifiedBackup(raw))
   await click(page,'slots')
   const chooser=page.waitForEvent('filechooser')
   await click(page,'importSave')
   await (await chooser).setFiles({name:'Wickbound-film.json',mimeType:'application/json',buffer:Buffer.from(raw)})
   await page.locator('#modal .panel').waitFor({state:'detached'})
   await ready(page,checkpoint.game!.stage)
   s=await state(page)
   assert.equal(encode(s),encode({...checkpoint,slot:1}))
   trace.checkpoint=checksum(report+'/replays/'+key+'.json')
 }
 await page.mouse.move(1372,512)
 await wait(950)
 const cam=await camera(page,temp,String(part))
 let complete=false
 try{
   await cam.mark(title)
   if(!from){
      await wait(1500)
      await click(page,'role',1);await wait(1450)
      await click(page,'role',entry.role);await page.mouse.move(505,602);await wait(1970)
      await click(page,'start');await ready(page,'map')
      s=await state(page)
      assert.deepEqual(s.game!.entry,entry)
      await wait(1180)
   }else await wait(970)
   const r=s.game!
   const special=async(w:Page,obj:Save,cmd:Command)=>{
     const [op,a=-1,p=-1]=cmd
     if(op==='play'){
       const tx=await point(w,p)
       const drag=!full&&a!==STEP
       if(drag){
         const card=w.locator('#ui .hand [data-hand="'+a+'"]')
         const start=await card.evaluate(el=>{
           const b=el.getBoundingClientRect()
           for(let j=0;j<13;j++){
             const x=b.left+b.width*(.33+((j%2?1:-1)*Math.ceil(j/2))*.04),y=b.top+.57*b.height
             if(document.elementFromPoint(x,y)?.closest('[data-hand]')===el)return {x,y}
           }
           throw Error('无法选择卡牌')
         })
         await w.mouse.move(start.x,start.y)
         await wait(295)
         await w.mouse.down()
         await w.mouse.move(tx.x,tx.y,{steps:9})
         log.drags++
       }else{
          await w.keyboard.press(a===STEP?'g':String(a+1))
          await w.mouse.move(tx.x,tx.y,{steps:full?2:6})
       }
       const tip=w.locator('.tip')
       await tip.waitFor()
       const caption=await tip.textContent()
       assert.ok(caption?.includes('预计伤害'),caption||'未显示伤害')
       trace.actions.at(-1).preview=caption
       log.previews++
       const peak=trace.actions.at(-1).step===to
       await wait(full?obj.game!.battle?.room==='boss'?480:230:peak?1160:520)
       if(peak)await snapAt('40-'+key+'-'+from+'-aim')
       if(drag)await w.mouse.up()
       else await w.mouse.click(tx.x,tx.y)
     }else if(op==='visit'){
        await click(w,'node',a)
        await wait(full?a===10?900:315:1050)
        await click(w,'enter',a)
     }else if(op==='end'){
        if(!full){
           await w.locator('#ui [data-do=end]').hover()
           await wait(510)
        }
        await w.keyboard.press('e')
     }else await send(w,obj,cmd)
     await w.mouse.move(1499,514)
   }
   for(let i=from;i<to;i++){
     const cmd=q.rec.actions[i]
     const before=r.stage
     const starting=cmd[0]==='visit'&&cmd[1]===0
     const boss=cmd[0]==='visit'&&cmd[1]===10
     if(full&&(starting||boss||before==='inn'||cmd[0]==='bank'))await cam.mark((before==='inn'?'驿站 · ':cmd[0]==='bank'?'烬海长明 · ':'')+q.captions[i+1])
     const previous=await inspect()
     assert.equal(previous.tab,'visible')
     trace.actions.push({step:i+1,at:previous.now,cmd,before,text:q.captions[i+1]})
     await sync(page,s,cmd,special)
     log.realInputs++
     const b=r.battle
     const beats=Math.max(0,...(b?.effects??[]).map(e=>e.beats?.length||0))
     const waiting=r.stage==='battle'?(boss?1660:cmd[0]==='end'?1100:cmd[0]==='surge'?1160:Math.max(620,beats*165+220)):r.stage==='inn'?2260:r.stage==='victory'?2600:910
     const delay=full?r.stage==='battle'?(boss?1030:cmd[0]==='end'?485:Math.max(250,beats*74)):r.stage==='victory'?2100:r.stage==='inn'?1540:430:waiting
     trace.actions.at(-1).after={act:r.act,stage:r.stage,hp:r.hp,turn:b?.turn,boss:b&&king(b)?.hp,beats}
     if(i===to-1&&!full&&r.stage==='battle'){
       await wait(Math.max(0,(beats-1)*176+170))
       await snapAt('41-'+key+'-'+from+'-hit')
     }
     await wait(delay)
     if(i%30===0){console.log('step',i+1,r.stage,r.hp);save()}
   }
   if(full){
     assert.equal(r.stage,'victory')
     assert.equal(r.stats.bosses,3)
     assert.ok(!r.pot&&r.saved>0)
     await click(page,'deck');await wait(3100);await click(page,'close')
     await wait(2450)
   }else if(part===film.length-1)await wait(1900)
   trace.ending={stage:r.stage,act:r.act,hp:r.hp,turns:r.stats.turns,steps:r.actions!.length,bosses:r.stats.bosses,saved:r.saved}
   assert.deepEqual(observed.errors,[]);assert.deepEqual(observed.outside,[])
   complete=true
 }finally{
    if(!complete){
       await snap(page,'film-diagnostic',40).catch(()=>{})
       console.log('中断在',trace.title,trace.actions.at(-1),observed)
    }
    if(complete){
      const part=await cam.stop()
      trace.camera=part
      parts.push(part)
    }else await cam.stop(false).catch(()=>{})
    await page.close()
    save()
 }
}
try{
 for(const [i,item] of film.entries())await section(item,i)
 log.media=assemble(temp,parts,dest)
 log.file=slash(dest)
 log.sha256=checksum(dest);log.passed=true
 console.log(slug,log.realInputs,log.drags,log.previews,log.media.format)
}finally{
 save()
 await browser.close();await sv.close()
}
