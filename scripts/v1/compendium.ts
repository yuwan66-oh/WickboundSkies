/** Derive bilingual-named project's Chinese game reference from the shipped definitions. */
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {cards,classes,relics,legendary,rules,label,upgrades,contracts,badges,lore,names,type Kind} from '../../src/sim'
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
title('招式　84 张基础牌与 84 张强化牌')
const targets={self:'自身',foe:'敌方或瓮',any:'任意格',empty:'空格',move:'位移',wind:'选方向',line:'直线'}
table('序','牌','火','标签','目标','基础','强化')
for(const [i,c] of cards.entries()){
 assert.notEqual(rules(i),rules(i+100))
 row(i+1,link('card/'+i,c.name),c.cost,c.tags.join(' · '),targets[c.aim],rules(i),rules(i+100))
}
title('遗物　42 枚')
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
title('成就徽章　28 枚')
table('徽章','条件')
for(const [i,b] of badges.entries())row(link('medal/'+i,b.name),b.desc)
end()
writeFileSync('docs/COMPENDIUM.md',doc)
console.log('卡、遗物、单位、锻造、徽章',cards.length,relics.length,Object.keys(names).length-1,upgrades.length,badges.length)
