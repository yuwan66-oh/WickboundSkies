import {strict as assert} from 'node:assert'
import {writeFileSync,readFileSync,existsSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
const version='v'+JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)
const base='reports/'+version+'/sessions'
const keys=process.argv.slice(2)
const read=f=>JSON.parse(readFileSync(base+'/'+f+'.json','utf8').replace(/^\uFEFF/,''))
const host=read('machine')
const ci=(x,d=1)=>+x.toFixed(d)
const metadata={}
let text='# 连续运行实测　'+version+'\n\n'
text+='设备为 '+host.cpu.Name+'，'+ci(host.memory/2**30)+' GiB，'+host.os.Caption+' '+host.os.Version+'。显示器 '+host.video.find(v=>v.CurrentRefreshRate)?.CurrentRefreshRate+' Hz。取样由脚本驱动菜单、真实按键、鼠标与目标格。每个文件带有场景、战斗、输入、设备和堆快照。\n\n'
text+='| 配置 | 墙钟秒数 | 战斗场次 | 指令 | 实绘帧间隔样本数 | 实绘 FPS | P95 ms | P99 ms | 超 33 ms | JS 堆首 / 峰 / 末 MiB | 首入 ms | 复入 P95 ms |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n'
const trace=[]
for(const key of keys){
 const z=read(key),x=z.gl,m=z.heapMiB
 assert.ok(z.complete&&z.elapsed>=1800&&z.actions>300&&x.fps>0)
 assert.equal(z.host.images.length,0)
 assert.ok(z.host.webgl.startsWith('WebGL 2'))
 assert.deepEqual(z.observe.errors,[])
 assert.deepEqual(z.observe.outside,[])
 assert.ok(z.rooms.every(r=>r.gl&&r.gl.samples>=0))
 assert.equal(z.rooms.reduce((n,r)=>n+r.gl.samples,0),x.samples)
 const label=[z.type,z.host.width+' × '+z.host.height,'DPR '+z.host.dpr].join(' ')
 text+='| '+[label,z.elapsed,z.rooms.length,z.actions,x.samples,x.fps,x.p95,x.p99,x.over33,[m.first,m.peak,m.last].map(v=>ci(v)).join(' / '),ci(z.initial.ms),z.initial.warm.p95].join(' | ')+' |\n'
 const perAct=[1,2,3].map(a=>{
   const rows=z.rooms.filter(r=>r.chapter===a)
   assert.ok(rows.length>0)
   const sum=k=>rows.reduce((n,r)=>n+r.gl[k],0)
   return {chapter:a,segments:rows.length,seconds:ci(sum('seconds')),avgFps:ci(sum('samples')/sum('seconds')),over33:sum('over33'),max:Math.max(...rows.map(r=>r.gl.max))}
 })
 assert.ok(Math.abs(perAct.reduce((t,a)=>t+a.avgFps*a.seconds,0)/x.seconds-x.fps)<.5,'帧率单位或房间采样有误')
 const engine=z.host.renderer
 const basename=key==='arc720'?'.tmp/v1/soak-720/dist':key==='arc900'?'.tmp/v1/soak-900/dist':undefined
 const hashes={}
 if(basename&&existsSync(basename)){
   for(const f of readdirSync(basename,{recursive:true}))if(/\.(html|js|css)$/.test(f))hashes[f]=createHash('sha256').update(readFileSync(resolve(basename,f))).digest('hex')
 }
 const docs=z.memory.map(x=>x.documents)
 const listeners=z.memory.map(x=>x.jsEventListeners)
 const tasks=z.memory.filter(s=>!!s.desktop)
 const summarize=prop=>{
   const values=tasks.map(q=>q.desktop[prop])
   const series=[0,1,2].map(j=>{
     const slice=tasks.filter(q=>q.at>=j*600&&(j===2||q.at<(j+1)*600)).map(q=>q.desktop[prop]).sort((l,r)=>l-r)
     assert.ok(slice.length>0)
     return slice[Math.floor(slice.length/2)]
   })
   return {first:values[0],peak:Math.max(...values),last:values.at(-1),mediansByTenMinutes:series}
 }
 const desktop=tasks.length?{workingMiB:summarize('workingMiB'),privateMiB:summarize('privateMiB'),readings:tasks.length}:undefined
 if(key==='arcDesktop')assert.ok(desktop&&desktop.readings===docs.length)
 metadata[key]={label,engine,perAct,hashes,sha256:z.sha256,elapsed:z.elapsed,actions:z.actions,rooms:z.rooms.length,desktop,all:z.frameIntervalsWithMenus,gl:x,heap:m,documentsMax:Math.max(...docs),listenersPeak:Math.max(...listeners),listenersLast:listeners.at(-1),longFramesPct:ci(100*x.over33/x.samples,3)}
 trace.push('### '+label+'\n\n'+engine+'。包括菜单在内的全部 rAF 回调平均 '+z.frameIntervalsWithMenus.fps+' FPS。最长战斗帧 '+x.max+' ms。超 33 ms 的比例 '+metadata[key].longFramesPct+'%。资源载入至营地可交互耗时 '+z.initialReadyMs+' ms。\n\n'+perAct.map(v=>'- 第 '+v.chapter+' 幕共 '+v.segments+' 段，平均 '+v.avgFps+' FPS，超过 33 ms 共 '+v.over33+' 帧。').join('\n'))
 if(desktop){
   const rows=[['工作集',desktop.workingMiB],['私有字节',desktop.privateMiB]]
   trace.push('另取 Electron 各进程共 '+tasks.length+' 组采样，单位 MiB。进程工作集合计可能重复计算共享页。私有字节也含应用运行库、音频和纹理缓存，不能等同于 JS 堆或独占显存。十分钟分段使用中位数。\n\n| 进程合计 | 首次 | 峰值 | 末次 | 前 10 分钟 | 中间 10 分钟 | 最后 10 分钟 |\n|---|---|---|---|---|---|---|\n'+rows.map(([title,v])=>'| '+title+' | '+[v.first,v.peak,v.last,...v.mediansByTenMinutes].map(n=>ci(n)).join(' | ')+' |').join('\n'))
 }
 if(z.sha256)trace.push((z.type==='Electron'?'app.asar':'index.html')+' 的 SHA-256 为 `'+z.sha256+'`。')
}
text+='\n实绘间隔按两次相邻、场景均为战斗且检测到 WebGL2 绘制提交的 rAF 时间戳计算，算入战斗内卡顿。统计按总采样帧数除以总秒数，含最后一场的已采集部分。单独列出首次「进入」按下到第一条战斗绘制指令的时间，无法等同于屏幕光子延迟。首表内存为 CDP JS 堆，未包含显存、浏览器进程或整机占用。\n\n'
text+=trace.join('\n\n')+'\n\n'
if(version==='v0.8')text+='两个档位都是同一台核显电脑，两轮都是 Edge 无头硬件加速。测试和后台平衡计算有重叠。两次运行分别使用不同阶段的 M2 快照，保留各自的资源哈希。它们不能用于推算另一块独立显卡的表现，也不用于比较因果提升。\n'
else text+='每份原始记录包含实际渲染器。分辨率、DPI 和模拟设备均独立标记，未将软件模拟结果作为另一块硬件的性能。\n'
writeFileSync(base+'/overview.json',JSON.stringify(metadata,null,2))
writeFileSync(base+'/PERFORMANCE.md',text)
console.log(text)
