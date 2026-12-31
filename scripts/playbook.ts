import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync} from 'node:fs'
import {newSave,start,hero,visit,act,take,openChest,leave,rest,bank,bankValue,classes,route,king,
  relics,names,cost,label,def,STEP,at,activeWarnings,burnedRings,warded,encode,restore,type Battle} from '../src/sim'
import {choose,upgrade} from './strategy'
import {report} from './lab'

/** Build a reference card for every decision in the real Edge traces.
 * Inputs come from play.json. Simulate the transitions again and verify the
 * displayed health, boss, room, payouts, hand slot, phase and end statistics.
 * The companion never reads or writes the user's profile.
 */
type Play={stage:string;node?:number;hp:number;boss?:number;turn?:number;stake:number;op?:'end'|'surge'|'play';i:number;p:number;card?:string;remaining?:number}
type Trace={seed:number;role:number;trace:Play[];route:number[];stats:Record<string,number>;passed:boolean}
const runs=JSON.parse(readFileSync(report+'/play.json','utf8')) as Record<string,Trace>
const compactBoard=(b:Battle)=>({
  units:b.units.filter(u=>u.hp).map(u=>({p:u.pos,kind:u.kind==='hero'?(b.role?'lamp':'duelist'):u.kind,
    name:u.kind==='hero'?classes[b.role].name:names[u.kind],hp:u.hp,guard:u.guard,stun:!!u.stun})),
  alerts:activeWarnings(b).flatMap(w=>w.cells),rings:burnedRings(b),ward:warded(b),
  floors:b.tiles.map(t=>t.fire?'火':t.oil?'油':t.charge?'电':t.wet?'水':'').join('|'),
  hand:b.hand.map(c=>({card:label(c),cost:cost(b,c),id:c%100})),energy:b.energy,meter:b.meter,chain:b.chain
})
function replay(key:string,title:string,caption:string){
 const run=runs[key]
 assert.ok(run.passed)
 const s=newSave()
 s.settings.calm=true
 start(s,run.role,run.seed)
 const r=s.game!,steps:Record<string,unknown>[]=[]
 let banner=''
 for(const [n,t] of run.trace.entries()){
   const b=r.battle,node=r.path.at(-1)
   assert.deepEqual([r.stage,node,r.hp,b&&king(b)?.hp,b?.turn,bankValue(r)],[t.stage,t.node,t.hp,t.boss,t.turn,t.stake],'trace '+key+' '+n)
   const row:Record<string,unknown>={n,stage:r.stage,room:t.stage==='map'?run.route[r.path.length]:node,
     turn:b?.turn,hp:r.hp,stake:t.stake,gold:s.profile.gold,boss:b&&king(b)?.hp}
   if(r.stage==='map'){
     const id=run.route[r.path.length]
     if(r.path.length===1){
       assert.equal(bank(s),12)
       row.note='先落袋 12 秘金，之后到通关前都不落袋。'
     }else row.note=r.pot?'保留全部奖池，再走一程。':'从营地出发，在地图上选中问钟台。'
     row.action='前往'+route[id].name
     assert.ok(visit(s,id))
   }else if(r.stage==='battle'&&b){
     const {op,i,p}=t
     assert.ok(op)
     const name=op==='play'?i===STEP?'踏步':label(b.hand[i]):''
     assert.equal(name,t.card)
     const target=at(b,p)
     const self=op==='play'&&i!==STEP&&def(b.hand[i]).aim==='self'
     const dest=target?target.kind==='hero'?'自身':names[target.kind]:'地格'
     const special=op==='end'?'结束回合':op==='surge'?'极盛狂潮':name
     row.before=compactBoard(b)
     row.p=p;row.selected=i
     row.key=op==='end'?'E':op==='surge'?'Q':i===STEP?'G':String(i+1)
     row.action=special
     row.note=op==='end'?'确认自己的体力，再让敌方行动。':op==='surge'?'先开狂潮，余下手牌本回合减费。':
       self?'选中后点击棋盘，自动作用于自身。':'瞄准'+dest+'，点击金环内的格心。按住 Alt 可看清脚下。'
     assert.ok(act(s,op,i,p))
     const hits=b.effects.filter(e=>e.kind==='hit'&&e.target==='king')
     if(b.room==='boss'&&t.remaining!=null)assert.equal(king(b)!.hp,t.remaining)
     const events=b.effects
     const trigger=[...new Set(events.filter(e=>e.kind==='energy').map(e=>e.msg+' +'+e.value+' 灵火'))]
     const blast=events.filter(e=>e.kind==='blast'&&e.msg==='爆燃').length
     const jumps=events.filter(e=>e.kind==='spark'&&e.p!==e.from).length
     const friends=events.filter(e=>e.msg==='借刀')
     const damage=events.reduce((sum,e)=>sum+(e.kind==='hit'&&!e.ally&&e.target!=='keg'?e.removed!:0),0)
     row.result=[...trigger,blast?'爆燃 '+blast+' 格':'',jumps?'跳电 '+jumps+' 格':'',friends.length?'借刀 '+friends.length+' 次':'',
       damage?'敌方实扣 '+damage:'',b.room==='boss'&&hits.length?'烬君 '+t.boss+' → '+king(b)!.hp:'',
       r.hp!==t.hp?'自身 '+t.hp+' → '+r.hp:''].filter(Boolean).join('　')||'剩 '+b.energy+' 灵火　护盾 '+hero(b).guard
     if(hits.length){
       const h=hits.sort((a,z)=>z.value!-a.value!)[0]
       if(h.value!>=18)row.formula=h.beats!.map((v,i)=>i?v.label:String(v.amount)).join(' → ')+' = '+h.value
     }
   }else if(r.stage==='chest'){
     assert.ok(openChest(s))
     row.action=r.jackpot?'开启传说宝箱':'开启宝箱'
     banner=relics[r.prize].name
     row.relic=r.prize
     row.note='获得「'+banner+'」。'+relics[r.prize].desc
     row.result=r.jackpot?'连续选择三次。':'三张牌中选一张。'
   }else if(r.stage==='pick'){
     const i=choose(r,'tactician')
     row.options=r.options.map(c=>({card:label(c),id:c%100}))
     row.selected=i
     row.action='拿取'+label(r.options[i])
     row.note='选择从左数第 '+(i+1)+' 张。当前遗物「'+banner+'」。'
     const added=label(r.options[i])
     assert.ok(take(s,i))
     row.result='「'+added+'」加入牌组。'+(r.picks?'还可选 '+r.picks+' 张。':'返回地图，继续选路。')
   }else if(r.stage==='rest'){
     const i=upgrade(r,'tactician')
     row.action='淬炼'+label(r.deck[i])
     row.note='点淬炼，选择从头数第 '+(i+1)+' 张。遇到同名卡选靠前的那张。'
     assert.ok(rest(s,'upgrade',i));assert.ok(leave(s))
     row.result='离开茶肆，保留奖池。'
   }else if(r.stage==='victory'){
     assert.deepEqual(r.path,run.route);assert.deepEqual(r.stats,run.stats)
     row.action='亲手落袋'
     row.note='结算页点落袋，带回这一局的全部秘金。'
     row.result=r.pot+' × 6 = '+bank(s)+'　加上先前落袋的 12，合计 '+s.profile.gold
     assert.equal(s.profile.gold,1500)
   }else throw Error('Unexpected stage '+r.stage)
   assert.equal(encode(restore(encode(s))),encode(s))
   steps.push(row)
 }
 assert.equal(r.stage,'victory')
 return {key,title,caption,seed:run.seed,role:classes[run.role].name,route:r.path.map(id=>({id,name:route[id].name})),steps}
}
const data=[
 replay('blitz','提灯使 · 一回合破钟','保留 98 狂潮入殿。用玄沥破阵，借地火点燃新油，四连携恰好补上坠星缺的 1 点灵火。'),
 replay('sword','御风客 · 借雷穿甲','把烬君从钟座推进油里。在导电区域边缘落雷，跳电打出 246，追电收尾。'),
 replay('lamp','提灯使 · 二阶周旋','同一张地图、同一套牌组。首领战采用常规走位，六回合打完召唤与禁区。')
]
writeFileSync('docs/playbook-data.js','globalThis.WICK_ROUTES='+JSON.stringify(data)+'\n')
console.log(data.map(x=>[x.key,x.steps.length,x.steps.findIndex(s=>s.room===10&&s.stage==='battle')]))
