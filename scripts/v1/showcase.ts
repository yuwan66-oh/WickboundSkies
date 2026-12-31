import {strict as assert} from 'node:assert'
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {newSave,perform,hero,classes,start,king,won,STEP,exportReel,share,label,def,relics,names,chapters,bankValue,type Battle,type Command,type Recording,type Fx} from '../../src/sim'
import {advancePolicy,type Tactic} from './policy'
const dir='reports/v'+JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)
mkdirSync(dir+'/replays',{recursive:true})
const cases=Number(process.argv[2]||192),first=Number(process.argv[3]||9401)
const best=new Map<string,any>(),moves=new Map<string,string>(),counts:Record<string,number>={}
function record(key:string,rank:number,shot:object,rec:Recording){
 counts[key]=(counts[key]||0)+1
 if(!best.has(key)||rank>best.get(key).rank){
   best.set(key,{...shot,rank,code:share(rec.entry),actions:rec.actions.length})
   writeFileSync(dir+'/replays/'+key+'.json',exportReel(rec))
 }
}
let successful=0
const fullTurns:Record<string,number>={}
const patterns=['一式 · 落钟','二式 · 逆潮','三式 · 招魂','悬市 · 追魂','终曲 · 逆雨','探爪 · 逐日','衔烛 · 昼夜']
for(let seed=first;seed<first+cases;seed++)for(let role=0;role<3;role++){
 const style:Tactic=seed%3?'tactician':'navigator',hard=seed%3!==1
 const s=newSave(),bot={rng:seed^1131}
 start(s,role,seed)
 const r=s.game!,events:Array<{key:string;rank:number;shot:object}>=[]
 let attacks=new Set<string>()
 for(let j=0;j<1250&&r.stage!=='victory'&&r.stage!=='defeat';j++){
   const c=advancePolicy(r,style,hard,bot,seed%5===1)
   const b=r.stage==='battle'?r.battle:undefined,k=b&&king(b),before=k?.hp,phase=!!b?.phase2,turn=b?.turn
   const card=b&&c[0]==='play'&&c[1]!==STEP?b.hand[c[1]!]:undefined
   const prior=b?.history.slice()??[]
   const act=r.act!
   assert.ok(perform(s,c))
   if(!b)continue
   const title=card!=null?label(card):c[0]==='end'?'敌方行动':c[0]
   for(const e of b.effects)if(e.kind==='attack'&&e.uid===k?.id&&e.msg){
     attacks.add(e.msg)
     fullTurns[e.msg]=(fullTurns[e.msg]||0)+1
   }
   if(k&&!phase&&before!>k.max/2&&won(b)&&hero(b).hp&&c[0]==='play'){
     events.push({key:'breakthrough',rank:before!,shot:{seed,role,style,hard,step:j+1,act,turn,card,title,prior,boss:names[k.kind],before,max:k.max,after:k.hp,effects:b.effects.filter(e=>e.kind==='hit'&&e.uid===k.id)}})
   }
   for(const e of b.effects){
     if(e.kind!=='hit'||e.ally||e.target==='keg'||!e.beats||e.value!<25||!e.target)continue
     const factors=e.beats.filter(x=>relics.some(it=>x.label.startsWith(it.name)))
     if(!factors.length)continue
     const info={seed,role,style,hard,step:j+1,act,chapter:chapters[act-1],node:b.node,boss:k?.kind,turn,card,title,prior,
       target:names[e.target],element:e.element,value:e.value,removed:e.removed,sequence:e.beats,items:factors.map(t=>t.label),
       chain:b.chain,used:b.used,stake:b.stake,surge:b.surge,hand:b.hand,inventory:b.relics.map(i=>relics[i].name)}
     const synergy=([['雷','推撞','风'],['火'],['符印']][role] as string[]).includes(e.element!)
     if(synergy&&act>1){
       const weight=factors.length*100+(k&&e.uid===k.id?110:0)+Math.min(e.value!,3000)*.5+Math.min(500,e.removed!)*1.7
       events.push({key:'signature-'+role,rank:weight,shot:info})
     }
     if(k?.kind==='regent'&&e.element==='雷'&&b.effects.filter(x=>x.target==='bell'&&x.element==='雷').length>=3)events.push({key:'triple',rank:e.value!,shot:info})
   }
 }
 if(r.stage!=='victory')continue
 successful++
 const rec={entry:r.entry!,actions:r.actions!}
 const round={seed,role,style,hard,score:r.stats.bestHit,hp:r.hp,turns:r.stats.turns,bankable:bankValue(r),seen:[...attacks]}
 for(const {key,rank,shot} of events)record(key,rank,{...shot,finish:round},rec)
 const allSeen=patterns.filter(x=>attacks.has(x))
 const mirrored=[...attacks].some(x=>x.startsWith('镜影'))
 record('full-sequence',allSeen.length*100000+(mirrored?50000:0)+attacks.size*500+r.stats.turns,{...round,allSeen,mirrored},rec)
 if(allSeen.length===patterns.length&&mirrored)record('duel',attacks.size*10000+r.stats.turns,{...round,allSeen,mirrored},rec)
}
const results={first,cases,classRuns:cases*3,successful,counts,fullTurns,best:Object.fromEntries(best)}
writeFileSync(dir+'/showcase.json',JSON.stringify(results,null,2))
for(const [key,v] of best.entries())console.log(key,v.role,v.seed,v.title,v.element,v.value,v.removed,v.items,v.step)
assert.ok(['signature-0','signature-1','signature-2','breakthrough','duel'].every(k=>best.has(k)))
