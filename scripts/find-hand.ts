import {act,bank,label,leave,legal,newSave,openChest,rest,start,take,visit,hero,preview,type Battle} from '../src/sim'
import {choose,pathFor} from './strategy'
import {demoHard,demoMove} from './routes'

type Step={i:number;p:number}
function reachNine(b:Battle,path:Step[]=[]):Step[]|undefined{
  if(b.hand.length===9&&b.hand.every((_,i)=>legal(b,i).length))return path
  if(!b.energy||path.length>=4)return
  const tried=new Set()
  for(const [i,c] of b.hand.entries()){
    if(![12,15,16,25,32,37,39,42].includes(c%100)||tried.has(c))continue
    tried.add(c)
    const p=legal(b,i)[0]
    if(p===undefined)continue
    const next=preview(b,i,p)
    if(!next||!hero(next).hp)continue
    const good=reachNine(next,[...path,{i,p}])
    if(good)return good
  }
}
function seek(seed:number){
  const s=newSave(),bot={rng:667}
  start(s,1,seed)
  const r=s.game!
  for(let i=0;i<260;i++){
    if(r.stage==='map'){
      if(r.path.length===1)bank(s)
      visit(s,pathFor(r,demoHard(r)))
    }else if(r.stage==='battle'){
      const b=r.battle!
      if(b.hand.length>=6&&b.turn===1){
        const solution=reachNine(b)
        if(solution)return {seed,room:b.node,path:solution,hand:b.hand.map(label),i}
      }
      const d=demoMove(r,bot)
      if(!act(s,d.op,d.i,d.p))throw Error('cannot act')
    }else if(r.stage==='chest')openChest(s)
    else if(r.stage==='pick'){
      const pick=r.options.findIndex(c=>[39,37].includes(c))
      take(s,pick===-1?choose(r,'tactician'):pick)
    }else if(r.stage==='rest'){rest(s,'upgrade',r.deck.indexOf(15));leave(s)}
    else break
  }
}
for(let i=4401;i<=6000;i++){
  const x=seek(i)
  if(x){console.log(JSON.stringify(x));break}
}
