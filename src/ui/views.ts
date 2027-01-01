import {aftermath,available,warded,iso,bankValue,burnedRings,chainAmp,classes,fatigue,hero,king,multiplier,nearMiss,nextRing,nextValue,risk,roads,mapOf,visions,names,atlasNames,goldOf,hasPact,learned,pactNames,type Room,type Run,type Save} from '../sim'
import {displayTag,btn,cardArt,coin,face,head,icon,relicRow,scrollTitle,summary,tagList,top,type Icon} from './art'
import {chapterTitles,teaHeal,entryRelics,taleId,tales,weatherHint,bells,imprintText,spendable} from '../sim'
import {modeNames} from './chronicle'
import {crowdAtHorizon} from '../view/annotations'
const particles=Array.from({length:34},(_,i)=>`<i style="left:${i*481%100}%;animation-duration:${9+i%11}s;animation-delay:-${i*23%21}s"></i>`).join('')
export function hub(s:Save,mode:keyof typeof modeNames='story'){
 const c=classes[s.role]
 return `<section class="hub scene role${s.role}">
   <div class="land"></div><div class="dust">${particles}</div>
   ${top(s)}
   <div class="identity"><h1>烬海悬灯</h1><div>WICKBOUND SKIES</div></div>
   <div class="roles">${classes.map((a,i)=>btn('role',face(i),'medallion '+(s.role===i?'chosen':''),`data-i="${i}" aria-pressed="${s.role===i}"`,a.name)).join('')}</div>
   <div class="character"><h2>${c.name}</h2><p>${c.style}</p><div class="tags">${tagList(c.tags)}</div></div>
   ${btn('start','提灯出发','brush-btn')}
   <nav>${btn('forge',icon('Anvil')+'锻造')}${btn('book',icon('BookOpen')+'图鉴')}${btn('loadout',icon('Layers')+'起始牌组')}</nav>
   <div class="journey-type">${btn('modes',icon('Mountain')+' '+modeNames[mode]+icon('ChevronRight'))}</div>
   ${mode!=='daily'?btn('trials',icon(s.profile.clears?'Zap':'LockKeyhole')+' 悬灯劫数 <em>'+(s.profile.clears?s.tier?'第 '+s.tier+' 阶':'无劫':'通关开启')+'</em>','tier-link'+(s.tier?' chosen':'')):''}
   <div class="tales">${btn('badges',icon('Crown')+' 徽章')}${btn('journal',icon('ScrollText')+' 编年史')}</div>
   <div class="rite">${mode==='daily'?'<em>每日试炼 · 禁用锻造与契约</em>':btn('contracts',icon('Feather')+' 启程契约 <em>'+ (pactNames(s.contracts).join(' · ')||'未签')+'</em>')}</div>
   <small class="v">v${__VERSION__}</small>
 </section>`
}
const placeIcon:Record<Room,Icon>={fight:'Swords',tea:'CupSoda',elite:'Skull',trial:'Flame',boss:'Crown',stars:'Orbit',trader:'Coins',tale:'ScrollText'}
const placeType:Record<Room,string>={fight:'商路',tea:'休整',elite:'精英',trial:'缩圈试炼',boss:'首领',stars:'预见',trader:'交易',tale:'悬灯奇遇'}
function cashbox(r:Run){
  return `<div class="bank-line"><span>未落袋 <b>${r.pot}</b> × ${multiplier(r)}</span><strong>${coin()} ${bankValue(r)}</strong>${btn('bank',r.locked?'已封存':'落袋','gold-btn',!r.pot||r.locked?'disabled':'',r.locked?'本金 '+r.locked+' 封存至首领，另有 '+spendable(r)+' 可交易':'存入营地')}</div>`
}
export function mapScreen(s:Save,selected:number){
  const r=s.game!,route=mapOf(r),opts=available(r),n=route[selected]
  const hard=risk(n),base=Number((r.classic?s.profile.upgrades:learned(r)).includes(5))*5
  const bonus=(id:number)=>base+Number(id===0&&learned(r).includes(14))*30
  const edges=route.flatMap((a,i)=>route.map((z,j)=>{
    if(!roads(r)[i].includes(j))return ''
    const walked=r.path.includes(i)&&r.path[r.path.indexOf(i)+1]===j
    const ready=opts.includes(j)&&r.path.at(-1)===i
    const heat=risk(z)||z.room==='boss'
    const mid=(a.x+z.x)*8
    const path=`M${a.x*16},${a.y*9} C${mid},${a.y*9} ${mid},${z.y*9} ${z.x*16},${z.y*9}`
    return `<path class="under" d="${path}"/><path class="${walked?'past':ready?'ready':''} ${heat?'hot':''}" d="${path}"/>`
  })).join('')
  const nodes=route.map((item,i)=>{
    const ready=opts.includes(i),seen=r.path.includes(i)
    return btn('node',`<i>${icon(seen?'Check':placeIcon[item.room])}</i><b>${item.name}</b>
     ${ready?`<span>${placeType[item.room]} ${item.gold?'+'+(goldOf(r,item,bonus(i))):''}</span>`:''}`,
     `node ${item.room==='tale'?'wonder':''} ${risk(item)||item.room==='boss'?'hot':''} ${seen?'past':''} ${ready?'ready':''} ${i===selected?'current':''}`,
     `data-i="${i}" style="left:${item.x}%;top:${item.y}%" ${!ready?'disabled':''}`)
  }).join('')
  const vision=r.stars?visions(r).find(x=>x.id===selected):null
  const a=(r.act||1)-1
  const elite=['玄狼与无面巫协同进攻','电鹭与鼓师守住雨巷','熔脊蛟在断桥埋伏']
  const boss=['推离钟座破阵 · 半血召唤 · 狂暴缩圈','浮钟各分担 25% · 借雨跳电，推撞碎钟','下轮复刻末张攻击的形状 · 喂它单点牌']
  const first=['推敌入红格，借刀互殴','雨线每两轮扫过一行，熄火并导电','顺风推远，侧风折向 · 脚下断桥会坍塌']
  const info=vision?'已观测 · '+vision.kinds.map(k=>names[k]).join('、')+'　'+vision.rule:
    n.room==='tale'?tales[taleId(r,selected)].subtitle+' · 灯下相逢，去留由你':
    n.room==='stars'?'免费观测两条前路的敌人和地形 · 不消耗连胜':
    n.room==='trader'?'以奖池本金交易一次 · 换遗物、挑招式或启暗匣':hard?(n.room==='trial'?'第 2 回合起外圈灼烧，混编精英':elite[a])+' · 三倍秘金 · 至少一张绝品':n.room==='fight'?(selected?hasPact(r.entry?.contracts,3)?'逆旅契 · 此战胜利不回血':'混编敌阵 · 胜后恢复 3 体力':'首战 · '+first[a]):n.room==='boss'?boss[a]:'无战斗 · 回血、淬炼、删牌三选一'
  return `<section class="scene map landscape${r.layout??0}" data-act="${a+1}">
    <div class="dust">${particles}</div>
    ${top(s,'',false)}${scrollTitle(chapterTitles[a])}<div class="atlas-label">${r.classic?'旧旅 · v0.2':atlasNames[r.layout!]}${r.entry?.mode==='endless'?' · 长阶 '+(r.lands!+1):r.entry?.mode==='daily'?' · 每日试炼':''}${r.entry?.tier?' · 劫数 '+r.entry.tier+' 阶':''}${r.practice?'　·　演练':''}</div>
    <svg class="roads" viewBox="0 0 1600 900">${edges}</svg>${nodes}
    <footer><div class="route-info"><h3>${n.name} <small>${placeType[n.room]}${n.depth>3&&n.gold?'　·　首回合暮钟 −24':''}</small></h3><p>${info}</p></div>
       ${cashbox(r)}
       <div class="route-go"><span>${r.locked?'封存 '+r.locked+' 至首领 · ×'+r.pending:n.gold?'胜后可落袋 '+nextValue(r,n,bonus(selected)):'可安全落袋'}</span>
       ${btn('enter',n.room==='tea'?'入座品茶':n.room==='tale'?'赴约':r.pot?'携金前往':'前往','red-btn',`data-i="${selected}"`)}</div>
    </footer>
  </section>`
}
export function boardUI(s:Save){
  const r=s.game!,b=r.battle!,p=hero(b),n=mapOf(r)[b.node],k=king(b)
  const span=Math.min(173,668/Math.max(1,b.hand.length-1))
  const fan=b.hand.map((c,i)=>{
    const d=i-(b.hand.length-1)/2
    return cardArt(c,`data-hand="${i}" style="--dx:${d*span}px;--rot:${d*2.1}deg;--dy:${Math.min(8,Math.round(d*d*1.62))}px;--order:${i};z-index:${10+i}"`,i,b)
  }).join('')
  const warning=b.warnings.find(w=>w.source===k?.id&&w.mirror==null)
  const mirror=b.warnings.find(w=>w.mirror!=null),weather=weatherHint(b)
  const count=bells(b).filter(z=>!z.stun).length
  const defense=k?.kind==='regent'?count?'浮钟分担 '+count*25+'% · 撞钟 ×2':'浮钟阵破 · 集火掌市':k?.kind==='dragon'?mirror?mirror.name+' · 金羽避险':'镜影记下末张攻击的形状':b.phase2?'火雷抗性 25% · 击退 −1':warded(b)?'钟座减伤 80% · 推离或击晕':'护钟阵已破'
  const injuries=aftermath(b).take
  const edge=nextRing(b),rings=burnedRings(b)
  const zone=[edge>=0?'金框下回合灼烧':rings?'灼热禁区 −12':'',fatigue(b)?'钟尽失血 −'+fatigue(b):''].filter(Boolean).join(' · ')
  const far=crowdAtHorizon(b)
  let lesson=''
  if(!s.settings.hideLesson&&s.profile.attempts===1&&(r.act??1)===1&&b.node===0&&b.turn===1&&p.hp>0&&!b.stepped){
    if(!b.history.length)lesson=b.role===2?'先把「落篆」放在赤尾脚下，等它出招前起爆。也可先用「笔锋」沿路布符，把它推入阵中。':b.role?'把「倾油」拖到青色油池，再用「焚灯」点燃连片油路。':'把「逐风斩」拖到赤尾脚下，将它推入金猊卫的盾扫范围。'
    else if(b.role===1&&b.history.length===1&&b.history[0]==='油')lesson='「焚灯」可以点亮所有相连的油格。松手前先看自己的体力。'
    else if(injuries&&b.energy)lesson='敌袭锁定地面。按 G 或选择踏步，花 1 灵火离开红格。'
  }
  return `<section class="scene battle ${far?'far':''}">
    ${top(s,n.name+' · 回合 '+b.turn)}
    <div class="combo"><b>${b.chain} 连携</b><strong>×${Number(chainAmp(b).toFixed(2))}</strong><span>${b.history.slice(-5).map(displayTag).join(' › ')||'交替标签升倍率'}</span></div>
    ${lesson?`<aside class="lesson"><strong>${icon('Feather')} ${b.history.length&&injuries&&(!b.role||b.history.length>1)?'避其锋芒':b.role===2?'沿路布阵':b.role?'引火入阵':'借刀互殴'}</strong><p>${lesson}</p>${btn('skipLesson','跳过提示')}</aside>`:''}
    <div class="tools">
      ${btn('veil',icon('Eye')+' 透视 <kbd>Alt</kbd>','veil-toggle','aria-pressed="false"','按住 Alt 查看地面，点击固定')}
      ${btn('history',icon('ScrollText')+' 战报 <kbd>L</kbd>','history-btn','','查看伤害明细')}
    </div>
    <div class="boss-info">
      ${weather?`<span class="weather">${weather}</span>`:''}
      ${b.cracking?.length?'<span>金裂纹 · 本轮末坍塌 −6</span>':''}
      ${b.turn===1&&b.node>=6?'<span class="bell-note">暮钟 −24　离开入场格可避</span>':''}
      ${k?`<b>${b.phase2?'二阶':'一阶'} · ${names[k.kind]}　${k.stun?'已打断':warning?.name||''}</b>
         <span>${defense}</span>`:''}
      ${b.imprint?`<span class="next-imprint">下轮　${imprintText(b)}</span>`:''}
      ${zone?`<span class="zone-note">${zone}</span>`:''}
    </div>
    <button class="meter ${b.surge?'surging':''}" data-do="surge" ${b.meter!==100?'disabled':''}>
      <label>${icon('Flame')} ${b.surge?'狂潮中':b.meter===100?'释放狂潮 <kbd>Q</kbd>':'极盛狂潮'}</label>
      <i><b style="width:${b.surge?100:b.meter}%"></b></i><span>${b.surge?'费用 −1 · 元素 ×2':b.meter+' / 100'}</span>
    </button>
    <div class="hand ${b.hand.length>5?'packed':''}">${fan}</div>
    ${btn('draw','<b>'+b.draw.length+'</b>','pile draw','','抽牌堆')}
    <div class="energy" title="灵火 · 每回合基础 3 点，连携回能允许超出"><b>${b.energy}</b> / 3</div>
    ${btn('step',icon('Footprints')+(b.stepped?'已踏步':'踏步 · 1 <kbd>G</kbd>'),'step',b.stepped||!b.energy?'disabled':'','每回合一次，消耗 1 灵火')}
    <div class="incoming ${injuries?'dangerous':''}">${injuries?icon('TriangleAlert')+(injuries>=p.hp?' 将阵亡':' 将失血 '+injuries):icon('Shield')+' 已避险'}</div>
    ${btn('end','结束回合 <kbd>E</kbd>','end red-btn','','结束回合 · E')}
    ${btn('discard','<b>'+(b.spent.length+b.discard.length)+'</b>','pile discard','','弃牌堆')}
    <div class="stake">未落袋  ${bankValue(r)}  ·  ×${multiplier(r)}</div>
  </section>`
}
export function chestScreen(s:Save){
  const r=s.game!
  return `<section class="scene prize">
    ${top(s,'',false)}${head('风息 · 拾遗')}
    <p class="lead">${mapOf(r)[r.path.at(-1)!].name} 已过　秘金 +${r.lastReward} 进入奖池</p>
    <div class="shine"></div>
    ${btn('chest','<img src="./props/chest.webp"><span>启封宝箱</span>','box')}
    <div class="chest-note">${r.relics.length>=(r.classic?24:entryRelics(r.entry))?'遗物齐集 · 另得本金和体力':'遗物与选牌'} · 5% 三连选 · 第 ${20-(r.drawPity??s.profile.pity)} 箱内保底</div>
    ${cashbox(r)}
  </section>`
}
export function pickScreen(s:Save){
  const r=s.game!
  return `<section class="scene prize pick">
    ${top(s,'',false)}${head(r.jackpot?'天赐 · 三连选 '+(4-r.picks)+'/3':'择一入卷')}
    <div class="reward-relic">${r.prize<0?'<p>遗物齐集 · 另得 35 本金与 5 体力</p>':relicRow(r.prize)}</div>
    <div class="choice">${r.options.map((c,i)=>cardArt(c,`data-do="take" data-i="${i}"`)).join('')}</div>
    ${r.classic?'':`<div class="pick-other">${learned(r).includes(9)&&!r.insight?btn('redraw',icon('Shuffle')+' 换一组 · 每幕一次'):''}${btn('skip','不取牌 · 本金 +5')}</div>`}
    ${cashbox(r)}
  </section>`
}
export function teaScreen(s:Save){
  const r=s.game!
  return `<section class="scene tea">
    ${top(s,'',false)}<div class="steam"></div>
    <div class="tea-choices">${head(mapOf(r)[5].name)}<p>${r.restAction||'灯还温着，且在此歇一回。'}</p>
    ${r.restAction?'':`<div class="tea-list">
       ${btn('heal',icon('Heart')+'温茶回春 <em>恢复 '+teaHeal(r)+' 体力</em>','',r.hp===r.max?'disabled':'')}
       ${btn('upgrade',icon('ArrowUp')+'金箔淬炼 <em>强化一张牌</em>')}
       ${btn('thin',icon('Trash2')+'焚符忘机 <em>删去一张凡品</em>')}
    </div>`}
    ${cashbox(r)}${btn('leave','继续登阶','red-btn')}</div>
  </section>`
}
export function resultScreen(s:Save){
  const r=s.game!,win=r.stage==='victory',v=r.stats,k=r.battle&&king(r.battle)
  const cleared=k?100-Math.ceil(k.hp/k.max*100):r.progress
  return `<section class="scene result ${win?'won':'lost'}">
    ${top(s,'',false)}${head(win?'钟歇 · 天门开':'灯火将熄')}
    ${win?`<p class="lead">第一幕通关　·　${classes[r.role].name}　·　${v.turns} 回合　·　峰值 ${v.bestHit} 伤害　·　最高 ${v.peak} 连携</p>
       <div class="results-scroll">${summary(r)}</div>${cashbox(r)}
       ${btn('history',icon('ScrollText')+' 末战战报','final-log')}${btn('home','返回营地','red-btn home')}`:
    `<div class="loss-info"><h2>${nearMiss(r)}</h2>
     <div class="progress"><b style="width:${cleared}%"></b></div>
     <p>${k?`${names[k.kind]}剩余体力 ${k.hp} / ${k.max}`:`${chapterTitles[(r.act||1)-1]}　进度 ${r.progress}%`}　 ·　全幕个人最佳 ${s.profile.best}%</p>
     <p>已落袋 ${r.saved} 秘金　 ·　失去 ${r.lost} 秘金</p></div>
     ${btn('history',icon('ScrollText')+' 末战战报','final-log')}
     <div class="loss-buttons">${btn('retry','再来一局<kbd>R</kbd>','red-btn')}${btn('home','返回营地','simple')}</div>`}
  </section>`
}
