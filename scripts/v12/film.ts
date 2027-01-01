/** Captured by playing the same legal records used by the comparison.
 * Audio is tapped from the game's master bus, with no additional tracks.
 * No seek, gameplay clock replacement, interpolated motion or painted HUD.
 */
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,statSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {camera,audioCapture,assemble} from '../v1/capture'
import {launch,native,inject,record,tmp,discard} from '../v11/session'
import {point,ready} from '../v1/ui'
import {state,info} from '../lab'
import {perform,encode,hero,legal,STEP,incoming,type Command} from '../../src/sim'
import {selectCard} from './controls'
import {restore,takes,digest} from './frames'

assert.ok(!native,'Use a 1920 × 1080 web viewport.')
const items=takes()
const sequence=[
 ['wen-zhong-idle','问钟台 · 云雾拂阶'],
 ['step','踏步 · 一步避锋'],
 ['wen-zhong-drag','南风引 · 借力'],
 ['wen-zhong-ultimate','贯日 · 一剑过坛'],
 ['chen-zhong-idle','沉钟殿 · 日蚀'],
 ['vision','透视 · 落点尽现'],
 ['chen-zhong-ultimate','天命轮 · 破阵'],
 ['yu-jie-idle','倒悬雨市 · 檐下水光'],
 ['rainfront','雨线过街 · 两岸相连'],
 ['sigils','符印 · 朱砂落石'],
 ['lantern','悬雷灯 · 引雷诀'],
 ['yu-jie-ultimate','万钧临 · 一雷穿钟'],
 ['gui-xu-danger','烛龙归墟 · 紫金镜影'],
 ['patterns','色觉辅助 · 各有其纹'],
 ['fall','断桥 · 岩坠深渊'],
 ['gui-xu-ultimate','坠星 · 火莲']
] as const
const width=1920,height=1080
const name='WickboundSkies-Reforged.mp4'
const title='烬海悬灯 · 绘境重铸版'
const path='media/v1.2'
const dir=tmp('motion'),proof=process.argv.includes('--proof')
const order=proof?[sequence[0],sequence[1],sequence[8],sequence[10],sequence[15]]:sequence
const {page,end,checks}=await launch(width,height)
const log:any={title,name,checks,shots:[],rate:30,from:'WebGL2 · live input & master bus'}
const parts:Awaited<ReturnType<Awaited<ReturnType<typeof camera>>['stop']>>[]=[]
const out=join(dir,name)
const wait=(ms:number)=>page.waitForTimeout(ms)
const clock=()=>page.evaluate(()=>performance.timeOrigin+performance.now())
const aim=async(p:number,n=4)=>{
  const a=await point(page,p)
  await page.mouse.move(a.x,a.y,{steps:n})
}
async function shoot(key:string,title:string,attempt:number){
 const item=items.find(x=>x.key===key)!
 const {s,meta}=restore(item),b=s.game!.battle!
 const {mode}=meta
 s.settings={...s.settings,mute:false,volume:.83,music:.56,ambience:.62,sfx:.94}
 await inject(page,s)
 await page.mouse.move(18,346)
 await page.keyboard.press('Alt')
 await page.mouse.move(33,364)
 await page.waitForFunction(()=>(window as any).__record?.tap.context.state==='running')
 await wait(926)
 const before=digest(encode(s))
 assert.equal(digest(encode(await state(page))),before)
 let cmd=item.cmd,done=false,at=0
 const id=key+'-'+attempt
 const capture=await camera(page,dir,id,width,height,'alac')
 await capture.mark(title)
 try{
   if(cmd?.[0]==='play'){
     await wait(mode==='drag'?215:116)
     const i=cmd[1]!,p=cmd[2]!
     if(mode==='ultimate'){
       await page.keyboard.press(String(i+1))
       await aim(p)
     }else{
       await selectCard(page,i)
       await wait(168)
       await aim(p,10)
       await page.locator('.hand .dragging').waitFor()
     }
     await page.locator('#aim .tip').waitFor()
     await wait(mode==='ultimate'?458:927)
     at=await clock()
     if(mode==='ultimate'){await page.mouse.down();await page.mouse.up()}
     else await page.mouse.up()
     await wait(key==='gui-xu-ultimate'?1822:1440)
   }else if(cmd?.[0]==='end'){
     await wait(792);at=await clock()
     await page.keyboard.press('e')
     await page.mouse.move(67,378)
     await wait(1840)
   }else if(key==='step'){
     const steps=legal(b,STEP)
     const to=steps.find(p=>!incoming(b,p)&&!b.tiles[p].fire&&!b.tiles[p].trap)??steps[0]
     assert.ok(to!=null)
     await wait(288);await page.keyboard.press('g');await wait(280)
     await aim(to,8);await wait(870)
     at=await clock()
     await page.mouse.down();await page.mouse.up()
     cmd=['play',STEP,to,0]
     await wait(870)
   }else if(key==='vision'||key==='patterns'){
     await wait(596);at=await clock()
     await page.keyboard.down('Alt')
     await wait(key==='vision'?1120:990)
     await page.keyboard.up('Alt')
     await wait(853)
   }else if(mode==='idle'||mode==='sigils'||mode==='danger'){
     await wait(666);at=await clock()
     if(mode==='danger'||key==='wen-zhong-idle'){
       const unit=key==='wen-zhong-idle'?b.units.find(u=>u.hp&&u.kind==='guard'):hero(b)
       assert.ok(unit)
       await aim(unit.pos)
       await wait(861)
       await page.mouse.move(51,373)
     }else{
       await page.mouse.move(1553,530,{steps:16})
       await wait(730)
     }
     await wait(710)
   }
   if(cmd)assert.ok(perform(s,cmd),key)
   assert.equal(digest(encode(await state(page))),digest(encode(s)),key+' saved result')
   done=true
 }finally{
   const part=await capture.stop(done)
   const stamps=JSON.parse(readFileSync(join(dir,id+'-timing.json'),'utf8')).stamps as number[]
   const impact=stamps.filter(t=>t>=at&&t<at+450)
   const gap=Math.max(0,...impact.slice(1).map((t,i)=>t-impact[i]))
   assert.ok(at&&part.unique/part.frames>=.945&&impact.length>=14&&gap<68,key+' capture starved '+impact.length+' '+gap)
   const {file,...metrics}=part
   log.shots.push({key,title,cmd,fromFrame:meta.before,seed:meta.seed,role:meta.role,act:meta.act,before,after:digest(encode(s)),
     input:(at-part.firstStamp)/1000,framesDuring450:impact.length,maxGapMs:gap,metrics})
   parts.push(part)
   console.log(key,part.unique+'/'+part.frames,impact.length,'frames / 450ms')
 }
}
try{
 await ready(page,'hub')
 log.device=await info(page)
 await page.addInitScript(audioCapture)
 for(const [key,title] of order){
   for(let n=1;n<=6;n++)try{
     await shoot(key,title,n)
     break
   }catch(error){
     if(n===6||!/capture starved|录音时钟偏差/.test(String(error)))throw error
     console.log('retake',key,n,String(error))
   }
 }
 assert.equal(parts.length,order.length)
 assert.deepEqual(checks,{errors:[],warnings:[],outside:[]})
 const media=assemble(dir,parts,out,{width,height,title})
 const [video,audio]=media.streams
 assert.equal(video.codec_name,'h264')
 assert.equal(video.r_frame_rate,'30/1')
 assert.equal(audio.codec_name,'aac')
 assert.equal(audio.channels,2)
 const total=parts.reduce((a,x)=>a+x.frames,0)
 assert.equal(+video.nb_frames,total)
 assert.ok(Math.abs(+video.duration-Number(audio.duration))<.09)
 const verified=execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-i',out,'-map','0:v','-map','0:a','-f','null','-'],{windowsHide:true})
 assert.equal(verified.length,0)
 const destination=proof?'.tmp/v12/first-motion.mp4':join(path,name)
 if(!proof)mkdirSync(path,{recursive:true})
 copyFileSync(out,destination)
 assert.equal(digest(readFileSync(destination)),digest(readFileSync(out)))
 Object.assign(log,{media,sha256:digest(readFileSync(out)),bytes:statSync(out).size,frames:total,
  unique:parts.reduce((a,x)=>a+x.unique,0),checked:true,passed:true})
 console.log('PASS',destination,log.frames,log.unique,media.format.duration)
}finally{
 record(proof?'reel-trial':'reel',log)
 await end()
 discard(dir)
}
