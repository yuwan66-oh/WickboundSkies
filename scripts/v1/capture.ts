import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {writeFileSync,statSync} from 'node:fs'
import {join} from 'node:path'
import type {Page,CDPSession} from 'playwright'
import {strict as assert} from 'node:assert'

/** Tap the game's existing master compressor, including FX and ambience.
 * There is no replacement track. The same wall clock times the frames. */
export const audioCapture=String.raw`(()=>{
 const link=AudioNode.prototype.connect
 AudioNode.prototype.connect=function(...ports){
   const result=link.apply(this,ports)
   if(ports[0] instanceof AudioDestinationNode&&!window.__record){
     const tap=this.context.createMediaStreamDestination()
     link.call(this,tap)
     window.__record={tap}
   }
   return result
 }
 window.__begin=()=>{
   const a=window.__record
   a.rec=new MediaRecorder(a.tap.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
   a.parts=[]
   a.rec.ondataavailable=e=>{if(e.data.size)a.parts.push(e.data)}
   a.start=performance.timeOrigin+performance.now()
   a.rec.start(500)
   return a.start
 }
 window.__end=async()=>{
   const a=window.__record
   const stopped=new Promise(done=>a.rec.addEventListener('stop',done,{once:true}))
   const end=performance.timeOrigin+performance.now()
   a.rec.stop()
   await stopped
   const data=await new Promise(done=>{
     const f=new FileReader()
     f.onload=()=>done(f.result.split(',')[1])
     f.readAsDataURL(new Blob(a.parts,{type:'audio/webm'}))
   })
   return {data,start:a.start,end}
 }
})()`
const FPS=30
const quiet=['-nostdin','-hide_banner','-y','-loglevel','error']
const call=(bin:string,args:string[])=>execFileSync(bin,args,{encoding:'utf8',windowsHide:true,maxBuffer:32000000})
export const probe=(f:string)=>JSON.parse(call('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,codec_type,r_frame_rate,width,height,duration,sample_rate,channels,nb_frames:chapter=start_time,end_time:chapter_tags=title','-of','json',f]))
type Cue={name:string;at:number}
export async function camera(page:Page,dir:string,id:string,width=1600,height=900,audioMode:'aac'|'alac'='aac'){
 const client=await page.context().newCDPSession(page)
 const temp=join(dir,id),video=temp+'-raw.mp4',webm=temp+'.webm',stitched=temp+'-mix.mp4'
 const proc=spawn('ffmpeg',[...quiet,'-f','image2pipe','-framerate',String(FPS),'-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-threads','7','-crf','16','-preset','veryfast','-g','60','-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',video],{stdio:['pipe','ignore','pipe'],windowsHide:true})
 const finished=once(proc,'close')
 let stderr='',fault=''
 proc.stderr.on('data',buf=>stderr+=buf.toString())
 proc.stdin.on('error',err=>fault=err.message)
 const first=await page.evaluate<number>('window.__begin()')
 const stamps:number[]=[],markers:Cue[]=[]
 let playing=true,used=0,fed=0,lastFrame:Buffer|undefined,queued=0
 const fill=(t:number)=>{
    if(!lastFrame)return
    const dest=Math.round((t-stamps[0])*FPS/1000)
    if(dest-fed>FPS*30){fault='画面断流超过 30 秒';return}
    if(dest>fed)used++
    while(fed<dest){
       if(!proc.stdin.writable)break
       proc.stdin.write(lastFrame);fed++
       queued=Math.max(queued,proc.stdin.writableLength)
    }
 }
 client.on('Page.screencastFrame',e=>{
    const ack=()=>void client.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{})
    if(!playing||fault){ack();return}
    const t=e.metadata.timestamp?e.metadata.timestamp*1000:Date.now()
    if(!stamps.length||t>stamps.at(-1)!){
       if(stamps.length)fill(t)
       stamps.push(t)
       lastFrame=Buffer.from(e.data,'base64')
    }
    if(proc.stdin.writableLength>30*1024*1024&&proc.stdin.writableNeedDrain)proc.stdin.once('drain',ack)
    else ack()
 })
 await client.send('Page.startScreencast',{format:'jpeg',quality:94,maxWidth:width,maxHeight:height,everyNthFrame:1})
 await page.waitForTimeout(260)
 const time=async()=>await page.evaluate(()=>performance.timeOrigin+performance.now())
 const mark=async(name:string)=>{
   const t=await time()
   markers.push({name,at:Math.max(0,Math.round(t-(stamps[0]??t)))})
   if(markers.length===1)markers[0].at=0
   console.log(id,name,(markers.at(-1)!.at*.001).toFixed(2),used,fed)
 }
 const stop=async(complete=true)=>{
   playing=false
   const finish=await time()
   fill(finish)
   proc.stdin.end()
   await client.send('Page.stopScreencast').catch(()=>{})
   const sound=await page.evaluate<{data:string;start:number;end:number}>('window.__end()')
   writeFileSync(webm,Buffer.from(sound.data,'base64'))
   const [code]=await finished
   await client.detach()
   if(code||fault)throw Error('编码失败 '+stderr.slice(-650)+' '+fault)
   const duration=fed/FPS
   const elapsed=(sound.end-sound.start)/1000
   // Streamed WebM has no mandatory duration tag. Measure decoded audio
   // samples rather than inferring a clock from the container header.
   const actual=execFileSync('ffmpeg',[...quiet,'-i',webm,'-vn','-ar','48000','-ac','1','-f','s16le','pipe:1'],{windowsHide:true,maxBuffer:128*1024*1024}).length/96000
   const ratio=actual/elapsed
   const cut=(stamps[0]-sound.start)/1000
   const cue=Math.max(0,cut)
   const timing={id,first,finish,observed:stamps.length,frames:fed,unique:used,queued,duration,firstStamp:stamps[0],lastStamp:stamps.at(-1),cut,actual,elapsed,ratio,markers,complete}
   writeFileSync(temp+'-timing.json',JSON.stringify({...timing,stamps},null,2))
   assert.ok(complete&&used>5&&fed>=used&&duration>1&&Math.abs(cut)<1)
   assert.ok(Math.abs(1-ratio)<.04,'录音时钟偏差 '+ratio)
   const soundFilter='atempo='+ratio.toFixed(7)+',atrim=start='+cue.toFixed(5)+':duration='+duration.toFixed(5)+',asetpts=PTS-STARTPTS,apad,atrim=duration='+duration.toFixed(5)+',afade=t=in:st=0:d=0.22,afade=t=out:st='+(duration-.42).toFixed(5)+':d=0.39,volume=7.8dB,alimiter=limit=0.80:level=false:latency=true'
   // ALAC intermediates keep the post-mix samples intact and avoid one
   // encoder delay per chapter. The joined reel gets a single AAC encode.
   const audio=audioMode==='alac'?['-c:a','alac','-sample_fmt','s32p']:['-c:a','aac','-b:a','192k']
   call('ffmpeg',[...quiet,'-i',video,'-i',webm,'-map','0:v','-map','1:a','-c:v','copy',...audio,'-ar','48000','-af',soundFilter,'-movflags','+faststart',stitched])
   return {file:stitched,audioMode,bytes:statSync(stitched).size,...timing}
 }
 return {mark,stop}
}
export function assemble(dir:string,parts:Awaited<ReturnType<Awaited<ReturnType<typeof camera>>['stop']>>[],destination:string,info={width:1600,height:900,title:'烬海悬灯 · 三幕登阶'}){
 const cues:Cue[]=[]
 const concatFile=join(dir,'concat.txt'),metadata=join(dir,'cues.txt')
 let offset=0
 writeFileSync(concatFile,parts.map(t=>"file '"+t.file.replaceAll('\\','/')+"'").join('\n'))
 for(const p of parts){
   for(const m of p.markers)cues.push({...m,at:m.at+Math.round(offset*1000)})
   offset+=p.duration
 }
 let text=';FFMETADATA1\n'
 for(const [i,m] of cues.entries()){
   text+='[CHAPTER]\nTIMEBASE=1/1000\nSTART='+m.at+'\nEND='+(cues[i+1]?.at??Math.round(offset*1000))+'\ntitle='+m.name+'\n'
 }
 writeFileSync(metadata,text)
 const master=parts.every(p=>p.audioMode==='alac')
 const codecs=master?['-c:v','copy','-c:a','aac','-b:a','256k','-af','volume=-3.8dB']:['-c','copy']
 call('ffmpeg',[...quiet,'-f','concat','-safe','0','-i',concatFile,'-i',metadata,'-map','0:v','-map','0:a','-map_metadata','1','-map_chapters','1',...codecs,'-metadata','title='+info.title,'-movflags','+faststart',destination])
 const out=probe(destination)
 assert.equal(out.chapters.length,cues.length)
 assert.ok(Math.abs(Number(out.format.duration)-offset)<.4)
 assert.equal(out.streams[0].width,info.width)
 assert.equal(out.streams[0].height,info.height)
 return out
}
