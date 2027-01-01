import {theatre} from './gallery'
import {trialPanel,mechanismBook} from './thunder'
import {controls} from './navigation'
import {logMarkup,type TurnRecord} from './feedback'
import {cards,classes,def,plus,relics,tiers,upgrades,tags,type Save, type Tag} from '../sim'
import {btn,displayTag,cardArt,cardsGrid,coin,icon,relicRow,small,summary} from './art'

import {contractPanel,sharePanel,slotPanel} from './events'
import {badgePanel,dailyPanel,historyPanel,recordPanel,modePanel} from './chronicle'
export type Panel='trials'|'controls'|'journal'|'rank'|'badges'|'sheet'|'modes'|'contracts'|'slots'|'share'|'history'|'book'|'settings'|'help'|'forge'|'loadout'|'deck'|'discard'|'draw'|'thin'|'upgrade'|'inspect'|'quit'|'leave'
export const titles:Record<Panel,string>={trials:'悬灯劫数',controls:'操控与辅助',journal:'登阶编年史',rank:'每日悬灯榜',badges:'成就徽章',sheet:'登阶手记',modes:'选择旅程',contracts:'启程契约',slots:'灯卷存档',share:'同路灯码',history:'回合战报',book:'万象图鉴',settings:'停灯 · 设置',help:'行旅指南',forge:'营地锻造',loadout:'起始牌组',deck:'此行构筑',discard:'弃牌堆',draw:'抽牌堆',thin:'焚符忘机',upgrade:'金箔淬炼',inspect:'卡牌细览',quit:'返回营地',leave:'离开茶肆'}
const hint=(str:string)=>`<p class="lead">${str}</p>`
const explain:Record<string,string>={self:'选中后点自身，或拖到棋盘内任意位置。',move:'点选范围内空格移动。沾油使移动距离缩短 1 格。',line:'选择与自己同行或同列的格子，贯穿该方向。',any:'选择任意一个格子。',wind:'由自身朝目标的主轴吹动，横纵相等时沿横轴。',empty:'选择一个没有单位的空格。',foe:'选择敌人或油桶。换位须符合牌面条件。'}
export function panel(s:Save,key:Panel,config:{mode?:'daily'|'story'|'endless';pendingSeed?:number;tab:number;filter:string;code:number;seed:string;day:number;record:number},records:TurnRecord[]=[]){
 const r=s.game,b=r?.battle,meta=s.profile,t=s.settings
 const {tab,filter,code,seed}=config
 const entry=(name:string,title:string,desc:string)=>`<div class="gloss"><h3>${icon(name as 'Wind')} ${title}</h3><p>${desc}</p></div>`
 const flag=(id:'mute'|'calm'|'reduced'|'fast',text:string,note:string)=>btn('flag',`<div>${text}<small>${note}</small></div><span>${t[id]?'开':'关'}</span>`,'option '+(t[id]?'on':''),`data-key="${id}" aria-pressed="${t[id]}"`)
 const slider=(name:string,id:'volume'|'music'|'ambience'|'sfx')=>`<label class="slider">${name}<input type="range" min="0" max="100" value="${Math.round((t[id]??(id==='sfx'?.8:.53))*100)}" data-key="${id}"><span>${Math.round((t[id]??(id==='sfx'?.8:.53))*100)}%</span></label>`
 let inside=''
 switch(key){
 case 'trials':inside=trialPanel(s);break
 case 'controls':inside=controls(t);break
 case 'badges':inside=badgePanel(s);break
 case 'journal':inside=historyPanel(s);break
 case 'rank':inside=dailyPanel(s,config.day);break
 case 'sheet':inside=recordPanel(meta.history![config.record]);break
 case 'modes':inside=modePanel(s,config.day);break
 case 'contracts':inside=contractPanel(s);break
 case 'slots':inside=slotPanel(s);break
 case 'share':inside=sharePanel(s,seed,config.mode,config.pendingSeed,config.day);break
 case 'history':inside=logMarkup(records);break
 case 'settings':
   inside=`<div class="settings-grid">
   <div>${slider('主音量','volume')}${slider('配乐','music')}${slider('音效','sfx')}${slider('环境','ambience')}
   ${flag('mute','全局静音','保留各项音量')}
   ${flag('calm','纯静思模式','关闭 100 毫秒读条，保留基础牌效')}
   ${flag('reduced','减弱动态','减少晃动、闪光与粒子')}
   ${flag('fast','快速演出','加速伤害节拍与移动动画')}</div>
   <div class="side">
    <div class="slotbar">${btn('slots',icon('ScrollText')+' 灯卷 · '+['壹','贰','叁'][s.slot??0])}${btn('share',icon('Compass')+' 灯码')}</div>
    ${btn('controls',icon('Gamepad2')+' 操控与辅助','menu-row')}
    ${btn('fullscreen',icon('Maximize')+' 全屏切换　F11','menu-row')}
    ${btn('help',icon('CircleHelp')+' 行旅指南','menu-row')}
    ${btn('book',icon('BookOpen')+' 卡牌与遗物图鉴','menu-row')}
    ${r?btn('deck',icon('Layers')+' 此行构筑','menu-row')+btn('home',icon('ArrowLeft')+' 返回营地','menu-row'):`<label class="seed">${config.mode==='daily'?'按日期固定':'下局种子'}<input ${config.mode==='daily'?'disabled':''} type="text" maxlength="10" inputmode="numeric" data-key="seed" placeholder="留空随机" value="${seed}"></label>`}
    <p>${r?'本局种子 '+r.seed:'出行 '+meta.attempts+' 次 · 三幕通关 '+(meta.clears||0)+' 次'}<br>个人最佳 ${meta.best}%</p>
   </div></div>${btn('close',r?'继续此行':'返回营地','red-btn center')}`
   break
 case 'help':
   inside=`<div class="guides">
    ${entry('Hand','如何出牌','按 1–9 或点手牌，再点地格。也可直接拖牌。方向键逐格移动，Tab 切换落点，回车出牌。右键或 Esc 取消，E 结束回合，Q 狂潮，G 踏步。Z 查地格，L 看战报。战败按 R 重来。')}
    ${entry('Footprints','先看红格','红格在回合结束时结算，敌我同伤。箭头指出来袭方向。每回合可付 1 灵火踏步一次，移动 2 格。余钟锁定上回合起点。茶肆后的战斗开局有 24 点暮钟，也能靠位移避开。')}
    ${entry('Wind','借力打力','风沿棋盘主轴吹散油火。将赤尾推 2 格，送进盾卫的红格。若遇边缘或障碍，碰撞双方受 6 伤害并眩晕。眩晕敌人本次不出招。')}
    ${entry('Shield','断电与借钩','持伞者优先守护金猊卫，能挡住一跳电流。直接劈伞或把她推走。灰白虚线是钩链余程，钩只拉第一个单位。朝箭头方向推入油瓮、怪物或布置伏雷。')}
    ${entry('Compass','岔路与商旅','货郎只收未落袋本金，交易前别急着落袋。旁路的观星台可看两名先头敌人和战场地形。两种节点不消耗连胜，随时可以离开。')}
    ${entry('Flame','油路引火','油污令移动距离 −1。先在敌阵泼油，再点燃任意一格连通的油。相邻油路与沾油单位连片爆燃 ×2.5，火场驻留和踏入均有 3 点灼伤。')}
    ${entry('Zap','电不识主','落雷经四邻单位、湿地与带电地面跳跃，二次命中 ×1.5。两导体隔一格也能通电。金属盾卫减免普通刀风伤害，最怕电。')}
    ${entry('Orbit','狂潮与连携','交替打出不同主标签、触发新反应，连携每级 +15%，至多 8 级。每回合首达 4 连携回 1 灵火。狂潮满 100 后手动释放，本回合手牌费用 −1、元素伤害 ×2、普通敌人溃散。')}
    ${entry('Clock3','完美时机','绝技或弹反时，玉环与金圈重合按空格或点击。100 毫秒内强化 3 倍并回 1 灵火。早按与不按仍有基础效果。可在设置中关闭读条。')}
    ${entry('Layers','牌库与地形','每回合 3 灵火，抽 5 张，手牌最多 9 张。打出牌在回合结束才入弃牌堆。第 '+((r?.entry?.tier??0)>=10?6:8)+' 回合起钟尽失血逐回合增加。金框预告下回合禁区，禁区每回合失去 12 体力。')}
    ${entry('Crown','如何破钟','一阶烬君站上金色钟座减伤 80%。击晕或将它推离即可破阵，清光护法也能引它在接下来的行动中下座。半血后召唤玄狼，火雷抗性 25%，击退距离减少 1 格。')}
    ${entry('Hexagon','落篆成阵','符印在踩入、换位或敌人行动前引爆，中心全伤、四邻半伤。中心先结算，四邻相连的符按队列逐个引爆。锁符先眩晕，雷符在伤害后跳电。')}
    ${entry('Droplet','倒悬雨市','每两轮末雨线前移，整行熄火、导电。浮钟各替掌市分担约四分之一伤害。撞钟伤害翻倍，击晕可断分担。碎一口钟，掌市失去 28 体力。')}
    ${entry('Mountain','烛龙归墟','罡风推动油火。顺风多推一格，逆风少一格，侧风使第二步拐弯。裂纹处本轮末坍塌，移回桥上受 6 伤。烛龙下轮照搬最后一张攻击牌的形状，试着最后打单点。站到金羽可避本轮敌袭。')}
    ${entry('Eye','读懂战场','红标「合」表示几路袭击的合计值。按住 Alt 可暂时看清地面。移动时青框是可用落点，橙框意味着风险，松手前看预测。鼠标悬停结束回合可查看伤害来源。')}
    ${entry('ScrollText','核对每一击','L 查看本场最近 20 次行动。每一步显示四舍五入后的值，实际连乘到末尾才取整。峰值含过量伤害。血条只扣当下剩余体力。')}
    ${entry('Zap','借机关破阵','悬雷灯受击或撞入便向十字放电。火可催旺聚火炉两轮，回合末溅向四邻。风车幡沿风或来势把整线敌我与油瓮再推两格。营地图鉴内的演武台可回看实例。')}
    ${entry('Feather','奇遇与劫数','地图上紫金卷轴所指，皆是奇遇。随时可告辞，携往下一幕的封存本金不会被花掉。三幕通关后可回营选择十阶劫数。')}
    ${entry('Coins','落袋与携金','战利品先入奖池，连胜倍率为 1、1.5、2.5、4、6。主动落袋才存入营地。茶肆休整一次，不打断连胜。驿站落袋额外获得 12 历练，也可锁住本金，等下幕首领再加倍。终章请亲手落袋。')}
   </div>`
   break
 case 'forge':
   inside=`<p class="lead">已落袋　${coin()} ${meta.gold}　·　历练 ${meta.marks||0}　·　普通 +1，险境 +2，首领 +5，驿站落袋 +12</p>
    <div class="forge-grid">${upgrades.map((u,i)=>btn('buy',`<div>${icon((['Heart','Shield','Layers','CupSoda','Flame','Coins'] as const)[i%6])}</div><h3>${u.name}</h3><p>${u.desc}</p><b>${meta.upgrades.includes(i)?'已锻造':(meta.marks||0)<u.marks?'历练 '+u.marks+' 解锁':coin()+' '+u.cost}</b>`,'forge-item',`data-i="${i}" ${(meta.marks||0)<u.marks||meta.gold<u.cost||meta.upgrades.includes(i)?'disabled':''}`)).join('')}</div>`
   break
 case 'loadout':
   inside=relicRow(classes[s.role].relic)+cardsGrid(classes[s.role].deck)
   break
 case 'book':{
   const old=r&&r.entry?.tier===undefined
   const pool=r?.classic?cards.slice(0,48):old?cards.slice(0,84):cards,items=r?.classic?relics.slice(0,24):old?relics.slice(0,42):relics
   const line=`<div class="tabs ${old?'':'expanded'}">${btn('tab','卡牌 '+pool.length,tab===0?'selected':'','data-i="0"')}${btn('tab','遗物 '+items.length,tab===1?'selected':'','data-i="1"')}
   ${old?'':btn('tab','机关奇遇',tab===2?'selected':'','data-i="2"')}
   ${!r?btn('tab',icon('Play')+' 演武台',tab===3?'selected gallery-tab':'gallery-tab','data-i="3"'):''}
   ${tab>=2?'':['全部',...tags].filter(t=>t!=='符印'||!r?.classic).map(t=>btn('filter',displayTag(t),t===filter?'selected':'','data-filter="'+t+'"')).join('')}</div>`
   const indexes=(tab===0?pool:items).flatMap((c,i)=>filter==='全部'||c.tags.includes(filter as Tag)?[i]:[])
   inside=line+(tab===3?theatre():tab===2?mechanismBook():tab===0?cardsGrid(indexes):`<div class="relics-grid">${indexes.map(relicRow).join('')}</div>`)
   break
 }
 case 'inspect':{
   const c=def(code)
   inside=`<div class="inspect">${cardArt(code%100)}<div>${icon('ArrowRight')}</div>${cardArt(code%100+100)}</div>
      ${hint(tiers[c.rarity]+(code%100>=84?'　·　'+classes[Math.floor((code%100-84)/3)].name+'专属':'')+'　·　'+explain[c.aim])}`
   break
 }
 case 'deck':inside=summary(r!);break
 case 'draw':inside=hint('剩余 '+b!.draw.length+' 张，按图鉴顺序排列')+cardsGrid(b!.draw.slice().sort((a,z)=>a-z));break
 case 'discard':
   inside=hint('可回收 '+b!.discard.length+' 张')+cardsGrid(b!.discard)+hint('本回合已打出 '+b!.spent.length+' 张 · 回合结束后入堆')+cardsGrid(b!.spent)+hint('本战已移除 '+b!.out.length+' 张')+cardsGrid(b!.out);break
 case 'upgrade':
 case 'thin':{
   const up=key==='upgrade'
   inside=hint(up?'选择一张未淬炼的牌，卡面为淬炼后的效果。':'选择一张凡品牌，将其移出本次牌组。')+`<div class="cards-grid">${r!.deck.map((c,i)=>(up?plus(c):def(c).rarity!==0)?'':cardArt(up?c+100:c,`data-do="service" data-i="${i}"`)).join('')}</div>`
   break
 }
 case 'leave':inside=hint('尚未使用茶肆服务，离开后无法折返。')+btn('go','继续登阶','red-btn center');break
 case 'quit':inside=hint('结束此行，未落袋的秘金与当前牌组将一同散去。')+btn('quitNow','结束此行','red-btn center');break
 }
 return `<section class="veil"><div class="panel ${key}" role="dialog" aria-modal="true" aria-label="${titles[key]}"><header>${small('back','ArrowLeft','返回')}<h2>${titles[key]}</h2>${small('close','X','关闭')}</header><div class="contents">${inside}</div></div></section>`
}
