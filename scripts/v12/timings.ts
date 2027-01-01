/** Release measurements embedded in the local gallery. Keep the original
 * interval order, including the gap containing each input. The chart is
 * deliberately optional while frames are still being collected. */
import {strict as assert} from 'node:assert'
import {existsSync,readFileSync} from 'node:fs'
import {classes,def} from '../../src/sim'
import {digest,folder} from './frames'

const seal=['三钟尽碎','破护钟阵','千钧一击','烛龙绝杀']
const groups=['同局实测','连续巡查','新进程首战','演武与高光']
type Device={width:number;height:number;dpr:number}
type Trace={times:number[];fps:number;max:number;p95:number;first:number;screen:string}
type Chart={key:string;pair?:string;label:string;group:number;web:Trace;native:Trace}
function trace(dt:number[],stats:any,first:number,device:Device):Trace{
  const times=dt.map(n=>+n.toFixed(3))
  assert.ok(times.every(x=>Number.isFinite(x)&&x>0))
  assert.equal(times.length,stats.n??stats.intervals)
  assert.ok(Math.abs(1000*dt.length/dt.reduce((s,x)=>s+x,0)-stats.fps)<.011)
  assert.ok(Math.abs(Math.max(...times)-stats.max)<.06)
  return {times,fps:stats.fps,max:stats.max,p95:stats.p95,first,
    screen:device.width+' × '+device.height+' · '+Math.round(device.dpr*100)+'%'}
}
const ordinary=(x:any,device:Device)=>trace(x.frameToFrame,x.fps,x.inputToDraw,device)
function burst(x:any,device:Device){
  const list=x.trace.list as number[][]
  assert.ok(x.j>=1&&x.j<list.length)
  const dt=list.slice(x.j).map((e,i)=>e[0]-list[x.j-1+i][0])
  return trace(dt,x.burst,x.inputToFirst,device)
}
export function timings(web:string,pairs:{key:string;scene:string;title:string;card?:string;seed:number}[]){
  const native='releases/v1.2/WickboundSkies-win32-x64/resources/app.asar'
  if(!existsSync(native))return
  const reports:Record<string,any>={},files:Record<string,string>={}
  const builds={web,native:digest(readFileSync(native))}
  for(const group of ['surfaces','sustained','burst'])for(const host of ['web','native'] as const){
    const id=group+'-'+host,path=folder+'/'+id+'.json'
    if(!existsSync(path))return
    const bytes=readFileSync(path),r=JSON.parse(bytes.toString('utf8'))
    if(!r.passed||r.build!==builds[host])return
    files[id]=digest(bytes)
    reports[id]=r
  }
  const rows:Chart[]=[]
  for(const [i,kind] of ['surfaces','sustained','surfaces','burst'].entries()){
    const W=reports[kind+'-web'],N=reports[kind+'-native']
    const field=['samples','samples','boots','sessions'][i]
    assert.equal(W[field].length,[14,4,6,40][i])
    assert.equal(N[field].length,W[field].length)
    for(const [n,w] of W[field].entries()){
      const a=N[field][n]
      if(i===3){
        assert.equal(w.name,a.name)
        const [category,id]=w.name.split('-')
        const label=category==='cast'?def(+id).name:category==='surge'?classes[+id].name+' · 狂潮':seal[+id]
        assert.ok(label)
        rows.push({key:w.name,label,group:i,web:burst(w,W.device),native:burst(a,N.device)})
        continue
      }
      assert.equal(w.seed,a.seed)
      if(i===2){
        assert.equal(w.role,a.role)
        rows.push({key:'boot-'+n,label:classes[w.role].name+' · '+w.device.width+' × '+w.device.height+' · '+w.seed,group:i,
          web:ordinary(w,w.device),native:ordinary(a,a.device)})
        continue
      }
      const pair=pairs.find(z=>z.key===w.key)!
      assert.equal(w.key,a.key);assert.equal(w.seed,pair.seed)
      const label=pair.scene+' · '+(pair.card??pair.title)+' · '+pair.seed
      rows.push({key:(i?'hold-':'scene-')+w.key,pair:w.key,label,group:i,web:ordinary(w,W.device),native:ordinary(a,N.device)})
    }
  }
  assert.equal(new Set(rows.map(t=>t.key)).size,64)
  return {groups,rows,files}
}
