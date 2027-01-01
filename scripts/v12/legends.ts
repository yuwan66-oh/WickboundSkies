/** Measure the exported desktop & browser screenshots in device space.
 * Left half contains the direction / hook / mirror mark, right half the
 * damage. Test both halves, including over fire and pale menisci. No OCR. */
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync} from 'node:fs'
import {basename} from 'node:path'
import sharp from 'sharp'
import {survey} from '../../src/view/field'
import {inscriptions} from '../../src/view/inscriptions'
import {captions} from '../../src/view/notation'
import {folder,digest,takes,restore} from './frames'
import {incoming,iso} from '../../src/sim'

const examples=takes().map(restore)
const shots=['web','native'].map(p=>JSON.parse(readFileSync(folder+'/pointer-'+p+'.json','utf8')))
const pct=(numbers:number[],quantile:number)=>numbers.slice().sort((a,b)=>a-b)[Math.floor((numbers.length-1)*quantile)]
const difference=(a:number[])=>+(pct(a,.97)-pct(a,.1)).toFixed(2)
function correlation(a:number[],b:number[]){
 assert.equal(a.length,b.length)
 const mean=(v:number[])=>v.reduce((k,x)=>k+x,0)/v.length
 const A=mean(a),B=mean(b)
 let sqA=0,sqB=0,product=0
 for(let i=0;i<a.length;i++){
   const x=a[i]-A,y=b[i]-B
   sqA+=x*x;sqB+=y*y;product+=x*y
 }
 return +(product/Math.sqrt(sqA*sqB)).toFixed(4)
}
const report:any={description:'Device screenshot luma. 97th minus 10th percentile of each half of each warning, in 8-bit Y. Correlation between web and native inside the same glyph crop.',pairs:[],summary:{},passed:false}
const differences:number[]=[],coefficients:number[]=[],relief:number[]=[]
for(const shot of shots)assert.ok(shot.passed&&shot.runs.length===6&&shot.frames.length===27)
for(let i=0;i<shots[0].frames.length;i++){
 const paths=shots.map(s=>s.frames[i].file) as string[]
 assert.equal(basename(paths[0]),basename(paths[1]))
 const label=basename(paths[0],'.jpg')
 const rows=shots.map(s=>s.runs.find((e:any)=>label.startsWith(e.id+'-')))
 const {id,font,patterns,seed}=rows[0]
 const suffix=label.slice(id.length+1)
 const still=['rest','alt'].includes(suffix)
 const key=still?['patterns','yu-jie-danger','chen-zhong-danger','gui-xu-danger','yu-jie-elements','traps'][shots[0].runs.indexOf(rows[0])]:suffix
 const {s,meta}=examples.find(m=>m.meta.key===key)!
 if(still)assert.equal(seed,meta.seed)
 const b=s.game!.battle!
 const surveyNow=survey(b)
 const notes=captions(b,surveyNow,[1,1.12,1.25][font],patterns)
 const grids=await Promise.all(paths.map(async(file,j)=>{
    const payload=readFileSync(file)
    assert.equal(digest(payload),shots[j].frames[i].sha256)
    const {data,info}=await sharp(payload).removeAlpha().raw().toBuffer({resolveWithObject:true})
    const row=rows[j]
    const {rect,device}=row
    assert.deepEqual([row.id,row.font,row.patterns],[id,font,patterns])
    const w=info.width,h=info.height
    assert.equal(info.channels,3)
    assert.ok(Math.abs(device.width*device.dpr-w)<=1&&Math.abs(device.height*device.dpr-h)<=1)
    const xScale=rect.width/1600*w/device.width,yScale=rect.height/900*h/device.height
    const sample=(cx:number,cy:number)=>{
      const x=Math.floor(rect.x*w/device.width+xScale*cx),y=Math.floor(rect.y*h/device.height+yScale*cy)
      assert.ok(x>=0&&y>=0&&x<w&&y<h)
      const o=3*(x+y*w)
      return (54*data[o]+183*data[o+1]+19*data[o+2])/256
    }
    return {sample,w,h}
 }))
 const emblems=inscriptions(b,surveyNow,patterns).map(a=>{
   const ranges=grids.map(({sample})=>{
     const points:number[]=[]
     for(let y=-Math.floor(a.h*.45);y<=a.h*.45;y++){
       for(let x=-Math.floor(a.w*.45);x<=a.w*.45;x++){
         if(a.kind==='element'&&x*x+y*y>8.5**2)continue
         points.push(sample(a.x+x,a.y+y))
       }
     }
     return difference(points)
   })
   relief.push(...ranges)
   const title=a.kind==='text'?a.text:a.kind==='cross'?'交叉':['油','火','水','雷'][a.icon]
   return {p:a.p,title,ranges}
 })
 const measured=[]
 for(const note of notes.values()){
   const {p,scaleX,scaleY}=note
   const {x,y}=suffix==='alt'?iso(p):note
   const title=surveyNow.view[p].caption
   assert.equal(+title.split('−').at(-1)!,incoming(b,p))
   const range=note.design%2?29:23
   const chips=grids.map(({sample})=>{
     const left=[],right=[]
     for(let dy=-8;dy<=6;dy++)for(let dx=1;dx<=range;dx++){
       left.push(sample(x-dx*scaleX,y+dy*scaleY))
       right.push(sample(x+dx*scaleX,y+dy*scaleY))
     }
     return {left:difference(left),right:difference(right),signal:left.concat(right)}
   })
   const diff=chips.flatMap((v)=>[v.left,v.right])
   const same=correlation(chips[0].signal,chips[1].signal)
   measured.push({p,title,diff,same})
   differences.push(...diff);coefficients.push(same)
 }
 assert.equal(measured.length,meta.stats.danger)
 report.pairs.push({label,key,sizes:grids.map(x=>[x.w,x.h]),paths,measured,emblems})
}
const stats=(a:number[])=>({count:a.length,min:pct(a,0),p01:pct(a,.01),median:pct(a,.5)})
report.summary={screens:report.pairs.length*2,numbers:coefficients.length*2,halfRange:stats(differences),correlation:stats(coefficients),markRange:stats(relief)}
console.log(report.summary)
const issues=report.pairs.flatMap((pair:any)=>pair.measured.filter((x:any)=>x.diff.some((d:number)=>d<90)||!(x.same>=.5)).map((m:any)=>({id:pair.label,...m})))
for(const pair of report.pairs)for(const badge of pair.emblems){
  if(badge.ranges.some((d:number)=>d<55))issues.push({id:pair.label,...badge})
}
report.issues=issues
report.passed=!issues.length
writeFileSync(folder+'/legends.json',JSON.stringify(report,null,2))
assert.equal(issues.length,0,JSON.stringify(issues.slice(0,3)))
