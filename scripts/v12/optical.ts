/** Image-space review metrics on the paired, unmodified gameplay JPEGs.
 * No image regeneration, segmentation by colour, or hand picked regions.
 * Values are point-of-comparison proxies, not a claim of user accuracy. */
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync} from 'node:fs'
import sharp from 'sharp'
import {cells,iso} from '../../src/sim'
import {survey,courts} from '../../src/view/field'
import {captions} from '../../src/view/notation'
import {digest,folder,restore,takes} from './frames'

const root='screenshots/v1.2/'
const pairs=JSON.parse(readFileSync(folder+'/compare.json','utf8'))
assert.ok(pairs.passed)
function q(a:number[],p=.5){
 assert.ok(a.length)
 return +[...a].sort((x,y)=>x-y)[Math.max(0,Math.ceil(p*a.length)-1)].toFixed(2)
}
const delta=(arr:number[])=>Math.max(...arr)-Math.min(...arr)
const grid=async(path:string,hash:string)=>{
 const input=readFileSync(root+path)
 assert.equal(digest(input),hash)
 const {data,info:{width,height,channels}}=await sharp(input).removeAlpha().raw().toBuffer({resolveWithObject:true})
 assert.equal(channels,3)
 const scale=Math.min(width/1600,height/900)
 const y=(x:number,y:number)=>{
   const u=Math.floor(width/2+(x-800)*scale)
   const v=Math.floor(height/2+(y-450)*scale)
   const j=3*(u+width*v)
   return (54*data[j]+183*data[j+1]+19*data[j+2])/256
 }
 return {y,scale,width,height}
}
async function ridges(path:string,hash:string){
 const {y:luma,scale}=await grid(path,hash)
 const lines:number[]=[],flanks:number[]=[]
 for(const p of cells){
   // Both orientations of every unique interior edge. Sample the middle
   // 70% of its length, far enough from the corner inlays.
   for(const k of [1,7]){
     if(k===1?p%7===6:p>=42)continue
     const a=iso(p),b=iso(p+k),u=a.x-b.x,v=b.y-a.y
     const len=Math.hypot(u,v),span:number[]=[],off:number[]=[]
     for(let j=-8;j<=8;j++){
       const x=(a.x+b.x)*.5+u*.35*j/8
       const y=(a.y+b.y)*.5+v*.35*j/8
       const sample=(d:number)=>luma(x+d*v/len/scale,y-d*u/len/scale)
       const profile=(d:number)=>delta(Array.from({length:13},(_,k)=>sample(d+k-6)))
       span.push(profile(0))
       off.push((profile(-17)+profile(17))*.5)
     }
     lines.push(q(span));flanks.push(q(off))
   }
 }
 assert.equal(lines.length,84)
 return {edges:lines.length,median:q(lines),control:q(flanks),p25:q(lines,.25),p75:q(lines,.75),values:lines}
}
const cases=takes()
const evidence:any={units:'8 bit weighted RGB luma range in 13 pixel transverse profiles, median of 17 locations per edge, median of 84 internal edges. 17 pixel parallel controls.',scenery:[],signals:[],plates:0}
for(const {key} of courts){
 const id=key+'-idle',rows=[]
 for(const v of pairs.builds){
   const proof=v.shots[id]
   rows.push(await ridges(v.version+'/'+id+'.jpg',proof.sha256))
 }
 const [before,after]=rows
 const lower=before.values.filter((x,i)=>x>after.values[i]).length
 evidence.scenery.push({key,before,after,lower})
 console.log(id,before.median,after.median,'control',before.control,after.control,'lower',lower)
}
for(const take of cases){
 const {s,apply,meta}=restore(take)
 if(apply||meta.mode==='vision')continue
 const id=take.key
 const record=pairs.builds[1].shots[id]
 const {y,scale}=await grid('v1.2/'+id+'.jpg',record.sha256)
 const b=s.game!.battle!
 const notes=captions(b,survey(b),1,meta.patterns)
 const numbers=[]
 for(const label of notes.values()){
   const ys=[]
   for(let a=-Math.floor(label.w*.4*scale);a<=label.w*.4*scale;a++)
    for(let d=-Math.floor(7*scale);d<=7*scale;d++)ys.push(y(label.x+a/scale,label.y+d/scale))
   const shade=q(ys,.12),lit=q(ys,.96)
   numbers.push({p:label.p,shade,lit,range:+(lit-shade).toFixed(2)})
 }
 assert.equal(numbers.length,meta.stats.danger)
 evidence.plates+=numbers.length
 evidence.signals.push({key:id,numbers})
}
const stats=evidence.signals.flatMap((v:any)=>v.numbers.map((w:any)=>w.range))
evidence.plateRange={p01:q(stats,.01),p50:q(stats),min:Math.min(...stats)}
console.log(evidence.plates,evidence.plateRange)
evidence.passed=true
writeFileSync(folder+'/optical.json',JSON.stringify(evidence,null,2))
