import {SETTLE_MARKS,cashAt,innHeal,chapterTitles,chapters,classes,mapOf,makeMap,pickLayout,badges,bankValue,projectedRate,carryGain,multiplier,learned,pactNames,share,dailySeed,totalScore,floorOf,def, king, type Run,type Save,type Ledger} from '../sim'
import {btn,cardArt,cardsGrid,coin,face,head,icon,relicRow,top} from './art'
export const modeNames={story:'三幕登阶',daily:'每日悬灯试炼',endless:'无尽长阶'}
export const results={victory:'通关',defeat:'灯熄',retired:'归营'}
const medallion=(id:number)=>`<img class="medal" alt="签章" src="./medal/${id}.webp">`
export function innScreen(s:Save){
 const r=s.game!,a=r.act!,next=a%3,boost=carryGain(r),available=bankValue(r)
 const notes=[
  '暮钟沉入雾底，倒悬的长街亮起第一盏灯。雨水正沿屋檐往天上流。',
  '浮钟碎去，河水落成一场火。渡口老人说，彼岸的龙正借你的招式醒来。',
  '黎明过去，石阶又从云海中长出。下一轮旅程里，守阶人将变得更强。'
 ]
 const heal=Math.min(r.max-r.hp,innHeal(r))
 return `<section class="scene station inn-${a}">${top(s,'',false)}
 <article>
 <div class="pass">${medallion(27+a)}<div>${chapterTitles[a-1]}　已过<h1>${next===1?'听雨驿':next===2?'临渊驿':'还山驿'}</h1></div></div>
 <p>${notes[a-1]}</p>
 <div class="vault"><span>未落袋秘金</span><strong>${coin()} ${available}</strong><small>${r.pot} 本金 × ${multiplier(r)}</small></div>
 <div class="lodge"><span>下一站　${chapters[next]}</span><span>体力 +${heal}　·　保留构筑</span></div>
 ${btn('settle',`<strong>安心落袋　+${available}</strong><span>${r.entry?.mode==='daily'||r.practice?'计入本局成绩':'即刻存入营地 · 历练 +'+SETTLE_MARKS} · 重新累计倍率</span>`,'cross safe')}
 ${btn('wager',`<strong>携金入下幕　×${projectedRate(r)}</strong><span>原本金锁至下幕首领 · 战败归零<br>通关再乘 ${boost} 倍，当前本金届时值 ${cashAt(r.pot,projectedRate(r))}</span>`,'cross gamble',!r.pot?'disabled':'')}
 </article></section>`
}
export function endScreen(s:Save){
 const r=s.game!,v=r.stats
 return `<section class="scene sky-end">${top(s,'',false)}
 <div class="epilogue"><h1>烬海长明</h1>
 <p>浮钟散尽，云海重新接住群山。千灯从脚下升起，这一回，轮到你照亮归途。</p></div>
 <footer><div><h2>${classes[r.role].name}　·　三幕通关</h2><p>${v.turns} 回合　单击 ${v.bestHit}　积分 ${totalScore(r)}　新徽章 ${r.newBadges?.length||0} 枚</p>
 <span>${r.practice?'灯码演练 · 不写入营地':r.entry?.mode==='daily'?'成绩已计入本卷当日榜':'已解锁 劫数 · 无尽长阶 · 每日试炼'}</span></div>
 <div class="end-tools">${btn('deck',icon('Layers')+' 构筑') }${btn('share',icon('Compass')+' 灯码')}${btn('journal',icon('ScrollText')+' 编年史')}</div>
 <div class="end-reward"><b>${coin()} ${bankValue(r)||r.saved}</b>${r.pot?btn('bank','落袋','gold-btn'):btn('home','返回营地','red-btn home')}</div></footer></section>`
}
export function badgePanel(s:Save){
 const own=s.profile.badges||[]
 return `<p class="lead">已获 ${own.length} / ${badges.length}　·　仅记录此卷的正式旅程</p><div class="medals">${badges.map((b,i)=>`<div class="achievement ${own.includes(i)?'lit':''}">${medallion(i>=28?i+4:i)}<div><h4>${b.name}</h4><p>${b.desc}</p></div></div>`).join('')}</div>`
}
export const scenes=[
 {id:'signature-0',role:0,from:264,title:'乘风引雷',text:'连携蓄势 · 万钧临 1597',art:'sword'},
 {id:'signature-1',role:1,from:227,title:'油火漫江',text:'追电弃牌 · 倾油 960',art:'lamp'},
 {id:'signature-2',role:2,from:249,title:'移星换斗',text:'以身引阵 · 符印 102',art:'scribe'},
 {id:'high-voltage',role:0,from:133,title:'一雷三钟',text:'等雨线压境 · 天命轮',art:'rain-king'},
 {id:'breakthrough',role:2,from:225,title:'烛尽天明',text:'579 体力 · 一击跨两阶',art:'abyss-king'},
 {id:'duel',role:2,from:0,title:'孤灯过海',text:'三幕全程 · 七式与镜影',art:'ending'}
]
function theatre(){
 return `<div class="program"><div class="program-title">名局回看 <small>含终章剧透　·　从关键回合开始，可拖回开局</small></div><div class="reels">
 ${scenes.map((v,i)=>btn('demo',face(v.role)+'<div><b>'+v.title+'</b><span>'+v.text+'</span></div>'+icon('ChevronRight'),'',`data-i="${i}" data-plate="${v.art}"`)).join('')}</div></div>`
}
export function historyPanel(s:Save){
 const p=s.profile,a=p.history||[]
 return `<div class="archive-info"><span>登阶 ${p.attempts} 次</span><span>三幕通关 ${p.clears||0} 次</span><span>长阶最高 ${p.endlessBest||0} 战</span>${btn('badges',icon('Crown')+' 徽章 '+(p.badges||[]).length+'/'+badges.length)}${btn('rank',icon('Clock3')+' 每日榜')}</div>
  ${!s.game?`<div class="replay-tools">${s.last?.actions.length?btn('watch',icon('Eye')+' 回看上次旅程')+btn('exportTape','导出上次战录'):''}${btn('loadTape',icon('BookOpen')+' 打开战录')}<input id="reel-file" type="file" accept=".json" hidden><small>回看不影响进度　·　← → 单步　空格播放</small></div>${theatre()}`:''}
  ${a.length?a.map((x,i)=>btn('sheet',`${face(x.entry.role)}<div><b>第 ${x.id} 次 · ${classes[x.entry.role].name}</b><span>${modeNames[x.entry.mode]}${x.entry.tier?' · 劫 '+x.entry.tier:''}　${results[x.status]}</span></div><div>${chapters[x.act-1]}<span>${x.turns} 回合 · ${x.score} 分</span></div><div>单击 ${x.hit}<span>落袋 ${x.gold}　失去 ${x.lost}</span></div>${icon('ChevronRight')}`,'record',`data-i="${i}"`)).join(''):'<p class="empty-ledger">新的故事，会在每次归营时记在这里。</p>'}`
}
export function recordPanel(x:Ledger){
 if(!x)return '<p>未找到这段记录。</p>'
 const e=x.entry
 return `<div class="record-detail"><h3>第 ${x.id} 次 · ${classes[e.role].name}　${modeNames[e.mode]}${e.tier?' · 劫数 '+e.tier+' 阶':''}　${results[x.status]}</h3>
 <p>${pactNames(e.contracts).join(' · ')||'无契约'}　·　${x.score} 分　·　${x.turns} 回合　·　最高一击 ${x.hit}</p>
 ${x.pages.map((a,i)=>{const route=mapOf({entry:e,seed:e.seed,path:a,layout:pickLayout(e.seed,i+1),lands:i,act:i%3+1})
 return `<p>${chapters[i%3]}　${a.map(k=>route[k].name).join(' › ')||'尚未动身'}</p>`}).join('')}
 <div class="codebar"><input readonly id="out-code" value="${share(e)}" aria-label="此行分享码">${btn('copy','复制灯码','gold-btn')}</div>
 <div class="relics-grid">${x.relics.map(relicRow).join('')}</div>${cardsGrid(x.deck)}</div>`
}
export function dailyPanel(s:Save,day:number){
 const list=s.profile.board??[]
 return `<p class="lead">本卷每日前十 · 今天 ${day} · 种子 ${dailySeed(day)}</p>
 <p class="score-lore">当日三职业共用地图种子，无锻造、无契约、保底从零起。成绩计入首领、险境、击破、峰值、连携、借刀和秘金，每回合扣 8 分。试炼秘金不转入营地。</p>
 ${list.length?list.map((q,i)=>`<div class="score-line"><b>${q.day}</b><span>第 ${1+list.slice(0,i).filter(e=>e.day===q.day).length} 名</span><span>${classes[q.role].name}</span><span>${q.won?'已通关':'第 '+q.floor+' 战'}</span><span>${q.turns} 回合</span><b>${q.score} 分</b></div>`).join(''):'<p class="empty-ledger">通关三幕后开启每日悬灯试炼。</p>'}`
}
export function modePanel(s:Save,day:number){
 return `<p class="lead">${s.profile.clears?'选择旅程后回营地调整职业并出发。':'通关一次三幕即可点亮其余两段旅程。'}</p><div class="mode-choices">${(['story','endless','daily'] as const).map((mode,i)=>btn('mode',`${medallion([28,23,24][i])}<h3>${modeNames[mode]}</h3><p>${['走过三幕十八场战斗。<br>营地锻造与启程契约生效。','携带现有构筑重复登阶。<br>敌人每幕成长，考验极限。','同日固定种子，争本地前十。<br>关闭锻造与契约 · '+day][i]}</p><b>${!i||s.profile.clears?'选择旅程':icon('LockKeyhole')+' 通关三幕后开启'}</b>`,'',`data-i="${i}" ${i&&!s.profile.clears?'disabled':''}`)).join('')}</div>`
}
