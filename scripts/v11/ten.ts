import {strict as assert} from 'node:assert'
import {spawn} from 'node:child_process'
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {tour} from './route'
import {hero,king,classes,verifiedBackup,encode} from '../../src/sim'
import {createHash} from 'node:crypto'
const confirm=(path:string,bytes:string)=>{
 if(!existsSync(path))return writeFileSync(path,bytes,{flag:'wx'})
 const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
 assert.equal(digest(bytes),digest(readFileSync(path,'utf8')),'A previous run differs. Use another label to keep independent observations.')
}
const [label='ten',offset='6283001',size='192',workers='4',part]=process.argv.slice(2)
assert.match(label,/^[a-z0-9-]+$/)
const root='reports/v1.1/'+label
const cases=['navigator','tactician'] as const
const check=(index:number)=>{
 const out=[]
 const seed=(Math.imul(+offset+index,0x9e3779b1)+0x5f356495)>>>0
 for(const forged of [false,true])for(const style of cases)for(const hard of [false,true])for(const role of [0,1,2]){
   const {s,row}=tour({seed,style,role,hard,tier:10,forged})
   const game=s.game!,b=game.battle!
   const lastHit=b.effects.filter(e=>e.kind==='hit'&&e.ally&&e.removed).at(-1)
   const terminal=hero(b).hp===0
   if(index===0)assert.ok(verifiedBackup(encode(s)))
   assert.equal(row.win,!terminal)
   out.push({...row,node:b.node,round:b.turn,foeHP:king(b)?.hp,damageSource:lastHit?.element})
 }
 return out
}
if(part!=null){
 const rows=[]
 for(let i=+part;i<+size;i+=+workers){
   rows.push(...check(i))
   if(i%20===0)console.log(i)
 }
 confirm(root+'/part-'+part+'.jsonl',rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
}else{
 assert.ok(Number.isSafeInteger(+size)&&+size>0&&Number.isSafeInteger(+workers)&&+workers>0&&+workers<=+size)
 mkdirSync(root,{recursive:true})
 await Promise.all(Array.from({length:+workers},(_,i)=>new Promise<void>((done,fail)=>{
   const kid=spawn(process.execPath,['--import','tsx','scripts/v11/ten.ts',label,offset,size,workers,String(i)],{stdio:'inherit',windowsHide:true})
   kid.on('close',code=>code?fail(Error(String(code))):done());kid.on('error',fail)
 })))
 const rows:ReturnType<typeof check>=Array.from({length:+workers},(_,i)=>readFileSync(root+'/part-'+i+'.jsonl','utf8').trim().split('\n').map(x=>JSON.parse(x))).flat()
 assert.equal(rows.length,+size*24)
 assert.equal(new Set(rows.map(x=>[x.seed,x.role,x.hard,x.forged,x.style].join('-'))).size,rows.length)
 const summary=[]
 for(const full of [false,true])for(const hard of [false,true])for(const style of ['both',...cases]){
  const rr=rows.filter(t=>t.hard===hard&&t.forged===full&&(t.style===style||style==='both'))
  const groups=classes.map((z,role)=>{
    const a=rr.filter(x=>x.role===role)
    const lost=a.filter(t=>!t.win)
    const group=(fn:(v:typeof lost[number])=>string)=>{
      const c:Record<string,number>={}
      for(const x of lost)c[fn(x)]=(c[fn(x)]||0)+1
      return c
    }
    return {role:z.name,n:a.length,w:a.length-lost.length,pct:+(100-100*lost.length/a.length).toFixed(2),
        fatal:group(x=>x.damageSource??'other'),node:group(x=>x.act+'-'+x.node),turns:group(x=>String(x.round))}
  })
  summary.push({full,hard,style,groups})
  console.log(full,hard,style,groups.map(g=>g.pct))
 }
 confirm(root+'/ten.json',JSON.stringify({label,offset:+offset,n:+size,battles:rows.length,summary,passed:true},null,2))
}
