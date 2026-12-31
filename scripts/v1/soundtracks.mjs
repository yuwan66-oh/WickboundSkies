import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
const base='source-art/music/expansion/'
const rows=JSON.parse(readFileSync(base+'score.json','utf8'))
for(const [i,{name,seconds}] of rows.entries()){
 const out='assets/music/'+name+'.mp3',input=base+name+'.wav'
 const secondsActual=+execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',input],{windowsHide:true}).toString().trim()
 if(Math.abs(secondsActual-seconds)>.15)throw Error(name+' duration')
 const loudness=i<6?-18:i<9?-22:-18
 const args=['-y','-v','error','-i',input]
 const process='loudnorm=I='+loudness+':LRA=12:TP=-2,aresample=48000'
 if(i<9&&name!=='aftersky'){
   const x=i<5?.32:.55
   // Rotate the seam. Part B ends exactly where part A begins.
   const chain='[0:a]'+process+',asplit=2[one][two];[one]atrim=start='+x+':end='+seconds+',asetpts=PTS-STARTPTS[a];[two]atrim=end='+x+',asetpts=PTS-STARTPTS[b];[a][b]acrossfade=d='+x+':c1=qsin:c2=qsin'
   args.push('-filter_complex',chain)
 }else args.push('-af',process)
 execFileSync('ffmpeg',[...args,'-b:a',i<6?'192k':'160k','-ar','48000','-map_metadata','-1',out],{windowsHide:true})
 console.log('OK',name)
}
