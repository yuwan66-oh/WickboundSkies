import {axes, cross, ring, cells, dist, inside, near, shuffled, step, type Dir} from './grid'
import {relics, type Tag} from './catalog'
import {DeviceChain} from './mechanisms'
import {dir} from './grid'
import {pushPath} from './weather'
import {bells,intact,isBoss,at, chainAmp, conductive, has, hero, hostile, king, spawn, warded, type Battle, type Beat, type Element, type Unit, type Rune} from './model'

export const TRIGGER_LIMIT=49
// The challenge premium is compulsory. The pen forfeits protection only
// when the player's own streak, pact and interlude carry exceed ×6.
export const penGuard=(b:Pick<Battle,'stake'|'tier'>)=>b.stake*10<=6*(10+(b.tier??0))

/** All reactions use the same board whether the initiator is the player, AI or terrain.
 * One rule context per card / enemy action prevents a burning barrel re-entering itself.
 */
export class Rules {
  b:Battle
  tagSet:Tag[]
  amp=1
  ampName='牌效'
  follow=1
  perfect=false
  smash=1
  burned=new Set<number>()
  private chain?:DeviceChain
  get devices(){return this.chain??=new DeviceChain(this)}
  flush(){this.chain?.flush()}
  constructor(b:Battle,tags:Tag[]=[]){this.b=b;this.tagSet=tags}
  get h(){return hero(this.b)}
  get player(){return !!this.tagSet.length}
  has(id:number){return has(this.b,id)}
  used(t:Tag){return this.b.used.includes(t)}
  draw(count:number){
    const b=this.b
    let n=0
    while(n<count&&b.hand.length<9){
      if(!b.draw.length){b.draw=shuffled(b,b.discard);b.discard=[]}
      if(!b.draw.length) break
      b.hand.push(b.draw.pop()!);n++
    }
    if(n)b.effects.push({kind:'draw',p:this.h.pos,value:n})
  }
  energy(n:number,why:string){
    this.b.energy+=n
    this.b.effects.push({kind:'energy',p:this.h.pos,value:n,msg:why})
  }
  shield(n:number){
    this.h.guard+=n
    this.b.effects.push({kind:'block',p:this.h.pos,value:n})
  }
  heal(n:number){
    const hp=Math.min(n,this.h.max-this.h.hp)
    if(hp>0&&this.h.hp>0){this.h.hp+=hp;this.b.effects.push({kind:'heal',p:this.h.pos,value:hp})}
  }
  discard(count:number){
    const b=this.b, removed=b.hand.splice(Math.max(0,b.hand.length-count))
    if(!removed.length)return 0
    const first=b.tossed===0
    b.discard.push(...removed);b.tossed+=removed.length
    if(this.has(13))this.shield(3*removed.length)
    if(first&&this.has(5))this.energy(1,relics[5].name)
    if(first&&this.has(20))this.draw(1)
    if(first&&this.has(37)&&this.h.hp*2<this.h.max)this.heal(3)
    return removed.length
  }
  link(key:string){
    const b=this.b
    if(!this.player||b.reactions.includes(key))return
    b.reactions.push(key);b.chain++
    if(key==='油火'&&b.tier!==undefined&&!b.oilGuard&&this.has(0)){
      b.oilGuard=true;this.shield(4)
    }
    if(key==='油火'&&this.has(35))this.shield(5)
    if(!b.surge)b.meter=Math.min(100,b.meter+4)
  }
  phase(){
    const b=this.b,k=king(b)
    if(!k||k.hp<=0||b.phase2||k.hp>k.max/2&&!(k.kind==='regent'&&bells(b).length===0))return
    b.phase2=true
    if(k.kind==='regent'){b.effects.push({kind:'phase',p:k.pos,msg:'雨市 · 万钟齐喑'});return}
    if(k.kind==='dragon'){b.effects.push({kind:'phase',p:k.pos,msg:'归墟 · 烛照幽冥'});return}
    b.shrinkStart=b.turn+1
    b.effects.push({kind:'phase',p:k.pos,msg:'残阳 · 钟鸣四野'})
    this.summon()
  }
  summon(){
    const b=this.b,k=king(b)
    if(!k||!k.hp||b.units.filter(hostile).length>=6)return
    const dst=cells.filter(p=>intact(b,p)&&!at(b,p)&&!b.tiles[p].fire).sort((a,z)=>dist(a,k.pos)-dist(z,k.pos))[0]
    if(dst!=null){const u=spawn(b,b.phase2?'wolf':'fox',dst,b.phase2?20:12);if((b.contracts??0)&2)u.guard++;if((b.tier??0)>=3)u.guard+=2;b.effects.push({kind:'summon',uid:u.id,p:dst})}
  }
  hit(u:Unit|undefined,base:number,el:Element,flags:{charged?:boolean;soaked?:boolean;blast?:boolean;jump?:boolean;by?:number;scale?:number;cause?:string}={}){
    if(!u||u.hp<=0||base<=0)return
    const b=this.b, p=u.pos, ally=u.kind==='hero', oily=u.oil||b.tiles[p].oil
    const empowered=this.player&&!ally&&!['灼烧','禁区','钟尽','失血','敌袭','分担','碎钟','镜影','坍塌'].includes(el)
    const fire=el==='火',bolt=el==='雷',wind=el==='风',crash=el==='推撞',seal=el==='符印',magic=fire||bolt||wind||seal
    const beats:Beat[]=[{label:'基础',amount:base}]
    let value=base
    const mul=(f:number,why:string)=>{
      if(f===1)return
      value*=f;beats.push({label:why+' ×'+Number(f.toFixed(2)),amount:Math.round(value)})
    }
    const relic=(id:number,f:number,cond:boolean)=>{if(cond&&this.has(id))mul(f,relics[id].name)}
    const add=(n:number,why:string)=>{
      if(!n)return
      value=Math.max(0,value+n)
      beats.push({label:why+(n>0?' +':' ')+n,amount:Math.round(value)})
    }
    if(empowered){
      if(flags.blast&&this.has(0))add(2,relics[0].name)
      if(crash&&this.has(4))add(5,relics[4].name)
      mul(chainAmp(b),'连携')
      mul(this.amp,this.ampName);mul(this.follow,'蓄势')
      if(flags.scale)mul(flags.scale,'破绽')
      if(crash)mul(this.smash,b.effects[0]?.msg||'撞击')
      if(this.perfect)mul(3,'完美')
      if(b.surge&&magic)mul(2,'狂潮')
      relic(1,2,fire&&b.tossed>0)
      relic(2,1.5,bolt&&this.used('风'))
      relic(3,1.5,!!flags.jump)
      relic(6,1.5,b.chain>=3)
      relic(8,2,(wind||crash)&&this.used('油'))
      relic(9,2,!!flags.blast)
      relic(10,2,bolt&&this.used('推撞'))
      relic(11,2,crash&&this.tagSet.includes('风'))
      relic(14,1.8,!!u.stun)
      relic(15,1.6,fire&&b.stake>=1.5)
      relic(18,2,fire&&this.used('风'))
      relic(19,2,bolt&&oily)
      if(this.has(21))mul(1+new Set(b.history).size*.25,relics[21].name)
      relic(22,2.5,(bolt&&this.used('火'))||(fire&&this.used('雷')))
      relic(23,3,(fire||bolt)&&this.used('推撞'))
      const wet=!!(flags.soaked||u.wet||b.tiles[p].wet)
      if(seal&&this.has(24)&&penGuard(b))add(3,'点睛笔')
      relic(24,1.25,seal&&this.used('推撞'))
      relic(25,1.6,(bolt||seal)&&wet)
      relic(26,2,fire&&wet)
      relic(27,2,seal&&b.tossed>0)
      relic(28,2,fire&&this.used('符印'))
      relic(29,1.8,(wind||crash)&&!ring(p))
      relic(30,1.6,(wind||seal)&&b.stepped)
      relic(31,1.7,!!b.exchanged)
      relic(32,2,(el==='穿甲'||crash)&&!!u.stun)
      relic(33,1.6,wind&&b.chain>=2)
      relic(34,1.7,(bolt||seal)&&this.used('油'))
      relic(36,1.35,b.stake>=4)
      relic(38,2,crash&&!!(u.charge||b.tiles[p].charge))
      relic(39,2.5,(crash||wind)&&!!(u.stun||u.fear))
      if(this.has(40))relic(40,2.25,(bolt||seal)&&new Set(b.history).size>=3)
      relic(41,2,b.surge&&magic)
      relic(42,1.5,bolt&&(flags.charged??!!(u.charge||b.tiles[p].charge)))
      relic(44,1.6,!!b.awakened&&(wind||crash))
      relic(46,1.75,seal&&(b.triggers??0)>=2)
    }
    if(flags.jump)mul(1.5,'导电')
    if(b.act===2&&bolt&&b.rainRow!==undefined&&Math.floor(p/7)===b.rainRow&&b.tiles[p].charge)mul(1.5,'高压雨线')
    if(u.kind==='bell'&&crash)mul(2,'撞钟')
    if(ally&&b.enemyPhase&&(b.refuge===p||b.sheltered)&&el!=='钟尽')mul(0,'金羽避风')
    if(flags.blast)mul(2.5,'油火爆燃')
    if(ally&&fire&&this.has(0))mul(.8,'碧油葫芦')
    if(ally&&bolt&&this.has(2)&&this.used('风')&&!this.has(12))mul(.5,'乘风翎')
    if(ally&&bolt&&this.has(12))mul(0,'避雷杵')
    if(u.kind==='guard'&&(el==='斩'||wind))add(-4,'重甲')
    if(u.kind==='king'&&warded(b))mul(.2,'护钟阵')
    if(u.kind==='king'&&b.phase2&&(fire||bolt))mul(.75,'烬君抗性')
    if(u.kind==='regent'&&el!=='碎钟'){
      const shields=bells(b).filter(bell=>!bell.stun)
      const levy=Math.floor(value/4)
      if(levy&&shields.length){
        add(-levy*shields.length,'浮钟分担')
        for(const bell of shields)this.hit(bell,levy,'分担')
        if(!u.hp)return
      }
    }
    let amount=Math.round(value)
    if(u.guard>0&&el!=='失血'&&el!=='禁区'&&el!=='钟尽'){
      const taken=Math.min(u.guard,amount);amount-=taken;u.guard-=taken
      if(taken)beats.push({label:'护盾 −'+taken,amount})
    }
    const wasEnemy=hostile(u),removed=Math.min(u.hp,amount)
    u.hp=Math.max(0,u.hp-amount)
    b.effects.push({kind:'hit',p,uid:u.id,element:el,cause:flags.cause,target:u.kind,removed,ally,value:amount,beats,msg:el==='敌袭'&&wasEnemy&&flags.by!==u.id?'借刀':undefined})
    if(!u.hp){
      b.effects.push({kind:'kill',p,uid:u.id,msg:u.kind})
      if(u.kind==='bell'){
        const k=king(b)
        if(k?.hp){b.effects.push({kind:'bell',p,from:p,msg:'浮钟破碎'});this.hit(k,28,'碎钟');this.phase()}
      }
      if(u.kind==='keg'){
        // Burning oil is consumed before adjacent fuel is poured, so a barrel cannot re-ignite itself.
        for(const q of near[p])if(!this.burned.has(q))this.oil(q)
        if(fire||el==='灼烧'||b.tiles[p].fire){
          for(const q of near[p])if(!this.burned.has(q))this.ignite(q,5)
        }else this.oil(p)
      }
    }else if(isBoss(u))this.phase()
    if(b.tiles[p].device==='lantern'&&!['失血','钟尽','禁区','坍塌','分担','碎钟'].includes(el))this.devices.strike(p)
    if(b.tiles[p].device==='kiln'&&fire)this.devices.kindle(p)
  }
  strike(p:number,base:number,el:Element,flags:Parameters<Rules['hit']>[3]={}){
    if(!intact(this.b,p))return
    const u=at(this.b,p)
    if(u)this.hit(u,base,el,flags)
    else if(this.b.tiles[p].device==='lantern')this.devices.strike(p)
    else if(el==='火'&&this.b.tiles[p].device==='kiln')this.devices.kindle(p)
  }
  oil(p:number){this.pour([p])}
  pour(targets:number[]){
    // An area pour is simultaneous. Mark all fuel, then light each connected component once.
    const lit:number[]=[]
    for(const p of targets){
      if(!intact(this.b,p)||this.burned.has(p))continue
      const t=this.b.tiles[p],u=at(this.b,p)
      t.oil=true;if(u)u.oil=true
      this.b.effects.push({kind:'oil',p})
      if(t.fire)lit.push(p)
    }
    for(const p of lit)this.ignite(p,6)
  }
  ignite(p:number,power:number){
    if(!intact(this.b,p)||this.burned.has(p))return
    const b=this.b,t=b.tiles[p],u=at(b,p),blast=!!(t.oil||u?.oil)
    const soaked=!!(u?.wet||t.wet)
    this.burned.add(p)
    t.fire=3;t.oil=false;t.wet=0
    if(u){u.oil=false;u.wet=0}
    b.effects.push({kind:'blast',p,msg:blast?'爆燃':'点燃'})
    if(blast)this.link('油火')
    this.strike(p,power,'火',{blast,soaked})
    if(blast){
      for(const q of near[p]){
        if(b.tiles[q].oil||at(b,q)?.oil)this.ignite(q,power)
      }
    }
  }
  rain(p:number){
    if(!intact(this.b,p))return
    const t=this.b.tiles[p],u=at(this.b,p)
    t.wet=3;t.fire=0
    if(u)u.wet=3
    this.b.effects.push({kind:'buff',p,msg:'潮湿'})
  }
  zap(p:number,power:number,overload=false){
    if(!intact(this.b,p))return
    const b=this.b, visited=new Set([p]), queue:[[number,number],...[number,number][]]=[[p,p]]
    // An arc may cross adjacent bodies and connected wet/charged floor.
    // Conductors can also bridge a single empty cell to another conductor.
    for(let i=0;i<queue.length;i++){
      const [q,from]=queue[i],t=b.tiles[q],u=at(b,q)
      const charged=!!(overload||t.charge||u?.charge)
      const conductor=t.wet>0||t.charge>0||!!(u&&conductive(b,u))
      b.effects.push({kind:'spark',p:q,from})
      t.charge=2;t.trap=0
      if(u&&q!==p){
        // The canopy blocks one arriving secondary arc. Direct strikes still resolve.
        const shield=b.units.find(a=>a.kind==='umbrella'&&a.hp&&a.canopy&&!a.stun&&!a.fear&&hostile(u)&&dist(a.pos,q)<=1)
        if(shield){
          shield.canopy=false;b.intercepts=(b.intercepts||0)+1
          b.effects.push({kind:'buff',p:q,uid:shield.id,msg:'伞断跳电'})
          continue
        }
      }
      if(u){
        if(q!==p)this.link('跳电')
        u.charge=2;this.hit(u,power,'雷',{jump:q!==p,charged})
      }else if(t.device==='lantern')this.devices.strike(q)
      for(const r of near[q]){
        if(visited.has(r)||!intact(b,r))continue
        const a=at(b,r),ground=b.tiles[r]
        if(a||ground.wet||ground.charge||ground.device==='lantern'||q===p&&overload){visited.add(r);queue.push([r,q])}
      }
      if(conductor)for(const v of b.units){
        if(v.hp&&dist(q,v.pos)===2&&!visited.has(v.pos)&&conductive(b,v)){
          visited.add(v.pos);queue.push([v.pos,q])
        }
      }
    }
  }
  stun(u:Unit){
    if(u.hp<=0||u.kind==='keg')return
    u.stun=1;this.b.effects.push({kind:'stun',p:u.pos,uid:u.id})
  }
  mark(p:number,power:number,mode:Rune['mode']='seal'){
    if(!intact(this.b,p))return
    const t=this.b.tiles[p]
    t.rune={power:Math.max(t.rune?.power??0,power),mode}
    this.b.effects.push({kind:'rune',p,value:t.rune.power,msg:mode==='lock'?'锁符':mode==='storm'?'雷符':'篆符'})
  }
  trigger(p:number){
    const b=this.b
    if(!b.tiles[p]?.rune)return
    // Consume first. A local FIFO is drained atomically; no pending callback is ever saved.
    const source=this.player?this:new Rules(b,['符印'])
    const queue=[p],seen=new Set(queue)
    for(let i=0;i<queue.length&&(b.triggers??0)<TRIGGER_LIMIT;i++){
      const q=queue[i],t=b.tiles[q],mark=t.rune
      if(!mark||!intact(b,q))continue
      delete t.rune
      b.triggers=(b.triggers??0)+1
      if(!b.runeGuard&&this.has(24)){b.runeGuard=true;source.shield(penGuard(b)?5:2)}
      b.effects.push({kind:'trigger',p:q,from:p,value:mark.power,msg:'符阵 · '+b.triggers})
      source.link('符阵')
      const u=at(b,q)
      if(mark.mode==='lock'&&u)source.stun(u)
      for(const v of cross(q))source.strike(v,q===v?mark.power:Math.ceil(mark.power/2),'符印')
      if(mark.mode==='storm')source.zap(q,5)
      for(const v of near[q]){
        if(b.tiles[v].rune&&!seen.has(v)){seen.add(v);queue.push(v)}
      }
    }
  }
  enter(u:Unit){
    const b=this.b,p=u.pos,t=b.tiles[p]
    if(!u.hp)return
    if(t.oil)u.oil=true
    if(t.wet)u.wet=t.wet
    if(t.fire){
      if(u.oil){this.burned.delete(p);this.ignite(p,6)}
      else this.hit(u,3,'灼烧')
    }
    if(t.rune&&u.hp>0)this.trigger(p)
    if(t.trap&&u.hp>0)this.zap(p,t.trap)
    else if(t.charge)u.charge=Math.max(u.charge,t.charge)
  }
  move(u:Unit,p:number){
    if(!intact(this.b,p)||!u.hp||at(this.b,p))return false
    const from=u.pos;u.pos=p
    this.b.effects.push({kind:'move',from,p,uid:u.id})
    this.enter(u)
    return true
  }
  swap(a:Unit,z:Unit){
    this.b.exchanged=true
    const x=a.pos,y=z.pos
    a.pos=y;z.pos=x
    this.b.effects.push({kind:'move',p:y,from:x,uid:a.id},{kind:'move',p:x,from:y,uid:z.id})
    this.enter(a);this.enter(z)
  }
  forced(u:Unit,p:number){
    const last=u.pos
    if(!this.move(u,p))return false
    const fixture=this.b.tiles[p].device
    if(fixture==='lantern')this.devices.strike(p)
    if(fixture==='vane')this.devices.spin(p,dir(last,p))
    return true
  }
  push(u:Unit|undefined,d:Dir,n:number,fixed=false){
    if(!u)return
    if(!fixed&&u.kind==='king'&&this.b.phase2)n--
    const path=fixed?[step(u.pos,d),step(u.pos,d,2)]:pushPath(this.b,u.pos,d,n)
    for(const q of path){
      if(!u.hp)break
      const other=at(this.b,q)
      if(!intact(this.b,q)||other){
        this.link('碰撞')
        this.hit(u,6,'推撞');this.stun(u)
        if(other){
          this.hit(other,6,'推撞');this.stun(other)
          if(this.b.tiles[q].device==='vane')this.devices.spin(q,dir(u.pos,q))
        }
        break
      }
      this.forced(u,q)
    }
    this.flush()
  }
  wind(p:number,d:Dir,n:number,damage=0){
    const b=this.b,u=at(b,p),t=b.tiles[p]
    if(!intact(b,p))return p
    const oil=t.oil||u?.oil,fire=t.fire
    b.effects.push({kind:'wind',from:p,p:intact(b,step(p,d))?step(p,d):p})
    if(t.device==='vane')this.devices.spin(p,d)
    let prev=p
    for(const q of pushPath(b,p,d,n)){
      if(!intact(b,q))break
      if(b.tiles[q].device==='vane')this.devices.spin(q,dir(prev,q))
      prev=q
      if(oil)this.oil(q)
      if(fire)this.ignite(q,5)
    }
    if(damage)this.strike(p,damage,'风')
    this.push(u,d,n)
    this.flush()
    return u?.pos??p
  }
  nearest(p:number,exclude?:Unit){
    return this.b.units.filter(u=>hostile(u)&&u!==exclude).sort((a,z)=>dist(p,a.pos)-dist(p,z.pos))[0]
  }
  pulse(p:number,n:number,damage=0){
    for(const d of axes){
      const q=step(p,d)
      if(inside(q))this.wind(q,d,n,damage)
    }
  }
}
