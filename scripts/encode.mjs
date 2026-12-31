import {spawn,execFileSync} from 'node:child_process'
import {createWriteStream,readFileSync,writeFileSync,mkdirSync,statSync} from 'node:fs'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'
const base='reports/v0.2/'
const report=JSON.parse(readFileSync(base+'capture.json','utf8'))
const {dir}=report
const {sound,chapters,frames}=JSON.parse(readFileSync(dir+'/index.json','utf8'))
const quiet=['-hide_banner','-nostdin','-loglevel','error','-y']
const call=(exe,args)=>execFileSync(exe,args,{windowsHide:true,encoding:'utf8',maxBuffer:10_000_000})
const ff=(...args)=>call('ffmpeg',quiet.concat(args))
const probe=file=>JSON.parse(call('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,codec_type,r_frame_rate,width,height,duration,sample_rate,channels','-of','json',file]))
ff('-i',dir+'/output.webm','-vn','-ar','48000',dir+'/sound.wav')
const actual=Number(probe(dir+'/sound.wav').format.duration)
const duration=(sound.end-sound.start)/1000
const factor=actual/duration
console.log('Captured',frames.length,'frames, audio seconds',actual,'elapsed',duration,'ratio',factor)
assert.ok(Math.abs(1-factor)<.03)
assert.ok(Math.abs(frames[0]-chapters.start)<2000)
// Edge stops emitting frames when nothing changes. Trim the still hold on the
// banked victory screen to 0.8 s, keeping the entire interactive recording.
const finish=Math.min(chapters.finish,frames.at(-1)+800)
assert.ok(Math.abs(frames.at(-1)-finish)<900&&frames.at(-1)>chapters.victory+3000)
mkdirSync('media',{recursive:true})
const FPS=30
const offsets=Object.fromEntries(Object.entries(chapters).map(([name,t])=>[name,+((t-chapters.start)/1e3).toFixed(3)]))
async function encode(name,begin,end){
 const file='media/'+name+'.mp4'
 const count=Math.round((end-begin)*FPS/1e3),t=count/FPS
 const cue=(begin-sound.start)/1e3
 assert.ok(cue>=0)
 const audioFilter=`atempo=${factor.toFixed(7)},atrim=start=${cue}:duration=${t},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.12,afade=t=out:st=${t-.48}:d=0.46,volume=9dB,alimiter=limit=0.80:level=false:latency=true`
 const proc=spawn('ffmpeg',[...quiet,'-f','image2pipe','-framerate',String(FPS),'-vcodec','mjpeg','-i','pipe:0','-i',dir+'/sound.wav',
   '-map','0:v','-map','1:a','-c:v','libx264','-preset','fast','-crf','17','-g','60','-threads','8',
   '-vf',`scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,fade=t=in:st=0:d=0.16,fade=t=out:st=${t-.35}:d=0.32`,
   '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
   '-af',audioFilter,'-c:a','aac','-b:a','192k','-movflags','+faststart',file],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 const completed=once(proc,'close')
 let current=0,unique=0,prev=-1,buffer,duplicates=0,stale=0
 for(let i=0;i<count;i++){
    const frame=begin+i*1000/FPS
    while(current<frames.length-1&&frames[current+1]<=frame)current++
    if(prev!==current){
      buffer=readFileSync(dir+'/'+current+'.jpg')
      unique++;prev=current
    }else duplicates++
    if(frame-frames[current]>80)stale++
    if(!proc.stdin.write(buffer))await once(proc.stdin,'drain')
 }
 proc.stdin.end()
 const [code]=await completed;assert.equal(code,0)
 const media=probe(file),[v,a]=media.streams
 assert.equal(v.codec_name,'h264');assert.equal(a.codec_name,'aac')
 assert.equal(v.width,1600);assert.equal(v.height,900)
 assert.ok(Math.abs(Number(v.duration)-t)<.05&&Math.abs(Number(a.duration)-t)<.15)
 console.log('Encoded',file,t,count,unique,duplicates,stale)
 return {file,duration:t,frames:count,unique,duplicates,olderThan80ms:stale,media}
}
const full=await encode('WickboundSkies-Act1',chapters.start,finish)
const short=await encode('WickboundSkies-Bell',chapters.room10-660,chapters.victory+2030)
writeFileSync(base+'footage.json',JSON.stringify({live:true,source:'Edge via Playwright CDP, Web Audio master via MediaRecorder',audioRate:factor,offsets,full,short},null,2))
