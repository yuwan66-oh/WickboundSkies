import {newSave, start, encounter, act, king, won,hero,def,legal,relics,STEP,label,encode,duplicate,cast,endTurn,surge,has} from '../../src/sim'
import {navigate} from './policy'
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'

// Greybox boss trials. No map or HP edits during a fight. Deck and relic ids are listed.
const archetypes=[
 {role:0,desc:'逐风撞钟',init:[0,1,10,52,51,4,3,8,54,9,46,40],items:[2,4,11,14,6,17],bolt:false},
 {role:1,desc:'火油解阵',init:[0,1,12,13,15,14,17,44,19,48,13,12],items:[0,1,9,18,15,13],bolt:false},
 {role:0,desc:'借雨跳雷',init:[0,2,1,3,2,4,10,33,7,26,35,29],items:[2,3,12,10,19,6],bolt:true}
]
const rows=[]
for(const actId of [2,3])for(const build of archetypes){
 let wins=0,withPhase=0,withMirror=0,best=0
 const traces=[]
 for(let seed=800;seed<832;seed++){
  const s=newSave();start(s,build.role,seed)
  const r=s.game!
  Object.assign(r,{act:actId,relics:build.items,deck:build.init})
  const b=encounter(r,'boss',10,[],6),trace:any[]=[]
  for(let i=0;i<200&&!won(b)&&hero(b).hp;i++){
   const d=navigate(b),before=hero(b).hp,code=d.op==='play'&&d.i!==STEP?b.hand[d.i]:undefined
   if(code!=null&&!build.bolt)assert(!def(code).tags.includes('雷'))
   const mirror=b.warnings.find(w=>w.mirror!=null)
   assert.ok(d.op==='end'?endTurn(b):d.op==='surge'?surge(b):cast(b,d.i,d.p))
   trace.push({turn:b.turn,card:code==null?d.op==='play'?'踏步':d.op:label(code),p:d.p,before,after:hero(b).hp,left:king(b)!.hp,mirror:mirror?.name,hits:b.effects.filter(e=>e.kind==='hit').map(e=>[e.target,e.element,e.removed])})
   for(const e of b.effects)if(e.kind==='hit')best=Math.max(best,e.value!)
  }
  const win=won(b)&&hero(b).hp>0
  if(win){wins++;if(b.phase2)withPhase++;if(trace.some(a=>a.mirror))withMirror++}
  traces.push({seed,win,trace})
 }
 const row={actId,...build,wins,withPhase,withMirror,best}
 rows.push({...row,traces});console.log(row.actId,row.desc,wins,withPhase,withMirror,best)
 assert.ok(wins)
}
writeFileSync('reports/v0.8/boss-proof.json',JSON.stringify(rows))
