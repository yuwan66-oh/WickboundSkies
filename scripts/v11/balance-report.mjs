import {readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
const read=p=>readFileSync(p,'utf8')
const json=p=>JSON.parse(read(p))
const version=json('package.json').version.slice(0,3),root='reports/v'+version
const tag=process.argv[2]||'final-4096'
const path=root+'/'+tag
const s=json(path+'/summary.json')
const readRows=dir=>readdirSync(dir).filter(f=>f.endsWith('.jsonl')).flatMap(f=>read(dir+'/'+f).trim().split('\n').map(row=>JSON.parse(row)))
const rows=readRows(path)
const seeds=new Set(rows.map(r=>r.seed)),previous=new Set(),observations=new Set()
for(const f of ['reports/v0.2/holdout.json','reports/v0.2/balance.json'])if(existsSync(f)){
 const a=json(f)
 for(const r of a.rows??[])previous.add(r.seed)
}
for(const v of ['v0.5','v0.8','v1.0','v1.1']){
 if(!existsSync('reports/'+v))continue
 for(const name of readdirSync('reports/'+v,{withFileTypes:true})){
   const dir='reports/'+v+'/'+name.name
   if(!name.isDirectory()||dir===path||!existsSync(dir+'/summary.json'))continue
   // A local deterministic rerun of this exact matrix is a verification,
   // not an additional sample. Reject any differing independent overlap.
   const x=json(dir+'/summary.json')
   if(/^replica-\d+$/.test(name.name)&&x.offset===s.offset&&x.count===s.count){
     const bytes=d=>createHash('sha256').update(readdirSync(d).filter(f=>f.endsWith('.jsonl')).flatMap(f=>read(d+'/'+f).trim().split('\n')).sort().join('\n')).digest('hex')
     assert.equal(bytes(dir),bytes(path))
     continue
   }
   if(!x.groups||!x.offset||!x.count)continue
   for(let k=x.offset;k<x.offset+x.count;k++)previous.add((Math.imul(k,0x9e3779b1)+0x5f356495)>>>0)
 }
}
for(let i=0;i<50000;i++)previous.add(i)
const shared=[...seeds].filter(x=>previous.has(x))
assert.equal(seeds.size,s.count)
assert.equal(rows.length,24*s.count)
assert.equal(s.groups.length,24)
assert.equal(shared.length,0,'测试种子与已经观测的样本有交集')
assert.equal(s.deck,'default');assert.equal(s.lamp,'default')
for(const row of rows){
 const k=[row.seed,row.role,row.hard,row.style].join('-')
 assert.ok(!observations.has(k));observations.add(k)
 assert.equal(row.maps.length,row.act)
 assert.equal(row.encounters.length,row.act)
 assert.equal(row.perfect,0)
 for(const p of row.encounters){
   const reference=row.hard?[0,2,4,5,7,9,10]:[0,1,3,5,6,8,10]
   assert.deepEqual(p,reference.slice(0,p.length))
 }
 if(row.win)assert.deepEqual(row.victories,[1,2,3])
}
const fmt=q=>+(100*q).toFixed(2)
const rate=(x,n)=>n?fmt(x/n):null
const band=(w,n)=>{
 if(!n)return [null,null]
 const z=1.96,p=w/n,r=z*z/n,d=1+r,y=p+r/2,q=z*Math.sqrt((p*(1-p)+r/4)/n)
 return [fmt((y-q)/d),fmt((y+q)/d)]
}
const score=(a)=>{
 const n=a.length,wins=a.filter(x=>x.win).length
 return {n,wins,rate:rate(wins,n),wilson95:band(wins,n)}
}
const roleName=['御风客','提灯使','篆阵师']
const styles={random:'随机',armor:'优先叠甲',tactician:'战术策略',navigator:'预演策略'}
const groups=[]
let notes='# 三幕战斗矩阵　'+s.count+' 组配对种子\n\n每个组合使用相同的独立种子。三幕列分别给出本幕击败首领数 / 进入本幕数，胜率区间用 95% Wilson 方法。未开启锻造、契约或完美读条，不去观星、商店与奇遇，机关及职业新牌照常出现。稳妥在两座驿站落袋，险境始终携金入下幕。\n\n'
notes+='| 策略 | 路线 | 职业 | 天阶 | 雨市 | 归墟 | 通关 | 胜率 | 区间 |\n|---|---|---|---|---|---|---|---|---|\n'
for(const rule of Object.keys(styles))for(const hard of [false,true])for(const role of [0,1,2]){
 const a=rows.filter(x=>x.style===rule&&x.hard===hard&&x.role===role)
 assert.equal(a.length,s.count)
 const z=score(a)
 const acts=[1,2,3].map(act=>{
   const entry=a.filter(r=>r.act>=act)
   const arrived=entry.filter(r=>r.reached.includes(act))
   const won=entry.filter(r=>r.victories.includes(act))
   const layout=[0,1,2].map(id=>{
     const select=t=>t.filter(x=>x.maps[act-1]===id).length
     return {id,entered:select(entry),boss:select(arrived),won:select(won),rate:rate(select(won),select(entry))}
   })
   const attacks={}
   for(const game of won)for(const [tag,n] of Object.entries(game.used[act-1]||{}))attacks[tag]=(attacks[tag]||0)+n
   return {entered:entry.length,arrived:arrived.length,won:won.length,rate:rate(won.length,entry.length),layout,attacks}
 })
 const existing=s.groups.find(g=>g.style===rule&&g.role===role&&g.hard===hard)
 assert.equal(existing.w,z.wins)
 for(const [i,act] of acts.entries()){
   const check=existing.acts[i]
   assert.equal(check.entered,act.entered);assert.equal(check.won,act.won);assert.equal(check.arrived,act.arrived)
 }
 const e={style:rule,role,hard,...z,acts}
 groups.push(e)
 notes+='| '+[styles[rule],hard?'险境':'稳妥',roleName[role],...acts.map(t=>t.entered?t.won+' / '+t.entered:'—'),z.wins+' / '+z.n,z.rate+'%',z.wilson95.join('–')+'%'].join(' | ')+' |\n'
}
const spread=[]
for(const style of ['tactician','navigator','paired'])for(const hard of [false,true]){
 const byRole=roleName.map((_,role)=>{
   const a=rows.filter(x=>x.hard===hard&&x.role===role&&(style==='paired'?['tactician','navigator'].includes(x.style):x.style===style))
   const w=a.filter(x=>x.win).length
   return {n:a.length,w,rate:rate(w,a.length)}
 })
 const rates=byRole.map(r=>r.rate)
 const fractions=byRole.map(r=>r.w/r.n)
 const gap=fmt(Math.max(...fractions)-Math.min(...fractions))
 spread.push({style,hard,byRole,gap})
 console.log(style,hard,rates,gap)
}
const controls=score(rows.filter(x=>x.style==='random'||x.style==='armor'))
const digest=createHash('sha256').update([...seeds].sort((a,b)=>a-b).join(',')).digest('hex')
const result={version,label:tag,entries:rows.length,seedCount:seeds.size,seedListSha256:digest,previousChecked:previous.size,shared,controls,spread,groups}
notes+='\n## 胜率差\n\n同一条路线对同一组种子分别使用两套战术策略。差距用胜场和总场数计算，在做差后才保留两位小数。合计数字只作描述，不能把两个策略的结果当作两组互相独立的玩家。完整逐幕布局、进首领人数、用牌标签计数见同目录 audit.json。\n\n'
for(const x of spread)notes+='- '+(styles[x.style]||'两战术等权')+'，'+(x.hard?'险境':'稳妥')+'。三职业依次为 '+x.byRole.map(r=>r.rate+'%').join('、')+'，最高与最低相差 '+x.gap+' 个百分点。\n'
writeFileSync(path+'/audit.json',JSON.stringify(result,null,2))
writeFileSync(path+'/BALANCE.md',notes)
console.log('control',controls,'seed hash',digest)
assert.equal(controls.wins,0)
assert.ok(groups.filter(g=>!['random','armor'].includes(g.style)).every(g=>g.wins&&g.acts.every(a=>a.layout.every(m=>m.won>0))))
