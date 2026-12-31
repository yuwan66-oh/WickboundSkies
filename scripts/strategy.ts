import { act, activeWarnings, available, bank, bankValue, burnedRings, cells, classes, cost, def, dist, has, hero, hostile, incoming, king, leave, legal, near, newSave, openChest, preview, rand, rest, ring, risk, route, start, take, visit, won, type Battle, type Save, type Run } from '../src/sim'

export type Style='random'|'armor'|'tactician'
export type Decision={op:'end'|'surge'|'play';i:number;p:number}
const end:Decision={op:'end',i:-1,p:-1}
const block=[3,4,31,14,40,1,21,43,42,18]
const best=(items:number[],score:(item:number)=>number)=>items.reduce((a,z)=>score(a)>=score(z)?a:z)
const high=[44,45,46,47,23,22,35,26,17,10,11,28,19,32,40,29,20,13,2,12,0,24,4,1,21,33,7,15]
export function choose(r:Run,style:Style){
  const scored=(code:number)=>{
    const id=code%100,card=def(code)
    if(style==='armor')return block.includes(id)?100-block.indexOf(id):card.cost
    const fits=card.tags.filter(t=>classes[r.role].tags.includes(t)).length
    return (high.includes(id)?30-high.indexOf(id):0)+4*fits+card.rarity*2-card.cost*1.4
      +(['风','火','雷'].includes(card.tags[0])?3:0)+(r.role===1&&[12,13,17].includes(id)?10:0)
  }
  return best([0,1,2],i=>scored(r.options[i]))
}
export function upgrade(r:Run,style:Style){
  const list=r.deck.map((_,i)=>i).filter(i=>r.deck[i]<100)
  return best(list,i=>{const a=style==='armor'?block:r.role===0?[2,0,4,33,...high]:[13,17,12,...high]
    const n=a.indexOf(r.deck[i]);return n<0?0:100-n})
}
export function pathFor(r:Run,hard:boolean){
  const list=available(r)
  return list.find(i=>risk(route[i])===hard)??list[0]
}
export function decision(b:Battle,style:Style,bot:{rng:number}):Decision{
  if(!b.surge&&b.meter===100)return {...end,op:'surge'}
  const opts=b.hand.map((_,i)=>i).filter(i=>cost(b,b.hand[i])<=b.energy&&legal(b,i).length)
  if(!opts.length&&style!=='tactician')return end
  const pick=(list:number[])=>list[Math.floor(rand(bot)*list.length)]
  if(style==='random'){
    const i=pick(opts)
    // All affordable cards are eligible; aim at a body when a card deals direct damage.
    const legalP=legal(b,i),targets=legalP.filter(p=>b.units.some(u=>hostile(u)&&u.pos===p))
    const p=pick(targets.length&&def(b.hand[i]).aim!=='move'?targets:legalP)
    return {op:'play',i,p}
  }
  if(style==='armor'){
    const priority=(i:number)=>{
      const id=b.hand[i]%100,n=block.indexOf(id)
      if(n>=0)return 200-n
      if([12,16,25,30,37,39,41].includes(id))return -1
      return def(id).cost*2+1
    }
    const i=best(opts,priority)
    if(priority(i)<0)return end
    const coords=legal(b,i)
    const focus=b.units.filter(hostile).sort((a,z)=>a.hp-z.hp).find(u=>coords.includes(u.pos))
    return {op:'play',i,p:focus?.pos??coords[0]}
  }
  const h=hero(b),foes=b.units.filter(hostile)
  if(legal(b,-2).length)opts.push(-2)
  const startDanger=Math.max(0,incoming(b,h.pos)-h.guard)
  let value=.1,chosen=end
  const seen=new Set<number>()
  for(const i of opts){
    const code=i===-2?1:b.hand[i],id=code%100
    if(seen.has(code)&&i!==-2)continue
    seen.add(code)
    const card=def(code),expense=cost(b,code)
    for(const p of legal(b,i)){
      if(['any','empty','wind'].includes(card.aim)&&!foes.some(f=>dist(f.pos,p)<=2)&&!b.tiles[p].oil)continue
      const a=preview(b,i,p)!
      const me=hero(a)
      if(me.hp<=0)continue
      if(won(a))return {op:'play',i,p}
      let hits=0,control=0,setup=0
      const red=activeWarnings(a)
      for(const f of foes){
        const next=a.units.find(x=>x.id===f.id)!
        const importance=f.kind==='king'?1.75:1
        hits+=(f.hp-next.hp)*importance
        if(!next.hp){hits+=7;continue}
        if(next.stun)control+=3
        const incomingF=red.filter(x=>x.source!==next.id&&x.cells.includes(next.pos)).reduce((n,w)=>n+w.dmg,0)
        control+=Math.min(next.hp,incomingF)*.72
        if(a.tiles[next.pos].fire)control+=2
        if(ring(next.pos)<burnedRings(a))control+=6
        if(next.oil&&!f.oil)setup+=a.hand.some(c=>def(c).tags.includes('火')&&cost(a,c)<=a.energy)?10:1.2
        if(next.charge&&!f.charge)setup+=1
      }
      const danger=Math.max(0,incoming(a,me.pos)-me.guard)+(a.tiles[me.pos].fire?3:0)
          +(ring(me.pos)<burnedRings(a)?12:0)
      const survival=(me.hp-h.hp)*3.3+(startDanger-danger)*2.25
      if(danger>=me.hp&&a.energy===0)continue
      if(id===40||id===32)setup+=a.energy&&a.hand.some(c=>cost(a,c)<=a.energy)?8:0
      if(id===4)control+=Math.min(12,Math.floor(startDanger/6)*5)
      if(card.tags.includes('风')&&has(b,2)&&!b.used.includes('风')&&a.energy>0&&a.hand.some(c=>def(c).tags.includes('雷')))setup+=5
      const score=(hits+control+setup+survival+(a.meter-b.meter)*.09+(a.hand.length-b.hand.length+1)*1.3+(a.energy-b.energy+expense)*6)/(expense+.75)
      if(score>value){chosen={op:'play',i,p};value=score}
    }
  }
  return chosen
}
export function playRun(seed:number,role:number,style:Style,hard=false,trace=false){
  const s=newSave(),bot={rng:(seed^0x11223344)>>>0}
  start(s,role,seed)
  const r=s.game!,history:string[]=[]
  let moves=0
  while(++moves<400){
    if(trace)history.push(r.stage+' '+r.path.at(-1)+' hp'+r.hp+' '+r.battle?.turn)
    if(r.stage==='victory'||r.stage==='defeat')break
    if(r.stage==='map'){
      if(r.path.length===3&&style==='armor')bank(s)
      visit(s,pathFor(r,hard))
    }else if(r.stage==='battle'){
      const b=r.battle!,d=decision(b,style,bot)
      if(trace)history.push([d.op, b.hand[d.i],d.p, b.hand.join(','),b.energy].join(' '))
      if(!act(s,d.op,d.i,d.p))throw Error('invalid bot decision '+JSON.stringify(d))
    }else if(r.stage==='rest'){
      if(r.max-r.hp>=11)rest(s,'heal')
      else rest(s,'upgrade',upgrade(r,style))
      leave(s)
    }else if(r.stage==='chest')openChest(s)
    else if(r.stage==='pick')take(s,style==='random'?Math.floor(rand(bot)*3):choose(r,style))
    else throw new Error('Unreachable phase')
  }
  if(moves>=400)throw new Error('Bot loop '+seed+style+role+' '+JSON.stringify(history.slice(-16))+' '+JSON.stringify(r.stats))
  const k=r.battle&&king(r.battle)
  return {seed,role,style,hard,win:r.stage==='victory',boss:!!k,phase2:r.battle?.phase2||false,hp:r.hp,bossHP:k?.hp,depth:r.path.length,progress:r.progress,bankable:bankValue(r),lost:r.lost,...r.stats,...(trace?{history}: {})}
}
