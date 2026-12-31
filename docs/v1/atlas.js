'use strict'
;(()=>{
const {book:B,main:M}=window.WICK
const $=x=>document.getElementById(x),all=x=>[...document.querySelectorAll(x)]
const art=(family,id)=>'../../assets/'+family+'/'+id+'.webp'
const list={card:B.cards,relic:B.relics,unit:B.units,badge:B.badges}
const topics={card:'招式',relic:'遗物',unit:'战场目标',badge:'成就'}
const placeholders={card:'输入牌名、标签或效果',relic:'输入遗物、标签或效果',unit:'如浮钟、钩链、油瓮',badge:'输入成就名或达成条件'}
const cost=$('cost'),query=$('query'),dialog=$('detail'),box=$('gallery')
let kind='card',plus=false,tag='',shown=[],selected=-1
const num=x=>String(x+1).padStart(2,'0')
const str=x=>x.toLocaleLowerCase().replaceAll(/\s+/g,'')
const mark=(n,value)=>all('[data-'+n+']').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[n]===String(value))))
const source=(k,i)=>k==='unit'?art('units',list.unit[i].key):art(k==='badge'?'medal':k,i)
cost.innerHTML+=[...new Set(B.cards.map(c=>c.cost))].sort((a,b)=>a-b).map(p=>`<option value="${p}">${p} 灵火</option>`).join('')
$('tagbar').innerHTML=['',...B.tags].map(t=>`<button data-tag="${t}">${t||'全部'}</button>`).join('')
function illustration(k,i,detail=false){
 const a=list[k][i],load=detail?'eager':'lazy'
 if(k==='card')return `<span class="cardFace rank${a.rarity}">
 <img class="art" src="${source(k,i)}" alt="" loading="${load}">
 <img class="border" src="${art('props','frame'+a.rarity)}" alt="">
 <span class="fee"><b>${a.cost}</b></span><strong class="faceName">${a.name}${plus?'＋':''}</strong>
 <span class="rule">${plus?a.plus:a.text}</span><span class="signs">${a.tags.join('　')}</span></span>`
 return `<span class="emblem ${a.legendary?'legend':''}"><img src="${source(k,i)}" alt="" loading="${load}"><strong>${a.name}</strong>
 <small>${k==='relic'?a.tags.join(' · '):k==='badge'?'成就　'+num(i):a.key==='keg'?'可推动的道具':['king','regent','dragon'].includes(a.key)?'首领':'预警与反制'}</small></span>`
}
function grid(){
 mark('kind',kind);mark('plus',Number(plus));mark('tag',tag)
 query.placeholder=placeholders[kind]
 const isCard=kind==='card'
 $('price').hidden=!isCard;$('upgrade').hidden=!isCard
 $('tagbar').hidden=!(isCard||kind==='relic')
 const text=str(query.value)
 shown=list[kind].flatMap((x,i)=>{
   if(tag&&!x.tags?.includes(tag)||isCard&&cost.value!==''&&x.cost!==+cost.value)return []
   const search=[x.name,x.text,x.plus,x.aim,...(x.tags||[]),num(i)].join(' ')
   return str(search).includes(text)?[i]:[]
 })
 box.className=kind
 box.innerHTML=shown.map(i=>`<button data-index="${i}" aria-label="查看${list[kind][i].name}详情">${illustration(kind,i)}</button>`).join('')
 $('missing').hidden=!!shown.length
 $('result').textContent=topics[kind]+'　'+shown.length+' / '+list[kind].length+(isCard?'　·　'+(plus?'已淬炼':'基础形态'):'')
}
function choose(k){
 kind=k
 query.value='';cost.value='';tag='';plus=false
 grid()
}
function close(){
 if(dialog.open)dialog.close()
 selected=-1
 if(/^#(card|relic|unit|badge)\//.test(location.hash))history.replaceState(null,'','#kinds')
}
function nearby(which,i){
 const item=list[which][i]
 if(!item.tags)return ''
 const other=which==='card'?'relic':'card'
 const ranked=list[other].map((q,id)=>({q,id,same:q.tags.filter(t=>item.tags.includes(t)).length}))
    .filter(a=>a.same).sort((a,b)=>b.same-a.same||a.id-b.id).slice(0,6)
 return `<div class="how"><p class="extras">共享标签的${topics[other]}　·　点名称查看各自条件</p><div class="links">${ranked.map(({id,q})=>'<a href="#'+other+'/'+id+'"><img alt="" src="'+source(other,id)+'">'+q.name+'</a>').join('')}</div></div>`
}
function open(k,i){
 if(!Object.hasOwn(list,k)||!list[k][i])return
 if(k!==kind||!shown.includes(i))choose(k)
 selected=i
 const z=list[k][i],index=shown.indexOf(i)
 const owners=M.cast.filter(c=>k==='card'?c.deck.includes(i):k==='relic'&&c.relic===i).map(c=>c.name)
 const meta=k==='card'?[z.cost+' 灵火',z.aim,...z.tags].join('　·　'):k==='relic'?(z.legendary?'传说　·　':'')+z.tags.join('　·　'):k==='badge'?'达成条件':'战场手札'
 const desc=k==='card'?`<div class="how"><p><b class="k">基础</b>${z.text}</p><p><b class="k">淬炼</b>${z.plus}</p></div>`:`<div class="how"><p>${z.text}</p></div>`
 const msg=owners.length?'<p class="extras">'+(k==='card'?'起始牌组　':'初始遗物　')+owners.join('、')+'</p>':''
 $('inside').innerHTML=`<div>${illustration(k,i,true)}</div><div><p class="rubric">${meta}</p><h2 id="title">${z.name}</h2>${desc}${msg}${nearby(k,i)}</div>`
 $('position').textContent=topics[k]+'　'+num(i)+'　·　当前筛选 '+(index+1)+' / '+shown.length
 $('prev').disabled=$('next').disabled=shown.length<=1
 if(location.hash!=='#'+k+'/'+i)history.replaceState(null,'','#'+k+'/'+i)
 if(!dialog.open)dialog.showModal()
 else $('hide').focus({preventScroll:true})
 dialog.scrollTop=0
}
function flip(d){
 if(!dialog.open||shown.length<2)return
 open(kind,shown[(shown.indexOf(selected)+shown.length+d)%shown.length])
}
function fragment(){
 const m=/^#(card|unit|relic|badge)\/(\d{1,2})$/.exec(location.hash)
 if(m&&list[m[1]][+m[2]])open(m[1],+m[2])
 else if(dialog.open)close()
}
query.oninput=grid;cost.onchange=grid
$('hide').onclick=close
$('clear').onclick=()=>choose(kind)
$('prev').onclick=()=>flip(-1);$('next').onclick=()=>flip(1)
dialog.addEventListener('cancel',e=>{e.preventDefault();close()})
dialog.addEventListener('click',e=>{
 if(e.target===dialog){
   const r=dialog.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
 }
})
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 const d=b.dataset
 if(d.kind)choose(d.kind)
 if('tag'in d){tag=d.tag;grid()}
 if('plus'in d){plus=d.plus==='1';grid()}
 if('index'in d)open(kind,+d.index)
})
document.addEventListener('keydown',e=>{
 if(dialog.open&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();flip(e.key==='ArrowLeft'?-1:1)}
 else if(!dialog.open&&e.key==='/'&&document.activeElement!==query){e.preventDefault();query.focus()}
})
window.addEventListener('hashchange',fragment)
grid();fragment()
})()
