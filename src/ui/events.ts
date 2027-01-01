import {dailyEntry,entryRelics,spendable,blindCost, classes, contracts, departure, seedOK, hasPact, loadSlot, mapOf, names, pactNames, relics, share, slots, tags, visions, type Save} from '../sim'
import {btn,itemFor,displayTag,displayRules,cardArt, coin, face, icon, relicRow, top, trinket} from './art'

export function eventScreen(s:Save,tab=0,filter=0){
 const r=s.game!,d=r.shop,a=r.stage==='stars'
 const begin=`<section class="scene waystation ${a?'orrery':'bazaar'}">${top(s,'',false)}<article><h1>${a?'观星台':'行脚商贩'}</h1>`
 const finish=`<div class="proceed">${btn('go',a?'记住星象':d?.done?'继续登阶':'离开摊位','red-btn')}</div></article></section>`
 if(a)return begin+`<p>星象只映出前方两名敌人，余下阵容仍在雾中。</p><div class="predictions">${visions(r).map(v=>`<section>
   <div class="shades">${v.kinds.map(k=>`<div><img alt="${names[k]}" src="./units/${k}.webp"><span>${names[k]}</span></div>`).join('')}</div>
   <div><h2>${mapOf(r)[v.id].name}</h2><p>${v.rule}</p><small>${v.ground}</small></div></section>`).join('')}</div>`+finish
 if(!d)throw Error('商贩未抵达')
 const title=`<p>只成交一次 · 消耗未落袋本金　${coin()} <b>${spendable(r)}</b> 可用</p>`
 if(d.done)return begin+title+`<div class="receipt">${icon('ScrollText')}<h2>${d.done}</h2><p>银货两讫。愿你一路有灯。</p></div>`+finish
 const modes=`<nav class="trade-tabs">${['交换遗物','定向购卡','启暗匣'].map((t,i)=>btn('offer',t,i===tab?'lit':'',`data-i="${i}"`)).join('')}</nav>`
 let goods=''
 if(!tab)goods=d.exchange<0?'<p>你已遍藏世间奇珍。</p>':`<div class="exchanged">${relicRow(d.exchange)}<p>交出下列一件，换取上方遗物</p></div><div class="options">${r.relics.map((id,i)=>btn('swap',trinket(id)+'<span>'+relics[id].name+'</span>','',`data-i="${i}"`,displayRules(itemFor(id).desc))).join('')}</div>`
 if(tab===1)goods=`<div class="tagpicker">${tags.map((t,i)=>btn('interest',displayTag(t),i===filter?'lit':'',`data-i="${i}"`)).join('')}</div><p>任取一张 · 每张 ${d.fee} 本金</p><div class="sale">${d.offers[filter].map((n,i)=>cardArt(n,`data-do="order" data-i="${i}" ${spendable(r)<d.fee?'disabled':''}`)).join('')}</div>`
 if(tab===2)goods=`<div class="blind"><img src="./props/chest.webp" alt="暗匣"><p>三成二空手而归，其余得一件未拥有遗物。<br>优先传说 · 离开后无法退换</p>${btn('blind','付 '+blindCost+' 本金','gold-btn',spendable(r)<blindCost||r.relics.length>=entryRelics(r.entry)?'disabled':'')}</div>`
 return begin+title+modes+`<div class="goods">${goods}</div>`+finish
}
export function contractPanel(s:Save){
 return `<p class="lead">最多同时签下两份。再次选择即可解约，开局后本局契约固定。</p>
 <div class="contracts">${contracts.map((c,i)=>{
  const on=hasPact(s.contracts,i)
  return btn('pact',`<span>${icon((['Heart','Shield','Flame','Coins'] as const)[i])}<b>${c.name}</b><i>${on?'已签':'未签'}</i></span><strong>${c.benefit}</strong><small>${c.risk}</small>`,on?'chosen':'',`data-i="${i}" aria-pressed="${on}"`)
 }).join('')}</div>${btn('back','收起契约','red-btn center')}`
}
export function slotPanel(s:Save){
 const panes=slots.map(i=>{
  const live=s.slot===i
  let snapshot:ReturnType<typeof loadSlot>
  try{snapshot=loadSlot(localStorage,i)}catch{return '<p>无法访问本地存储。</p>'}
  const z=live?s:snapshot.s,p=z.profile,r=z.game
  return btn('slot',`<h3>灯卷 · ${['壹','贰','叁'][i]}${live?'　当前':''}</h3>${face(r?.role??z.role)}
   <h4>${r?classes[r.role].name+(r.practice?' · 演练':r.classic?' · 旧旅':''):snapshot.empty&&!live?'空白卷':'营地'}</h4>
   <p>${r?'进度 '+r.progress+'% · 体力 '+r.hp+'/'+r.max:'登阶 '+p.attempts+' 次 · 通关 '+p.wins+' 次'}</p>
   <span>${coin()} ${p.gold}　·　锻造 ${p.upgrades.length} 项</span>
   <b>${snapshot.damaged?'存档有损 · '+(snapshot.empty?'保护原件':'可回退'):live?'继续此卷':r?'恢复进度':'进入营地'}</b>`,live?'chosen':'',`data-i="${i}" ${snapshot.damaged&&snapshot.empty?'disabled':''}`)
 }).join('')
 return `<p class="lead">三卷进度彼此独立。换卷会先保存当前旅程。</p><div class="save-slots">${panes}</div>
 <div class="save-tools">${btn('exportSave',icon('ScrollText')+' 导出当前存档')}${btn('importSave',icon('Layers')+' 恢复到空卷')}<input type="file" id="backup" accept=".json" hidden></div>`
}
export function sharePanel(s:Save,seed:string,mode:'daily'|'endless'|'story'='story',pendingSeed=0,day=0){
 const r=s.game, roll=seed?Number(seed):pendingSeed
 const e=r?.entry??(mode==='daily'?dailyEntry(day,s.role):{...departure(s,s.role,roll),mode})
 const title=e.mode==='daily'?'每日试炼 · '+e.day:e.mode==='story'?'三幕登阶':'无尽长阶'
 return `<div class="share-body">
 ${r?.classic?'<p>旧版旅程按原规则续玩，完成后可分享新旅程。</p>':!seedOK(e.seed)?'<p>下局种子超出上限，请在设置中输入 0 至 4294967295。</p>':`<h3>${r?'此行灯码':'下局灯码'}　·　${title}${e.tier?' · 劫数 '+e.tier+' 阶':e.tier===undefined?' · 旧旅 1.0':''}</h3>
 <p>${classes[e.role].name}　·　种子 ${e.seed}　·　${pactNames(e.contracts).join(' / ')||'无契约'}</p>
 <div><input value="${share(e)}" readonly id="out-code" aria-label="分享码">${btn('copy','复制','gold-btn')}</div>`}
 <p>灯码绑定规则版本、职业、劫数、契约、锻造、保底和种子。<br>演练不改变秘金或登阶记录，同样出牌可重现结果。${!r&&s.last?'<br>历次旅程的灯码收在编年史中。':''}</p>
 ${r?'请在空闲营地导入灯码。':`<div><input id="in-code" autocomplete="off" maxlength="81" placeholder="粘贴完整 WKS 灯码" aria-label="导入分享码">${btn('applyCode','演练','red-btn')}</div>`}</div>`
}
