import {chromium,_electron} from 'playwright'
import {createHash} from 'node:crypto'
import {tmp,discard} from '../v11/session'
import {pathExe} from '../lab'
import {preview as server} from 'vite'
import {resolve} from 'node:path'
import {writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {ready} from './ui'
import {click,state,observe,info,report,scene,snap} from '../lab'
import {audioState,listen,verifyMusic} from '../soundcheck'
import {simulate} from './policy'
import {Reel,exportReel,importReel,bank,encode} from '../../src/sim'
const native=process.argv.includes('--native')
const sv=native?undefined:await server({preview:{port:4248,host:'127.0.0.1'}})
const browser=native?undefined:await chromium.launch({channel:'msedge',headless:true})
const dir=native?tmp('mix'):''
const desktop=native?await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+dir]}):undefined
const page=desktop?await desktop.firstWindow():await browser!.newPage({viewport:{width:1280,height:720}})
const o=observe(page)
const rows:any[]=[],audio:any[]=[],mix:any[]=[]
const fingerprint=()=>createHash('sha256').update(readFileSync(native?resolve(pathExe,'../resources/app.asar'):'dist/index.html')).digest('hex')
const result:any={o,rows,mix,audio,passed:false,native,source:fingerprint()}
const snapMem=async()=>await page.evaluate(()=>JSON.stringify(localStorage))
const path=resolve(report,native?'native-sound-replay.json':'sound-test-replay.json')
try{
 if(sv)await page.goto(sv.resolvedUrls!.local[0])
 await ready(page,'hub')
 await listen(page)
 await click(page,'role',2)
 const checked=async (tracks:string[],step=-1)=>{
   const a=await verifyMusic(page,tracks[0])
   for(const tr of tracks){
      const level=a.music.find(m=>m.name===tr)
      assert.ok(level&&!level.paused&&level.time>0&&!level.error&&level.peak>0.00001,'音轨 '+tr+' 无输出 '+JSON.stringify(a.music))
   }
   mix.push({step,tracks,...a})
 }
 await checked(['hub','pines'])
 await click(page,'settings')
 const set=async (id:string,value:number)=>{
   const ctrl=page.locator('input[data-key="'+id+'"]')
   await ctrl.fill(String(value))
   assert.equal(((await state(page)).settings as any)[id],value/100)
 }
 for(const id of ['music','sfx','ambience'])await set(id,0)
 const sample=async (cond:string,loud:boolean,wait=970)=>{
   await page.waitForTimeout(wait)
   const r=await audioState(page,320)
   rows.push({cond,peak:r.peak,tones:r.tones})
   if(loud)assert.ok(r.peak>.00005,cond+' 静音')
   else assert.ok(r.peak<.00005,cond+' 漏音 '+r.peak)
 }
 await sample('三路归零',false,1300)
 await set('ambience',75);await sample('仅环境',true)
 await set('ambience',0);await set('music',80);await sample('仅配乐',true)
 await set('music',0);await set('sfx',80);await sample('仅音效 · 空闲',false,1300)
 await page.locator('button[data-key="fast"]').click();await sample('仅音效 · 按键',true,25)
 await set('music',65);await set('ambience',53)
 await page.locator('button[data-key="mute"]').click();await sample('总静音',false)
 await page.locator('button[data-key="mute"]').click();await sample('恢复',true)
 await click(page,'close')
 const before=await snapMem()
 let targets=new Map<string,number>(),reel:Reel|undefined
 for(let seed=170;seed<270;seed++){
   const z=simulate(seed,2,'navigator',false,true)
   if(!z.row.win)continue
   const r=z.s.game!
   const tape={entry:r.entry!,actions:r.actions!}
   const q=new Reel(tape)
   targets=new Map()
   for(let i=1;i<=q.length;i++){
     const u=q.seek(i).game!,b=u.battle
     const keep=(t:string)=>{if(!targets.has(t))targets.set(t,i)}
     if(u.stage==='rest')keep('rest')
     if(u.stage==='battle'&&b){
       keep(b.act===1?b.surge?'surge':b.room==='boss'?'boss':'battle':b.act===2?b.room==='boss'?'bells':'rain':b.room==='boss'?'dawnwyrm':'caldera')
       // The phase-two layer fades out while the Q variation has the lead.
       if(b.act===3&&b.phase2&&b.room==='boss'&&!b.surge)keep('pressure')
     }
     if(u.stage==='victory')keep('aftersky')
   }
   if(targets.size===10){reel=q;writeFileSync(path,exportReel(tape));result.seed=seed;break}
 }
 assert.ok(reel,'所选录制未覆盖全部音轨')
 await click(page,'journal')
 const dialog=page.waitForEvent('filechooser')
 await click(page,'loadTape');await (await dialog).setFiles(path)
 await page.locator('#scrub').waitFor()
 for(const [name,index] of targets){
    const scrub=page.locator('#scrub')
    await scrub.fill(String(index))
    await ready(page,reel.scenes[index])
    const r=reel.seek(index).game!
    if(name==='pressure')assert.ok(r.battle?.phase2&&!r.battle.surge&&r.battle.room==='boss')
    const air=name==='aftersky'?'pines':r.act===3?'coals':r.act===2?'drizzle':'pines'
    await checked(name==='pressure'?['pressure','dawnwyrm',air]:[name,air],index)
    console.log(index,name,air,mix.at(-1).peak)
 }
 await click(page,'stopTape')
 assert.equal(await snapMem(),before)
 await click(page,'close')
 assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
 result.allTracks=[...new Set(mix.flatMap(row=>row.tracks))]
 assert.equal(result.allTracks.length,14)
 for(const file of readdirSync('assets/music').filter(x=>x.endsWith('.mp3'))){
   const input=resolve('assets/music',file)
   const pcm=execFileSync('ffmpeg',['-v','error','-i',input,'-af','pan=mono|c0=0.5*c0+0.5*c1','-ar','48000','-f','f32le','pipe:1'],{windowsHide:true,maxBuffer:64*1024*1024})
   const a=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4)
   let power=0,peak=0,clip=0
   for(const f of a){
     power+=f*f;peak=Math.max(peak,Math.abs(f))
     if(Math.abs(f)>1)clip++
   }
   const rms=Math.sqrt(power/a.length)
   audio.push({file,lengthSec:+(a.length/48000).toFixed(3),rms,peak,clip})
   assert.ok(Number.isFinite(peak)&&rms>.0005&&clip===0)
 }
 assert.equal(audio.length,27)
 assert.equal(fingerprint(),result.source)
 result.passed=true
 console.log('PASS',audio.length,result.allTracks.length,rows)
}finally{
 if(!result.passed)await snap(page,'music-check-fault').catch(()=>{})
 writeFileSync(report+(native?'/native-sound.json':'/sound-check.json'),JSON.stringify(result,null,2))
 await desktop?.close();await browser?.close();await sv?.close();if(dir)discard(dir)
}
