/** Derive bilingual-named project's Chinese game reference from the shipped definitions. */
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {cards,classes,relics,legendary,rules,label,upgrades,contracts,badges,lore,names,devices,deviceNames,deviceLore,trials,tierRate,tales,type Kind} from '../../src/sim'
import {signatures} from '../../src/view/director'
import {studies} from '../../src/ui/gallery'
import {displayRules} from '../../src/ui/art'
const version=JSON.parse(readFileSync('package.json','utf8')).version
let doc='# 万象图鉴　'+version+'\n\n'
const link=(file:string,name:string)=>{
 assert.ok(existsSync('assets/'+file+'.webp'))
 return '['+name+'](../assets/'+file+'.webp)'
}
const title=(t:string)=>doc+='\n## '+t+'\n\n'
const row=(...xs:(string|number)[])=>doc+='| '+xs.join(' | ')+' |\n'
const table=(...xs:string[])=>{row(...xs);row(...xs.map(()=>'---'))}
const end=()=>doc+='\n'
doc+='以下内容从当前规则直接导出。点名称可查看对应原画。新旅程共有三名职业、九种标签。每张普通形态都可在茶肆淬炼，强化后不增加灵火消耗。旧旅遵循旧版规则。\n'
title('三名执灯人')
for(const [i,c] of classes.entries()){
 doc+='### '+link('art/'+['sword','lamp','scribe'][i],c.name)+'\n\n'+c.style+'\n\n'
 doc+='- 起始遗物为'+relics[c.relic].name+'。'+relics[c.relic].desc+'\n'
 doc+='- 起始牌组为'+c.deck.map(x=>label(x)).join('、')+'。前 3 张固定出现在第一战起手。\n\n'
}
title('启程契约')
table('至多两份','收益','代价')
for(const c of contracts)row(c.name,c.benefit,c.risk)
title('悬灯劫数')
doc+='首度通关三幕后可在营地任选一阶，也可退回常途。挑战从第一阶起逐条累加。每日试炼自有定数。\n\n'
table('阶','名','新增变数','基础倍率')
for(const [i,[name,effect]] of trials.entries())row(i+1,name,effect,'×'+tierRate(i+1).toFixed(1))
title('棋盘机关')
table('机关','借势')
for(const v of devices)row(link('units/'+v,deviceNames[v]),deviceLore[v])
title('悬灯奇遇')
doc+='每幕两条支路，三幕可遇六段不同的故事。各有两种应答，也可辞别。行囊中封存的本金不可动用。\n\n'
table('奇遇','引子','初见')
for(const [id,t] of tales.entries())row(link('art/tale-'+id,t.name),t.subtitle,t.text)
title('招式　'+cards.length+' 张基础牌与 '+cards.length+' 张强化牌')
doc+='最后九式按职业分别收录。御风客、提灯使、篆阵师各有三式。目标栏写「敌方或瓮」时，需要先选中单位。要直接击碎空格的悬雷灯，请用任意格攻击或让范围伤害扫过灯座。\n\n'
const targets={self:'自身',foe:'敌方或瓮',any:'任意格',empty:'空格',move:'位移',wind:'选方向',line:'直线'}
table('序','牌','火','标签','目标','基础','强化')
for(const [i,c] of cards.entries()){
 assert.notEqual(rules(i),rules(i+100))
 row(i+1,link('card/'+i,c.name),c.cost,c.tags.join(' · '),targets[c.aim],rules(i),rules(i+100))
}
title('演武台　'+studies.length+' 段战录')
doc+='在营地打开万象图鉴，选择「演武台」。空格重放最后一手，方向键逐步查看，也能拖动进度条回到战前。除下列招式外，另有三位执灯人各自的极盛狂潮、三种机关与四次金印收尾。\n\n'
const school={thunder:'惊雷',flame:'燎原',blade:'风剑',seal:'星阵'}
table('绝技','流派','常速时长','命中时刻')
for(const v of Object.keys(signatures).map(Number)){
 const a=signatures[v]!
 row(link('card/'+v,label(v)),school[a.school],a.duration+' ms',a.impact+' ms')
}
title('遗物　'+relics.length+' 枚')
table('序','遗物','关联','规则')
for(const [i,r] of relics.entries())row(i+1,link('relic/'+i,r.name)+(legendary(i)?' ★':''),r.tags.join(' · '),r.desc)
title('敌人与油瓮')
table('原画','意图与应对')
for(const k of Object.keys(names) as Kind[])if(k!=='hero')row(link('units/'+k,names[k]),lore[k])
title('永久锻造　15 项')
table('名字','所需历练','消耗秘金','效果')
for(const g of upgrades)row(g.name,g.marks,g.cost,g.desc)
end()
doc+='全部锻造共需 '+upgrades.reduce((a,g)=>a+g.cost,0)+' 秘金。历练只作为解锁条件。\n'
title('成就徽章　'+badges.length+' 枚')
table('徽章','条件')
for(const [i,b] of badges.entries())row(link('medal/'+(i<28?i:i+4),b.name),b.desc)
end()
writeFileSync('docs/COMPENDIUM.md',displayRules(doc).trimEnd()+'\n')
console.log('卡、遗物、单位、锻造、徽章',cards.length,relics.length,Object.keys(names).length-1,upgrades.length,badges.length)
