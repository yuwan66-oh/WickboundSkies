/** Recount matches, respecting early defeats and repeated prefixes.
 * Example exports are selected for explanation; none are used as extra wins. */
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const sample=process.argv.includes('--preview'),chooseOnly=process.argv.includes('--choose')
const base='reports/v1.0/',sub='inns/',folder=base+sub
const read=f=>readFileSync(f,'utf8')
const known=f=>JSON.parse(read(f))
const hash=b=>createHash('sha256').update(b).digest('hex')
const inp=known(folder+'input.json')
assert.equal(inp.study,hash(readFileSync('scripts/v1/inns.ts')))
assert.equal(inp.rules,hash(readFileSync(base+'final-rules.json')))
assert.equal(inp.seeds.length,512)
const data=Array.from({length:inp.pieces},(_,i)=>folder+'part-'+i+'.jsonl').flatMap(f=>read(f).trim().split('\n').map(line=>JSON.parse(line)))
const keys=['SS','SG','GS','GG'],label=['落袋 → 落袋','落袋 → 封押','封押 → 落袋','封押 → 封押']
const roles=['御风客','提灯使','篆阵师'],paths=['稳妥','险境']
const groups=[],selection=[]
const turns={roots:data.length,stops:0,leaves:0,segments:0,paid:0,illegal:0}
const get=(z,key)=>z.leaves[key]??z.leaves[key[0]]??z.leaves['']
const sum=(items,f)=>items.reduce((s,row)=>s+f(row),0)
const format=(w,n)=>(w*100/n).toFixed(2)+'%'
const lines=p=>readdirSync(base+p).filter(x=>x.endsWith('.jsonl')).flatMap(f=>read(base+p+'/'+f).trim().split('\n').map(t=>JSON.parse(t).seed))
const others=new Set([...lines('certified'),...lines('no-thunder')])
for(const i of inp.seeds)assert.ok(!others.has(i))
const covered=new Set()
for(const p of data){
 const key=[p.role,p.hard,p.seed].join(':')
 assert.ok(!covered.has(key)&&inp.seeds.includes(p.seed));covered.add(key)
 assert.equal(p.segments,Object.keys(p.stops).length*2+1)
 assert.equal(p.segments,Object.keys(p.leaves).length+Object.keys(p.stops).length)
 assert.equal(p.illegal,Object.keys(p.stops).length*5+Object.keys(p.leaves).length)
 assert.equal(p.paid,Object.keys(p.stops).length+Object.values(p.leaves).filter(y=>y.win).length)
 for(const [key,st] of Object.entries(p.stops)){
   assert.ok(['','S','G'].includes(key));assert.equal(st.at,key.length+1)
   assert.equal(st.due,st.pot*st.bonus)
   assert.equal(st.bonus,key==='G'?12:6)
   assert.equal(st.gold,key==='S'?p.stops[''].due:0)
   assert.equal(st.marks,st.at*(p.hard?14:10)+(key==='S'?12:0))
   for(const code of ['G','S'])assert.ok(p.leaves[key+code]||p.stops[key+code])
 }
 for(const [key,r] of Object.entries(p.leaves)){
   assert.equal(r.act,key.length+1)
   assert.equal(r.win,r.hp>0)
   const crossed=[...key].filter(t=>t==='S').length*12
   const secured=sum([...key].map((c,i)=>c==='G'?0:p.stops[key.slice(0,i)].due),x=>x)
   if(r.win){
     assert.equal(r.act,3);assert.ok(r.gold>secured);assert.equal(r.lost,0)
     assert.equal(r.marks,(p.hard?42:30)+crossed)
   }else{
     assert.equal(r.gold,secured)
     assert.ok(r.marks>=(r.act-1)*(p.hard?14:10)+crossed)
   }
   assert.ok(r.moves>0&&r.turns>0&&r.digest.length===64)
 }
 turns.stops+=Object.keys(p.stops).length;turns.leaves+=Object.keys(p.leaves).length
 for(const x of ['segments','paid','illegal'])turns[x]+=p[x]
}
const conditional=(set,k)=>{
 const leaves=set.map(x=>get(x,k)),n=leaves.length
 const gold=leaves.map(x=>x.gold).sort((a,b)=>a-b)
 return {k,n,wins:leaves.filter(x=>x.win).length,gold:sum(leaves,t=>t.gold),marks:sum(leaves,t=>t.marks),empty:gold.filter(x=>!x).length,median:(gold[Math.floor(n/2)]+gold[Math.ceil(n/2)-1])/2}
}
const examples=[]
for(let role=0;role<3;role++)for(const hard of [false,true]){
 const set=data.filter(s=>s.role===role&&s.hard===hard).sort((a,b)=>inp.seeds.indexOf(a.seed)-inp.seeds.indexOf(b.seed))
 if(!sample)assert.equal(set.length,512)
 const inn=set.filter(x=>x.stops['']),next=Object.fromEntries(['S','G'].map(k=>[k,inn.filter(x=>x.stops[k]).length]))
 const all=set.filter(x=>Object.keys(x.leaves).length===4)
 const clear=all.find(t=>Object.values(t.leaves).every(x=>x.win))
 const risk=all.find(t=>t.leaves.SS.win&&!t.leaves.GG.win)??all.find(t=>!t.leaves.SS.win&&t.leaves.GG.win)??all.find(t=>Object.values(t.leaves).some(x=>x.win)&&Object.values(t.leaves).some(x=>!x.win))??all.find(t=>!t.leaves.GG.win)
 assert.ok(clear&&risk)
 const list=[]
 for(const q of [clear,risk]){
   const id=selection.push(q)-1
   list.push(id)
   examples.push({id,role,hard,seed:q.seed,stops:q.stops,leaves:q.leaves})
 }
 groups.push({role,hard,entered:inn.length,next,all:keys.map(k=>conditional(set,k)),table:keys.map(k=>conditional(inn,k)),examples:list,
   onlySS:inn.filter(t=>get(t,'SS').win&&!get(t,'GG').win).length,onlyGG:inn.filter(t=>!get(t,'SS').win&&get(t,'GG').win).length})
}
if(!sample){
 assert.equal(data.length,3072);assert.equal(covered.size,data.length)
 assert.equal(selection.length,12)
 writeFileSync(folder+'selection.json',JSON.stringify(selection,null,2))
 if(chooseOnly){console.log('Twelve pairs of examples',turns);process.exit(0)}
}
const files=[]
if(!sample)for(let i=0;i<selection.length;i++){
 const row=selection[i],tapes=keys.map(k=>{
    const file='choice-'+i+'-'+k+'.json'
    const original=read(folder+file),record=JSON.parse(original)
    assert.equal(hash(original),row.leaves[k].digest)
    assert.equal(record.actions.length,row.leaves[k].moves)
    const seq=record.actions.filter(c=>c[0]==='cross')
    assert.deepEqual(seq,[...k].map(c=>['cross',Number(c==='G')]))
    assert.equal(record.actions[row.stops[''].step][0],'cross')
    assert.equal(record.actions[row.stops[k[0]].step][0],'cross')
    assert.equal(record.actions.at(-1)[0]==='bank',row.leaves[k].win)
    files.push({file,digest:hash(original),id:i,k,steps:record.actions.length})
    return record
 })
 assert.equal(new Set(tapes.map(z=>z.code)).size,1)
 const prefix=(a,b,n)=>assert.deepEqual(tapes[a].actions.slice(0,n),tapes[b].actions.slice(0,n))
 for(let j=1;j<4;j++)prefix(0,j,row.stops[''].step)
 prefix(0,1,row.stops.S.step);prefix(2,3,row.stops.G.step)
}
const guide={groups,examples,turns,label,keys,paths,roles}
if(sample){
 writeFileSync('.tmp/v1/choices-preview.js','window.WICK_INNS='+JSON.stringify(guide)+';\n')
 console.log('Development only',turns)
 process.exit(0)
}
const content='window.WICK_INNS='+JSON.stringify(guide)+';\n'
writeFileSync('docs/v1/choices.js',content)
const report={passed:true,study:inp.study,rules:inp.rules,guide:hash(content),pairs:512,files,segments:turns.segments,actions:sum(files,z=>z.steps),...guide}
writeFileSync(folder+'overview.json',JSON.stringify(report,null,2))
let md='# 过驿时该不该封押\n\n[同一起点试四种选择](v1/inns.html) · [正式矩阵](../reports/v1.0/certified/BALANCE.md) · [逐项计数](../reports/v1.0/inns/overview.json)\n\n'
md+='正式矩阵将稳妥路线配两次落袋、险境配两次封押。本实验固定选路，只改驿站按钮。三职业分别走普通战斗支路和险境支路，使用同一个预演策略，不到访商贩或观星台，不使用锻造、契约、保底和完美读条。\n\n'
md+='## 同一存档的四种去向\n\n'
md+='每次抵达驿站，复制同一个已完成首领结算的存档，分别点落袋和封押。除该次按钮外，分叉时两份存档完全相同。之后按同一策略重新选牌和走位。千金囊和六面骨受倍率影响，点睛笔在入场倍率不高于 6 时增加符伤与首盾，所以后续出牌和胜负可能不同。每到一个驿站，无论选择哪一个按钮都可以恢复体力。每次落袋额外获得 12 历练。\n\n'
md+='使用另取的 [512 颗种子](../reports/v1.0/inns/input.json)，与主矩阵及无雷对照未重合。共 '+turns.roots+' 次出发，经过 '+turns.stops+' 个实际驿站、'+turns.segments+' 段不同幕内行程，出现 '+turns.leaves+' 个真实结局。逐次核对 '+turns.paid+' 次入账、'+turns.illegal+' 次无效再次落袋或重复过驿。每次结局只处理一次。两个难度和三名职业共享同一组种子。机器人胜率不能用来推断真实玩家的胜率。\n\n'
md+='## 从听雨驿开始\n\n'
md+='每格只比较已抵达第一座驿站的同一批开局。先列出通关数，再列包括失败局在内的平均实得秘金、历练及最终秘金为零的次数。未到临渊驿时，后一个决定不会执行。同一个结局可以适用于多种未走到的选择，不另算独立样本。\n\n'
for(const [i,g] of groups.entries()){
 md+='### '+roles[g.role]+' · '+paths[+g.hard]+'路线\n\n'
 md+='首幕通过 '+g.entered+' / 512。首幕落袋后到临渊驿 '+g.next.S+' 次，首幕封押后到临渊驿 '+g.next.G+' 次。在首幕已胜的同一批对局中，两次落袋能胜而两次封押败的有 '+g.onlySS+' 次，反向有 '+g.onlyGG+' 次。\n\n'
 md+='| 选择顺序 | 从第一驿通关 | 通过率 | 平均秘金 | 平均历练 | 零秘金 | 从出发通关 |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: |\n'
 for(const [j,x] of g.table.entries())md+='| '+[label[j],x.wins+' / '+x.n,format(x.wins,x.n),(x.gold/x.n).toFixed(1),(x.marks/x.n).toFixed(2),x.empty,g.all[j].wins+' / 512'].join(' | ')+' |\n'
 md+='\n'
 for(const idx of g.examples){
   const ex=examples[idx]
   md+='种子 '+ex.seed+'，第 '+ex.stops[''].step+' 步首驿，四份战录的首幕输入相同。'+keys.map((k,j)=>'['+label[j]+' · '+(ex.leaves[k].win?'胜':'败')+' · '+ex.leaves[k].gold+' 金](../reports/v1.0/inns/choice-'+idx+'-'+k+'.json)').join('　')+'。\n\n'
 }
}
md+='## 阅读与复核\n\n'
md+='每组取第一份四条分支全胜的记录，再找一份不同选择出现不同结果的例子。优先选两次封押失败、两次落袋成功的记录。若没有差异则选全败样例。样例用于解释，表格用全部数据。完整输入经灯码解析、战录导入和逐步重放复核。进入游戏的「编年史 → 打开战录」，选择任一 JSON，定位到驿站步骤即可比较。\n\n'
md+='[原始分支记录](../reports/v1.0/inns/)保留驿站原状态的 SHA-256、所有结局、实得秘金、未落袋损失和回合数。生成程序见 [inns.ts](../scripts/v1/inns.ts)，统计见 [inns-report.mjs](../scripts/v1/inns-report.mjs)。\n'
writeFileSync('docs/INNS.md',md)
console.log('Checked',turns,files.length,report.actions)
