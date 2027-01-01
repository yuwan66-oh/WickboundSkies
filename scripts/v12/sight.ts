import {writeFileSync,mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {tour} from '../v11/route'
import {takes,restore,folder} from './frames'
import {survey} from '../../src/view/field'
import {nameplates,overlaps} from '../../src/view/annotations'
import {captions} from '../../src/view/notation'
import {inscriptions} from '../../src/view/inscriptions'
import {cells,incoming,pickCell,iso,type Battle} from '../../src/sim'

const tests=Number(process.argv[2])||84
const distances:number[]=[]
const record={
  largeType:{n:0,p50:0,p95:0,p99:0,max:0,over150:0,over200:0},
  tests, seed:2091401, scales:[1,1.12,1.25], samples:0,layouts:0,cells:0,labels:0,mirrors:0,gone:0,inscriptions:0,pictograms:0,crosses:0,words:0,
  nameplates:0,shifted:0,furthest:0,maxDanger:0,issues:0,examples:[] as unknown[]
}
function observe(b:Battle,seed:number){
 const f=survey(b)
 record.samples++
 for(const p of cells){
   const z=f.view[p]
   const d=z.broken?0:incoming(b,p)
   assert.equal(z.caption?Number(z.caption.split('−').at(-1)):0,d)
   assert.equal(z.caption.startsWith('镜'),z.mirror)
   record.cells++
   record.gone+=Number(z.broken)
 }
 for(const scale of record.scales)for(const patterns of [false,true]){
   const badges=inscriptions(b,f,patterns)
   const labels=[...captions(b,f,scale,patterns,badges).values()]
   const plates=[...nameplates(b,scale,[...labels,...badges]).values()]
   const fail=(why:string,details:unknown)=>{
     record.issues++
     if(record.examples.length<10)record.examples.push({why,seed,act:b.act,room:b.room,node:b.node,turn:b.turn,scale,patterns,details})
   }
   record.layouts++
   record.labels+=labels.length
   record.mirrors+=labels.filter(q=>q.design>=2).length
   record.maxDanger=Math.max(record.maxDanger,labels.length)
   record.nameplates+=plates.length
   record.inscriptions+=badges.length
   for(const [j,n] of badges.entries()){
     if(n.kind==='text')record.words++
     else if(n.kind==='element')record.pictograms++
     else record.crosses++
     if(pickCell(n.x,n.y)!==n.p&&!(n.kind==='text'&&n.text==='雨'))fail('mark outside cell',n)
     for(let k=0;k<j;k++)if(overlaps(n,badges[k],.5))fail('two inscriptions',[n,badges[k]])
     for(const q of labels)if(overlaps(n,q,.5)||overlaps(n,{...q,...iso(q.p)},.5))fail('mark and warning',[n,q])
     for(const a of plates)if(overlaps(n,a.rect,1))fail('mark and health',[n,a.rect])
   }
   for(const a of labels){
     if(pickCell(a.x,a.y)!==a.p||a.y-a.h/2<84||a.y+a.h/2>603||Math.abs(a.x-800)+a.w/2>516)fail('cell',a)
     for(const b of labels)if(b.p>a.p&&overlaps(a,b,1))fail('two damage numbers',[a,b])
   }
   for(const a of plates){
     const r=a.rect
     if(scale===1.25&&patterns)distances.push(Math.round(Math.hypot(a.dx,a.dy)))
     record.shifted+=Number(Math.hypot(a.dx,a.dy)>20)
     record.furthest=Math.max(record.furthest,Math.round(Math.hypot(a.dx,a.dy)))
     for(const b of plates)if(a!==b&&overlaps(r,b.rect,1))fail('two health bars',[a,b])
     for(const b of labels)if(overlaps(r,b,1))fail('damage and health',[a,b])
     if(r.x-r.w*.5<295.99||r.x+r.w*.5>1253.01)fail('tooltip lane',r)
     if(r.y-r.h/2<-.01||r.x-r.w/2<0||r.y+r.h/2>603||r.x+r.w/2>1600)fail('edge',a)
   }
 }
}
for(const z of takes()){
 const {s,meta}=restore(z)
 observe(s.game!.battle!,meta.seed)
}
for(let i=0;i<tests;i++){
 const seed=record.seed+i
 tour({role:i%3,seed,style:i%4===0?'navigator':'tactician',tier:i%11,curate:true,hard:i%2===0},(s,c,phase)=>{
   if(phase==='before'&&s.game!.stage==='battle')observe(s.game!.battle!,seed)
 })
 if(i%12===11)console.log(i+1,record.samples,record.layouts,record.issues)
}
distances.sort((a,b)=>a-b)
const n=distances.length
record.largeType={n,p50:distances[n>>1],p95:distances[Math.floor(n*.95)],p99:distances[Math.floor(n*.99)],
  max:distances.at(-1)!,over150:distances.filter(v=>v>150).length,over200:distances.filter(v=>v>200).length}
mkdirSync(folder,{recursive:true})
writeFileSync(folder+'/legibility.json',JSON.stringify(record,null,2))
console.log({...record,examples:record.examples.slice(0,1)})
assert.equal(record.issues,0)
