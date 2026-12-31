/** Find a public, unmodified run in which the player deliberately waits for
 * the high-voltage street, hits all 3 bells in one cast and beats the dragon.
 */
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {newSave,start,bank,share,king,hero,perform,bells,legal,STEP,def,label,aftermath,preview,exportReel,Reel,type Battle,type Command} from '../../src/sim'
import {advancePolicy} from './policy'

const root='reports/v'+JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)
mkdirSync(root+'/replays',{recursive:true})
const proof:any[]=[]
function waitForWater(b:Battle):Command{
 if(b.stepped)return ['end']
 const options=[...legal(b,STEP)].map(p=>{
   const z=preview(b,STEP,p)!
   const f=aftermath(z)
   const bell=f.events.filter(e=>e.kind==='hit'&&e.target==='bell')
   return {p,points:f.endHP*100-bell.length*5+Math.floor(p/7)}
 })
 options.sort((a,z)=>z.points-a.points)
 if(options.length&&options[0].points>0)return ['play',STEP,options[0].p,0]
 return ['end']
}
let high=-1,chosen:any
for(let seed=16600;seed<16720;seed++){
 const hard=seed%2===0
 const s=newSave(),bot={rng:seed^0x4321}
 start(s,0,seed)
 const r=s.game!
 let proofTurn:any,usedWind=false
 for(let n=0;n<900&&!['victory','defeat'].includes(r.stage);n++){
    let cmd:Command
    const b=r.stage==='battle'?r.battle:undefined
    if(b?.act===2&&b.room==='boss'&&!proofTurn){
      if(b.turn<3)cmd=waitForWater(b)
      else{
        if(b.turn!==3||b.rainRow!==2||bells(b).length!==3)break
        if(!b.surge&&b.meter===100){assert.ok(perform(s,['surge']));continue}
        const bolt=b.hand.findIndex(id=>[2,7,26,47].includes(id%100))
        if(bolt===-1)break
        const wind=b.hand.findIndex(id=>[0,1,9,10,16,52].includes(id%100))
        if(wind!==-1&&!usedWind&&b.energy>=def(b.hand[bolt]).cost+1){
          const p=legal(b,wind).find(p=>{
             const z=preview(b,wind,p)!
             return hero(z).hp>0&&bells(z).length===3&&z.units.filter(v=>v.kind==='bell').every(v=>v.pos%7%3===0&&Math.floor(v.pos/7)===2&&v.hp===v.max)
          })
          if(p!=null){assert.ok(perform(s,['play',wind,p,0]));usedWind=true;continue}
        }
        const options=[]
        for(const p of legal(b,bolt)){
          const after=preview(b,bolt,p)!
          const struck=after.effects.filter(e=>e.kind==='hit'&&e.element==='雷'&&e.target==='bell'&&e.beats?.some(x=>x.label.includes('高压雨线')))
          if(!hero(after).hp||new Set(struck.map(e=>e.uid)).size!==3)continue
          const count=after.effects.filter(e=>e.kind==='bell').length
          const total=struck.reduce((n,e)=>n+e.value!,0)
          const direct=p===14?200:p===20?150:0
          const score=10000*count+direct+Math.min(900,total)+hero(after).hp*5
          options.push({p,score,step:r.actions!.length+1,usedWind,turn:b.turn,row:b.rainRow,name:label(b.hand[bolt]),struck,count,total,hp:hero(after).hp,before:king(b)!.hp,after:king(after)!.hp})
        }
        proofTurn=options.sort((a,z)=>z.score-a.score)[0]
        if(!proofTurn)break
        cmd=['play',bolt,proofTurn.p,0]
      }
    }else cmd=advancePolicy(r,'navigator',hard,bot)
    assert.ok(perform(s,cmd))
 }
 if(!proofTurn)continue
 const item={seed,hard,won:r.stage==='victory',...proofTurn}
 proof.push(item)
 const quality=proofTurn.score+Number(usedWind)*250+Number(proofTurn.p===14)*200
 if(r.stage!=='victory'||quality<=high)continue
 high=quality
 bank(s)
 const rec={entry:r.entry!,actions:r.actions!}
 const reel=new Reel(rec)
 const begin=reel.seek(proofTurn.step-1).game!.battle!
 assert.equal(begin.rainRow,2);assert.equal(begin.turn,3);assert.equal(bells(begin).length,3)
 const next=reel.seek(proofTurn.step).game!.battle!
 assert.equal(bells(next).length,3-proofTurn.count)
 assert.equal(reel.seek(reel.length).game!.stage,'victory')
 chosen={...item,code:share(rec.entry),banked:r.saved}
 writeFileSync(root+'/replays/high-voltage.json',exportReel(rec))
 console.log('三钟',seed,proofTurn.step,proofTurn.name,'破钟',proofTurn.count,'风',proofTurn.usedWind,'目标',proofTurn.p,'雷',proofTurn.total)
 if(proofTurn.usedWind&&proofTurn.p===14&&proofTurn.count===3)break
}
writeFileSync(root+'/high-voltage.json',JSON.stringify({chosen,proof},null,2))
assert.ok(chosen&&chosen.count===3)
