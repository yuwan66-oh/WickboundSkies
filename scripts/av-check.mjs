import {execFileSync,spawnSync} from 'node:child_process'
import {writeFileSync,readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'
const report='reports/v0.2/'
const f=JSON.parse(readFileSync(report+'footage.json','utf8'))
const cap=JSON.parse(readFileSync(report+'capture.json','utf8'))
const {frames,chapters}=JSON.parse(readFileSync(cap.dir+'/index.json','utf8'))
const run=(...args)=>execFileSync('ffmpeg',['-hide_banner','-v','error',...args],{windowsHide:true,maxBuffer:80000000})
// Use 5 ms RMS fingerprints for alignment. Clipping and ducking affect absolute
// amplitudes so the comparison is made on centred log-energy envelopes.
function envelope(path){
  const raw=run('-i',path,'-vn','-ac','1','-ar','12000','-f','f32le','pipe:1')
  const a=new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4),r=[]
  for(let j=0;j<a.length-60;j+=60){
    let k=0
    for(let i=0;i<60;i++)k+=a[j+i]**2
    r.push(Math.log(1e-11+k/60))
  }
  return r
}
function compare(a,b,offset,start,n){
 let ab=0,xx=0,yy=0,x=0,y=0
 for(let t=start;t<start+n;t++){
   const l=a[t],r=b[Math.round((offset+t)*f.audioRate)]
   ab+=l*r;xx+=l*l;yy+=r*r;x+=l;y+=r
 }
 return (ab-x*y/n)/Math.sqrt((xx-x*x/n)*(yy-y*y/n))
}
const base=envelope(cap.dir+'/sound.wav')
const check=[]
for(const [movie,stamp] of [[f.full,chapters.start],[f.short,chapters.room10-660]]){
 const {file,duration}=movie
 const sound=envelope(file)
 const metric=spawnSync('ffmpeg',['-nostdin','-hide_banner','-nostats','-i',file,'-vn','-af','ebur128=peak=true:framelog=verbose','-f','null','-'],{encoding:'utf8',windowsHide:true})
 const loudness=Number(metric.stderr.match(/I:\s+(-?[\d.]+) LUFS/)[1])
 const peak=Number(metric.stderr.match(/Peak:\s+(-?[\d.]+) dBFS/)[1])
 const offset=(stamp-cap.sound.start)/5
 const timings=[]
 for(const when of [1.4,duration/2,duration-4.7]){
   const n=510,start=Math.round(when*200)
   const scores=Array.from({length:101},(_,i)=>({delayMs:(i-50)*5,correlation:+compare(sound,base,offset+i-50,start,n).toFixed(4)}))
   scores.sort((a,b)=>b.correlation-a.correlation)
   const t=Math.round(when*30)/30
   const png=run('-ss',String(t),'-i',file,'-frames:v','1','-f','image2pipe','-vcodec','png','pipe:1')
   const image=async input=>sharp(input).resize(320,180,{fit:'fill'}).removeAlpha().raw().toBuffer()
   const decoded=await image(png)
   const idx=frames.findLastIndex(x=>x<=stamp+t*1000+.02)
   const original=await image(cap.dir+'/'+idx+'.jpg')
   const meanError=decoded.reduce((sum,v,i)=>sum+Math.abs(v-original[i]),0)/original.length
   timings.push({seconds:+t.toFixed(2),...scores[0],sourceFrame:idx,meanAbsRGB:+meanError.toFixed(3)})
 }
 const durationErrorMs=Math.abs(Number(movie.media.streams[0].duration)-Number(movie.media.streams[1].duration))*1000
 const entry={file,peak,loudness,durationErrorMs:+durationErrorMs.toFixed(2),timings}
 check.push(entry)
 console.log(JSON.stringify(entry))
}
writeFileSync(report+'av-check.json',JSON.stringify(check,null,2))
for(const entry of check){
 assert.ok(entry.durationErrorMs<100&&entry.peak<0&&entry.loudness>-23)
 for(const m of entry.timings)assert.ok(m.correlation>.65&&Math.abs(m.delayMs)<=80&&m.meanAbsRGB<7,JSON.stringify(m))
}
