import {badges,choices,deviceLore,deviceNames,devices,relics,rules,spendable,taleId,tales,tierRate,trials,type Save} from '../sim'
import {displayRules,btn,coin,icon,top,trinket} from './art'

export function taleScreen(s:Save){
 const r=s.game!,id=taleId(r),t=tales[id],done=r.taleChoice
 const offers=choices(r)
 const pay=offers.map(({title,cost,reward,blocked,gift},i)=>{
   const code=gift.card??(gift.upgrade!=null&&gift.upgrade>=0?r.deck[gift.upgrade]+100:undefined)
   const art=code!=null?`<img src="./card/${code%100}.webp" alt="">`:gift.relic!=null&&gift.relic>=0?trinket(gift.relic):icon(gift.meter?'Flame':gift.gold?'Coins':'Heart')
   const detail=displayRules((code!=null?rules(code):relics[gift.relic??-1]?.desc)??'')
   return btn('tale',`<i>${art}</i><span><b>${title}</b><small>${cost}</small><strong>${reward}</strong></span>${blocked?'<em>'+blocked+'</em>':icon('ChevronRight')}`,
     'compact-choice',`data-i="${i}" ${blocked?'disabled':''}`,title+' · '+cost+' · '+reward+(detail?' · '+detail:'')+(blocked?' · '+blocked:''))
 }).join('')
 return `<section class="scene wonder-room" data-event="${id}" style="background-image:url('./art/tale-${id}.webp')">
  ${top(s,'',false)}
  <article>
   <div class="wonder-kicker">悬灯奇遇 <i></i> ${t.subtitle}</div>
   <h1>${t.name}</h1>
   <p>${done===undefined?t.text:t.ends[done]}</p>
   <div class="wonder-money"><span>${coin()} 可用本金 <b>${spendable(r)}</b></span><span>${icon('Flame')} 狂潮 <b>${r.meter}</b></span></div>
   ${done===undefined?pay:`<div class="wonder-earn">${icon('ScrollText')}<span>${offers[done].title}</span><b>${r.taleGift}</b></div>`}
   ${btn('go',done===undefined?'揖别离去':'继续登阶',done===undefined?'wonder-leave':'red-btn')}
  </article>
 </section>`
}
export function trialPanel(s:Save){
 const n=s.tier??0,unlocked=!!s.profile.clears
 const title=unlocked?'选定一阶，前阶劫数一并生效。三幕与无尽皆可携劫，每日试炼无劫。':'通关三幕后，可自由选择十阶劫数。阶数越高，落袋时的秘金倍率越高。'
 const levels=trials.map(([t,rule],i)=>{
   const level=i+1
   return btn('tier',`<i>${'壹贰叁肆伍陆柒捌玖拾'[i]}</i><span><b>${t}</b><small>${rule}</small></span>${n>=level?icon('Check'):'<strong>×'+tierRate(level).toFixed(1)+'</strong>'}`,
     (n>=level?'active ':'')+(n===level?'current':''),`data-i="${level}" aria-pressed="${n===level}" ${!unlocked?'disabled':''}`)
 }).join('')
 return `<div class="trial-choose"><p>${title}</p>
  <div class="trial-awards">${[1,4,7,10].map((v,i)=>`<span class="${n>=v?'lit':''}"><img src="./medal/${32+i}.webp" alt="">${v} 阶 · ${badges[28+i].name}</span>`).join('')}</div>
  <div class="trial-levels">${levels}</div>
  <footer>${btn('tier','卸下劫数','','data-i="0" '+(!n?'disabled':''))}
  <span>${n?'第 '+n+' 阶':'无劫'}　·　秘金基础 <b>×${tierRate(n).toFixed(1)}</b></span>${btn('back','回营','gold-btn')}</footer>
 </div>`
}
export function mechanismBook(){
 return `<div class="device-plates">${devices.map(k=>`<article><img src="./units/${k}.webp" alt=""><h3>${deviceNames[k]}</h3><p>${deviceLore[k]}</p></article>`).join('')}</div>
 <div class="story-plates">${tales.map((t,i)=>`<article><img src="./art/tale-${i}.webp" alt="" loading="lazy"><span>${t.name}<small>${t.subtitle}</small></span></article>`).join('')}</div>`
}
