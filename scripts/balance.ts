import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {playRun,type Style} from './strategy'
import {performance} from 'node:perf_hooks'
const args=process.argv.slice(2)
const count=Number(args[0]??48),first=Number(args[1]??1001)
const version='v'+JSON.parse(readFileSync('package.json','utf-8')).version.slice(0,3)
const dir='reports/'+version
const start=performance.now()
const rows:ReturnType<typeof playRun>[]=[],summary=[]
for(const hard of [false,true])for(const style of ['random','armor','tactician'] as Style[]){
  const set:typeof rows=[]
  for(let i=0;i<count;i++)for(const role of [0,1])set.push(playRun(first+i,role,style,hard))
  const mean=(key:'turns'|'progress'|'damage'|'plays')=>+(set.reduce((n,x)=>n+x[key],0)/set.length).toFixed(2)
  const group={style,hard,n:set.length,boss:set.filter(x=>x.boss).length,phase2:set.filter(x=>x.phase2).length,wins:set.filter(x=>x.win).length,
    sword:set.filter(x=>x.role===0&&x.win).length,lamp:set.filter(x=>x.role===1&&x.win).length,
    turns:mean('turns'),progress:mean('progress'),plays:mean('plays'),max:Math.max(...set.map(x=>x.bestHit))}
  rows.push(...set);summary.push(group);console.log(JSON.stringify(group))
}
const data={version,count,first,permanentUpgrades:0,perfect:false,elapsedMs:Math.round(performance.now()-start),summary,rows}
mkdirSync(dir,{recursive:true})
writeFileSync(dir+'/'+(args[2]||'balance')+'.json',JSON.stringify(data,null,2))
console.log(data.elapsedMs+' ms')
