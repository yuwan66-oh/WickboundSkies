/** Decode both shipped recordings in full. Reuses only the input traces,
 * chapter markers and encoded MP4s. Transient camera tracks may be retired. */
import {spawnSync,execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,mkdirSync,copyFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {resolve,join} from 'node:path'
const folder='reports/v1.0/',log=folder+'camera/'
mkdirSync(log,{recursive:true})
const results=[]
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
for(const name of ['Highlights','FullRun']){
 const report=JSON.parse(readFileSync(folder+'film-'+name+'.json','utf8'))
 const mp4='media/v1.0/WickboundSkies-'+name+'.mp4'
 const sha256=hash(mp4)
 assert.equal(sha256,report.sha256)
 assert.ok(report.passed)
 assert.deepEqual(report.errors,[])
 const clips=report.clips,full=name==='FullRun'
 assert.equal(clips.length,full?1:8)
 assert.equal(clips.reduce((a,c)=>a+c.actions.length,0),report.realInputs)
 assert.ok(report.previews>0)
 if(full){
   const {from,ending,actions}=clips[0]
   assert.equal(from,0);assert.equal(ending.stage,'victory')
   assert.equal(actions.at(-1).cmd[0],'bank')
   assert.equal(ending.bosses,3);assert.ok(ending.saved>0)
   assert.equal(actions.filter(x=>x.cmd[0]==='cross').length,2)
 }else{
   assert.equal(new Set(clips.map(q=>q.role)).size,3)
   assert.ok(report.drags>0&&clips.every(c=>!c.from||c.checkpoint))
 }
 const src=resolve(report.temp),root=resolve('.tmp/v1')
 assert.ok(/^film-(Highlights|FullRun)-[a-zA-Z0-9_-]{6}$/.test(src.slice(root.length+1))&&src.startsWith(root))
 let frames=0
 for(const c of clips){
   assert.deepEqual(c.observed.errors,[]);assert.deepEqual(c.observed.outside,[])
   assert.equal(c.actions.length,c.to-c.from)
   assert.ok(c.actions.every((x,i)=>x.step===c.from+i+1&&(!i||x.at>c.actions[i-1].at)))
   const camera=c.camera
   assert.ok(camera.complete&&camera.ratio>.96&&camera.ratio<1.04&&camera.frames>0)
   frames+=camera.frames
   const track=camera.id+'-timing.json'
   if(existsSync(join(src,track)))copyFileSync(join(src,track),log+name+'-'+track)
   assert.ok(existsSync(log+name+'-'+track))
 }
 for(const key of ['cues.txt','concat.txt'])if(existsSync(join(src,key)))copyFileSync(join(src,key),log+name+'-'+key)
 const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-show_chapters','-show_entries','stream=duration,codec_name,r_frame_rate,nb_frames,channels,width,height,sample_rate:format=size,duration','-of','json',mp4],{encoding:'utf8',windowsHide:true}))
 const [v,a]=meta.streams
 assert.equal(v.codec_name,'h264');assert.equal(v.r_frame_rate,'30/1')
 assert.equal(v.width,1600);assert.equal(v.height,900);assert.equal(+v.nb_frames,frames)
 assert.equal(a.codec_name,'aac');assert.equal(+a.channels,2);assert.equal(+a.sample_rate,48000)
 const drift=+Math.abs(a.duration-v.duration).toFixed(5)
 assert.ok(drift<.20)
 const chapters=meta.chapters.map(c=>({at:+c.start_time,to:+c.end_time,title:c.tags.title}))
 assert.deepEqual(chapters.map(c=>c.title),clips.flatMap(c=>c.camera.markers.map(x=>x.name)))
 assert.equal(chapters.length,full?10:8)
 const sheet=log+name+'.jpg'
 const raw=spawnSync('ffmpeg',['-nostdin','-hide_banner','-xerror','-nostats','-threads','4','-i',mp4,
   '-filter_complex','[0:v]split=2[data][frames];[data]blackdetect=d=0.3:pic_th=0.98[check];[frames]fps=16/'+Math.round(+v.duration)+',scale=400:225,tile=4x4[sheet];[0:a]volumedetect,silencedetect=n=-50dB:d=1.5[audio]',
   '-map','[check]','-map','[audio]','-f','null','-','-map','[sheet]','-frames:v','1','-q:v','2','-y',sheet],{windowsHide:true,encoding:'utf8'})
 writeFileSync(log+name+'-decode.log',raw.stderr)
 assert.equal(raw.status,0,raw.stderr)
 const peak=+raw.stderr.match(/max_volume: ([-.\d]+) dB/)[1]
 const mean=+raw.stderr.match(/mean_volume: ([-.\d]+) dB/)[1]
 const dark=(raw.stderr.match(/black_start:/g)||[]).length
 const quiet=(raw.stderr.match(/silence_start:/g)||[]).length
 const decoded=+raw.stderr.match(/frame=\s*(\d+)/)[1]
 assert.equal(decoded,frames)
 console.log(name,frames,drift,peak,mean,dark,quiet)
 assert.ok(peak<0&&mean>-45&&mean<0)
 assert.equal(dark,0);assert.equal(quiet,0)
 results.push({name,mp4,bytes:+meta.format.size,seconds:+meta.format.duration,frames,decoded,drift,peak,mean,dark,quiet,sha256,sheet,chapters,drags:report.drags,steps:report.realInputs,previews:report.previews})
}
writeFileSync(folder+'films.json',JSON.stringify({passed:true,results},null,2))
