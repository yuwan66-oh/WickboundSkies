// A seed, rather than a run, is the sampling unit. The same seed is used
// for all 24 conditions. Retain the direction and stage of every defeat.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {strict as check} from 'node:assert'
import {createHash} from 'node:crypto'
const root='reports/v1.0/',src=root+'certified/'
const char=['御风客','提灯使','篆阵师'],locations=['逆流天阶','倒悬雨市','烛龙归墟']
const a=JSON.parse(readFileSync(src+'audit.json'))
const rules=JSON.parse(readFileSync(root+'final-rules.json'))
const sha=b=>createHash('sha256').update(b).digest('hex')
for(const [path,h] of Object.entries(rules.files))check.equal(sha(readFileSync(path)),h,path)
const maps=new Map(),styleList=['tactician','navigator'],titles=['战术','预演','等权']
const seeds=Array.from({length:rules.n},(_,i)=>(Math.imul(i+rules.offset,0x9e3779b1)+0x5f356495)>>>0)
for(const s of seeds)maps.set(s,new Map())
const groupKey=(h,role,style)=>[h,role,style].join('-')
for(const file of readdirSync(src).filter(f=>f.endsWith('.jsonl')).sort()){
 for(const line of readFileSync(src+file,'utf8').trim().split('\n')){
   const r=JSON.parse(line),k=groupKey(r.hard,r.role,r.style)
   check.ok(maps.has(r.seed)&&!maps.get(r.seed).has(k))
   check.equal(r.win,r.victories.length===3)
   check.equal(r.win?3:r.victories.length+1,r.act)
   if(r.win)check.deepEqual(r.victories,[1,2,3])
   if(!r.win)check.equal(r.hp,0)
   maps.get(r.seed).set(k,r)
 }
}
const count=seeds.length
check.equal(count,2048)
for(const z of maps.values())check.equal(z.size,24)
const pct=q=>+(q*100).toFixed(2)
const avg=x=>x.reduce((t,n)=>t+n,0)/x.length
function interval(values){
  const mean=avg(values)
  const s2=values.reduce((t,v)=>t+(v-mean)**2,0)/(values.length-1)
  const delta=1.96*Math.sqrt(s2/values.length)
  return {estimate:pct(mean),limits:[pct(mean-delta),pct(mean+delta)]}
}
const differences=[],progress=[],failures=[],weak=[],paths=[]
let note='# 同种子差值与逐幕失利　1.0.0\n\n每个索引对应一个 32 位种子，24 种组合全部共用。等权结果在每颗种子内先平均战术和预演两次的结局，然后对 2,048 个种子取均值。差值单位为百分点，方向为前者减后者。区间以种子内配对差值的样本标准差计算，采用 1.96 倍标准误的近似 95% 区间。它只描述此组种子的抽样波动，没有多重比较校正。机器人胜率不代表真人通关率。\n\n'
const combination=(route,role,styles)=>[...maps.values()].map(x=>styles.map(style=>x.get(groupKey(route,role,style))))
for(const hard of [false,true]){
 const name=hard?'险境':'稳妥'
 note+='## '+name+'\n\n| 策略 | 职业 | 通过第一幕 | 通过第二幕 | 通过第三幕 | 全程通关率 | 各幕失利 |\n|---|---|---:|---:|---:|---:|---|\n'
 const diff=[]
 for(const [index,styles] of [['tactician'],['navigator'],styleList].entries()){
   const title=titles[index]
   const byRole=char.map((role,id)=>{
     const group=combination(hard,id,styles)
     const raw=group.flat()
     const stages=locations.map((label,i)=>{
       const entered=raw.filter(x=>x.act>i)
       const won=entered.filter(x=>x.victories.includes(i+1)).length
       const beat=entered.filter(x=>x.act===i+1&&!x.win)
       const nodes={}
       for(const x of beat)nodes[x.node]=(nodes[x.node]||0)+1
       check.equal(won+beat.length,entered.length)
       const events=beat.length,atBoss=nodes['10']||0
       if(index<2){
         const reference=a.groups.find(g=>g.style===styles[0]&&g.hard===hard&&g.role===id).acts[i]
         check.equal(reference.entered,entered.length);check.equal(reference.won,won)
         for(const x of beat)failures.push([x.seed,styles[0],hard,id,i+1,x.node,x.maps[i],x.bossHP??null])
       }
       return {label,entered:entered.length,won,rate:pct(won/entered.length),events,atBoss,nodes}
     })
     const values=group.map(q=>avg(q.map(r=>+r.win))),band=interval(values)
     check.equal(band.estimate,a.spread.find(v=>v.style===(index===2?'paired':styles[0])&&v.hard===hard).byRole[id].rate)
     const peak=stages.flatMap((stage,k)=>Object.entries(stage.nodes).map(([node,n])=>({act:k+1,node:+node,n}))).sort((x,y)=>y.n-x.n)[0]
     progress.push({title,hard,role,n:raw.length,stages,...band,peak})
     if(index<2)weak.push([name,title,role,locations[peak.act-1],peak.node===10?'首领':'节点 '+peak.node,peak.n,raw.length-stages[2].won])
     note+='| '+[title,role,...stages.map(x=>x.won+' / '+x.entered),band.estimate+'%',stages.map(x=>x.events).join(' / ')].join(' | ')+' |\n'
     return values
   })
   for(const [i,j] of [[0,1],[0,2],[1,2]]){
     const d=byRole[i].map((x,k)=>x-byRole[j][k])
     const z={title,hard,pair:char[i]+' − '+char[j],...interval(d),better:d.filter(x=>x>0).length,worse:d.filter(x=>x<0).length,same:d.filter(x=>!x).length}
     differences.push(z);diff.push(z)
   }
 }
 note+='\n| 策略 | 配对组 | 胜率差 | 配对 95% 区间 | 高 / 平 / 低的种子数 |\n|---|---|---:|---|---|\n'
 for(const d of diff)note+='| '+[d.title,d.pair,d.estimate,d.limits.join(' ～ '),[d.better,d.same,d.worse].join(' / ')].join(' | ')+' |\n'
 note+='\n'
}
note+='## 失败位置\n\n下表单列每个职业、路线与策略中失利最多的战斗。未到该位置的样本仍保留在全程通关分母。所有失败种子的逐行索引在 defeats.json。\n\n| 路线 | 策略 | 职业 | 幕 | 位置 | 此处失败 | 全部失败 |\n|---|---|---|---|---|---:|---:|\n'
for(const row of weak)note+='| '+row.join(' | ')+' |\n'
check.equal(failures.length,12*count-a.groups.filter(g=>styleList.includes(g.style)).reduce((t,g)=>t+g.wins,0))
for(const role of char.keys())for(const style of styleList){
 const direct=combination(false,role,[style]),risk=combination(true,role,[style])
 const delta=direct.map(([r],i)=>+r.win-Number(risk[i][0].win))
 const both=direct.filter(([r],i)=>r.win&&risk[i][0].win).length
 paths.push({role,style,both,...interval(delta)})
}
writeFileSync(src+'defeats.json',JSON.stringify({fields:['seed','style','hard','role','act','node','layout','bossHP'],rows:failures}))
writeFileSync(src+'margins.json',JSON.stringify({passed:true,seedCount:count,disagreements:differences,progress,paths,losses:failures.length},null,2))
writeFileSync(src+'PAIRED.md',note)
console.table(weak);console.log(differences.filter(d=>d.title==='等权'))
