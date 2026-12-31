(()=>{
'use strict'
const D=window.WICK_INNS,$=id=>document.getElementById(id)
let role=2,road=1,a='S',b='S',option=0
const num=(x,d=0)=>x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
const pct=t=>num(t.wins*100/t.n,2)+'%'
const label=k=>D.label[D.keys.indexOf(k)]
const pressed=(field,value)=>document.querySelectorAll('[data-'+field+']').forEach(node=>node.setAttribute('aria-pressed',node.dataset[field]===String(value)))
const row=()=>D.groups.find(t=>t.role===role&&t.hard===!!road)
const get=(g,k)=>g.table.find(y=>y.k===k)
$('figures').innerHTML=D.roles.map((n,i)=>`<button data-person="${i}"><img src="../../assets/props/face${i}.webp" alt="">${n}</button>`).join('')
function update(){
 const g=row(),k=a+b,z=get(g,k),index=D.keys.indexOf(k)
 pressed('person',role);pressed('path',road);pressed('one',a);pressed('two',b);pressed('example',option)
 $('case').textContent=D.roles[role]+'　·　'+label(k)
 $('stops').textContent=g.next[a]+' 局抵达临渊驿'
 $('success').textContent=pct(z)
 $('fraction').textContent=z.wins+' / '+z.n+' 局'
 $('wealth').textContent=num(z.gold/z.n)
 $('miss').textContent=z.empty+' 局没带回钱'
 $('xp').textContent=num(z.marks/z.n,1)
 $('extras').textContent='通关时共 '+((road?42:30)+12*[a,b].filter(x=>x==='S').length)+' 点'
 $('observation').textContent=[
  '两次落袋可额外得到 24 历练。即使在归墟失手，前两幕的钱也已经带回营地。',
  '先保住第一幕的积蓄。只押雨市，击败烛龙后，雨市和归墟的合计本金按 18 倍结算。',
  '若能打过掌市，两幕本金按 12 倍落袋。临渊驿之后重新积累倍率，尾战失手也能保住这笔钱。',
  '若能打过烛龙，三幕本金按 36 倍一并结算。任何一战失败都会丢掉途中积攒的全部秘金。'
 ][index]
 $('bases').textContent='另取 512 个种子走'+D.paths[road]+'路线，其中 '+z.n+' 局通过第一幕。只对这 '+z.n+' 局从同一驿站存档分别比较四种选择，平均值含失败局。全程由预演策略操作，无契约、锻造、商店或完美时机。'
 const table=$('money')
 if(!table.children.length){
   table.innerHTML='<div class="labels"><span>过驿顺序</span><span>通关</span><span>平均秘金</span><span>平均历练</span><span>零秘金</span></div>'+D.keys.map(c=>`<button data-plan="${c}"><span>${label(c)}</span><span></span><span></span><span></span><span></span></button>`).join('')
 }
 g.table.forEach(t=>{
   const btn=table.querySelector('[data-plan="'+t.k+'"]')
   const amounts=[pct(t),num(t.gold/t.n),num(t.marks/t.n,1),String(t.empty)]
   for(let i=0;i<amounts.length;i++)btn.children[i+1].textContent=amounts[i]
 })
 pressed('plan',k)
 $('pair').textContent='同一局换个决定，两次落袋能赢而两次封押会输的有 '+g.onlySS+' 局，反过来的有 '+g.onlyGG+' 局。未抵达临渊驿的分支，在两种后续选择下都按同一场失败计算。'
 const trace=D.examples[g.examples[option]],first=trace.stops[''],second=trace.stops[a],value=trace.leaves[k]
 $('seedTitle').textContent=D.roles[role]+'　·　种子 '+trace.seed
 $('location').textContent=D.paths[road]+'路'
 $('summary').textContent=`第 ${first.step} 步，全都抵达听雨驿，手握 ${num(first.due)} 秘金。选择「${label(k)}」，第 ${second.step} 步到达临渊驿，此时可取 ${num(second.due)}。${value.win?'烛龙倒下，还剩 '+value.hp+' 体力':'在归墟灯熄，损失 '+num(value.lost)+' 秘金'}，总共带回 ${num(value.gold)} 秘金和 ${value.marks} 历练。`
 const links=$('links')
 links.innerHTML=D.keys.map(c=>{
   const t=trace.leaves[c]
   return `<a href="../../reports/v1.0/inns/choice-${trace.id}-${c}.json" download data-chosen="${c===k}"><span>${label(c)}</span><span>${t.win?'通关':'灯熄'}</span><span>${num(t.gold)} 金</span><span>${t.marks} 历练</span><span>↓ 战录</span></a>`
 }).join('')
}
document.addEventListener('click',ev=>{
 const btn=ev.target.closest('button')
 if(!btn)return
 const s=btn.dataset
 if('person'in s)role=+s.person
 if('path'in s)road=+s.path
 if(s.one)a=s.one
 if(s.two)b=s.two
 if(s.plan)[a,b]=s.plan
 if('example'in s)option=+s.example
 update()
})
update()
})()
