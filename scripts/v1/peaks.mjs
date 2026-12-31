import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
const out='reports/v'+JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)+'/'+(process.argv[2]||'headroom')+'.json'
const result=[]
for(const f of readdirSync('assets/music').filter(x=>x.endsWith('.mp3'))){
 const pcm=execFileSync('ffmpeg',['-v','error','-i','assets/music/'+f,'-ac','2','-ar','192000','-f','f32le','pipe:1'],{windowsHide:true,maxBuffer:190*1024*1024})
 const arr=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.byteLength/4)
 const left={peak:0,beyond:0},right={peak:0,beyond:0}
 for(let i=0;i<arr.length;i++){
   const dest=i%2?right:left
   const peak=Math.abs(arr[i])
   if(peak>dest.peak)dest.peak=peak
   if(peak>1)dest.beyond++
 }
 const row={f,left,right,peak:Math.max(left.peak,right.peak)}
 result.push(row)
 if(row.peak>.95)console.log(f,row.peak.toFixed(3),left.beyond+right.beyond)
}
writeFileSync(out,JSON.stringify(result,null,2))
if(result.some(r=>r.peak>=1))throw Error('声道峰值越界')
console.log(result.length+' tracks, max sample (4x)',Math.max(...result.map(r=>r.peak)))
