import {filmRoute} from './route'
import {decode,encode,verifiedBackup,Reel,perform,newSave,start,bankValue} from '../../src/sim'
import {strict as assert} from 'node:assert'
for(const [role,tier] of [[0,0],[1,0],[2,0],[2,10]]){
 const {s,row}=filmRoute(role,tier)
 const game=s.game!,plan=game.actions!
 assert.ok(verifiedBackup(encode(s)))
 const actual=newSave()
 if(tier){actual.profile.clears=1;actual.tier=tier}
 assert.ok(start(actual,role,row.seed))
 for(const [i,c] of plan.entries()){
  assert.ok(perform(actual,c))
  assert.ok(decode(encode(actual)),JSON.stringify([i,c,actual.game!.stage]))
 }
 assert.equal(encode(actual.game?{...s,game:actual.game}:s),encode(s))
 const reel=new Reel({entry:game.entry!,actions:plan})
 assert.equal(reel.seek(reel.length).game!.stage,'victory')
 console.log(role,row.seed,tier,plan.length,row.visits,row.gifts,row.rigs,row.newCards,row.surges,row.reflect,row.hp)
}
