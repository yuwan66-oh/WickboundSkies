import {strict as check} from 'node:assert'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {newSave,start,perform,openChest,skip,take,trade,bank,rest,bankValue,redraw,crossAct,act,encode,decode,
 encounter,hero,intact,forecast,hostile,aftermath,preview,legal,cast,surge,endTurn,def,STEP,won,Rules,
 cells,rand,shuffled,TRIGGER_LIMIT,classes,cards,relics,type Save,type Battle,type Command} from '../../src/sim'
import {advancePolicy} from '../v1/policy'
import {choices,chooseTale,devices,deviceNames,deviceLimit,taleId} from '../../src/sim'

const [title='stress',size='120000',salt='720321']=process.argv.slice(2)
const path='reports/v'+JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)
mkdirSync(path,{recursive:true})
const file=path+'/'+title+'.json'
if(existsSync(file))throw Error('已有同名记录')
const target=Number(size),begin=Date.now(),rng={rng:Number(salt)>>>0}
const random=(n:number)=>Math.floor(rand(rng)*n)
const one=<T,>(a:T[])=>a[random(a.length)]
const unique=new Set<string>(),codes=new Set<number>(),treasures=new Set<number>()
const v={
  target,salt:rng.rng,states:0,duplicateSkipped:0,playPredictions:0,endPredictions:0,afterPlayProjections:0,
  actualHits:0,actualRemoved:0,harmBeforeCap:0,fullyBlocked:0,energyChecks:0,maxEnergy:0,maxHand:0,
  terminalStops:0,uniqueCards:0,uniqueRelics:0,triggers:0,maxChain:0,fullBoards:0,roundTrips:0,
  bellBreaks:0,mirrorTurns:0,rain:0,broken:0,castsWithPerfect:0,maxEvents:0,drawLoops:0,
  devices:{lantern:0,kiln:0,vane:0},statesWithDevices:0,maxVanes:0,fullVanes:0,tiers:Array<number>(11).fill(0),tales:Array<number>(8).fill(0),
  blocks:{tale:0,chest:0,pick:0,redraw:0,exchange:0,cross:0,bank:0,tea:0,endAction:0,locked:0},
  buckets:{random:0,tactical:0,circuit:0,fuses:0,terrain:0,machines:0},
  acts:[0,0,0],roles:[0,0,0],campaigns:0,completed:0,actualMs:0,errors:0,passed:false
}
let active:unknown
const log=()=>{v.uniqueCards=codes.size;v.uniqueRelics=treasures.size;v.actualMs=Date.now()-begin;writeFileSync(file,JSON.stringify(v,null,2))}
const contents=(b:Battle)=>b.hand.concat(b.spent,b.discard,b.out,b.draw).sort((a,b)=>a-b).join(',')
const same=(a:unknown,b:unknown,note:string)=>{if(JSON.stringify(a)!==JSON.stringify(b))check.deepEqual(a,b,note)}
function board(b:Battle){
 const positions=new Set<number>()
 check.equal(b.tiles.length,49)
 for(const t of b.tiles){
   if(t.device)check.ok(!t.gone&&deviceNames[t.device])
   if(t.heat!=null)check.ok(t.device==='kiln'&&Number.isInteger(t.heat)&&t.heat>=0&&t.heat<=2)
 }
 for(const u of b.units){
   check.ok(Number.isSafeInteger(u.hp)&&u.hp>=0&&u.hp<=u.max&&Number.isSafeInteger(u.guard)&&u.guard>=0)
   if(!u.hp)continue
   check.ok(intact(b,u.pos),'站在缺格')
   check.ok(!positions.has(u.pos),'重叠占格')
   positions.add(u.pos)
 }
 check.ok(!b.enemyPhase&&Number.isInteger(b.energy)&&b.energy>=0&&b.hand.length<=9&&b.meter<=100&&b.meter>=0)
 for(const w of b.warnings)check.ok(w.cells.every(p=>p>=0&&p<49&&Number.isInteger(p)))
 v.maxEnergy=Math.max(v.maxEnergy,b.energy)
 v.maxHand=Math.max(v.maxHand,b.hand.length)
 if(!hero(b).hp||won(b)){
   const before=JSON.stringify(b)
   check.equal(cast(b,STEP,hero(b).pos),false);check.equal(surge(b),false);check.equal(endTurn(b),false)
   check.equal(JSON.stringify(b),before)
   v.terminalStops++
 }
}
function diff(before:Battle,after:Battle){
 board(after)
 check.equal(contents(before),contents(after),'牌总量变化')
 const hp=new Map(before.units.map(u=>[u.id,u.hp]))
 let triggered=0
 const vanes=new Set<number>(),lamps=new Set<number>()
 for(const e of after.effects){
   if(e.kind==='hit'){
     const amount=e.value!,removed=e.removed!
     check.ok(Number.isSafeInteger(amount)&&amount>=0&&Number.isSafeInteger(removed)&&removed>=0&&removed<=amount)
     if(hp.has(e.uid!)){
       const start=hp.get(e.uid!)!
       check.equal(removed,Math.min(start,amount),'溢伤结算')
       hp.set(e.uid!,start-removed)
     }
     v.actualRemoved+=removed;v.harmBeforeCap+=amount;v.actualHits++
     if(!amount)v.fullyBlocked++
   }
   if(e.kind==='heal')hp.set(hero(before).id,hp.get(hero(before).id)!+e.value!)
   if(e.kind==='device'){
     v.devices[e.device!]++
     if(e.device==='lantern'){check.ok(!lamps.has(e.p),'一次性雷灯被重复消费');lamps.add(e.p)}
     if(e.device==='vane'){
       if(after.effects[0]?.kind==='cast')check.ok(!vanes.has(e.p),'同一张牌重复驱动一面幡')
       vanes.add(e.p)
     }
   }
   if(e.kind==='trigger')triggered++
   if(e.kind==='fall')v.broken++
   if(e.kind==='rainline')v.rain++
   if(e.kind==='mirror')v.mirrorTurns++
   if(e.kind==='bell')v.bellBreaks++
 }
 for(const [id,expected] of hp)check.equal(after.units.find(u=>u.id===id)?.hp??0,expected,'逐击实扣汇总 '+id)
 check.ok(vanes.size<=deviceLimit)
 v.maxVanes=Math.max(v.maxVanes,vanes.size)
 check.ok(triggered<=TRIGGER_LIMIT)
 check.equal(triggered,after.triggers??0)
 v.triggers+=triggered;v.maxChain=Math.max(v.maxChain,triggered)
 v.maxEvents=Math.max(v.maxEvents,after.effects.length)
}
function propose(b:Battle):Command{
 for(const index of shuffled(rng,[...b.hand.keys(),STEP])){
   const cells=legal(b,index)
   if(cells.length)return ['play',index,one(cells),Number(index!==STEP&&!!def(b.hand[index]).timed&&random(2))]
 }
 return ['end']
}
function runCheck(b:Battle,kind:keyof typeof v.buckets,proposal?:Command){
 const raw=JSON.stringify({...b,effects:[]})
 const digest=createHash('sha256').update(raw).digest('base64')
 if(unique.has(digest)){v.duplicateSkipped++;return}
 unique.add(digest)
 const chosen=proposal?.[0]==='play'?proposal:propose(b)
 active={kind,index:v.states,chosen,board:JSON.parse(raw)}
 board(b)
 const next=aftermath(b),z=JSON.parse(raw) as Battle
 check.equal(endTurn(z),true)
 check.equal(next.endHP,hero(z).hp)
 check.equal(next.take,Math.max(0,hero(b).hp-hero(z).hp))
 same(next.events,z.effects,'敌方行动与预测不符')
 diff(b,z);v.endPredictions++
 if(!won(z)&&hero(z).hp)check.ok([2,3].includes(z.energy)&&z.turn===b.turn+1)
 if(chosen[0]==='play'){
    const i=chosen[1]!,p=chosen[2]!,perfect=!!chosen[3]
    const a=preview(b,i,p,perfect)!
    check.ok(a)
    const f=forecast(b,a),c=JSON.parse(raw) as Battle
    check.ok(cast(c,i,p,perfect))
    same(a,c,'出牌预测有差异')
    const h=hero(c)
    check.equal(f.postHP,h.hp)
    check.equal(f.self,c.effects.reduce((s,e)=>s+(e.kind==='hit'&&e.ally?e.value!:0),0))
    let total=0,removed=0
    for(const enemy of b.units.filter(hostile)){
      const victim=c.units.find(u=>u.id===enemy.id)!
      const hits=c.effects.filter(e=>e.kind==='hit'&&e.uid===enemy.id)
      const damage=hits.reduce((n,e)=>n+e.value!,0)
      const projected=f.hits.find(x=>x.uid===enemy.id)
      check.equal(projected?.after??enemy.hp,victim.hp)
      check.equal(projected?.amount??0,damage)
      total+=damage;removed+=enemy.hp-victim.hp
    }
    check.equal(f.damage,total);check.equal(f.removed,removed)
    const card=i===STEP?null:b.hand[i]
    if(card!=null)codes.add(card)
    const spent=card==null?1:Math.max(0,def(card).cost-Number(b.surge))
    const refund=c.effects.reduce((n,e)=>n+(e.kind==='energy'?e.value!:0),0)
    check.equal(c.energy,b.energy-spent+refund,'灵火账目不平')
    v.energyChecks++
    if(perfect)v.castsWithPerfect++
    diff(b,c)
    if(h.hp&&!won(c)){check.ok(endTurn(c));board(c)}
    check.equal(f.endHP,hero(c).hp,'出牌后的本轮末体力不同')
    v.afterPlayProjections++;v.playPredictions++
 }
 check.equal(JSON.stringify({...b,effects:[]}),raw,'预览污染原局')
 for(const i of b.relics)treasures.add(i)
 if(b.tiles.some(t=>t.device))v.statesWithDevices++
 v.tiers[b.tier??0]++
 v.buckets[kind]++;v.acts[b.act!-1]++;v.roles[b.role]++;v.states++
 if(v.states%5000===0){log();console.log(v.states,v.playPredictions,v.maxChain,v.actualMs)}
}
function survive(s:Save){
 const bytes=encode(s),copy=decode(bytes)
 check.ok(copy,'读回失败');check.equal(encode(copy),bytes)
 if(copy.game?.battle)check.deepEqual(copy.game.battle.effects,[])
 v.roundTrips++
}
function blocked(s:Save,key:keyof typeof v.blocks,repeat:()=>unknown){
 const snap=encode(s);check.ok(!repeat(),key+' 可重复')
 check.equal(encode(s),snap,key+' 错误操作改变了状态')
 v.blocks[key]++
}
function campaigns(n:number,randomized:boolean){
 while(v.states<n){
   const s=newSave(),bot={rng:rng.rng},id=v.campaigns++,hard=!!(id%2)
   s.contracts=one([0,1,2,4,8,3,5,6,9,10,12])
   s.profile.pity=random(20)
   s.profile.clears=1;s.tier=id%11
   if(id%4===2)s.profile.upgrades=[0,2,3,7,8,9,11,14]
   check.ok(start(s,id%3,random(0xffffffff)))
   const r=s.game!
   for(let step=0;step<1100&&v.states<n;step++){
     active={kind:'campaign',id,step,entry:r.entry,stage:r.stage,actions:r.actions}
     if(['victory','defeat'].includes(r.stage)){
       if(r.stage==='victory'){
         v.completed++;const due=bankValue(r),was=s.profile.gold
         check.equal(bank(s),due);check.equal(s.profile.gold,was+due)
       }
       blocked(s,'bank',()=>bank(s));blocked(s,'endAction',()=>act(s,'end'));survive(s);break
     }
     let c=advancePolicy(r,randomized?'random':id%3===0?'navigator':'tactician',hard,bot,true)
     if(r.stage==='tale'&&r.taleChoice===undefined){
       const options=choices(r).flatMap((choice,i)=>choice.blocked?[]:[i])
       if(options.length)c=['tale',one(options)]
     }
     if(r.stage==='battle'){
       const b=r.battle!
       if(randomized)c=b.meter===100&&!b.surge?['surge']:random(8)?propose(b):['end']
       runCheck(b,randomized?'random':'tactical',c)
       if(v.states%7===0)survive(s)
     }
     if(r.locked&&r.stage!=='battle')blocked(s,'locked',()=>bank(s))
     if(r.stage==='pick'&&s.profile.upgrades.includes(9)&&!r.insight&&random(3)===0)c=['redraw']
     if(r.stage==='pick'&&random(14)===0)c=['skip']
     if(r.stage==='chest'&&r.pot&&!r.locked&&random(6)===0){
       const due=bankValue(r),before=s.profile.gold
       check.equal(bank(s),due);check.equal(s.profile.gold,before+due)
       blocked(s,'bank',()=>bank(s))
     }
     const old=r.stage,remaining=r.picks
     check.ok(perform(s,c),JSON.stringify(c))
     if(old==='battle'&&r.stage!=='battle')blocked(s,'endAction',()=>act(s,'end'))
     if(c[0]==='tale'){
       v.tales[taleId(r)]++;blocked(s,'tale',()=>chooseTale(s,c[1]!));blocked(s,'tale',()=>chooseTale(s,1-c[1]!));survive(s)
     }
     if(c[0]==='open'){blocked(s,'chest',()=>openChest(s));survive(s)}
     if(c[0]==='redraw')blocked(s,'redraw',()=>redraw(s))
     if(c[0]==='take'||c[0]==='skip'){
       check.equal(r.picks,remaining-1)
       if(!r.picks){blocked(s,'pick',()=>take(s,0));blocked(s,'pick',()=>skip(s))}
     }
     if(['heal','thin','upgrade'].includes(c[0]))blocked(s,'tea',()=>rest(s,'heal'))
     if(['draw','buy','swap'].includes(c[0]))blocked(s,'exchange',()=>trade(s,'draw'))
     if(c[0]==='cross')blocked(s,'cross',()=>crossAct(s,true))
     if(step===1099)throw Error('旅程没有收束')
   }
 }
}
function hazards(n:number){
 const refill=[15,37,39,41,42,43,48,49,50,78,115,137,139,141,142,143,148,149,150,178]
 const ids=cards.flatMap((_,i)=>[i,100+i])
 let i=0
 while(v.states<n){
   const type=i%4,s=newSave();s.profile.clears=2;s.tier=random(11)
   start(s,Math.floor(i/3)%3,random(0xffffffff))
   const r=s.game!
   r.act=1+Math.floor(i/9)%3;r.lands=r.act-1
   r.relics=shuffled(rng,relics.map((_,i)=>i)).slice(0,i%7===0?relics.length:3+random(17))
   r.meter=100
   r.deck=Array.from({length:25},()=>one(type===0?refill:ids))
   const b=encounter(r,'boss',10,[0,1,2],6)
   const k=one(b.units.filter(hostile))
   const magic=new Rules(b,['符印'])
   if(type===0){
     check.ok(surge(b))
     const limit=b.draw.length+b.hand.length
     for(let k=0;k<limit+3&&v.states<n;k++){
       if(won(b)||!hero(b).hp)break
       const cmd=propose(b)
       runCheck(b,'circuit',cmd)
       if(cmd[0]!=='play')break
       const spent=b.spent.length+b.out.length+Number(b.stepped)
       check.ok(cast(b,cmd[1]!,cmd[2]!,!!cmd[3]))
       check.equal(b.spent.length+b.out.length+Number(b.stepped),spent+1)
       check.ok(k<limit+1,'弃抽循环超出卡池与踏步上限')
       v.drawLoops++
     }
   }else if(type===1){
     for(const p of cells)if(intact(b,p))magic.mark(p,1+random(10),one<'seal'|'lock'|'storm'>(['seal','lock','storm']))
     b.effects=[]
     b.hand[0]=63
     runCheck(b,'fuses',['play',0,k.pos,0])
     const z=preview(b,0,k.pos)!
     if(b.act!==3){check.equal(z.triggers,49);v.fullBoards++}
   }else if(type===3){
     for(const p of cells)if(intact(b,p)){
       const t=b.tiles[p]
       t.device=i%12===3?'vane':one(devices)
       if(t.device==='kiln')t.heat=random(3)
       t.wet=random(2);t.oil=!!random(2)
       if(!random(2))magic.mark(p,2+random(5),random(2)?'lock':'storm')
     }
     const id=[84,85,86,87,88,89,90,91,92,17,0,73,55,2,65,47,30][Math.floor(i/4)%17]
     b.hand[0]=id+random(2)*100
     if(b.tiles.every(t=>t.device==='vane'||t.gone))v.fullVanes++
     b.effects=[]
     const targets=legal(b,0)
     runCheck(b,'machines',targets.length?['play',0,one(targets),Number(!!def(id).timed)]:undefined)
   }else{
     b.hand[0]=ids[Math.floor(i/4)%ids.length]
     for(const p of cells){
       const t=b.tiles[p];if(t.gone)continue
       t.oil=!!random(2);t.wet=random(4);t.charge=random(4)
       if(p%4===0)t.trap=6
       if(random(5)===0)magic.mark(p,4+random(10))
     }
     b.effects=[]
     const cellsOK=legal(b,0)
     runCheck(b,'terrain',cellsOK.length?['play',0,one(cellsOK),Number(!!def(b.hand[0]).timed)]:undefined)
   }
   i++
 }
}
try{
 campaigns(Math.floor(target*.35),true)
 campaigns(Math.floor(target*.7),false)
 hazards(target)
 check.equal(unique.size,target)
 if(target>=100000){
   check.equal(codes.size,186)
   check.equal(treasures.size,48)
   check.ok(v.fullVanes>0&&v.maxVanes>=2&&v.tiers.every(n=>n>0)&&v.tales.every(n=>n>0))
   check.ok(Object.values(v.devices).every(n=>n>0))
   check.ok(Object.values(v.blocks).every(n=>n>0))
   check.ok(v.fullBoards&&v.maxChain===49&&v.bellBreaks&&v.mirrorTurns&&v.rain&&v.broken)
 }
 v.passed=true
}catch(e){
 v.errors++;writeFileSync(file.replace('.json','-fault.json'),JSON.stringify({active,error:String(e)},null,2));throw e
}finally{log();console.log(v)}
