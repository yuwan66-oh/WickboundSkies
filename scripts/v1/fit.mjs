// Compare independent mechanic changes against the same diagnostic seeds.
// Fixtures are copies of immutable v0.8 combat rules. No running game is patched.
import {cpSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {strict as assert} from 'node:assert'
const n=Number(process.argv[2]||192),folder=process.argv[3]||'tuning'
const path='reports/v1.0/'+folder,temp='.tmp/v1/'+folder
const from='reports/v1.0/holdout/'
const raw=Array.from({length:7},(_,i)=>readFileSync(from+'part-'+i+'.jsonl','utf8').trim().split('\n').map(s=>JSON.parse(s))).flat()
const seeds=Array.from({length:n},(_,i)=>(Math.imul(i+275001,0x9e3779b1)+0x5f356495)>>>0)
const control=raw.filter(x=>seeds.includes(x.seed)&&['navigator','tactician'].includes(x.style))
const variants={
 glaze:[1,'effects',"if(ally&&bolt&&this.has(2)","if(ally&&fire&&this.has(0))mul(.5,'碧油葫芦')\n    if(ally&&bolt&&this.has(2)"],
 ward:[1,'effects',"if(key==='油火'&&this.has(35))","if(key==='油火'&&this.has(0))this.shield(3)\n    if(key==='油火'&&this.has(35))"],
 oil:[1,'effects',"if(flags.blast&&this.has(0))add(2","if(flags.blast&&this.has(0))add(b.stake>=4?3:2"],
 brush:[2,'effects',"relic(24,1.25,seal","relic(24,b.stake<=6?1.75:1.25,seal"],
 cast:[2,'effects',"source.shield(2)","source.shield(b.stake<=6?5:2)"],
 calm:[2,'effects',"relic(24,1.25,seal","if(seal&&this.has(24)&&b.stake<=6)add(3,'点睛笔')\n      relic(24,1.25,seal"],
 current:[2,'effects',"if(ally&&bolt&&this.has(2)","if(ally&&seal&&this.has(24))mul(.5,'点睛笔')\n    if(ally&&bolt&&this.has(2)"],
 wick:[1,'effects',"if(flags.blast&&this.has(0))add(2","if(flags.blast&&this.has(0))add(b.tossed?5:2"]
}
const more={
 charged:[2,'effects',"source.shield(2)","source.shield(b.stake<=6?8:2)"],
 elder:[2,'effects',"relic(24,1.25,seal","relic(24,1.6,seal"],
 ink:[2,'effects',"relic(24,1.25,seal","if(seal&&this.has(24)&&b.stake<=6)add(3,'点睛笔')\n      relic(24,1.25,seal"],
 relic:[2,'effects',"relic(24,1.25,seal","relic(24,b.stake<=6?1.75:1.25,seal"],
 pair:[2,'effects',"relic(24,1.25,seal","relic(24,b.stake<=6?1.5:1.25,seal"],
 draft:[1,'effects',"if(key==='油火'&&this.has(35))","if(key==='油火'&&this.has(0)&&this.b.stake>=4)this.shield(3)\n    if(key==='油火'&&this.has(35))"],
 ...variants
}
const picks=process.argv[4]?process.argv[4].split(','):Object.keys(variants)
if(existsSync(path+'/summary.json'))throw Error('已有报告')
mkdirSync(path,{recursive:true})
const summary={n,trainingOnly:true,source:'v1.0/holdout',changes:{},groups:{}}
function read(name,rows,role){
 const result=summary.groups[name]={role}
 for(const style of ['tactician','navigator'])for(const hard of [false,true]){
   const subset=rows.filter(x=>x.style===style&&x.role===role&&x.hard===hard)
   assert.equal(subset.length,n)
   const wins=subset.filter(x=>x.win).length
   result[style+(hard?'Hard':'Safe')]={wins,rate:+(wins*100/n).toFixed(2),byAct:[1,2,3].map(i=>subset.filter(x=>x.victories.includes(i)).length)}
 }
 console.log(name,Object.values(result).map(g=>g.rate??g))
}
for(const role of [0,1,2])read('reference'+role,control,role)
const source='archive/v0.8'
const run=async key=>{
 const [role,f,orig,newText]=more[key]
 const dir=temp+'/'+key
 mkdirSync(dir+'/scripts/v1',{recursive:true})
 cpSync(source+'/src/sim',dir+'/src/sim',{recursive:true})
 for(const file of ['strategy.ts','v1/policy.ts'])cpSync(source+'/scripts/'+file,dir+'/scripts/'+file)
 const file=dir+'/src/sim/'+f+'.ts'
 let text=readFileSync(file,'utf8')
 if(['charged','elder','ink','relic','pair'].includes(key)){
   text=text.replace("if(ally&&bolt&&this.has(2)","if(ally&&fire&&this.has(0))mul(.8,'碧油葫芦')\n    if(ally&&bolt&&this.has(2)")
   if(key!=='charged')text=text.replace("source.shield(2)","source.shield(b.stake<=6?5:2)")
 }
 assert.ok(text.includes(orig))
 writeFileSync(file,text.replace(orig,newText))
 summary.changes[key]=more[key]
 writeFileSync(dir+'/driver.ts',`import {simulate} from './scripts/v1/policy'
import {writeFileSync} from 'node:fs'
const rows=[]
for(const seed of ${JSON.stringify(seeds)})for(const style of ['navigator','tactician'] as const)for(const hard of [true,false]){
 const {row}=simulate(seed,${role},style,hard)
 rows.push(row)
}
writeFileSync('${path}/${key}.jsonl',rows.map(r=>JSON.stringify(r)).join('\\n')+'\\n')`)
 await new Promise((done,fail)=>{
    const child=spawn(process.execPath,['--import','tsx',dir+'/driver.ts'],{stdio:'inherit',windowsHide:true})
    child.on('exit',code=>code?fail(Error(key+' '+code)):done())
 })
 read(key,readFileSync(path+'/'+key+'.jsonl','utf8').trim().split('\n').map(x=>JSON.parse(x)),role)
}
await Promise.all(picks.map(run))
writeFileSync(path+'/summary.json',JSON.stringify(summary,null,2))
