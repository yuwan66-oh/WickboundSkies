/** Once the fixed-input test completes, distinguish private memory (all
 * Electron processes) from the heap of the page and visible WebGL handles.
 * The final diagnostic collection is explicitly outside ordinary samples.
 */
import {strict as check} from 'node:assert'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const root='reports/v1.0/sessions/'
const file=root+'repeated.json'
const data=readFileSync(file)
const s=JSON.parse(data.toString('utf8'))
check.equal(s.passed,true);check.equal(s.initial,s.final)
check.ok(s.repeat>=12&&s.steps===s.repeat*293)
const rows=s.samples.filter(z=>z.label==='journal')
const normal=rows.slice(1)
check.equal(normal.length,s.repeat)
const idle=s.samples.find(z=>z.label==='idle15')
const diag=s.samples.find(z=>z.label==='diagnostic-gc')
const regular=s.samples.filter(z=>!['idle15','diagnostic-gc'].includes(z.label))
const roles=[...new Set(regular.flatMap(z=>z.proc.map(q=>q.type)))].sort()
const mb=x=>+x.toFixed(2)
const byProc=(p,t)=>mb(p.proc.filter(z=>z.type===t).reduce((a,q)=>a+q.private,0))
for(const point of s.samples){
  check.ok(point.tree.documents>=1)
  check.ok(Object.values(point.resources).every(r=>r.live===r.created-r.deleted-r.expired))
}
const overview=row=>({cycle:row.cycle,time:row.at,heap:row.heap,private:row.private,working:row.working,
 processes:Object.fromEntries(roles.map(k=>[k,byProc(row,k)])),nodes:row.tree.nodes,listeners:row.tree.jsEventListeners,
 live:Object.fromEntries(Object.entries(row.resources).map(([k,q])=>[k,q.live]))})
const total={
 passed:true,sha256:createHash('sha256').update(data).digest('hex'),repeat:s.repeat,steps:s.steps,segments:18*s.repeat,delay:s.interval,
 journal:rows.map(overview),idle:overview(idle),gc:overview(diag),
 privatePeak:Math.max(...regular.map(x=>x.private)),heapPeak:Math.max(...regular.map(x=>x.heap)),
 workingPeak:Math.max(...regular.map(x=>x.working))
}
let md='# 同一条三幕战录重复播放\n\n'
md+='Windows 正式桌面版，一个 Electron 进程树和一份新建的隔离灯卷。逐次打开「孤灯过海」，从第 0 步用右方向键走完 293 步，回到编年史。共 '+s.repeat+' 次、'+s.steps+' 次按键、'+total.segments+' 个战斗片段。每步额外等待 '+s.interval+' 毫秒。每轮核对所有步号、结局和本卷存储字节，初末一致。该实验监测内存，未纳入帧率测试。\n\n'
md+='表格在每次离开战录、回到同一菜单两秒后取样。单位 MiB，工作集和私有字节是各进程相加。单列进程角色的私有字节。JS 堆为渲染页已用堆。最后两行分别是第 '+s.repeat+' 轮后再等待 15 秒，以及额外主动请求一次 CDP 堆回收后的诊断样本。普通测试期间未发出强制回收请求。\n\n'
const header=['轮次','秒','JS 堆','工作集','私有合计',...roles,'文档','DOM 节点','监听器','纹理','缓冲区']
md+='| '+header.join(' | ')+' |\n|'+header.map(()=>'---:').join('|')+'|\n'
for(const x of [...rows,idle,diag]){
 const key=x===diag?'回收后':x===idle?'静置':x.cycle||'开始'
 md+='| '+[key,mb(x.at),mb(x.heap),x.working,x.private,...roles.map(t=>byProc(x,t)),x.tree.documents,x.tree.nodes,x.tree.jsEventListeners,x.resources.Texture.live,x.resources.Buffer.live].join(' | ')+' |\n'
}
md+='\n包含各场和首领结算的 '+regular.length+' 个常规采样点中，JS 堆峰值 '+mb(total.heapPeak)+' MiB，私有字节峰值 '+mb(total.privatePeak)+' MiB，工作集峰值 '+mb(total.workingPeak)+' MiB。\n\n'
md+='纹理、缓冲区为尚未显式删除且弱引用仍可到达的 WebGL 句柄。数量不等于驻留显存字节。工作集合计可能重复统计共享页。进程缓存、音频、图像和图形驱动的占用不能直接由 JS 堆推断。原始记录含各战斗、结局和回营的进程与句柄计数。每次同一战录，覆盖回看、重载与多轮使用场景，不能保证任意驱动或任意长时间运行的表现。\n'
writeFileSync(root+'MEMORY.md',md)
writeFileSync(root+'memory.json',JSON.stringify(total,null,2))
console.log(md)
