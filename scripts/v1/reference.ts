import {advancePolicy,simulate} from './policy'
import {newSave,expedition,perform,crossAct,start,multiplier} from '../../src/sim'
function test(seed:number,variant:'story'|'current'|'oil'){
 const s=newSave(),bot={rng:19}
 if(variant==='story')start(s,2,seed)
 else{
   s.profile.clears=1;expedition(s,'endless',0,seed)
   if(variant==='oil')s.game!.deck=[0,2,1,3,10,2,4,55,57,33]
 }
 const r=s.game!
 for(let n=0;n<900&&r.stage!=='victory'&&r.stage!=='defeat'&&r.lands!<3;n++){
   if(variant==='story'&&r.stage==='inn')crossAct(s,true)
   else perform(s,advancePolicy(r,'tactician',false,bot))
 }
 return [r.stage,r.act,r.lands,r.hp,r.meter,r.pot,r.battle?.turn,multiplier(r)]
}
for(let i=170;i<180;i++){
 const r=simulate(i,2,'tactician',true,true).row
 console.log('战录',i,r.win,r.bossTurns,r.hp,'双押',test(i,'story'))
}
for(const deck of ['oil','current'] as const){
 console.log('原种子',deck,test(deck==='oil'?174:3524535806,deck))
 for(let i=180;i<600;i++){
   const a=test(i,deck)
   if(a[0]==='defeat'&&a[1]===2){console.log('第二幕败例',deck,i,a);break}
 }
}
