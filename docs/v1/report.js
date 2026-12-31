'use strict'
;(()=>{
const {main:M,book}=window.WICK
const $=p=>document.getElementById(p)
const many=(p,root=document)=>[...root.querySelectorAll(p)]
const press=(key,i)=>many('[data-'+key+']').forEach(b=>b.setAttribute('aria-pressed',+b.dataset[key]===i))
const num=x=>x.toLocaleString('en-US')
const perc=(n,d)=>d?(100*n/d).toFixed(2).replace(/\.00$/,'')+'%':'—'
const clock=v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(Math.floor(v%60)).padStart(2,'0')
const shot=name=>'../../screenshots/v1.0/'+name+'.jpg'
const setPic=(node,src,alt)=>{node.alt=alt;node.src=src}
const roleAlt=['御风客踏风立在金色晨光中。','提灯使执灯回望天阶。','篆阵师临风立于月下山巅，符纸在身旁飞旋。']
const image=p=>'../../assets/'+p+'.webp'
$('choosers').innerHTML=M.cast.map((c,i)=>`<button data-role="${i}" aria-label="查看${c.name}" title="${c.name}"><img src="${image('props/face'+i)}" alt=""></button>`).join('')
function role(i){
 const c=M.cast[i]
 setPic($('portrait'),image('art/'+c.art),roleAlt[i])
 $('roleName').textContent=c.name
 $('roleCopy').textContent=c.style
 press('role',i)
}
role(2)
const acts=[
 {name:'逆流天阶',place:'沉钟殿',boss:'沉钟烬君',guide:'脚下的金色钟座能化去八成伤害。红格锁定地面，敌人出招后不会回头找你。',
  move:'借燕回钩把它拉离钟座，或用崩山推向障碍。击晕能打断预警，再借护法的红格收尾。',
  scenes:[['08-boss-1','钟座减伤'],['02-map-1','天阶分岔'],['04-stars','观星台'],['04-trader','行脚商贩']],tracks:['battle','boss','pines']},
 {name:'倒悬雨市',place:'三更钟楼',boss:'三更掌市',guide:'雨线每两轮推进一行。它先熄灭油火，再把整行连成导体。三口浮钟各替掌市分担四分之一伤害。',
  move:'第二轮末雨线贯穿三钟，下一轮对准水域落雷。没有雷牌时，撞钟伤害翻倍，碎一口反噬掌市 28 点。',
  scenes:[['08-boss-2','浮钟分伤'],['10-rain','高压雨线'],['27-high-voltage','一雷三钟'],['04-inn-2','押入终幕']],tracks:['rain','bells','drizzle']},
 {name:'烛龙归墟',place:'昼夜之门',boss:'烛龙',guide:'风每两轮转向，既吹动油火，也改变推撞路径。边缘裂纹预告断桥，烛龙会复刻你最后一张核心攻击的形状。',
  move:'用单点攻击收尾，给下一轮留空地。镜影出现后有一整轮可以走位，金羽格能挡敌袭，却挡不住第八轮起的钟尽失血。',
  scenes:[['08-boss-3','昼夜之门'],['10-mirror','镜影预告'],['27-breakthrough','一击跨阶'],['12-ending-2','烬海长明']],tracks:['caldera','dawnwyrm','coals']}
]
const music=$('theme'),cinema=$('cinema')
let act=0
music.volume=.38
function hearUI(){
 $('listen').textContent=music.paused?'试听本幕配乐':'暂停试听'
 $('listen').setAttribute('aria-pressed',!music.paused)
}
function track(playing){
 music.src='../../assets/music/'+acts[act].tracks[+$('track').value]+'.mp3'
 if(playing)music.play().catch(hearUI)
}
$('listen').onclick=()=>{
 if(music.paused){cinema.pause();track(true)}else music.pause()
}
$('track').onchange=()=>{if(!music.paused)track(true)}
music.onplay=hearUI;music.onpause=hearUI;music.onended=hearUI
cinema.onplay=()=>music.pause()
function scene(i){
 const [src,name]=acts[act].scenes[i]
 setPic($('actShot'),shot(src),acts[act].name+' · '+name)
 press('scene',i)
}
function chapter(i){
 music.pause()
 act=i
 const a=acts[i]
 $('actTitle').textContent=a.name+'　·　'+a.place
 $('boss').textContent=a.boss
 $('foreshadow').textContent=a.guide
 $('counter').innerHTML='<strong>破局　</strong>'+a.move
 $('actScenes').innerHTML=a.scenes.map(([p,name],k)=>`<button class="enlarge" data-scene="${k}"><img src="${shot(p)}" alt="" loading="lazy"><small>${name}</small></button>`).join('')
 press('act',i);scene(0)
}
chapter(0)
function money(){
 const base=+$('stake').value
 $('stakeOut').textContent=num(base)
 $('totals').innerHTML=['现在 ×6','过雨市 ×12','过归墟 ×36'].map((name,i)=>`<span><b>${num(base*[6,12,36][i])}</b>${name}</span>`).join('')
}
$('stake').oninput=money;money()
let recording=0,last=-1,subtitles=false,trackText
function setChapters(i){
 const data=M.films[i]
 cinema.pause()
 last=-1;recording=i;press('film',i)
 cinema.poster=shot(i?'00-scribe':'27-high-voltage')
 $('takeMp4').href=cinema.src='../../'+data.mp4
 $('takeVtt').href='../../'+data.mp4.replace(/\.mp4$/,'.zh-CN.vtt')
 $('filmNote').textContent=i?'种子 170。空白营地连续录制，含出发、260 步操作、两次押池与手动落袋。下方同步显示出手指令。':'八段实机选段。通过游戏的恢复功能定位到合法回合，再用键鼠操作。视频中有终章剧透。'
 $('filmList').innerHTML=data.chapters.map((c,j)=>`<button data-cue="${j}" aria-label="${clock(c.at)} ${c.title}"><span>${clock(c.at)}</span>${c.title.replace('篆阵师 · 从营地到结局','篆阵师 · 营地').replace('逆流天阶　前往 ','逆流天阶 · ').replace('倒悬雨市　前往 ','倒悬雨市 · ').replace('烛龙归墟　前往 ','烛龙归墟 · ').replace('驿站 · 倒悬雨市　封押入下幕','听雨驿 · 押池').replace('驿站 · 烛龙归墟　封押入下幕','临渊驿 · 押池').replace('烬海长明 · 烛龙归墟　落袋','烬海长明 · 落袋')}</button>`).join('')
 if(window.VTTCue){
   if(!trackText)trackText=cinema.addTextTrack('subtitles','策略解说','zh-CN')
   trackText.mode='hidden'
   for(const cue of Array.from(trackText.cues||[]))trackText.removeCue(cue)
   for(const [a,b,text] of data.subtitles){
     const v=new VTTCue(a,b,text);v.line=1;v.size=93
     trackText.addCue(v)
   }
   trackText.mode=subtitles?'showing':'disabled'
 }else $('subs').hidden=true
 syncTime()
}
$('subs').onclick=()=>{
 subtitles=!subtitles;$('subs').setAttribute('aria-pressed',String(subtitles))
 trackText.mode=subtitles?'showing':'disabled'
}
function syncTime(){
 const t=cinema.currentTime||0,f=M.films[recording]
 const n=Math.max(0,f.chapters.findLastIndex(q=>q.at<=t+.033))
 if(n!==last){press('cue',n);last=n}
 const note=f.subtitles.find(c=>c[0]<=t&&c[1]>t)
 const move=f.events.findLast(z=>z.at<=t+.005)
 $('stamp').textContent=clock(t)+' / '+clock(f.seconds)
 $('caption').textContent=move?'第 '+move.step+' 手　'+move.text:note?note[2]:f.chapters[n].title
}
cinema.ontimeupdate=syncTime;cinema.onseeked=syncTime;cinema.onloadedmetadata=syncTime
function cue(i){
 const start=M.films[recording].chapters[i].at+.005
 const play=()=>{
    cinema.currentTime=start
    cinema.play().catch(()=>{$('caption').textContent='请按画面中的播放键继续。'})
 }
 if(cinema.readyState>=1)play();else cinema.addEventListener('loadedmetadata',play,{once:true})
}
setChapters(0)
$('showReel').onclick=()=>{if(recording!==0)setChapters(0);cue(0)}
const labels=['壹','贰','叁']
$('archetypes').innerHTML=M.cast.map((c,i)=>`<button data-combo="${i}"><span>${labels[i]}</span>${c.name} · ${M.combos[i].name}</button>`).join('')
let selected=0
function beat(i){
 const t=M.combos[selected].sequence[i]
 $('beat').textContent=num(t.amount);$('beatName').textContent=t.label
 press('beat',i)
}
function combo(i){
 selected=i;press('combo',i)
 const d=M.combos[i]
 $('synergy').innerHTML=`
 <div class="relicPlay">
  <div><button class="painting enlarge" aria-label="放大${d.name}实机图"><img src="${shot('27-'+d.id)}" loading="lazy" alt="${d.name} · 第 ${d.step} 步实机"></button>
  <div class="tally"><span>单击显示 <b>${num(d.damage)}</b></span><span>烛龙实扣 <b>${d.removed}</b></span><span>敌方合计 <b>${d.total}</b></span></div>
  </div>
  <aside><p class="rubric">种子 ${d.seed}　·　首领战第 ${d.turn} 轮</p><h3>${d.name}</h3>
    <div class="comboRoll">${d.moves.map(a=>a.code==null?'<span>'+a.name+'</span>':`<a href="atlas.html#card/${a.code%100}">${a.name}</a>`).join('<i>›</i>')}</div>
    <p>${d.intro}</p><small>${d.warn}</small>
    <div class="miniItems">${d.items.map(id=>`<a href="atlas.html#relic/${id}" title="${book.relics[id].name}"><img src="${image('relic/'+id)}" alt="${book.relics[id].name}" loading="lazy"></a>`).join('')}</div>
    <a href="../../reports/v1.0/replays/${d.id}.json" download>下载战录，定位第 ${d.from} 步 ↗</a>
    <div class="copyBox"><input value="${d.code}" aria-label="灯码" id="lampCode" readonly><button id="copy">复制灯码</button></div>
  </aside>
 </div>
 <div class="strike">
   <div class="amount"><output id="beat"></output><small id="beatName"></small></div>
   <div><div class="mathList">${d.sequence.map((a,k)=>`<button data-beat="${k}" title="此步显示 ${a.amount}">${a.label}</button>`).join('')}</div>
   <p class="fine">点每一项查看数值。中途只对显示值取整，下一步仍用未舍入的数。实际失血最多为剩余体力。</p></div>
 </div>`
 beat(d.sequence.length-1)
 const code=$('lampCode'),btn=$('copy')
 code.onclick=()=>code.select()
 btn.onclick=async()=>{
   const value=code.value;let success=false
   try{await navigator.clipboard.writeText(value);success=true}catch{
      code.focus();code.select();try{success=document.execCommand('copy')}catch{}
   }
   btn.textContent=success?'已复制':'请按 Ctrl+C'
   setTimeout(()=>btn.textContent='复制灯码',2200)
 }
}
combo(0)
let route=0
function table(){
 const style=$('style').value
 press('route',route)
 const mark=(a,n,full=false)=>`<div class="${full?'av':''}"><b>${perc(a,n)}</b><span class="bar"><i style="width:${n?100*a/n:0}%"></i></span><small>${a} / ${n}</small></div>`
 const results=M.cast.map((c,role)=>{
   const group=M.group.filter(z=>z.role===role&&z.hard===!!route&&(style==='both'?['navigator','tactician'].includes(z.style):z.style===style))
   const sum=callback=>group.reduce((p,r)=>p+callback(r),0)
   const series=acts.map((_,i)=>mark(sum(z=>z.acts[i][0]),sum(z=>z.acts[i][1])))
   return `<div class="matrixRow"><div class="whoRole"><img src="${image('props/face'+role)}" alt="">${c.name}</div>${series.join('')}${mark(sum(z=>z.wins),sum(z=>z.n),true)}</div>`
 })
 $('matrix').innerHTML='<div class="matrixRow head"><span>职业</span><span>天阶</span><span>雨市</span><span>归墟</span><span>全程</span></div>'+results.join('')
 $('matrixNote').textContent=(route?'走险境支路，两次封押。':'走稳妥支路，两次落袋。')+'每幕为通过数 / 进入数，全程为通关数 / 出发数。'+(style==='both'?'两种策略共用同一批种子，每职业 4,096 局。':'零人到达的幕以横线显示。')
}
$('style').onchange=table;table()
$('trials').innerHTML=M.results.map(x=>`<tr><td>${x.name}</td><td>${x.hard?'险境':'稳妥'}</td><td>${x.clears[1]} / ${x.clears[0]}</td><td>${x.clears[2]} / ${x.n}</td><td>第 ${x.boss} 步</td><td><a href="../../reports/v1.0/no-thunder/${x.file}" download>${x.seed} ↗</a></td></tr>`).join('')
$('wipe').oninput=e=>$('compare').style.setProperty('--cut',e.target.value+'%')
const f=M.facts
const stats=[
 [num(f.checks),'战斗状态，零错误',`核对 ${num(f.tries)} 次出牌、每个状态结束回合的预告和 ${num(f.hits)} 次命中。最长一次符印连锁覆盖 ${f.chain} 格。`],
 [num(f.views),'双端显示检查',`覆盖三档文字与五档缩放，共检查 ${num(f.controls)} 个控件、${num(f.cards)} 张卡面。未发现关键操作遮挡。`],
 [f.pcHot.toFixed(1)+' ms','桌面热重开 P95',`两端各测 24 次。桌面最慢 ${f.pcMax.toFixed(1)} 毫秒，Web 最慢 ${f.webMax.toFixed(1)} 毫秒。每次都重新核对开局资源。`]
]
$('facts').innerHTML=stats.map(([v,title,body])=>`<div><b>${v}</b><h3>${title}</h3><p>${body}</p></div>`).join('')
$('runs').innerHTML=M.machines.map(({label,elapsed,gl})=>`<tr><td>${label}</td><td>${elapsed.toFixed(1)} 秒</td><td>${gl.fps}</td><td>${gl.p95} ms</td><td>${gl.p99} ms</td><td>${gl.over33} / ${num(gl.samples)}</td></tr>`).join('')
$('limits').textContent=`同一台电脑，120 Hz，按 WebGL 绘制提交统计。预热后，Web 首次点击进入战场到绘制后下一帧的中位数从 ${f.early} 降至 ${f.latest} 毫秒。桌面版为 ${f.pcLoad} 毫秒。切入后各观察 28 帧，Web 12 次出现 ${f.webFrames} 帧超过 33 毫秒，桌面 9 次出现 ${f.pcFrames} 帧。`
$('packages').innerHTML=M.outputs.map((q,i)=>`<a class="gilt ${i?'':'primary'}" href="../../releases/v1.0/${q.archive}" download>${i?'Web 版':'Windows x64'}<small>ZIP　${(q.compressedBytes/1e6).toFixed(1)} MB</small></a>`).join('')
const modal=$('large')
const handlers={role,act:chapter,scene,film:setChapters,cue,combo,beat,route:i=>{route=i;table()}}
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 for(const [k,fn] of Object.entries(handlers))if(k in b.dataset){fn(+b.dataset[k]);return}
 if(b.classList.contains('enlarge')){
   const cover=b.querySelector('img')
   setPic(modal.querySelector('img'),cover.src,cover.alt)
   modal.querySelector('p').textContent=cover.alt;modal.showModal()
 }
})
modal.onclick=e=>{if(e.target===modal)modal.close()}
const nav=many('.top nav a')
const heads=nav.map(a=>$(a.hash.slice(1)))
function trackNav(){
 let k=heads.findLastIndex(t=>t.getBoundingClientRect().top<innerHeight*.34)
 if(scrollY+innerHeight>=document.documentElement.scrollHeight-2)k=nav.length-1
 nav.forEach((a,i)=>a.classList.toggle('active',i===k))
}
window.addEventListener('scroll',trackNav,{passive:true});trackNav()
})()
