/** Live Playwright input, in-engine audio and real, time-stamped compositor frames.
 * Each shot starts at a command from a replay accepted by the game's importer.
 * No seek, post-rendered effects or synthetic in-between images. */
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync,readFileSync,statSync,copyFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {tmp,launch,discard,inject} from './session'
import {info,report,state} from '../lab'
import {point,ready} from '../v1/ui'
import {camera,audioCapture,assemble} from '../v1/capture'
import {checkpoint,directory,subset,authoring,type Take} from './sequences'
import {perform,encode,classes,def} from '../../src/sim'

assert.ok(!process.argv.includes('--native'),'Capture the Web asset at exact 1080p')
const proof=process.argv.includes('--proof')
const base=resolve('media/v1.1'),folder=tmp('movie'),width=1920,height=1080
mkdirSync(base,{recursive:true})
const {index}=JSON.parse(readFileSync(directory+'/index.json','utf8')) as {index:Record<string,Take>}
const sections=proof?['cast-35','surge-1','rig-vane','seal-0']:[
 'surge-0','cast-0','cast-4','cast-6','cast-34','cast-9','cast-45','cast-84','aim-vane','cast-86','cast-85',
 'cast-2','aim-lantern','cast-11','cast-35','seal-1',
 'surge-1','cast-12','cast-13','cast-87','rig-kiln','cast-88','cast-17','cast-22','cast-23','cast-44','cast-77','cast-89','seal-0',
 'surge-2','cast-61','cast-65','cast-46','cast-80','cast-83','cast-90','cast-91','cast-26','cast-47','cast-71','cast-92','seal-2','seal-3']
const shortCut=['surge-0','cast-6','aim-vane','cast-35','surge-1','cast-22','cast-17','seal-0','surge-2','cast-65','cast-47','cast-92','seal-3']
if(!proof){
 assert.equal(sections.length,43)
 assert.equal(new Set(sections.map(k=>readFileSync(join(directory,k+'.json'),'utf8'))).size,43)
 assert.ok([...subset,...authoring].every(id=>sections.includes('cast-'+id)))
 assert.ok(shortCut.every(k=>sections.includes(k)))
}
const labels:Record<string,string>={'rig-kiln':'聚火炉 · 余焰','aim-lantern':'悬雷灯 · 借雨','aim-vane':'风车幡 · 转势','seal-0':'三钟尽碎','seal-1':'破护钟阵','seal-2':'千钧一击','seal-3':'烛龙绝杀'}
const sha=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex')
const {page,checks,end}=await launch(width,height)
const title='烬海悬灯 · 惊雷奇遇版'
const film=join(folder,'Ultimates.mp4')
const log:any={checks,headroomDb:3.8,utc:new Date().toISOString(),shots:[],labels,entry:sha('dist/index.html')}
const details=join(report,(proof?'film-proof':'film')+'.json')
const persist=()=>writeFileSync(details,JSON.stringify(log,null,2))
const parts:Awaited<ReturnType<Awaited<ReturnType<typeof camera>>['stop']>>[]=[]
async function shoot(key:string,take:number){
 const z=index[key],{cmd,s}=checkpoint(key)
 const role=classes[z.role].name,spell=key.startsWith('cast-')?def(z.id).name:''
 const name=role+' · '+(labels[key]??(key.startsWith('surge')?'极盛狂潮':spell||z.title))
 s.settings.fast=false;s.settings.reduced=false;s.settings.hideLesson=true
 // Keep audible room tone while foregrounding real impact, thunder and cuts.
 s.settings.volume=.84;s.settings.music=.52;s.settings.ambience=.46;s.settings.sfx=.94
 await inject(page,s)
 await page.mouse.move(49,300)
 await page.keyboard.press('Alt')
 await page.waitForFunction(()=>(window as any).__record?.tap.context.state==="running")
 await page.waitForTimeout(920)
 const [op,i=-1,p=-1]=cmd
 const scene=await camera(page,folder,key+'-'+take,width,height,'alac')
 await scene.mark(name)
 let done=false,at=0
 try{
   if(op==='play'){
     await page.keyboard.press(String(i+1))
     const spot=await point(page,p)
     await page.mouse.move(spot.x,spot.y,{steps:4})
     await page.locator('#aim .tip').waitFor()
     await page.waitForTimeout(key.startsWith('aim-')?845:430)
     at=await page.evaluate(()=>performance.timeOrigin+performance.now())
     await page.mouse.click(spot.x,spot.y)
   }else{
     if(op==='end')await page.locator('#ui [data-do=end]').hover()
     await page.waitForTimeout(op==='end'?548:142)
     at=await page.evaluate(()=>performance.timeOrigin+performance.now())
     await page.keyboard.press(op==='end'?'e':'q')
   }
   await page.waitForTimeout(op==='surge'?1350:key.startsWith('seal-')?1780:1370)
   assert.ok(perform(s,cmd))
   assert.equal(encode(await state(page)),encode(s))
   done=true
 }finally{
   const part=await scene.stop(done)
   const {file,...metrics}=part
   const impactOffset=(at-part.firstStamp)/1000
   const stamps:number[]=JSON.parse(readFileSync(join(folder,key+'-'+take+'-timing.json'),'utf8')).stamps
   const on=stamps.filter(t=>t>=at&&t<at+450)
   const maxGap=Math.max(0,...on.slice(1).map((t,i)=>t-on[i]))
   assert.ok(part.unique/part.frames>.64&&on.length>=8,key+' capture starved '+on.length+'/'+part.unique)
   log.shots.push({key,name,impactOffset,framesDuring450:on.length,maxGap,command:cmd,act:z.act,seed:z.seed,metrics})
   parts.push(part);persist()
   console.log(key,name,metrics.unique+'/'+metrics.frames,'burstFrames',on.length)
 }
}
try{
 await ready(page,'hub');log.device=await info(page)
 await page.addInitScript(audioCapture)
 for(const key of sections){
   for(let take=1;take<=3;take++){
     try{await shoot(key,take);break}
     catch(error){
       if(take===3||!/capture starved|录音时钟偏差/.test(String(error)))throw error
       console.log('Retake',key,take,String(error))
     }
   }
 }
 if(!proof)assert.ok(subset.every(id=>sections.includes('cast-'+id)))
 assert.deepEqual(checks,{errors:[],warnings:[],outside:[]})
 assert.ok(parts.every(z=>z.audioMode==='alac'))
 const media=assemble(folder,parts,film,{width,height,title})
 assert.equal(media.streams[0].codec_name,'h264')
 assert.equal(media.streams[1].codec_name,'aac')
 const verify=execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-i',film,'-map','0:v','-map','0:a','-f','null','-'],{windowsHide:true})
 assert.equal(verify.length,0)
 if(!proof){
   const subset=shortCut.map(k=>parts[sections.indexOf(k)])
   const sample=join(folder,'Highlights.mp4'),dest=join(base,'WickboundSkies-Highlights.mp4')
   const short=assemble(folder,subset,sample,{width,height,title:title+' · 三十秒'})
   execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-i',sample,'-map','0:v','-map','0:a','-f','null','-'],{windowsHide:true})
   const selected=shortCut.map(k=>log.shots[sections.indexOf(k)])
   copyFileSync(sample,dest)
   assert.equal(sha(sample),sha(dest))
   log.highlight={media:short,shots:selected,bytes:statSync(dest).size,sha256:sha(dest)}
   writeFileSync(join(report,'highlights.json'),JSON.stringify({...log.highlight,passed:true},null,2))
 }
 const dest=proof?resolve('.tmp/v11/sample-film.mp4'):join(base,'WickboundSkies-Ultimates.mp4')
 copyFileSync(film,dest)
 assert.equal(sha(dest),sha(film))
 const total=(k:'unique'|'frames'|'observed')=>parts.reduce((n,p)=>n+p[k],0)
 Object.assign(log,{media,sha256:sha(film),bytes:statSync(dest).size,unique:total('unique'),frames:total('frames'),received:total('observed'),passed:true})
 console.log('PASS',dest,log.frames,log.unique,media.format.duration)
}finally{persist();await end();discard(folder)}
