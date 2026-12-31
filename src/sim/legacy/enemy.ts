import { cells, cross, dir, dist, inside, line, near, ring, shuffled, step, X, Y, xy } from './grid'
import { Rules } from './effects'
import { at, burnedRings, fatigue, hero, hostile, king, spawn, tile, warded, won, type Battle, type Intent, type Kind, type Room, type Run, type Unit } from './model'

/** Intent cells are fixed in world space until resolved, even if the attacker is pushed. */
export function plan(b:Battle,u:Unit):Intent{
  const from=u.pos,p=hero(b).pos,d=dir(from,p),front=step(from,d)
  let name='掠爪',dmg=10,targets=[front],summon=false
  const depth=b.node>=6?5:b.node>0?2:0
  switch(u.kind){
    case 'fox':targets=line(from,d,2);break
    case 'guard':{
      const side=[-d[1],d[0]] as const
      name='盾扫';dmg=13;targets=[front,step(front,side),step(front,side,-1)];break
    }
    case 'bow':name='追魂矢';dmg=10;targets=[p];break
    case 'mage':name='五芒咒';dmg=12;targets=cross(p);break
    case 'wolf':name='碎骨袭';dmg=13;targets=line(from,d,5);break
    case 'king':
      switch((b.turn-1)%3){
        case 0:name='一式 · 落钟';targets=cross(p);dmg=13;break
        case 1:name='二式 · 逆潮';targets=cells.filter(c=>X(c)===X(p)||Y(c)===Y(p));dmg=15;break
        case 2:name='三式 · 招魂';targets=cells.filter(c=>(X(c)+Y(c)+X(p)+Y(p))%2===0);dmg=10;summon=true;break
      }
      if(b.phase2)dmg+=4
      break
  }
  return {source:u.id,from,cells:targets.filter(c=>inside(c)&&c!==from),name,dmg:dmg+depth,summon}
}
export const predict=(b:Battle)=>{
  b.warnings=b.units.filter(hostile).map(u=>plan(b,u))
  // The bell strikes the cell where the player began the preceding turn, indiscriminately.
  if(b.echo!=null){
    const opening=b.turn===1&&b.node>=6
    b.warnings.push({source:-1,name:opening?'暮钟':'余钟',from:b.echo,cells:[b.echo],dmg:opening?24:12+Math.min(b.node,6)})
  }
  b.echo=hero(b).pos
}
function refresh(b:Battle,opening=false,bonus=0){
  const r=new Rules(b),h=hero(b)
  b.stepped=false
  b.history=[];b.reactions=[];b.used=[];b.chain=0;b.tossed=0;b.refund=false
  b.energy=3-(h.stun?1:0);h.stun=0;b.nextAmp=1;b.parry=0;b.surge=false
  h.guard=r.has(16)?5:0
  const count=5+Number(r.has(20))+bonus
  r.draw(Math.max(0,count-(opening?b.hand.length:0)))
  predict(b)
}
export function encounter(run:Run,room:Room,node:number,upgrades:number[],stake:number):Battle{
  const b:Battle={
    rng:run.rng,room,node,role:run.role,turn:1,units:[],tiles:cells.map(tile),nextId:0,warnings:[],
    hand:[],draw:[],discard:[],spent:[],out:[],relics:run.relics.slice(),stake,energy:3,meter:run.meter,surge:false,history:[],used:[],
    chain:0,reactions:[],tossed:0,refund:false,coin:false,nextAmp:1,parry:0,phase2:false,shrinkStart:room==='trial'?2:0,stepped:false,effects:[]
  }
  const h=spawn(b,'hero',xy(2,4),run.max);h.hp=run.hp
  const boss=room==='boss',elite=room==='elite',trial=room==='trial'
  const diff=node===0?0:node<=2?10:node<=4?14:node<=7?21:node<=9?26:16
  const enemy=(k:Kind,p:number,hp:number)=>spawn(b,k,p,hp+diff)
  if(boss){
    spawn(b,'king',xy(4,2),305)
    // Space out the three guardians. A single spark on the starting oil trail cannot disable both.
    enemy('fox',xy(3,4),11);enemy('bow',xy(2,0),11);enemy('guard',xy(3,3),18)
  }else{
    const layouts=[
      [[3,4],[4,1],[6,4]],[[2,2],[5,4],[4,3]],[[2,5],[4,0],[5,4]],
      [[1,4],[3,1],[4,4]],[[2,3],[6,3],[2,1]]
    ]
    const points=(node===0?layouts[0]:shuffled(b,layouts)[0]).map(([x,y])=>xy(x,y))
    enemy(elite?'wolf':'fox',points[0],elite?22:12)
    enemy(trial?'mage':'bow',points[1],trial?21:13)
    enemy('guard',points[2],18)
    if(elite||trial)enemy(elite?'mage':'wolf',xy(5,2),19)
    else if(node===8)enemy('fox',xy(5,2),10)
  }
  for(const pos of [xy(5,3),xy(1,2)])if(!at(b,pos))spawn(b,'keg',pos,6)
  const oil=node===0?[xy(4,4),xy(5,4),xy(5,3)]:[xy(5,3),xy(5,4),xy(4,3),xy(1,2)]
  for(const p of oil){b.tiles[p].oil=true;const u=at(b,p);if(u)u.oil=true}
  for(const p of [xy(3,1),xy(4,1)]){b.tiles[p].wet=3;const u=at(b,p);if(u)u.wet=3}
  // The first room demonstrates the class. Later rooms shuffle every card.
  if(node===0){b.hand=run.deck.slice(0,3);b.draw=shuffled(b,run.deck.slice(3))}
  else b.draw=shuffled(b,run.deck)
  // Past the tea house the evening bell also targets the entry square.
  if(node>=6)b.echo=h.pos
  refresh(b,true,Number(upgrades.includes(2)))
  if(upgrades.includes(1))h.guard+=6
  b.effects=[]
  return b
}
export function resolveIntent(b:Battle,w:Intent){
  if(w.source===-1){
    const r=new Rules(b)
    r.hit(at(b,w.from),w.dmg,'敌袭',{by:-1,cause:w.name})
    return
  }
  const owner=b.units.find(u=>u.id===w.source)
  if(!owner||!owner.hp||owner.fear||owner.stun)return
  const r=new Rules(b)
  b.effects.push({kind:'attack',p:owner.pos,uid:owner.id,msg:w.name})
  for(const q of w.cells){
    const u=at(b,q)
    if(!u||u===owner)continue
    r.hit(u,w.dmg,'敌袭',{by:w.source,cause:w.name})
    if(u===hero(b)&&b.parry&&u.hp){
      r.hit(owner,b.parry,'反击');if(b.parry>=18)r.stun(owner)
    }
  }
  if(w.summon&&owner.hp)r.summon()
}
function moveEnemy(b:Battle,u:Unit){
  if(!hostile(u)||u.stun||(u.kind==='king'&&warded(b)&&b.units.some(a=>hostile(a)&&a!==u)))return
  const retreat=u.fear,r=new Rules(b)
  if(u.kind==='king'&&warded(b)){
    const gap=near[u.pos].filter(q=>!at(b,q)).sort((a,z)=>dist(a,hero(b).pos)-dist(z,hero(b).pos))[0]
    if(gap!=null)r.move(u,gap)
    return
  }
  const speed=(u.kind==='wolf'||u.kind==='fox'?2:1)-(u.oil?1:0)
  for(let i=0;i<speed&&hostile(u);i++){
    const p=hero(b).pos
    const current=dist(u.pos,p)
    const preferred=retreat?14:u.kind==='bow'||u.kind==='mage'?4:u.kind==='king'?2:1
    if(current===preferred)break
    const options=near[u.pos].filter(q=>!at(b,q))
    const score=(q:number)=>Math.abs(dist(q,p)-preferred)+(ring(q)<burnedRings(b)?2:0)
    options.sort((a,z)=>score(a)-score(z))
    if(!options.length||score(options[0])>=score(u.pos))break
    r.move(u,options[0])
    if(u.oil)break
  }
}
export function endTurn(b:Battle){
  const h=hero(b),wasEnraged=b.phase2
  if(!h.hp||won(b))return false
  b.effects=[]
  for(const w of b.warnings){
    resolveIntent(b,w)
    if(!h.hp||won(b))return true
  }
  const rings=burnedRings(b),tax=fatigue(b)
  for(const u of b.units.slice()){
    if(!u.hp)continue
    const r=new Rules(b)
    if(b.tiles[u.pos].fire)r.hit(u,3,'灼烧')
    if(ring(u.pos)<rings)r.hit(u,12,'禁区')
    if(u===h&&tax)r.hit(u,tax,'钟尽')
  }
  if(!h.hp||won(b))return true
  for(const u of b.units.slice(1)){
    if(!u.hp)continue
    moveEnemy(b,u)
    u.fear=false;u.stun=0
  }
  if(!h.hp||won(b))return true
  for(const u of b.units){u.wet=Math.max(0,u.wet-1);u.charge=Math.max(0,u.charge-1)}
  for(const t of b.tiles){
    t.fire=Math.max(0,t.fire-1);t.charge=Math.max(0,t.charge-1);t.wet=Math.max(0,t.wet-1)
    if(t.charge===0)t.trap=0
  }
  b.units=b.units.filter(u=>u.hp>0||u===king(b))
  // A parry, moving into a trap, or a burning tile may trigger phase two during
  // resolution. The player still gets a full decision window before the first ring.
  if(!wasEnraged&&b.phase2)b.shrinkStart=b.turn+2
  b.turn++;b.discard.push(...b.spent,...b.hand);b.hand=[];b.spent=[]
  refresh(b)
  return true
}
