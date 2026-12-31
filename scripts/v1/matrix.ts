import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {simulate,type Tactic} from './policy'
import {classes} from '../../src/sim'

const version=JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)
const [label='trial',offset='20000',count='128',modes='tactician,navigator',pieces='7',idx]=process.argv.slice(2)
const root='reports/v'+version+'/'+label
const styles=modes.split(',') as Tactic[]
type Row=ReturnType<typeof simulate>['row']
function worker(j:number){
 const rows:Row[]=[]
 for(let i=j;i<+count;i+=+pieces){
  const seed=(Math.imul(i+Number(offset),0x9e3779b1)+0x5f356495)>>>0
  for(const style of styles)for(const role of classes.keys())for(const hard of [false,true]){
    rows.push(simulate(seed,role,style,hard).row)
  }
 }
 writeFileSync(root+'/part-'+j+'.jsonl',rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
}
if(idx!=null){
 const deck=process.env.WKS_DECK
 if(deck)classes[0].deck=deck.split(',').map(Number)
 if(process.env.WKS_LAMP)classes[1].deck=process.env.WKS_LAMP.split(',').map(Number)
 worker(+idx)
}
else{
 const start=Date.now()
 if(existsSync(root+'/summary.json'))throw Error('已有记录，请命名另一组')
 mkdirSync(root,{recursive:true})
 await Promise.all(Array.from({length:+pieces},(_,i)=>new Promise<void>((resolve,reject)=>{
   const worker=spawn(process.execPath,['--import','tsx','scripts/v1/matrix.ts',label,offset,count,modes,pieces,String(i)],{windowsHide:true,stdio:'inherit'})
   worker.on('exit',code=>code?reject(Error('worker '+code)):resolve())
 })))
 const all:Row[]=Array.from({length:+pieces},(_,i)=>readFileSync(root+'/part-'+i+'.jsonl','utf8').trim().split('\n').map(x=>JSON.parse(x))).flat()
 const groups=[]
 for(const style of styles)for(const role of classes.keys())for(const hard of [false,true]){
  const subset=all.filter(r=>r.role===role&&r.style===style&&r.hard===hard)
  const summary=(a:Row[])=>({n:a.length,w:a.filter(r=>r.win).length,boss:a.filter(r=>r.reached.length).length,hp:+(a.reduce((n,r)=>n+(r.atBoss[0]||0),0)/a.length).toFixed(1)})
  const entry={style,role,hard,...summary(subset),acts:[1,2,3].map(act=>{
    const entered=subset.filter(r=>r.act!>=act)
    const arrived=entered.filter(r=>r.reached.includes(act))
    const won=entered.filter(r=>r.victories.includes(act))
    const layouts=[0,1,2].map(layout=>({
        layout,entered:entered.filter(r=>r.maps[act-1]===layout).length,arrived:arrived.filter(r=>r.maps[act-1]===layout).length,
        won:won.filter(r=>r.maps[act-1]===layout).length
      }))
      return {layouts,entered:entered.length,arrived:arrived.length,won:won.length,rate:entered.length?+(won.length/entered.length*100).toFixed(3):null,hp:arrived.length?+(arrived.reduce((n,r)=>n+(r.atBoss[act-1]||0),0)/arrived.length).toFixed(2):null}
   }),byMap:[0,1,2].map(n=>summary(subset.filter(r=>r.layout===n)))}
  console.log(style,role,Number(hard),entry.w,entry.boss,entry.hp)
  groups.push(entry)
 }
 const result={version,label,layoutSource:'entry and per-act',offset:+offset,count:+count,deck:process.env.WKS_DECK||'default',lamp:process.env.WKS_LAMP||'default',total:all.length,ms:Date.now()-start,groups}
 writeFileSync(root+'/summary.json',JSON.stringify(result,null,2))
 console.log('elapsed',result.ms)
}
