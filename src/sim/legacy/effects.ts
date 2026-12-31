import {axes, cells, dist, inside, near, shuffled, step, type Dir} from './grid'
import {relics, type Tag} from './catalog'
import {at, chainAmp, conductive, has, hero, hostile, king, spawn, warded, type Battle, type Beat, type Element, type Unit} from './model'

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
    return removed.length
  }
  link(key:string){
    const b=this.b
    if(!this.player||b.reactions.includes(key))return
    b.reactions.push(key);b.chain++
    if(!b.surge)b.meter=Math.min(100,b.meter+4)
  }
  phase(){
    const b=this.b,k=king(b)
    if(!k||k.hp<=0||b.phase2||k.hp>k.max/2)return
    b.phase2=true;b.shrinkStart=b.turn+1
    b.effects.push({kind:'phase',p:k.pos,msg:'残阳 · 钟鸣四野'})
    this.summon()
  }
  summon(){
    const b=this.b,k=king(b)
    if(!k||!k.hp||b.units.filter(hostile).length>=6)return
    const dst=cells.filter(p=>!at(b,p)&&!b.tiles[p].fire).sort((a,z)=>dist(a,k.pos)-dist(z,k.pos))[0]
    if(dst!=null){const u=spawn(b,b.phase2?'wolf':'fox',dst,b.phase2?20:12);b.effects.push({kind:'summon',uid:u.id,p:dst})}
  }
  hit(u:Unit|undefined,base:number,el:Element,flags:{blast?:boolean;jump?:boolean;by?:number;scale?:number;cause?:string}={}){
    if(!u||u.hp<=0||base<=0)return
    const b=this.b, p=u.pos, ally=u.kind==='hero', oily=u.oil||b.tiles[p].oil
    const empowered=this.player&&!ally&&!['灼烧','禁区','钟尽','失血','敌袭'].includes(el)
    const fire=el==='火',bolt=el==='雷',wind=el==='风',crash=el==='推撞',magic=fire||bolt||wind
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
      if(crash)mul(this.smash,'崩山')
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
    }
    if(flags.jump)mul(1.5,'导电')
    if(flags.blast)mul(2.5,'油火爆燃')
    if(ally&&bolt&&this.has(12))mul(0,'避雷杵')
    if(u.kind==='guard'&&(el==='斩'||wind))add(-4,'重甲')
    if(u.kind==='king'&&warded(b))mul(.2,'护钟阵')
    if(u.kind==='king'&&b.phase2&&(fire||bolt))mul(.75,'烬君抗性')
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
      if(u.kind==='keg'){
        // Burning oil is consumed before adjacent fuel is poured, so a barrel cannot re-ignite itself.
        for(const q of near[p])if(!this.burned.has(q))this.oil(q)
        if(fire||el==='灼烧'||b.tiles[p].fire){
          for(const q of near[p])if(!this.burned.has(q))this.ignite(q,5)
        }else this.oil(p)
      }
    }else if(u.kind==='king')this.phase()
  }
  oil(p:number){this.pour([p])}
  pour(targets:number[]){
    // An area pour is simultaneous. Mark all fuel, then light each connected component once.
    const lit:number[]=[]
    for(const p of targets){
      if(!inside(p)||this.burned.has(p))continue
      const t=this.b.tiles[p],u=at(this.b,p)
      t.oil=true;if(u)u.oil=true
      this.b.effects.push({kind:'oil',p})
      if(t.fire)lit.push(p)
    }
    for(const p of lit)this.ignite(p,6)
  }
  ignite(p:number,power:number){
    if(!inside(p)||this.burned.has(p))return
    const b=this.b,t=b.tiles[p],u=at(b,p),blast=!!(t.oil||u?.oil)
    this.burned.add(p)
    t.fire=3;t.oil=false;t.wet=0
    if(u){u.oil=false;u.wet=0}
    b.effects.push({kind:'blast',p,msg:blast?'爆燃':'点燃'})
    if(blast)this.link('油火')
    this.hit(u,power,'火',{blast})
    if(blast){
      for(const q of near[p]){
        if(b.tiles[q].oil||at(b,q)?.oil)this.ignite(q,power)
      }
    }
  }
  rain(p:number){
    const t=this.b.tiles[p],u=at(this.b,p)
    t.wet=3;t.fire=0
    if(u)u.wet=3
    this.b.effects.push({kind:'buff',p,msg:'潮湿'})
  }
  zap(p:number,power:number){
    if(!inside(p))return
    const b=this.b, visited=new Set([p]), queue:[[number,number],...[number,number][]]=[[p,p]]
    // An arc may cross adjacent bodies and connected wet/charged floor.
    // Conductors can also bridge a single empty cell to another conductor.
    for(let i=0;i<queue.length;i++){
      const [q,from]=queue[i],t=b.tiles[q],u=at(b,q)
      const conductor=t.wet>0||t.charge>0||!!(u&&conductive(b,u))
      b.effects.push({kind:'spark',p:q,from})
      t.charge=2;t.trap=0
      if(u){
        if(q!==p)this.link('跳电')
        u.charge=2;this.hit(u,power,'雷',{jump:q!==p})
      }
      for(const r of near[q]){
        if(visited.has(r))continue
        const a=at(b,r),ground=b.tiles[r]
        if(a||ground.wet||ground.charge){visited.add(r);queue.push([r,q])}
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
  enter(u:Unit){
    const b=this.b,p=u.pos,t=b.tiles[p]
    if(t.oil)u.oil=true
    if(t.wet)u.wet=t.wet
    if(t.fire){
      if(u.oil){this.burned.delete(p);this.ignite(p,6)}
      else this.hit(u,3,'灼烧')
    }
    if(t.trap&&u.hp>0)this.zap(p,t.trap)
    else if(t.charge)u.charge=Math.max(u.charge,t.charge)
  }
  move(u:Unit,p:number){
    if(!inside(p)||!u.hp||at(this.b,p))return false
    const from=u.pos;u.pos=p
    this.b.effects.push({kind:'move',from,p,uid:u.id})
    this.enter(u)
    return true
  }
  swap(a:Unit,z:Unit){
    const x=a.pos,y=z.pos
    a.pos=y;z.pos=x
    this.b.effects.push({kind:'move',p:y,from:x,uid:a.id},{kind:'move',p:x,from:y,uid:z.id})
    this.enter(a);this.enter(z)
  }
  push(u:Unit|undefined,d:Dir,n:number){
    if(!u)return
    if(u.kind==='king'&&this.b.phase2)n--
    for(let i=0;i<n&&u.hp;i++){
      const q=step(u.pos,d),other=at(this.b,q)
      if(q<0||other){
        this.link('碰撞')
        this.hit(u,6,'推撞');this.stun(u)
        if(other){this.hit(other,6,'推撞');this.stun(other)}
        break
      }
      this.move(u,q)
    }
  }
  wind(p:number,d:Dir,n:number,damage=0){
    const b=this.b,u=at(b,p),t=b.tiles[p]
    const oil=t.oil||u?.oil,fire=t.fire
    b.effects.push({kind:'wind',from:p,p:step(p,d)<0?p:step(p,d)})
    for(let i=1;i<=n;i++){
      const q=step(p,d,i)
      if(q<0)break
      if(oil)this.oil(q)
      if(fire)this.ignite(q,5)
    }
    if(damage)this.hit(u,damage,'风')
    this.push(u,d,n)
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
