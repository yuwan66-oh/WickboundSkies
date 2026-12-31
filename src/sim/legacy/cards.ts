import { def, label, plus, singleUse } from './catalog'
import { cells, cross, dir, dist, inside, line, near, rand, zone, X, Y } from './grid'
import { at, conductive, duplicate, has, hero, hostile, normal, spawn, won, type Battle } from './model'
import { Rules } from './effects'

export function cost(b:Battle,code:number){return Math.max(0,def(code).cost-(b.surge?1:0))}
export function reach(b:Battle,code:number){
  const r=code%100===29?4:code===116?5:3
  return has(b,17)?r+2:r-(hero(b).oil?1:0)
}
export const STEP=-2
export function valid(b:Battle,index:number,p:number){
  if(index===STEP)return inside(p)&&!b.stepped&&b.energy>0&&hero(b).hp>0&&!won(b)&&!at(b,p)&&dist(hero(b).pos,p)<=(has(b,17)?4:hero(b).oil?1:2)
  const code=b.hand[index]
  if(!inside(p)||code==null||cost(b,code)>b.energy||won(b)||hero(b).hp<=0)return false
  const h=hero(b),u=at(b,p)
  if(code%100===36&&b.hand.length<2)return false
  if(code%100===27&&b.units.filter(hostile).length<2)return false
  switch(def(code).aim){
    case 'self':return p===h.pos
    case 'move':return !u&&dist(h.pos,p)<=reach(b,code)
    case 'foe':return !!u&&u!==h&&(code%100!==27||hostile(u))
    case 'empty':return !u
    case 'wind':return p!==h.pos
    case 'line':return p!==h.pos&&(X(p)===X(h.pos)||Y(p)===Y(h.pos))
    case 'any':return true
  }
}
export function legal(b:Battle,index:number){return cells.filter(p=>valid(b,index,p))}
export function surge(b:Battle){
  if(b.surge||b.meter<100||!hero(b).hp||won(b))return false
  b.effects=[{kind:'surge',p:hero(b).pos}]
  b.surge=true;b.meter=0
  for(const u of b.units)if(hostile(u)&&normal(u)){
    u.fear=true;b.effects.push({kind:'fear',p:u.pos,uid:u.id})
  }
  return true
}
export function cast(b:Battle,index:number,p:number,perfect=false){
  if(!valid(b,index,p))return false
  if(index===STEP){
    b.effects=[{kind:'cast',msg:'踏步',p,from:hero(b).pos}]
    b.stepped=true;b.energy--
    return new Rules(b).move(hero(b),p)
  }
  const code=b.hand[index],id=code%100,card=def(code),[main]=card.tags
  const v=(a:number,z:number)=>plus(code)?z:a
  const r=new Rules(b,card.tags),h=hero(b),u=at(b,p),d=dir(h.pos,p),start=h.pos
  const first=b.history.length===0
  b.effects=[{kind:'cast',p,from:start,msg:label(code)}]
  b.energy-=cost(b,code); b.hand.splice(index,1)
  r.follow=b.nextAmp;b.nextAmp=1
  r.perfect=card.timed===true&&perfect
  if(r.perfect){r.energy(1,'完美');b.effects.push({kind:'perfect',p})}
  if(!first&&b.history.at(-1)!==main)b.chain++
  b.history.push(main)
  if(!b.surge)b.meter=Math.min(100,b.meter+(first?2:b.history.at(-2)!==main?5:0))
  if(r.has(7)&&!b.coin&&card.tags.includes('豪赌')){r.energy(1,'买命钱');b.coin=true}
  const nearestZap=(power:number)=>{
    const a=r.nearest(h.pos)
    if(a)r.zap(a.pos,power)
  }
  switch(id){
    case 0:r.wind(p,d,2,v(5,8));break
    case 1:r.shield(v(4,8));r.move(h,p);break
    case 2:r.zap(p,v(7,10));break
    case 3:r.shield(v(10,15));break
    case 4:r.shield(v(6,9)*(r.perfect?3:1));b.parry+=6*(r.perfect?3:1);break
    case 5:r.pulse(p,2,v(6,9));break
    case 6:
    case 34:
      for(const q of line(h.pos,d)){
        const a=at(b,q)
        b.effects.push({kind:'wind',p:q,from:h.pos})
        r.hit(a,id===6?v(12,17):v(12,16),id===6?'穿甲':'风',{scale:id===6&&a?.stun?2:1})
      }
      break
    case 7:cross(p).forEach(q=>r.rain(q));r.zap(p,v(10,14));break
    case 8:r.push(u,dir(p,h.pos),2);r.hit(u,v(6,10),'斩');break
    case 9:r.shield(v(5,9));r.swap(h,u!);break
    case 10:r.smash=2;r.wind(p,d,4);r.hit(u,v(8,12),'斩');break
    case 11:if(r.used('风'))r.amp=2;r.zap(r.wind(p,d,2),v(15,20));break
    case 12:r.pour(cross(p));r.draw(v(1,2));break
    case 13:r.ignite(p,v(6,9));break
    case 14:r.shield(v(7,11));near[h.pos].forEach(q=>r.ignite(q,3));break
    case 15:r.discard(1);r.draw(v(2,3));break
    case 16:r.move(h,p);r.oil(start);r.draw(1);break
    case 17:if(r.used('风'))r.amp=1.5;cross(p).forEach(q=>r.ignite(q,v(8,12)));break
    case 18:r.shield(v(3,6));r.enter(spawn(b,'keg',p,6));r.pour(near[p]);break
    case 19:r.pour(zone(p,2));r.hit(u,v(7,11),'斩');if(u)r.stun(u);break
    case 20:r.ignite(r.wind(p,d,1),v(5,8));break
    case 21:r.heal(v(6,10));r.rain(h.pos);break
    case 22:r.ignite(p,v(16,22));break
    case 23:
      if(b.tossed)r.amp=2
      for(const q of cells)if(b.tiles[q].oil||at(b,q)?.oil)r.ignite(q,v(9,13))
      break
    case 24:u!.metal=true;r.hit(u,v(3,6),'雷');break
    case 25:zone(p,2).forEach(q=>r.rain(q));r.draw(v(1,2));break
    case 26:if(u?.oil)r.amp=2;r.zap(p,v(9,14));r.stun(u!);break
    case 27:{
      const a=r.nearest(p,u)!
      r.swap(u!,a);r.hit(u,v(4,7),'斩');r.hit(a,v(4,7),'斩');break
    }
    case 28:
      for(const a of b.units.filter(hostile).sort((a,z)=>dist(p,a.pos)-dist(p,z.pos))){
        if(a.pos!==p)r.push(a,dir(a.pos,p),Math.min(2,dist(a.pos,p)))
        if(a.metal)r.hit(a,v(6,10),'雷')
      }
      break
    case 29:r.move(h,p);nearestZap(v(5,8));break
    case 30:
      for(const q of cross(p)){b.tiles[q].trap=v(6,9);b.tiles[q].charge=3;b.effects.push({kind:'trap',p:q})}
      break
    case 31:r.shield(v(9,13));r.hit(u,h.guard,'穿甲');break
    case 32:r.draw(v(1,2));b.nextAmp=1.8;break
    case 33:r.pulse(h.pos,1);nearestZap(v(6,9));break
    case 35:for(const a of b.units.filter(hostile))r.hit(a,v(12,17),'雷',{scale:conductive(b,a)?2:1});break
    case 36:r.discard(1);r.hit(u,v(8,12),'斩');break
    case 37:{const n=r.discard(b.hand.length);r.draw(n+v(1,2));break}
    case 38:r.hit(h,2,'失血');if(rand(b)<.5)r.amp=2;r.hit(u,v(5,8),'斩');break
    case 39:r.draw(v(2,3));if(rand(b)<.5)r.energy(2,'偷天');else r.discard(1);break
    case 40:b.nextAmp=2;r.shield(v(4,8));break
    case 41:r.hit(h,v(5,3),'失血');r.energy(2,'破釜');break
    case 42:b.hand.push(...b.discard.splice(-Math.min(9-b.hand.length,v(2,3))));r.shield(5);break
    case 43:r.heal(v(3,5)+2*b.tossed);break
    case 44:r.amp=Math.pow(1.5,r.discard(2));r.ignite(p,v(9,13));break
    case 45:if(b.stake>=2.5)r.amp=2.5;r.hit(u,v(14,20),'斩');break
    case 46:if(u!.stun||u!.hp<=u!.max/2)r.amp=2;r.hit(u,v(14,19),'穿甲');break
    case 47:r.amp=Math.pow(1.35,r.discard(b.hand.length));r.zap(p,v(7,10));r.ignite(p,v(7,10));break
    default:throw new Error('未知卡牌 '+code)
  }
  if(b.chain>=4&&!b.refund){b.refund=true;r.energy(1,'四连携')}
  for(const t of card.tags)if(!b.used.includes(t))b.used.push(t)
  // Played cards only enter the discard pile at the turn boundary. Discarded cards can be retrieved immediately.
  ;(singleUse.has(id)?b.out:b.spent).push(code)
  return true
}
export function preview(b:Battle,index:number,p:number,perfect=false){
  const copy=duplicate(b)
  return cast(copy,index,p,perfect)?copy:undefined
}
