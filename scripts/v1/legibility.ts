/** Evaluate projected bounds of the actual nameplates without a GPU readback. */
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {verifiedBackup,activeWarnings,at,exposed,importReel,iso,Reel} from '../../src/sim'
import {crowdAtHorizon,floating,nameplates,overlaps} from '../../src/view/annotations'
const base='reports/v1.0'
const observations:any={steps:0,combat:0,bars:0,settings:[1,1.12,1.25],pops:0,rerouted:0,perFile:{},maxShift:0,issues:[]}
assert.ok(verifiedBackup(readFileSync(base+'/lifetime/profile.json','utf8')))
for(const dir of ['lifetime','replays']){
 for(const file of readdirSync(base+'/'+dir).filter(f=>f.endsWith('.json')&&f!=='summary.json'&&f!=='profile.json')){
   const name=dir+'/'+file
   const q=new Reel(importReel(readFileSync(base+'/'+name,'utf8'))!)
   observations.steps+=q.length
   observations.perFile[name]=q.length
   for(let i=1;i<=q.length;i++){
     const r=q.seek(i).game!,b=r.battle
     if(!b||q.scenes[i]!=='battle'&&q.scenes[i-1]!=='battle')continue
     observations.combat++
     const warn=activeWarnings(b)
     const red=b.tiles.flatMap((t,p)=>{
       if(t.gone||!warn.some(w=>exposed(b,w,p)))return []
       const {x,y}=iso(p)
       const behind=b.units.some(a=>a.hp&&iso(a.pos).x===x&&iso(a.pos).y===y+74&&a.kind!=='keg')
       return [{x:x+(behind?(x>800?41:-41):0),y:y+(at(b,p)?17:0),w:78,h:28}]
     })
     for(const size of observations.settings){
       const plates=[...nameplates(b,size,red).values()]
       const title=crowdAtHorizon(b)?{x:123,y:118,w:240,h:40}:{x:800,y:43,w:386,h:66}
       for(const entry of plates){
         observations.bars++
         const z=Math.round(Math.hypot(entry.dx,entry.dy))
         if(z>20)observations.rerouted++
         observations.maxShift=Math.max(observations.maxShift,z)
         const u=entry.rect
         if(u.y-u.h*.5<0||u.x-u.w*.5<0||overlaps(u,title)||plates.some(t=>entry!==t&&overlaps(t.rect,u)))
           observations.issues.push({name,i,size,entry,plates})
       }
     }
     const numbers=floating(b.effects)
     for(const n of numbers){
       observations.pops++
       if(numbers.some(q=>q!==n&&overlaps(q.box,n.box)))observations.issues.push({name,i,n,numbers})
     }
   }
 }
}
observations.passed=!observations.issues.length
console.log(Object.keys(observations.perFile).length,observations.steps,observations.combat,observations.bars,observations.maxShift,observations.issues.length,JSON.stringify(observations.issues[0])?.slice(0,500))
writeFileSync(base+'/legibility.json',JSON.stringify(observations,null,2))
assert.equal(observations.issues.length,0)
