/** Supplemental route proof. A fresh campaign every time. No legal hand,
 * tile, RNG, card pool, combat or hero stat is ever edited. We only constrain
 * the action choices of this tester. Environment/enemy effects are counted. */
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {start,newSave,perform,def,STEP,preview,aftermath,legal,hero,hostile,dist,king,won,cost,plus,exportReel,importReel,share,Reel,type Battle,type Command,type Run} from '../../src/sim'
import {advancePolicy} from './policy'
const [name='no-thunder',n='512',offset='560001',parts='2',worker]=process.argv.slice(2)
assert.match(name,/^[a-zA-Z0-9_-]+$/)
const base='reports/v1.0/'+name+'/'
const official=JSON.parse(readFileSync('reports/v1.0/final-rules.json','utf8'))
const digest=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex')
for(const [f,d] of Object.entries(official.files))assert.equal(digest(readFileSync(f)),d)
const groups=[
 {key:'wind',role:0,name:'风系',special:[0,1,5,9,34,42,50,59,72,76],extra:[]},
 {key:'push',role:0,name:'推撞',special:[4,6,8,10,27,31,46,51,52,53,73],extra:[0,1,5,9,59,72,76]},
 {key:'oil',role:1,name:'火油',special:[12,13,14,16,17,18,19,20,22,23,41,44,48,54,57,74,77,79,82],extra:[0,1,15]},
 {key:'rune',role:2,name:'符印',special:[60,61,62,63,64,65,67,69,70,71],extra:[0,1,8,10]}
]
type Rule=typeof groups[number]
const universal=[3,4,32,36,37,38,39,40,43,45,49,78,81]
function allowed(rule:Rule,code:number){
 const id=code%100
 return !def(code).tags.includes('雷')&&(rule.special.includes(id)||rule.extra.includes(id)||universal.includes(id))
}
function value(rule:Rule,code:number){
 if(!allowed(rule,code))return -1
 const id=code%100
 const star=rule.special.includes(id)
 return (star?9:0)+def(code).rarity*3-def(code).cost+(plus(code)?3:0)+
  ([0,4,10,12,13,17,32,40,46,52,59,62,63,69,72].includes(id)?6:0)
}
function rank(rule:Rule,arr:number[],up=false){
 return [...arr.keys()].filter(i=>allowed(rule,arr[i])&&(!up||!plus(arr[i])))
   .sort((i,j)=>value(rule,arr[j])-value(rule,arr[i]))[0]
}
function battle(rule:Rule,b:Battle):Command{
 if(b.meter===100&&!b.surge)return ['surge']
 const now=aftermath(b),body=hero(b),targets=b.units.filter(hostile),boss=king(b)
 const seen=new Set<number>()
 let best=.04,choice:Command=['end']
 for(const i of [...b.hand.keys(),STEP]){
   const step=i===STEP,code=step?STEP:b.hand[i]
   if(seen.has(code)||!step&&!allowed(rule,code))continue
   seen.add(code)
   const c=def(step?1:code),price=step?1:cost(b,code)
   if(price>b.energy)continue
   for(const pos of legal(b,i)){
      if(['wind','empty','any'].includes(c.aim)&&!b.tiles[pos].oil&&!targets.some(x=>dist(x.pos,pos)<=2))continue
      const a=preview(b,i,pos)!,h=hero(a)
      if(!h.hp)continue
      if(won(a))return ['play',i,pos,0]
      const next=aftermath(a)
      if(next.endHP<=0&&!a.energy&&!a.hand.some(x=>allowed(rule,x)&&!cost(a,x)))continue
      let score=0
      for(const unit of targets){
        const t=a.units.find(x=>x.id===unit.id)!
        const damage=(fx:typeof next.events)=>fx.filter(e=>e.kind==='hit'&&e.uid===unit.id).reduce((q,e)=>q+(e.removed??0),0)
        const hit=damage(next.events)
        const harm=unit.hp-t.hp+Math.min(hit,t.hp)*.8-Math.min(unit.hp,damage(now.events))*.52
        score+=harm*(unit===boss?1.8:unit.kind==='bell'?1.1:1)+(unit.guard-t.guard)*.45
        if(!t.hp||hit>=t.hp)score+=5
        else{
           if(t.oil&&!unit.oil)score+=a.hand.some(x=>allowed(rule,x)&&def(x).tags.includes('火')&&cost(a,x)<=a.energy)?10:1
           if(t.stun&&!unit.stun)score+=3
        }
      }
      const low=h.hp<=17
      const tools=a.hand.filter(x=>allowed(rule,x)&&cost(a,x)<=a.energy)
      if(a.nextAmp>b.nextAmp&&tools.length)score+=7
      if(code%100===4&&now.take)score+=Math.min(14,now.take*.68)
      score+=(next.endHP-now.endHP)*(low?4:2.4)+(h.hp-body.hp)*1.2
      score+=(a.hand.length-b.hand.length+(step?0:1))*1.35+(a.energy-b.energy+price)*4.2+(a.meter-b.meter)*.12
      score=score/(price+.95)*(rule.special.includes(code%100)?1.08:1)
      if(score>best){best=score;choice=['play',i,pos,0]}
   }
 }
 return choice
}
function pick(rule:Rule,r:Run,hard:boolean):Command{
 if(r.stage==='battle')return battle(rule,r.battle!)
 if(r.stage==='rest'&&!r.restAction){
   if(r.max-r.hp>=9)return ['heal']
   const discard=r.deck.findIndex(c=>!allowed(rule,c)&&def(c).rarity===0)
   if(discard>=0&&r.deck.length>5)return ['thin',discard]
   const upgrade=rank(rule,r.deck,true)
   return upgrade==null?['leave']:['upgrade',upgrade]
 }
 if(r.stage==='pick'){
   const i=rank(rule,r.options)
   return i!=null&&value(rule,r.options[i])>=4?['take',i]:['skip']
 }
 return advancePolicy(r,'navigator',hard,{rng:r.seed},false)
}
function trial(rule:Rule,seed:number,hard:boolean,proof=false){
 const s=newSave()
 assert.ok(start(s,rule.role,seed))
 const r=s.game!,entry=r.entry!
 assert.ok(!entry.pity&&!entry.contracts&&!entry.upgrades.length)
 let act=1,played=0,thunder=0,elemental=0
 const steps=[0,0,0],used=[0,0,0],onBoss=[0,0,0],bossAt=[0,0,0],turns=[0,0,0]
 const ledger:Record<number,number>={}
 for(let j=0;j<1300&&r.stage!=='victory'&&r.stage!=='defeat';j++){
    act=r.act!
    const k=act-1,q=pick(rule,r,hard)
    const current=r.stage==='battle',big=current&&r.battle!.node===10
    if(big&&!bossAt[k])bossAt[k]=j
    if(q[0]==='play'&&q[1]!==STEP){
       const code=r.battle!.hand[q[1]!]
       assert.ok(allowed(rule,code))
       assert.equal(q[3],0)
       if(def(code).tags.includes('雷'))thunder++
       if(rule.special.includes(code%100)){used[k]++;if(big)onBoss[k]++}
       ledger[code]=(ledger[code]||0)+1;played++;steps[k]++
    }
    assert.ok(perform(s,q))
    if(current){
       elemental+=r.battle!.effects.filter(e=>e.element==='雷'&&e.kind==='hit'&&!e.ally&&e.target!=='keg'&&e.removed).length
       if(big)turns[k]=r.battle!.turn
    }
 }
 assert.ok(['victory','defeat'].includes(r.stage))
 assert.equal(thunder,0);assert.equal(r.stats.perfect,0)
 const win=r.stage==='victory'
 const row={key:rule.key,seed,role:rule.role,hard,win,bosses:r.stats.bosses??0,act,node:r.path.at(-1),hp:r.hp,played,steps,used,onBoss,bossAt,turns,actions:r.actions!.length,thunder,elemental}
 if(proof){
   const tag=rule.key+'-'+(hard?'risk':'steady')
   const data=exportReel({entry,actions:r.actions!})
   const q=new Reel(importReel(data)!)
   assert.equal(q.rooms.length,18)
   const end=q.seek(q.length).game!
   assert.equal(end.stage,'victory')
   assert.equal(end.stats.bosses,3)
   assert.equal(end.hp,r.hp)
   assert.deepEqual(q.rooms.filter((_,i)=>i%6===5),bossAt)
   const file=tag+'.json'
   writeFileSync(base+file,data)
   return {row,detail:{file,code:share(entry),sha256:digest(data),ledger}}
 }
 return {row}
}
type Row=ReturnType<typeof trial>['row']
const seed=(i:number)=>(Math.imul(i+(+offset),0x9e3779b1)+0x5f356495)>>>0
if(worker!=null){
 for(let k=+worker;k<+n;k+=+parts){
   const out=[]
   for(const rule of groups)for(const hard of [false,true])out.push(trial(rule,seed(k),hard).row)
   writeFileSync(base+'part-'+worker+'.jsonl',out.map(r=>JSON.stringify(r)).join('\n')+'\n',{flag:'a'})
   if(k%(+parts*32)===0)console.log(k,out.map(r=>r.bosses).join(''))
 }
}else{
 if(existsSync(base))throw Error('New directory required')
 mkdirSync(base,{recursive:true})
 const requested={groups,universal,n:+n,offset:+offset,created:new Date().toISOString(),policy:digest(readFileSync('scripts/v1/no-thunder.ts'))}
 writeFileSync(base+'inputs.json',JSON.stringify(requested,null,2))
 const seeds=Array.from({length:+n},(_,i)=>seed(i))
 const used=new Set(Array.from({length:official.n},(_,i)=>(Math.imul(i+official.offset,0x9e3779b1)+0x5f356495)>>>0))
 assert.equal(seeds.filter(s=>used.has(s)).length,0)
 const files=Array.from({length:+parts},(_,i)=>base+'part-'+i+'.jsonl')
 await Promise.all(files.map((_,i)=>new Promise<void>((ok,no)=>{
    const p=spawn(process.execPath,['--import','tsx','scripts/v1/no-thunder.ts',name,n,offset,parts,String(i)],{windowsHide:true,stdio:'inherit'})
    p.once('exit',code=>code?no(Error('Child '+i)):ok())
 })))
 const rows:Row[]=files.flatMap(f=>readFileSync(f,'utf8').trim().split('\n').map(t=>JSON.parse(t)))
 assert.equal(rows.length,+n*8)
 const results=[]
 for(const rule of groups)for(const hard of [false,true]){
   const test=rows.filter(x=>x.key===rule.key&&x.hard===hard)
   assert.equal(new Set(test.map(x=>x.seed)).size,+n)
   assert.equal(test.filter(q=>q.thunder).length,0)
   const wins=test.filter(q=>q.win)
   const score=(x:Row)=>1000*Number(!x.elemental)+100*Math.min(...x.onBoss)+10*avg(x.onBoss)+10*avg(x.used)/avg(x.steps)+x.hp/20
   const best=wins.slice().sort((a,b)=>score(b)-score(a))[0]
   const detail=best?trial(rule,best.seed,hard,true).detail:null
   const rec={name:rule.name,key:rule.key,hard,n:test.length,wins:wins.length,clears:[1,2,3].map(a=>test.filter(q=>q.bosses>=a).length),zeroThunder:wins.filter(q=>!q.elemental).length,best,detail}
   results.push(rec)
   console.log(rule.key,hard,rec.wins,rec.clears,rec.zeroThunder,detail?.code)
 }
 writeFileSync(base+'outcomes.json',JSON.stringify({games:rows.length,results},null,2))
}
function avg(q:number[]){return q.reduce((n,x)=>n+x,0)/q.length}
