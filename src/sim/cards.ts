import { def, label, plus, singleUse } from './catalog'
import { step, cells, cross, dir, dist, inside, line, near, rand, zone, X, Y } from './grid'
import { remember,clearResolvedWarnings } from './weather'
import { intact, at, conductive, duplicate, has, hero, hostile, normal, spawn, won, type Battle } from './model'
import * as legacy from './legacy'
import { hasPact } from './charter'
import { ring } from './grid'
import { mount } from './mechanisms'
import { Rules } from './effects'

export function cost(b:Battle,code:number){return Math.max(0,def(code).cost-(b.surge?1:0))}
export function reach(b:Battle,code:number){
  const r=code%100===29?4:code===116?5:3
  return has(b,17)?r+2:r-(hero(b).oil?1:0)
}
export const STEP=-2
export function valid(b:Battle,index:number,p:number){
  if(b.classic)return legacy.valid(b as legacy.Battle,index,p)
  if(index===STEP)return intact(b,p)&&!b.stepped&&b.energy>0&&hero(b).hp>0&&!won(b)&&!at(b,p)&&dist(hero(b).pos,p)<=(has(b,17)?4:hero(b).oil?1:2)
  const code=b.hand[index]
  if(!intact(b,p)||code==null||cost(b,code)>b.energy||won(b)||hero(b).hp<=0)return false
  const h=hero(b),u=at(b,p)
  if(code%100===84&&b.tiles[p].device&&b.tiles[p].device!=='vane')return false
  if(code%100===87&&b.tiles[p].device&&b.tiles[p].device!=='kiln')return false
  if(code%100===36&&b.hand.length<2)return false
  if([27,53,67].includes(code%100)&&b.units.filter(hostile).length<2)return false
  switch(def(code).aim){
    case 'self':return p===h.pos
    case 'move':return !u&&dist(h.pos,p)<=reach(b,code)
    case 'foe':return !!u&&u!==h&&(![27,53,67].includes(code%100)||hostile(u))
    case 'empty':return !u
    case 'wind':return p!==h.pos
    case 'line':return p!==h.pos&&(X(p)===X(h.pos)||Y(p)===Y(h.pos))
    case 'any':return true
  }
}
export function legal(b:Battle,index:number){return cells.filter(p=>valid(b,index,p))}
export function surge(b:Battle){
  if(b.surge||b.meter<100||!hero(b).hp||won(b))return false
  b.triggers=0
  b.effects=[{kind:'surge',p:hero(b).pos}]
  b.surge=true;b.meter=0
  if(has(b,47)){const r=new Rules(b);r.energy(1,'惊蛰冠');r.shield(8)}
  for(const u of b.units)if(hostile(u)&&normal(u)){
    u.fear=true;b.effects.push({kind:'fear',p:u.pos,uid:u.id})
  }
  return true
}
export function cast(b:Battle,index:number,p:number,perfect=false){
  if(!valid(b,index,p))return false
  b.triggers=0
  if(index===STEP){
    b.effects=[{kind:'cast',msg:'踏步',p,from:hero(b).pos}]
    b.stepped=true;b.energy--
    const moved=new Rules(b).move(hero(b),p)
    clearResolvedWarnings(b)
    return moved
  }
  const code=b.hand[index],id=code%100,card=def(code),[main]=card.tags
  const v=(a:number,z:number)=>plus(code)?z:a
  const r=new Rules(b,card.tags),h=hero(b),u=at(b,p),d=dir(h.pos,p),start=h.pos
  const first=b.history.length===0
  b.effects=[{kind:'cast',p,from:start,msg:label(code)}]
  if(b.tier!==undefined)b.effects[0].code=code
  b.energy-=cost(b,code); b.hand.splice(index,1)
  r.follow=b.nextAmp;b.nextAmp=1
  r.perfect=card.timed===true&&perfect
  if(r.perfect){r.energy(1,'完美');b.effects.push({kind:'perfect',p})}
  if(!first&&b.history.at(-1)!==main)b.chain++
  b.history.push(main)
  if(!b.surge)b.meter=Math.min(100,b.meter+(first?(hasPact(b.contracts,2)?0:2):b.history.at(-2)!==main?5:0))
  if(b.tier!==undefined&&b.wind!=null&&r.has(2)&&card.tags.includes('风')&&!r.used('风'))r.shield(4)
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
        if(id===34&&b.tiles[q].device==='vane')r.devices.spin(q,d)
        r.strike(q,id===6?v(12,17):v(12,16),id===6?'穿甲':'风',{scale:id===6&&a?.stun?2:1})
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
    case 19:r.pour(zone(p,2));r.strike(p,v(7,11),'斩');if(u)r.stun(u);break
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
      for(const q of cross(p))if(intact(b,q)){b.tiles[q].trap=v(6,9);b.tiles[q].charge=3;b.effects.push({kind:'trap',p:q})}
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
    case 48:{
      const burn=b.hand.length&&def(b.hand.at(-1)!).tags.includes('火')
      r.discard(1);if(burn)r.amp=2;r.ignite(p,v(7,10));break
    }
    case 49:{
      const n=r.discard(b.hand.length);r.shield(n*v(4,6));if(n>=2)r.energy(1,'空樽');break
    }
    case 50:{
      r.discard(1)
      const rec=b.discard.splice(0,Math.min(9-b.hand.length,v(2,3)))
      b.hand.push(...rec)
      b.effects.push({kind:'draw',p:h.pos,value:rec.length,msg:'鹤书'})
      break
    }
    case 51:r.discard(1);if(b.tossed)r.smash=3;r.wind(p,d,v(2,3));break
    case 52:r.wind(p,d,3,v(6,10));if(u&&ring(u.pos)===0)r.stun(u);break
    case 53:{
      const other=r.nearest(p,u)!
      r.push(other,dir(other.pos,p),Math.min(4,dist(other.pos,p)))
      for(const z of [u,other])r.hit(z,v(9,13),'穿甲')
      break
    }
    case 54:for(const q of cross(p)){
      const z=at(b,q)
      r.strike(q,v(10,14),'穿甲',{scale:ring(q)===0||z?.stun?2:1})
    }break
    case 55:r.smash=2;r.push(u,dir(p,h.pos),v(2,3));r.push(u,d,2);break
    case 56:
      for(const q of cross(p)){r.rain(q);const z=at(b,q);if(z&&hostile(z))r.stun(z)}
      r.shield(v(3,7));break
    case 57:r.shield(4);r.oil(p);r.push(u,dir(p,h.pos),v(2,3));break
    case 58:
      for(const q of cross(p)){const z=at(b,q);if(z&&hostile(z)&&(z.wet||b.tiles[q].wet)){r.hit(z,v(5,9),'穿甲');r.stun(z)}r.rain(q)}
      break
    case 59:{
      const interrupt=u&&!u.stun&&!u.fear&&b.warnings.some(w=>w.source===u.id&&w.cells.includes(h.pos))
      r.pulse(p,2);if(u&&hostile(u)){r.hit(u,v(12,16),'风',{scale:interrupt?2:1});r.stun(u)}
      break
    }
    case 60:r.mark(p,v(9,13));break
    case 61:r.shield(3);r.mark(start,v(7,11));r.swap(h,u!);break
    case 62:r.mark(step(p,d),v(7,11));r.wind(p,d,2);break
    case 63:r.hit(u,v(8,12),'穿甲');r.trigger(p);r.push(u,d,2);break
    case 64:r.mark(p,v(8,12),'lock');r.shield(5);break
    case 65:r.mark(p,v(7,11));r.mark(step(p,d),v(7,11));r.trigger(p);break
    case 66:
      for(const [j,q] of line(start,d).entries()){
        if(j<3)r.mark(q,5,'storm')
        r.strike(q,v(7,11),'穿甲')
      }break
    case 67:{
      const a=r.nearest(p,u)!
      r.mark(a.pos,v(7,11));r.mark(p,v(7,11));r.swap(u!,a);break
    }
    case 68:r.mark(p,v(9,12),'storm');r.draw(1);break
    case 69:r.pour(cross(p));r.strike(p,v(5,8),'斩');r.mark(p,8);break
    case 70:for(const q of cross(p))r.mark(q,v(6,9));if(b.stake>=2.5)r.trigger(p);break
    case 71:{
      const places=b.units.filter(hostile).map(a=>a.pos)
      for(const q of places)r.mark(q,v(11,15))
      for(const q of places)r.trigger(q)
      break
    }
    case 72:r.strike(p,v(8,12),'风');r.pulse(p,2,v(8,12));break
    case 73:r.smash=2;r.push(u,d,3);if(!u!.stun)r.hit(u,v(7,12),'斩');break
    case 74:r.discard(1);r.shield(v(3,6));r.oil(p);break
    case 75:
      if(u!.wet||b.tiles[p].wet)r.amp=2
      r.ignite(p,v(8,12))
      for(const q of near[p]){b.tiles[q].wet=0;const a=at(b,q);if(a)a.wet=0}
      break
    case 76:b.parry+=v(8,12);if(b.stepped)r.shield(10);b.effects.push({kind:'buff',p,msg:'反击 +'+v(8,12)});break
    case 77:for(const q of cross(p)){r.amp=ring(q)===0?2:1;r.ignite(q,v(10,14))}break
    case 78:{const n=r.discard(2);r.draw(v(2,3));if(n===2)r.energy(1,'偷子');break}
    case 79:{const oily=u!.oil||b.tiles[p].oil;r.hit(u,v(7,11),'穿甲');if(oily)r.ignite(p,5);break}
    case 80:{
      const targets=line(start,d).map(q=>at(b,q)).reverse()
      for(const z of targets)if(z?.hp){
        r.push(z,d,2)
        if(z.hp)r.hit(z,v(9,13),'雷',{scale:conductive(b,z)?2:1})
      }
      break
    }
    case 81:r.shield(v(7,11));if(b.stake>=2.5)r.draw(2);break
    case 82:r.ignite(p,v(6,10)+3*b.tossed);break
    case 83:
      if(b.chain>=3)r.amp=2
      for(const q of cross(p))r.strike(q,v(8,11),'雷')
      for(const q of cross(p))r.ignite(q,v(8,11))
      break
    case 84:
      r.shield(v(5,8));mount(r,p,'vane');r.devices.spin(p,d)
      break
    case 85:{
      const occupied=b.tiles[p].device
      r.strike(p,v(7,11),'穿甲')
      if(occupied)r.devices.activate(p,d)
      else mount(r,p,'lantern')
      break
    }
    case 86:{
      const path=line(start,d)
      const targets=path.map(q=>at(b,q))
      for(const q of path){
        b.effects.push({kind:'wind',p:q,from:start})
        if(b.tiles[q].device==='vane')r.devices.spin(q,d)
        r.strike(q,v(11,15),'风')
      }
      for(const a of targets.reverse())if(a?.hp)r.push(a,d,2)
      break
    }
    case 87:
      r.shield(v(6,10));mount(r,p,'kiln');r.devices.kindle(p)
      break
    case 88:
      r.discard(1);r.pour(near[p])
      for(const q of near[p])if(b.tiles[q].device==='kiln')r.devices.kindle(q)
      r.ignite(p,v(7,11))
      break
    case 89:{
      const oil=!!(b.tiles[p].oil||u?.oil)
      r.zap(p,v(9,13))
      for(const q of cells)if(b.tiles[q].device==='lantern')r.devices.strike(q)
      if(oil)r.ignite(p,6)
      break
    }
    case 90:
      r.mark(step(p,d),v(8,12),'lock');r.devices.activate(p,d);r.wind(p,d,1)
      break
    case 91:
      r.mark(p,v(8,12),'storm')
      if(b.tiles[p].device){r.trigger(p);r.devices.activate(p,d)}
      break
    case 92:{
      const shape=cross(p).filter(q=>intact(b,q))
      for(const q of shape)r.mark(q,v(7,10))
      for(const q of shape)if(b.tiles[q].device)r.devices.activate(q,q===p?d:dir(p,q))
      r.flush();r.trigger(p)
      break
    }
    default:throw new Error('未知卡牌 '+code)
  }
  if(card.tags.includes('风')&&b.tiles[p].device==='vane'&&p!==start)r.devices.spin(p,d)
  r.flush()
  if(b.act===3){remember(b,code,start,p);clearResolvedWarnings(b)}
  if(b.chain>=4&&!b.refund){b.refund=true;r.energy(1,'四连携')}
  for(const t of card.tags)if(!b.used.includes(t))b.used.push(t)
  // Played cards only enter the discard pile at the turn boundary. Discarded cards can be retrieved immediately.
  ;(singleUse.has(id)?b.out:b.spent).push(code)
  return true
}
export function preview(b:Battle,index:number,p:number,perfect=false){
  if(b.classic)return legacy.preview(b as legacy.Battle,index,p,perfect) as Battle|undefined
  const copy=duplicate(b)
  return cast(copy,index,p,perfect)?copy:undefined
}
