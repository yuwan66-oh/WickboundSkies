import {describe,it,expect} from 'vitest'
import {board} from '../fixture'
import {cards,hero,legal,preview,xy,def,label} from '../../src/sim'

// Compare rules only. Card IDs, captions, costs shown on the frame and VFX do
// not qualify as an upgrade. Reserve several open lanes for displacement cards.
function comparison(code:number,field:number){
 const b=board()
 b.hand=[code,13,7,18];b.discard=[4,10,3,0,15];b.draw=[2,2,3,3,2,2,15,7,1]
 b.stake=4
 hero(b).hp=9
 const u=b.units[1],v=b.units[2]
 hero(b).pos=xy(field%2,3)
 u.pos=xy(2+field%2,3)
 v.pos=xy(5,field===0?3:5)
 if(field%3===0){u.metal=true;u.wet=1}
 if(field%3===1){b.tiles[u.pos].oil=true;u.oil=true}
 if(field===2)b.tiles[u.pos].fire=3
 const cells=legal(b,0)
 const outs=cells.map(p=>{
   const z=preview(b,0,p)!
   return [z.units,z.tiles,z.energy,z.hand,z.discard,z.draw,z.nextAmp,z.parry,z.stepped,z.chain,z.meter]
 })
 return JSON.stringify([cells,outs])
}
describe('强化有可观察的规则差异',()=>{
 for(const [id,card] of cards.entries()){
   it(card.name+' + 会改变至少一种真实结算或可用落点',()=>{
      const changed=[0,1,2,3].some(k=>comparison(id,k)!==comparison(100+id,k))
      expect(changed,label(id)).toBe(true)
   })
 }
})
