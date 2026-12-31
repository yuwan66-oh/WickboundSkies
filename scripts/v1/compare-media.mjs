/** Compare two actual packaged programs using identical replay content.
 * Main-process private memory is always reported separately from GPU/tab
 * memory. No thresholds assume a leak or an improvement. */
import {readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
const root='reports/v1.0/'
const prior=root+'pilot/before-media/'
const sums={}
function load(path){
  const bytes=readFileSync(path)
  sums[path]=createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''))
}
const med=a=>{
 const b=[...a].sort((x,y)=>x-y)
 return (b[Math.floor(b.length/2)]+b[Math.ceil(b.length/2)-1])/2
}
const fmt=x=>+x.toFixed(2)
const stats=a=>({first:fmt(a[0]),peak:fmt(Math.max(...a)),median:fmt(med(a)),last:fmt(a.at(-1))})
function examine(dir){
 const a=load(dir+'assets.json')
 const get=f=>load(dir+'sessions/'+f+'.json')
 const r=get('repeated'),m=get('memory'),q=get('residency'),d=get('detached')
 for(const s of [r,q,d]){
   assert.ok(s.passed)
   assert.equal(s.asar,a.asar)
   assert.equal(s.tape,d.tape)
   if(s!==d){
     assert.equal(s.initial,s.final);assert.equal(s.repeat*293,s.steps)
     assert.deepEqual(s.observation.errors,[])
     assert.deepEqual(s.observation.outside,[])
   }
 }
 assert.equal(r.repeat,12);assert.equal(q.repeat,24);assert.equal(d.repeat,24)
 assert.equal(r.interval,115);assert.equal(q.interval,47);assert.equal(d.delay,47)
 assert.equal(m.sha256,sums[dir+'sessions/repeated.json'])
 assert.equal(r.samples.length,243);assert.equal(q.samples.length,27)
 assert.equal(d.trace.steps,24*293);assert.ok(d.trace.unchanged)
 assert.deepEqual(d.trace.errors,[]);assert.equal(d.trace.cycles.length,24)
 assert.equal(d.samples.length,26);assert.equal(d.samples.at(-1).at,'done')
 const pilot=m.journal.slice(1)
 const loops=q.samples.slice(1,25)
 const unplugged=d.samples.slice(1,25)
 for(let i=0;i<24;i++){
   assert.equal(loops[i].label,i+1)
   assert.equal(unplugged[i].at,String(i+1))
   assert.equal(d.trace.cycles[i].step,(i+1)*293)
 }
 const main=t=>t.list.find(z=>z.type==='Browser').mb
 const sample=loops.map(t=>({round:t.label,main:main(t),tab:t.list.find(x=>x.type==='Tab').mb,
    gpu:t.list.find(x=>x.type==='GPU').mb,all:t.sum,heap:t.used,detached:unplugged[t.label-1].private}))
 assert.equal(q.samples[25].label,'idle15');assert.equal(q.samples[26].label,'reloaded15')
 const metrics=sample.map(z=>z.detached)
 return {
   asar:a.asar,exe:a.exe,tape:d.tape,sample,screen:d.device,screen2:[q.device.width,q.device.height,q.device.dpr],
   ordinary:{browser:stats(pilot.map(t=>t.processes.Browser)),total:stats(pilot.map(t=>t.private)),
      js:stats(pilot.map(t=>t.heap)),textures:stats(pilot.map(t=>t.live.Texture)),buffers:stats(pilot.map(t=>t.live.Buffer)),
      handlers:stats(pilot.map(t=>t.listeners)),idle:m.idle.private,gc:m.gc.private},
   batch:{browser:stats(sample.map(t=>t.main)),gpu:stats(sample.map(t=>t.gpu)),tab:stats(sample.map(t=>t.tab)),
      total:stats(sample.map(t=>t.all)),js:stats(sample.map(t=>t.heap)),idle:q.samples[25].sum,reloaded:q.samples[26].sum},
   detached:{browser:stats(metrics),idle:d.samples.at(-1).private}
 }
}
const earlier=examine(prior),current=examine(root)
assert.notEqual(earlier.asar,current.asar);assert.equal(earlier.tape,current.tape)
assert.deepEqual(earlier.screen2,current.screen2);assert.deepEqual(earlier.screen,current.screen)
const summary={passed:true,sums,earlier,current}
const table=({first,peak,median,last})=>[first,median,peak,last].map(x=>x.toFixed(1)).join(' / ')
const lines=[
 '# 桌面端素材读取与内存复核',
 '',
 '旧候选包在短时间内反复切换幕别和音频时，主进程私有字节会先增长再回落。检查本地素材请求后，将打包版 WebP 和 MP3 改为进程内复用。相同路径只创建一份不可变内容，同时发出的读取可共享同一份结果，分段请求仅返回所需范围。Web 构建、战录和模拟规则未改动。两份桌面包、各自的文件清单、分进程观测与原始数据均留存。',
 '',
 '下表均为 MiB。每项按第一轮 / 中位数 / 最高 / 最后一轮排列。只取每轮回到编年史后的样本。程序启动、最后静置、重载及主动回收另记，不计入这四项。主进程没有包含渲染进程、音频服务或图形进程。',
 '',
 '| 实验 | 项目 | 媒体修复前 | 媒体修复后 |',
 '| --- | --- | ---: | ---: |'
]
for(const [k,label,rows] of [
 ['ordinary','逐键 12 轮',[['browser','主进程'],['total','进程合计'],['js','渲染页 JS 堆']]],
 ['batch','页面按键 24 轮',[['browser','主进程'],['tab','渲染进程'],['gpu','图形进程'],['total','进程合计'],['js','渲染页 JS 堆']]],
 ['detached','断开连接 24 轮',[['browser','主进程']]]
])for(const [field,name] of rows)lines.push('| '+[label,name,table(earlier[k][field]),table(current[k][field])].join(' | ')+' |')
lines.push('','## 怎样做比较','',
'每次启动都使用发行 EXE 和独立测试灯卷，反复打开同一份「孤灯过海」。每轮从第 0 步到第 293 步，检查所有步号、十八战结局和退出后的存储字节。三种实验之间用不同进程，只在同一种实验内部做前后比较。三项均是重复回看诊断，与两端各半小时的正常对局采样分开统计。机器可能同时处理其他测试，不能将绝对差值当作固定配置要求。',
'',
'1. Playwright 逐次按右箭头，额外等待 115 毫秒。共 12 轮 3,516 步。每次回到编年史等两秒。额外用弱引用计数 WebGL 句柄。末轮再静置 15 秒，前后版进程合计分别为 '+earlier.ordinary.idle+'、'+current.ordinary.idle+' MiB，此后单独请求一次堆回收。纹理句柄不等同于显存量。',
'2. 使用页面内的 DOM 键盘事件，不拦截 WebGL 调用，额外等待 47 毫秒。每次回到编年史等 1.5 秒。窗口 '+current.screen2.join(' × ')+'，最后一项是 DPR。24 轮 7,032 步。末轮额外静置 15 秒，修复前后进程合计分别为 '+earlier.batch.idle+'、'+current.batch.idle+' MiB。重载并再等 15 秒后为 '+earlier.batch.reloaded+'、'+current.batch.reloaded+' MiB。',
'3. 启动独立 EXE，通过仅供这个临时配置使用的回环地址设置同样的 DOM 按键序列。开始前断开调试连接。Windows 从指定测试 PID 读取进程私有字节，以本机目标列表中的标题记录轮次，完成第 24 轮后重新连接读取步号和结果。窗口 '+current.screen.join(' × ')+'，最后一项是 DPR。共 24 轮 7,032 步。没有使用 Playwright 页面监听器。',
'',
'自动播放使用额外延时，并未固定帧间隔。渲染进程 JS 堆是已用堆，进程合计按私有字节相加。受缓存、GPU 驱动与回收时机影响，旧包也会自行回落。不要将主进程峰值的变化解释成整机同等节省，或据此推断任意长的运行情况。',
'',
'## 24 轮逐次主进程读数',
'',
'| 回放 | 页面按键 · 前 | 页面按键 · 后 | 断开连接 · 前 | 断开连接 · 后 |',
'| ---: | ---: | ---: | ---: | ---: |')
for(const [i,s] of earlier.sample.entries()){
 const n=current.sample[i]
 lines.push('| '+[s.round,s.main,n.main,s.detached,n.detached].join(' | ')+' |')
}
lines.push('','[修复前原始报告](../pilot/before-media/sessions/) · [修复后回看](repeated.json) · [页面采样](residency.json) · [独立进程](detached.json) · [散列与计数](media-comparison.json) · [持续实机](PERFORMANCE.md)','')
writeFileSync(root+'sessions/media-comparison.json',JSON.stringify(summary,null,2))
writeFileSync(root+'sessions/MEDIA.md',lines.join('\n'))
console.log(lines.slice(6,17).join('\n'))
