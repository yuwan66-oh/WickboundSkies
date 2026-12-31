/** Branch legal, deterministic 1.0 recordings at one decision.
 * The alternatives are short replay files, not save snapshots.
 * Both are rebuilt from their original departure code by the in-game Reel.
 */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {strict as check} from 'node:assert'
import {Reel,perform,importReel,exportReel,describeAction,hero,hostile,share,mapOf,classes,chapters} from '../../src/sim/index.ts'

const base='reports/v1.0/',root=base+'lessons/'
const play=(i,p)=>['play',i,p,0],end=['end']
const cases=[
 {id:'jar',name:'引火瓮',title:'谁会被钩走',origin:'replays/signature-1',step:51,
  note:'提灯使在第 3 列第 3 行，执钩者从第 5 行向上出钩。两处都在同一条直线上。你要留住 38 点体力。',
  question:'把引火瓮放在哪里能替你吃钩？',
  paths:[[play(0,9),end],[play(0,23),end]],best:1,expect:[25,38],label:'回合末体力',
  explain:'钩子从执钩者出发，只抓遇到的第一个目标。第 4 行在你和钩子之间，瓮承受了这一击。第 2 行在你身后，只有出牌给的 3 盾能抵消部分伤害。若直接结束回合，体力只剩 22。'},
 {id:'arc',name:'持伞者',title:'伞下的落雷',origin:'replays/high-voltage',step:46,
  note:'持伞者还剩 39 点体力，伞已张开。手里的天命轮既能选中它，也能落在相邻格。这里仅比较打出此牌的即时效果。',
  question:'想让持伞者在这一手倒下，天命轮该落在哪里？',
  paths:[[play(1,10)],[play(1,3)]],best:0,expect:[0,39],label:'持伞者剩余体力',
  explain:'伞挡得住一次跳来的电弧，挡不住正面落雷。以第 2 行为中心先打 37 点，连锁引爆附近油瓮，最后 2 点由火伤带走。往第 1 行落雷时，跳电被截断。'},
 {id:'lock',name:'锁符',title:'一笔能否封住招魂',origin:'no-thunder/rune-risk',step:65,
  note:'沉钟烬君脚下已有一枚会眩晕的锁符。你只剩 1 灵火，手里有落篆。你想打断招魂，同时让首领尽可能多地掉血。',
  question:'新符应该覆盖在原地，还是写在旁边？',
  paths:[[play(0,1),end],[play(0,0),end]],best:1,expect:[227,203],label:'烬君剩余体力',
  explain:'落在相邻格，烬君行动前脚下的锁符先起爆，再带起新符。两段分别实扣 24 和 17，随后敌方弓手误伤 15，烬君来不及招魂。覆盖原格会把锁符改成伤符，烬君仍能叫来赤尾。'},
 {id:'bells',name:'三口钟',title:'先击钟，还是先击人',origin:'replays/high-voltage',step:136,
  note:'第二轮的雨线刚好贯通三口浮钟。三更掌市有 366 点体力，三口钟各有 39 点。两个落点都能一次碎三钟。',
  question:'哪一击能让掌市掉更多体力？',
  paths:[[play(2,3)],[play(2,14)]],best:1,expect:[236,221],label:'掌市剩余体力',
  explain:'向第 3 行最左侧的浮钟落雷。掌市受到 61 点雷伤，三次碎钟各反噬 28，共失去 145。若先击掌市，起手时还有三口钟分伤。即使后来发生爆燃，合计也只让它失去 130。'},
 {id:'borrow',name:'借刀',title:'用谁的身体挡钩',origin:'replays/high-voltage',step:159,
  note:'夺命钩与开山都指向御风客。断桥魁在第 5 列第 4 行，左边有两格空位。你只能出一张牌，然后结束回合。',
  question:'铁衣能得 10 盾。它比挪动断桥魁更安全吗？',
  paths:[[play(0,25),end],[play(1,30),end]],best:0,expect:[23,20],label:'回合末体力',
  explain:'钟摆把断桥魁送到第 3 列第 4 行，恰好拦在钩线上。它替你吃下 13 点伤害。开山仍会打中你，最后剩 23 点。铁衣只抵消 10 点，两击过后剩 20 点。'},
 {id:'mirror',name:'镜影',title:'喂给烛龙的最后一招',origin:'no-thunder/wind-risk',step:344,
  note:'你刚用过定风铃，烛龙记住了一个五格十字。还剩 1 灵火。手里既有镜返，也有逐风斩。',
  question:'怎样把下一轮的镜影预警缩成一格？',
  paths:[[play(2,23),end],[play(3,31),end]],best:0,expect:[1,5],label:'下轮镜影格数',
  explain:'逐风斩是单点攻击，会替换上一张核心攻击的形状。镜返是防御，无法抹掉定风铃。新镜影在回合结束时才生成，下一轮仍有时间走位。'}
]
const digest=data=>createHash('sha256').update(data).digest('hex')
mkdirSync(root,{recursive:true})
const record={passed:false,lessons:[],tapes:0,verifiedActions:0}
const brief=[]
for(const c of cases){
 const source=readFileSync(base+c.origin+'.json','utf8')
 const original=importReel(source)
 const start=new Reel(original)
 const snap=start.seek(c.step),r=snap.game,b=r.battle
 check.equal(r.stage,'battle')
 const before=JSON.stringify(snap)
 const option=(path,i)=>{
   const playState=structuredClone(snap),captions=[],events=[]
   for(const cmd of path){
     const caption=describeAction(playState.game,cmd)
     check.ok(perform(playState,cmd),c.id+' '+caption)
     captions.push(caption)
     events.push(...structuredClone(playState.game.battle.effects))
   }
   check.equal(playState.game.stage,'battle')
   const actions=[...original.actions.slice(0,c.step),...path]
   const text=exportReel({entry:original.entry,actions})
   const file=c.id+'-'+i+'.json'
   writeFileSync(root+file,text)
   const journey=new Reel(importReel(readFileSync(root+file,'utf8')))
   check.equal(journey.length,actions.length)
   const after=journey.seek(journey.length).game.battle
   check.deepEqual(after,playState.game.battle)
   const hp=type=>after.units.find(v=>v.kind===type)?.hp||0
   const guard=after.warnings.find(w=>w.mirror!=null)
   const value=c.id==='arc'?hp('umbrella'):c.id==='lock'?hp('king'):c.id==='bells'?hp('regent'):c.id==='mirror'?guard.cells.length:hero(after).hp
   check.equal(value,c.expect[i],c.id+' / '+i)
   if(c.id==='jar')check.equal(events.some(e=>e.kind==='hit'&&e.cause==='夺命钩'&&e.target==='keg'),i===1)
   if(c.id==='arc')check.equal(events.some(e=>e.msg==='伞断跳电'),i===1)
   if(c.id==='lock'){
     check.equal(b.tiles[1].rune.mode,'lock')
     check.equal(events.filter(e=>e.kind==='trigger').length,i+1)
     check.equal(events.some(e=>e.kind==='attack'&&e.msg==='三式 · 招魂'),i===0)
   }
   if(c.id==='bells')check.equal(events.filter(e=>e.kind==='bell').length,3)
   if(c.id==='borrow')check.equal(events.some(e=>e.kind==='hit'&&e.target==='sentinel'&&e.cause==='夺命钩'),i===0)
   if(c.id==='mirror')check.equal(guard.name,i===0?'镜影 · 逐风斩':'镜影 · 定风铃')
   const lost=events.reduce((a,e)=>a+(e.kind==='hit'&&!e.ally&&e.target!=='keg'?e.removed:0),0)
   const p={file,sha256:digest(text),at:journey.length,captions,value,enemy:lost,hero:hero(after).hp,
     warnings:guard?.name||'',units:after.units.filter(hostile).length,frame:c.id+'-'+i+'.jpg'}
   record.tapes++
   record.verifiedActions+=actions.length
   return p
 }
 const variants=c.paths.map(option)
 if(c.id==='jar'){
   const x=structuredClone(snap)
   check.ok(perform(x,end));check.equal(x.game.hp,22)
 }
 check.equal(JSON.stringify(snap),before)
 const {paths,expect,...fields}=c
 const meta={...fields,role:classes[r.role].name,seed:original.entry.seed,code:share(original.entry),chapter:chapters[b.act-1],
     location:mapOf(r)[b.node].name,act:b.act,turn:b.turn,energy:b.energy,health:hero(b).hp,
     before:c.id+'-start.jpg',variants,sourceSha256:digest(source)}
 brief.push(meta)
 record.lessons.push(meta)
 console.log(c.id,c.step,variants.map(o=>o.value))
}
check.equal(record.tapes,12)
record.passed=true
writeFileSync('docs/v1/decisions.js','window.DECISIONS='+JSON.stringify(brief).replaceAll('<','\\u003c')+';\n')
writeFileSync(root+'review.json',JSON.stringify(record,null,2))
