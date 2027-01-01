/** Separate hold-out for the branch-rich paths. Keep these seeds out of
 * adjustment and the 4096-seed core route study. Both strategies and both
 * controls take the same optional stops with the same choice policy. */
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {existsSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {classes,devices,tales,verifiedBackup,encode} from '../../src/sim'
import {tour} from './route'
const root='reports/v1.1/detours'
const first=12918371,n=1024,workers=4
const seed=(offset:number,i:number)=>(Math.imul(offset+i,0x9e3779b1)+0x5f356495)>>>0
const configs=['tactician','navigator','random','armor'] as const
const path=(w:number)=>root+'/part-'+w+'.jsonl'
const digest=(v:string)=>createHash('sha256').update(v).digest('hex')
const runWorker=(w:number)=>{
 const lines=[]
 for(let i=w;i<n;i+=workers){
   for(const role of classes.keys())for(const hard of [false,true])for(const style of configs){
     const {row,s}=tour({seed:seed(first,i),style,hard,role,tier:0})
     if(i<workers)assert.ok(verifiedBackup(encode(s)))
     if(row.win)assert.ok(row.bosses===3&&row.visits.length===6&&new Set(row.visits).size===6)
     lines.push(JSON.stringify(row))
   }
   if(i%100===0)console.log(i)
 }
 const content=lines.join('\n')+'\n'
 if(existsSync(path(w)))assert.equal(digest(readFileSync(path(w),'utf8')),digest(content))
 else writeFileSync(path(w),content,{flag:'wx'})
}
if(process.argv[2])runWorker(Number(process.argv[2]))
else{
 mkdirSync(root,{recursive:true})
 const indexes=Array.from({length:workers},(_,i)=>i)
 await Promise.all(indexes.map(i=>new Promise<void>((done,fail)=>{
   const kid=spawn(process.execPath,['--import','tsx','scripts/v11/detours.ts',String(i)],{stdio:'inherit',windowsHide:true})
   kid.on('error',fail)
   kid.on('exit',k=>k?fail(Error('Worker '+i+' returned '+k)):done())
 })))
 type Row=ReturnType<typeof tour>['row']
 const rows:Row[]=indexes.flatMap(i=>readFileSync(path(i),'utf8').trim().split('\n').map(s=>JSON.parse(s)))
 const seeds=[...new Set(rows.map(z=>z.seed))].sort((a,b)=>a-b)
 const expected=Array.from({length:n},(_,i)=>seed(first,i)).sort((a,b)=>a-b)
 assert.deepEqual(seeds,expected)
 const other=new Set<number>()
 for(const [start,count] of [[4507001,4096],[8114097,256],[6283001,192],[610000,256],[1150003,2048],[3912705,96]])
   for(let i=0;i<count;i++)other.add(seed(start,i))
 assert.ok(seeds.every(z=>!other.has(z)))
 assert.equal(rows.length,n*3*4*2)
 assert.equal(new Set(rows.map(z=>[z.style,z.hard,z.role,z.seed].join('-'))).size,rows.length)
 const campaigns=[]
 for(const style of [...configs,'paired'])for(const hard of [false,true]){
   const selected=rows.filter(z=>z.hard===hard&&(style==='paired'?z.style==='tactician'||z.style==='navigator':z.style===style))
   const byRole=classes.map((c,id)=>{
     const group=selected.filter(g=>g.role===id)
     const wins=group.filter(g=>g.win)
     const ends=[1,2,3].map(act=>group.filter(t=>(t.bosses??0)>=act).length)
     assert.equal(ends[2],wins.length)
     return {role:c.name,n:group.length,w:wins.length,pct:+(wins.length*100/group.length).toFixed(2),ends}
   })
   campaigns.push({style,hard,byRole})
   console.log(style,hard,byRole.map(z=>z.pct))
 }
 const controls=rows.filter(z=>z.style==='armor'||z.style==='random')
 const frequency=(a:number[],len:number)=>Array.from({length:len},(_,i)=>a.filter(v=>v===i).length)
 const visits=frequency(rows.flatMap(r=>r.visits),tales.length)
 const gifts=frequency(rows.flatMap(r=>r.gifts),2*tales.length)
 const cards=frequency(rows.flatMap(r=>r.newCards.map(id=>id-84)),9)
 const fixtures=devices.map((_,j)=>rows.reduce((n,x)=>n+x.rigs[j],0))
 const result={first,n,seedHash:digest(seeds.join(',')),other:other.size,entries:rows.length,campaigns,controls:controls.length,
   controlWins:controls.filter(z=>z.win).length,visits,gifts,cards,fixtures,passed:false}
 try{
   assert.ok([...visits,...gifts,...cards,...fixtures].every(x=>x>0))
   assert.equal(result.controlWins,0)
   result.passed=true
 }finally{writeFileSync(root+'/outcomes.json',JSON.stringify(result,null,2))}
}
