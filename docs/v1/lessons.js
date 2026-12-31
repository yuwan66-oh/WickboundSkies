'use strict'
;(()=>{
 const set=window.DECISIONS
 const $=k=>document.getElementById(k)
 const text=(k,value)=>$(k).textContent=value
 const buttons=q=>[...document.querySelectorAll(q)]
 const numeral=['壹','贰','叁','肆','伍','陆']
 const tag=['甲','乙']
 const voted=new Map()
 const where=()=>set.findIndex(q=>q.id===location.hash.slice(1))
 let selected=-1
 function chapters(){
   const wins=set.filter((q,i)=>voted.get(i)===q.best).length
   text('tally','已答 '+voted.size+' / 6　·　答对 '+wins)
   $('chapters').innerHTML=set.map((q,i)=>{
     const state=!voted.has(i)?'':voted.get(i)===q.best?'✓':'×'
     return `<button data-case="${i}" aria-pressed="${i===selected}"><span>${numeral[i]}</span>${q.name}<b aria-label="${state==='✓'?'答对':state?'答错':'未答'}">${state}</b></button>`
   }).join('')
   $('finish').hidden=voted.size!==set.length
   text('result','首次判断正确 '+wins+' / 6')
 }
 function image(i){
   if(i>=0&&!voted.has(selected))return
   const row=set[selected],take=row.variants[i]
   const label=take?tag[i]+' · 结算后':'决策前'
   const filename=take?take.frame:row.before
   const frame=$('moment')
   frame.src='../../screenshots/v1.0/native/lessons/'+filename
   frame.alt=row.location+'，'+row.role+'，'+label+'。'+(take?take.captions.join('，')+'。'+row.label+' '+take.value+'。':row.note)
   const hint=window.WICK_SPOTS[row.id]
   $('spots').innerHTML=i>=0?'':`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${hint.width} ${hint.height}">${hint.choices.map(({x,y,unit},j)=>{
     const d=j?1:-1
     return `<g transform="translate(${x} ${y}) scale(${unit})" class="pin pin${j}">
       <path d="M -72 0 L 0 -35.5 L 72 0 L 0 35.5 Z" class="tile"/>
       <path d="M ${34*d} -18 l ${48*d} -39 h ${29*d}" class="lead"/>
       <circle r="26" cx="${134*d}" cy="-57"/>
       <text x="${134*d}" y="-46">${tag[j]}</text></g>`
   }).join('')}</svg>`
   buttons('[data-screen]').forEach(b=>{
     b.disabled=+b.dataset.screen>=0&&!voted.has(selected)
     b.setAttribute('aria-pressed',String(i===+b.dataset.screen))
   })
   text('step','种子 '+row.seed+'　·　第 '+row.step+' 步决策'+(take?'　→　第 '+take.at+' 步':''))
   $('tape').hidden=!take
   if(take)$('tape').href='../../reports/v1.0/lessons/'+take.file
 }
 function answered(w){
   const t=set[selected],first=voted.get(selected)
   if(first===undefined)voted.set(selected,w)
   const picked=voted.get(selected)
   buttons('[data-option]').forEach((b,i)=>{
     b.classList.toggle('correct',t.best===i)
     b.classList.toggle('picked',picked===i)
     b.querySelector('em').textContent=t.label+' '+t.variants[i].value+(t.best===i?'　✓':'')
     b.querySelector('em').hidden=false
   })
   text('verdict',picked===t.best?'答对了，选'+tag[picked]+'。':'你先选了'+tag[picked]+'，这手选'+tag[t.best]+'更好。')
   text('explain',t.explain)
   $('twoways').innerHTML=t.variants.map((v,i)=>`<a download href="../../reports/v1.0/lessons/${v.file}">${tag[i]} · 第 ${t.step} 步 ↗</a>`).join('')
   $('answer').hidden=false
   image(w);chapters()
   if(selected===set.length-1&&voted.size===set.length)text('next','回到第一题')
 }
 function show(index,go=true){
   selected=(index+set.length)%set.length
   const row=set[selected]
   history.replaceState(null,'','#'+row.id)
   chapters()
   text('location',row.chapter+'　·　'+row.location+'　·　第 '+row.turn+' 轮')
   text('lamp',row.role+'　'+row.health+' 体力　'+row.energy+' 灵火')
   text('number','第'+numeral[selected]+'题　·　'+row.name)
   text('prompt',row.title)
   text('note',row.note);text('question',row.question)
   $('choices').innerHTML=row.variants.map((v,i)=>`<button data-option="${i}"><b>${tag[i]}</b><span>${v.captions[0]}${v.captions[1]?'<small>然后结束回合</small>':''}<em hidden></em></span></button>`).join('')
   $('answer').hidden=true
   if(voted.has(selected))answered(voted.get(selected))
   image(-1)
   text('next',selected===set.length-1?(voted.size===set.length?'回到第一题':'查看未答题'):'下一题 →')
   if(go)document.querySelector('.puzzle').scrollIntoView({block:'start',behavior:'instant'})
 }
 $('back').onclick=()=>show(selected-1)
 $('next').onclick=()=>{
   if(selected===set.length-1){
     let missing=set.findIndex((_,k)=>!voted.has(k)&&k!==selected)
     if(missing===-1&&voted.size<set.length){$('question').focus();return}
     show(missing===-1?0:missing)
   }else show(selected+1)
 }
 $('reset').onclick=()=>{voted.clear();show(0)}
 $('expand').onclick=()=>{
   const dialog=$('large'),pic=dialog.querySelector('img')
   pic.src=$('moment').src;pic.alt=$('moment').alt
   dialog.querySelector('p').textContent=$('moment').alt
   dialog.showModal()
 }
 $('large').onclick=e=>{if(e.target===$('large'))$('large').close()}
 document.addEventListener('click',e=>{
   const b=e.target.closest('button')
   if(!b)return
   if('case' in b.dataset)show(+b.dataset.case)
   if('option' in b.dataset)answered(+b.dataset.option)
   if('screen' in b.dataset)image(+b.dataset.screen)
 })
 document.addEventListener('keydown',e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||$('large').open)return
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
     e.preventDefault();show(selected+(e.key==='ArrowLeft'?-1:1))
   }
   if(e.key==='0')image(-1)
   else if(e.key==='1'||e.key==='2')answered(+e.key-1)
 })
 window.addEventListener('hashchange',()=>{const i=where();if(i>=0)show(i)})
 show(Math.max(0,where()),false)
})()
