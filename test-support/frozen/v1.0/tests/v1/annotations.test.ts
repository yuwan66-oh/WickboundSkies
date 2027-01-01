import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {Reel,importReel,iso,activeWarnings,exposed,at,hero,type Battle} from '../../src/sim'
import {floating,impactSummary,nameplates,crowdAtHorizon,overlaps} from '../../src/view/annotations'
const reels=['signature-0','signature-1','signature-2','high-voltage','breakthrough','duel']
function load(key:string){
 return new Reel(importReel(readFileSync('assets/replays/'+key+'.json','utf8'))!)
}
function labels(b:Battle,scale:number){
 const warn=activeWarnings(b)
 const rects=b.tiles.flatMap((t,p)=>{
   if(t.gone||!warn.some(w=>exposed(b,w,p)))return []
   const {x,y}=iso(p)
   const behind=b.units.some(a=>a.hp&&iso(a.pos).x===x&&iso(a.pos).y===y+74&&a.kind!=='keg')
   return [{x:x+(behind?(x>800?41:-41):0),y:y+(at(b,p)?17:0),w:78,h:28}]
 })
 return [...nameplates(b,scale,rects).values()].map(x=>x.rect)
}
it.each(reels)('名局 · %s 的每一步都能显示每条血量和本动作实扣',key=>{
 const q=load(key)
 for(let i=1;i<=q.length;i++){
    const r=q.seek(i).game!,b=r.battle
    if(!b||q.scenes[i]!=='battle'&&q.scenes[i-1]!=='battle')continue
    const hits=b.effects.filter(e=>e.kind==='hit')
    const pops=floating(b.effects).filter(e=>e.kind==='hit')
    if(hits.reduce((n,e)=>n+e.value!,0)!==pops.reduce((n,e)=>n+e.amount,0))throw Error('丢失命中 '+i)
    for(const p of pops)if(pops.some(t=>p!==t&&overlaps(p.box,t.box)))throw Error('跳字遮挡 '+i)
    const stamp=impactSummary(b)
    if(stamp)expect(stamp.removed).toBe(hits.filter(e=>e.uid!==hero(b).id&&e.target!=='keg').reduce((n,e)=>n+e.removed!,0))
    for(const size of [1,1.12,1.25]){
       const boxes=labels(b,size)
       if(boxes.length!==b.units.filter(u=>u.hp&&u.kind!=='keg').length)throw Error('血条缺失 '+i)
       const room=crowdAtHorizon(b)?{x:123,y:118,w:240,h:40}:{x:800,y:43,w:386,h:66}
       for(const box of boxes){
         if(box.y-box.h/2<0||overlaps(room,box)||boxes.some(z=>box!==z&&overlaps(box,z)))throw Error('血条遮挡 '+JSON.stringify({i,size,box,boxes}))
       }
    }
 }
 expect(q.rooms.length).toBe(18)
 expect(q.view.game!.stage).toBe('victory')
})
it('完整伤害、两击总实扣与三钟反馈彼此独立',()=>{
 const lightning=load('signature-0').seek(268).game!.battle!
 expect(impactSummary(lightning)).toMatchObject({seal:'破阵',removed:564,down:2})
 expect(lightning.effects.find(e=>e.target==='dragon'&&e.kind==='hit')).toMatchObject({value:1597,removed:551})
 const triple=load('high-voltage').seek(137).game!.battle!
 expect(impactSummary(triple)).toMatchObject({seal:'三钟尽碎',down:3,removed:262})
 const runes=load('signature-2').seek(254).game!.battle!
 expect(impactSummary(runes)).toMatchObject({seal:'符阵齐发',removed:102})
 expect(runes.effects.find(e=>e.kind==='hit'&&e.ally&&e.element==='符印')).toMatchObject({value:5,removed:5})
})
