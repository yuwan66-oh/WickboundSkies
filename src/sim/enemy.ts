import {hasPact} from './charter'
import { cells, cross, dir, dist, inside, line, near, ring, shuffled, step, X, Y, xy } from './grid'
import {furnish} from './mechanisms'
import { Rules } from './effects'
import {cracks,dragonMirror,rainStreet,ravine,clearResolvedWarnings} from './weather'
import { intact,isBoss,at, burnedRings, fatigue, hero, hostile, king, spawn, tile, warded, won, type Battle, type Intent, type Kind, type Room, type Run, type Unit } from './model'

/** Intent cells are fixed in world space until resolved, even if the attacker is pushed. */
export function plan(b:Battle,u:Unit):Intent{
  const from=u.pos,p=hero(b).pos,d=dir(from,p),front=step(from,d)
  let name='掠爪',dmg=10,targets=[front],summon=false
  const depth=b.node>=6?5:b.node>0?2:0
  switch(u.kind){
    case 'eel':name='穿街潮刃';targets=line(from,d,4);dmg=12;break
    case 'drummer':name='鼓心留白';targets=near[p];dmg=13;break
    case 'heron':name='雷羽';targets=cells.filter(c=>Y(c)===Y(p));dmg=b.rainRow===Y(p)?16:11;break
    case 'bell':name='分潮弦';targets=cells.filter(c=>X(c)===X(from));dmg=7;break
    case 'regent':
      name=b.phase2?'终曲 · 逆雨':'悬市 · 追魂'
      targets=b.phase2?(b.turn%2?cells.filter(c=>X(c)===X(p)||Y(c)===Y(p)):cross(p)):(b.turn%2?cross(p):cells.filter(c=>Y(c)===Y(p)))
      dmg=b.phase2?16:12;break
    case 'sentinel':
      name='开山';targets=[...new Set(line(from,d,2).flatMap(q=>cross(q)))];dmg=15;break
    case 'moth':name='飞烬';targets=near[from];dmg=11;break
    case 'wyrm':name='断崖冲';targets=line(from,d);dmg=15;break
    case 'dragon':
      name=b.phase2?'衔烛 · 昼夜':'探爪 · 逐日'
      targets=(b.turn%3===1)?cells.filter(c=>X(c)===X(p)||Y(c)===Y(p)):(b.turn%3===2)?cross(p):cells.filter(c=>ring(c)===ring(p))
      dmg=b.phase2?18:13;break
    case 'umbrella':name='旋伞';dmg=7;targets=cross(from);break
    case 'hook':name='夺命钩';dmg=11;targets=line(from,d,6);break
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
  const tier=b.tier??0
  if(tier>=4&&isBoss(u)&&b.phase2)dmg+=3
  if(tier>=7&&(b.room==='elite'||b.room==='trial'))dmg+=3
  return {source:u.id,from,...(u.kind==='hook'?{hook:true}:{}),...(['eel','wyrm'].includes(u.kind)?{charge:true}:{}),cells:targets.filter(c=>intact(b,c)&&c!==from),name,dmg:dmg+depth,summon}
}
export const predict=(b:Battle)=>{
  delete b.refuge
  if(b.act===3)b.cracking=cracks(b)
  b.warnings=b.units.filter(hostile).map(u=>plan(b,u))
  // The bell strikes the cell where the player began the preceding turn, indiscriminately.
  if(b.echo!=null){
    const opening=b.turn===1&&b.node>=6
    b.warnings.push({source:-1,name:opening?'暮钟':'余钟',from:b.echo,cells:[b.echo],dmg:opening?24:12+Math.min(b.node,6)})
  }
  b.echo=hero(b).pos
  if(b.act===3)dragonMirror(b,king(b))
}
function refresh(b:Battle,opening=false,bonus=0){
  const r=new Rules(b),h=hero(b)
  if(b.tier!==undefined)b.awakened=false
  b.stepped=false;b.runeGuard=false;b.exchanged=false
  b.history=[];b.reactions=[];b.used=[];b.chain=0;b.tossed=0;b.refund=false
  for(const a of b.units)if(a.kind==='umbrella')a.canopy=true
  b.energy=3-(h.stun?1:0);h.stun=0;b.nextAmp=1;b.parry=0;b.surge=false
  h.guard=r.has(16)?5:0
  const count=5+Number(r.has(20))+bonus
  r.draw(Math.max(0,count-(opening?b.hand.length:0)))
  predict(b)
}
export function encounter(run:Run,room:Room,node:number,upgrades:number[],stake:number):Battle{
  const b:Battle={
    rng:run.rng,room,node,act:run.act||1,lands:run.lands||0,contracts:run.entry?.contracts||0,role:run.role,turn:1,units:[],tiles:cells.map(tile),nextId:0,warnings:[],
    hand:[],draw:[],discard:[],spent:[],out:[],relics:run.relics.slice(),stake,energy:3,meter:run.meter,surge:false,history:[],used:[],
    chain:0,reactions:[],tossed:0,refund:false,coin:false,nextAmp:1,parry:0,phase2:false,shrinkStart:room==='trial'?2:0,stepped:false,effects:[]
  }
  const act=b.act!,extra=(act-1)*6+Math.min(200,(run.lands||0)*5)
  if(act===3)b.wind=(node+((run.seed>>>8)%4))%4
  const h=spawn(b,'hero',xy(2,4),run.max);h.hp=run.hp
  const boss=room==='boss',elite=room==='elite',trial=room==='trial'
  const diff=node===0?0:node<=2?10:node<=4?14:node<=7?21:node<=9?26:16
  const enemy=(k:Kind,p:number,hp:number)=>spawn(b,k,p,hp+diff+extra)
  if(boss&&act===2){
    spawn(b,'regent',xy(3,0),350+extra*2)
    for(const x of [0,3,6])spawn(b,'bell',xy(x,2),34+extra)
  }else if(boss&&act===3){
    spawn(b,'dragon',xy(4,1),535+extra*2)
    enemy('moth',xy(5,4),12);enemy('sentinel',xy(1,1),18)
  }else if(boss){
    spawn(b,'king',xy(4,2),305+extra*2)
    // Space out the three guardians. A single spark on the starting oil trail cannot disable both.
    enemy('fox',xy(3,4),11);enemy('bow',xy(2,0),11);enemy('guard',xy(3,3),18)
  }else{
    const layouts=[
      [[3,4],[4,1],[6,4]],[[2,2],[5,4],[4,3]],[[2,5],[4,0],[5,4]],
      [[1,4],[3,1],[4,4]],[[2,3],[6,3],[2,1]]
    ]
    const points=(node===0?layouts[0]:shuffled(b,layouts)[0]).map(([x,y])=>xy(x,y))
    const variant=((run.layout||0)+node+(run.seed%2))%3
    if(act===2){
      enemy(elite?'heron':variant===1?'hook':'eel',points[0],elite?23:12)
      enemy(trial?'heron':variant===2?'umbrella':'drummer',points[1],trial?20:12)
      enemy(variant===2?'guard':node===0?'bow':'eel',points[2],16)
      if(elite||trial||node===8)enemy(trial?'mage':'heron',xy(5,2),14)
    }else if(act===3){
      enemy(elite?'wyrm':variant===0?'hook':'moth',points[0],elite?24:13)
      enemy(trial?'wyrm':variant===1?'bow':'moth',points[1],trial?22:14)
      enemy('sentinel',points[2],20)
      if(elite||trial||node===8)enemy(elite?'mage':'wyrm',xy(5,2),19)
    }else{
    enemy(elite?'wolf':node!==0&&variant===1?'hook':'fox',points[0],elite?22:12)
    enemy(trial?'mage':node!==0&&variant===2?'umbrella':'bow',points[1],trial?21:13)
    enemy('guard',points[2],18)
    if(elite||trial)enemy(elite?'mage':'wolf',xy(5,2),19)
    else if(node===8)enemy(variant===2?'hook':'umbrella',xy(5,2),10)
    if(node!==0&&variant===0&&elite)enemy('hook',xy(0,3),9)
    }
  }
  for(const pos of [xy(5,3),xy(1,2)])if(!at(b,pos))spawn(b,'keg',pos,6)
  const oil=node===0?[xy(4,4),xy(5,4),xy(5,3)]:[xy(5,3),xy(5,4),xy(4,3),xy(1,2)]
  for(const p of oil){b.tiles[p].oil=true;const u=at(b,p);if(u)u.oil=true}
  for(const p of [xy(3,1),xy(4,1)]){b.tiles[p].wet=3;const u=at(b,p);if(u)u.wet=3}
  // The first room demonstrates the class. Later rooms shuffle every card.
  if(act===2){
    for(let x=0;x<7;x++)b.tiles[xy(x,5)].wet=2
    for(const p of [16,19])if(!at(b,p))b.tiles[p].fire=2
  }
  if(act===3){
    for(const q of [xy(0,0),xy(6,6)])if(!at(b,q))b.tiles[q].gone=true
    for(const p of [8,20,43])if(!at(b,p))b.tiles[p].fire=2
  }
  furnish(run,b)
  const tier=b.tier??0
  if(tier)for(const u of b.units.filter(hostile)){
    if(elite||trial)u.hp=u.max+=6
    if(tier>=3)u.guard+=2
    if(tier>=9&&isBoss(u))u.hp=u.max=Math.ceil(u.max*1.15)
  }
  if(node===0&&act===1){b.hand=run.deck.slice(0,3);b.draw=shuffled(b,run.deck.slice(3))}
  else b.draw=shuffled(b,run.deck)
  // Past the tea house the evening bell also targets the entry square.
  if(node>=6)b.echo=h.pos
  if(hasPact(b.contracts,1))for(const u of b.units.filter(hostile))u.guard++
  refresh(b,true,Number(upgrades.includes(2))+Number(hasPact(b.contracts,0)))
  if(upgrades.includes(1))h.guard+=6
  if(upgrades.includes(10)&&boss)b.meter=Math.min(100,b.meter+12)
  if(upgrades.includes(11)&&act>1)h.guard+=3
  b.effects=[]
  return b
}
export function resolveIntent(b:Battle,w:Intent){
  if(w.source===-1){
    const r=new Rules(b)
    r.strike(w.from,w.dmg,'敌袭',{by:-1,cause:w.name})
    return
  }
  const owner=b.units.find(u=>u.id===w.source)
  if(!owner||!owner.hp||owner.fear||owner.stun)return
  const r=new Rules(b)
  if(b.tiles[owner.pos].rune){
    r.trigger(owner.pos)
    if(!owner.hp||owner.stun||!hero(b).hp||won(b))return
  }
  b.effects.push({kind:'attack',p:owner.pos,uid:owner.id,msg:w.name})
  if(w.hook){
    const victim=w.cells.map(p=>at(b,p)).find(a=>a&&a!==owner)
    if(!victim){
      const p=w.cells.find(q=>b.tiles[q].device==='lantern')
      if(p!==undefined)r.devices.strike(p)
      return
    }
    // Follow the telegraphed squares back, even when the thrower was displaced.
    const index=w.cells.indexOf(victim.pos)
    b.drags=(b.drags||0)+1
    for(let i=1;i<=Math.min(index,3)&&victim.hp;i++){
      const p=w.cells[index-i]
      if(!r.forced(victim,p))break
      r.flush()
      if(victim.pos!==p)break
    }
    if(victim.hp){
      r.hit(victim,w.dmg,'敌袭',{by:owner.id,cause:w.name})
      if(victim===hero(b)&&b.parry&&victim.hp){
        r.hit(owner,b.parry,'反击');if(b.parry>=18)r.stun(owner)
      }
    }
    return
  }
  if(w.mirror!==undefined)b.effects.push({kind:'mirror',p:w.from,msg:w.name})
  for(const q of w.cells){
    if(!owner.hp)break
    const u=at(b,q)
    if(!u||u===owner){
      if(!u&&b.tiles[q].device==='lantern')r.devices.strike(q)
      continue
    }
    r.hit(u,w.dmg,w.mirror!==undefined?'镜影':'敌袭',{by:w.source,cause:w.name})
    if(u===hero(b)&&b.parry&&u.hp){
      r.hit(owner,b.parry,'反击');if(b.parry>=18)r.stun(owner)
    }
  }
  if(w.charge&&owner.hp&&!owner.stun){
    for(const p of w.cells){
      if(dist(owner.pos,p)>1||!r.forced(owner,p))break
      r.flush()
      if(owner.pos!==p||!owner.hp||owner.stun)break
    }
  }
  if(w.summon&&owner.hp)r.summon()
}
function moveEnemy(b:Battle,u:Unit){
  if(!hostile(u)||u.stun||u.kind==='bell'||u.kind==='regent'&&!b.phase2||(u.kind==='king'&&warded(b)&&b.units.some(a=>hostile(a)&&a!==u)))return
  const retreat=u.fear,r=new Rules(b)
  if(u.kind==='king'&&warded(b)){
    const gap=near[u.pos].filter(q=>intact(b,q)&&!at(b,q)).sort((a,z)=>dist(a,hero(b).pos)-dist(z,hero(b).pos))[0]
    if(gap!=null)r.move(u,gap)
    return
  }
  if(u.kind==='umbrella'&&!retreat){
    const ward=b.units.find(v=>v.kind==='guard'&&v.hp)
    if(ward){
      if(dist(u.pos,ward.pos)<=1||u.oil)return
      const gap=near[u.pos].filter(q=>intact(b,q)&&!at(b,q)).sort((a,z)=>dist(a,ward.pos)-dist(z,ward.pos))[0]
      if(gap!=null&&dist(gap,ward.pos)<dist(u.pos,ward.pos))r.move(u,gap)
      return
    }
  }
  const speed=(u.kind==='wolf'||u.kind==='fox'?2:1)-(u.oil?1:0)
  for(let i=0;i<speed&&hostile(u);i++){
    const p=hero(b).pos
    const current=dist(u.pos,p)
    const preferred=retreat?14:u.kind==='bow'||u.kind==='mage'||['hook','drummer','heron'].includes(u.kind)?4:isBoss(u)?2:1
    if(current===preferred)break
    const options=near[u.pos].filter(q=>intact(b,q)&&!at(b,q))
    const score=(q:number)=>Math.abs(dist(q,p)-preferred)+(u.kind==='hook'&&X(q)!==X(p)&&Y(q)!==Y(p)?3:0)+(ring(q)<burnedRings(b)?2:0)
    options.sort((a,z)=>score(a)-score(z))
    if(!options.length||score(options[0])>=score(u.pos))break
    r.move(u,options[0])
    if(u.hp&&u.kind==='moth')b.tiles[u.pos].fire=2
    if(u.oil||u.stun)break
  }
}
export function endTurn(b:Battle){
  if(!hero(b).hp||won(b))return false
  b.triggers=0
  b.enemyPhase=true
  if(hero(b).pos===b.refuge)b.sheltered=true
  try{return resolveRound(b)}finally{delete b.enemyPhase;delete b.sheltered;clearResolvedWarnings(b)}
}
function resolveRound(b:Battle){
  const h=hero(b),wasEnraged=b.phase2
  if(!h.hp||won(b))return false
  b.effects=[]
  for(const w of b.warnings){
    resolveIntent(b,w)
    if(!h.hp||won(b))return true
  }
  if(b.tiles.some(t=>t.heat))new Rules(b).devices.scatter()
  if(!h.hp||won(b))return true
  if(b.act===2)rainStreet(new Rules(b))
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
  if(b.act===3)ravine(new Rules(b))
  if(!h.hp||won(b))return true
  for(const u of b.units){u.wet=Math.max(0,u.wet-1);u.charge=Math.max(0,u.charge-1)}
  for(const t of b.tiles){
    t.fire=Math.max(0,t.fire-1);t.charge=Math.max(0,t.charge-1);t.wet=Math.max(0,t.wet-1)
    if(t.charge===0)t.trap=0
  }
  b.units=b.units.filter(u=>u.hp>0||u===king(b))
  // A parry, moving into a trap, or a burning tile may trigger phase two during
  // resolution. The player still gets a full decision window before the first ring.
  if(!wasEnraged&&b.phase2&&king(b)?.kind==='king')b.shrinkStart=b.turn+2
  b.turn++;b.discard.push(...b.spent,...b.hand);b.hand=[];b.spent=[]
  refresh(b)
  return true
}
