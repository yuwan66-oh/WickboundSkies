/** Local test only. Start our packaged EXE with a blank temporary profile.
 * Send an in-page DOM key sequence, disconnect the local debugger during
 * all measured cycles, then use Get-Process on that one test PID only.
 * There is no Playwright observer in this run. The pipe reports only
 * the main process and cannot be used to estimate whole-app memory. */
import {spawn} from 'node:child_process'
import {resolve} from 'node:path'
import {mkdtempSync,readFileSync,existsSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {strict as assert} from 'node:assert'
import {pathExe,report} from '../lab.ts'
import {scenes} from '../../src/ui/chronicle.ts'
import {importReel,Reel} from '../../src/sim/index.ts'
const repeat=Number(process.argv[2]||24), delay=Number(process.argv[3]||47)
const label=process.argv[4]||'detached'
assert.match(label,/^[a-zA-Z0-9-]+$/)
const dest=report+'/sessions/'+label+'.json'
assert.ok(!existsSync(dest))
const profile=mkdtempSync(resolve('.tmp/v1','direct-'))
const scene=scenes.findIndex(t=>t.id==='duel')
const tape=readFileSync('assets/replays/duel.json')
const n=new Reel(importReel(tape.toString('utf8'))).length
const hash=b=>createHash('sha256').update(b).digest('hex')
const asar=resolve(pathExe,'../resources/app.asar')
const result={asar:hash(readFileSync(asar)),tape:hash(tape),repeat,delay,passed:false,started:new Date().toISOString(),samples:[]}
const flush=()=>writeFileSync(dest,JSON.stringify(result,null,2))
const instance=spawn(pathExe,['--user-data-dir='+profile,'--enable-precise-memory-info','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'],{windowsHide:true,stdio:['ignore','ignore','pipe']})
let port=0
instance.stderr.on('data',buf=>{
 const hit=/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(String(buf))
 if(hit)port=Number(hit[1])
})
async function connect(){
 const url='http://127.0.0.1:'+port
 let page
 for(let i=0;i<120;i++){
  const list=await fetch(url+'/json/list').then(t=>t.json())
  page=list.find(t=>t.type==='page'&&t.url==='wick://game/index.html')
  if(page)break
  await wait(120)
 }
 assert.ok(page)
 const address=new URL(page.webSocketDebuggerUrl)
 assert.equal(address.host,'127.0.0.1:'+port)
 const ws=new WebSocket(address)
 await new Promise((ok,bad)=>{ws.onopen=ok;ws.onerror=bad})
 let id=0
 const exec=async expression=>{
   const response=new Promise((ok,bad)=>{
     ws.onmessage=m=>{
       const obj=JSON.parse(m.data)
       if(obj.id!==id)return
       const err=obj.error||obj.result?.exceptionDetails
       if(err)bad(Error(JSON.stringify(err)));else ok(obj.result.result.value)
     }
   })
   ws.send(JSON.stringify({id:++id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true,userGesture:true}}))
   return response
 }
 return {exec,close:async()=>{const closed=new Promise(ok=>{ws.onclose=ok});ws.close();await closed}}
}
async function setup(scene,repeat,delay,n){
 const wait=ms=>new Promise(done=>setTimeout(done,ms)),q=x=>document.querySelector(x)
 for(let i=0;i<160&&(q('#loading')||!q('[data-do="journal"]'));i++)await wait(100)
 const b=(name,i)=>q('[data-do="'+name+'"]'+(i==null?'':'[data-i="'+i+'"]')).click()
 const s=window.__measure={start:Date.now(),steps:0,cycles:[],errors:[],size:[innerWidth,innerHeight,devicePixelRatio]}
 window.addEventListener('error',event=>s.errors.push(event.message))
 window.addEventListener('unhandledrejection',event=>s.errors.push(String(event.reason)))
 b('role',2);b('journal')
 const previous=JSON.stringify(localStorage)
 document.title='WKS detached 0'
 const seq=async()=>{
   await wait(3800)
   for(let i=1;i<=repeat;i++){
     b('demo',scene)
     for(let step=0;step<100&&!q('#scrub');step++)await wait(50)
     const at=()=>Number(q('#scrub')?.value)
     if(at()!==0)throw Error('Start index '+at())
     for(let j=1;j<=n;j++){
       for(const type of ['keydown','keyup'])document.body.dispatchEvent(new KeyboardEvent(type,{key:'ArrowRight',code:'ArrowRight',bubbles:true,cancelable:true}))
       if(at()!==j)throw Error('Invalid step '+j)
       s.steps++
       await wait(delay)
     }
     // The last blow remains visible until the receipt animation ends.
     for(let i=0;i<90&&q('#frame').dataset.scene!=='victory';i++)await wait(60)
     if(q('#frame').dataset.scene!=='victory')throw Error('Ending')
     b('stopTape')
     await wait(1200)
     if(!q('[data-do="demo"]')||JSON.stringify(localStorage)!==previous)throw Error('Return or save bytes')
     s.cycles.push({i,step:s.steps,heap:performance.memory.usedJSHeapSize,nodes:document.querySelectorAll('*').length})
     document.title='WKS detached '+i
     await wait(1800)
   }
   await wait(13000)
   s.end=Date.now();s.unchanged=JSON.stringify(localStorage)===previous
   document.title='WKS detached done'
 }
 seq().catch(e=>{s.errors.push(String(e));document.title='WKS detached failed'})
 return s.size
}
let monitor
try{
 const file=resolve(profile,'DevToolsActivePort')
 for(let i=0;i<120&&!port;i++){
   if(existsSync(file))port=Number(readFileSync(file,'utf8').split('\n')[0])
   if(!port)await wait(120)
 }
 assert.ok(Number.isInteger(port)&&port>0&&port<65536,'No test endpoint')
 // Wait for the first navigation to replace about:blank before injecting.
 await wait(2500)
 const attach=await connect()
 const script='('+setup.toString()+')('+[scene,repeat,delay,n].join(',')+')'
 result.device=await attach.exec(script)
 await attach.close()
 result.disconnected=new Date().toISOString()
 const pid=instance.pid
 assert.ok(Number.isSafeInteger(pid)&&pid>0)
 const command=String.raw`$ErrorActionPreference='Stop'
 $previous='Waiting'
 $until=[DateTime]::UtcNow.AddSeconds(${Math.ceil(repeat*(n*(delay+75)/1000+8)+50)})
 while([DateTime]::UtcNow -lt $until){
   $game=Get-Process -Id ${pid}
   # A hidden window has no MainWindowTitle. Read only the local target list.
   # No debugging socket is opened between the two explicit connections.
   $caption=(Invoke-RestMethod -Uri 'http://127.0.0.1:${port}/json/list' -TimeoutSec 4 | Where-Object {$_.url -eq 'wick://game/index.html'}).title
   if($caption -match '^WKS detached (\d+|done|failed)$' -and $previous -ne $caption){
      $previous=$caption
      Write-Output ($Matches[1]+' '+$game.PrivateMemorySize64+' '+$game.WorkingSet64)
      if($Matches[1] -in @('done','failed')){exit 0}
   }
   Start-Sleep -Milliseconds 940
 }
 exit 1`
 monitor=spawn('powershell.exe',['-NoProfile','-NonInteractive','-WindowStyle','Hidden','-Command',command],{windowsHide:true,stdio:['ignore','pipe','inherit']})
 const t0=Date.now()
 let pending=''
 monitor.stdout.on('data',buf=>{
  pending+=buf.toString()
  let idx
  while((idx=pending.indexOf('\n'))!==-1){
    const [at,p,w]=pending.slice(0,idx).trim().split(' ')
    pending=pending.slice(idx+1)
    const info={at,s:(Date.now()-t0)/1000,private:+(+p/1048576).toFixed(2),working:+(+w/1048576).toFixed(2)}
    result.samples.push(info);flush()
    console.log(at,info.private,info.working)
  }
 })
 const exit=await new Promise(done=>monitor.once('exit',done))
 result.attaching=new Date().toISOString()
 const end=await connect()
 result.trace=await end.exec('window.__measure')
 await end.close()
 assert.equal(exit,0);assert.deepEqual(result.trace.errors,[])
 assert.equal(result.trace.cycles.length,repeat)
 assert.equal(result.trace.steps,n*repeat);assert.equal(result.trace.unchanged,true)
 assert.deepEqual(result.samples.map(z=>z.at),[...Array.from({length:repeat+1},(_,i)=>String(i)),'done'])
 assert.equal(hash(readFileSync(asar)),result.asar)
 result.passed=true
}finally{
 if(monitor&&monitor.exitCode===null)monitor.kill()
 if(instance.exitCode===null&&port){
   try{
     const end=await connect()
     await end.exec('setTimeout(()=>window.close(),30);true')
     await end.close()
     for(let i=0;i<50&&instance.exitCode===null;i++)await wait(120)
   }catch{}
 }
 if(instance.exitCode===null)instance.kill()
 result.ended=new Date().toISOString()
 flush()
}
