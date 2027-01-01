import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {court,courts,survey} from '../../src/view/field'
import {signatures,highlight,prior} from '../../src/view/director'
import {
  hero,won,begin,newSave,perform,verifiedBackup,encode,STEP,label,def,legal,preview,iso,
  type Battle,type Command,type Save,type Recording
} from '../../src/sim'
import {tour} from '../v11/route'

export const modes=['idle','drag','danger','elements','ultimate'] as const
export const extras=['rainfront','fall','refuge','patterns','step','vision','hover','elite','vane','kiln','lantern','traps','sigils','edge','storm','conduction'] as const
export const primary=courts.flatMap(c=>modes.map(m=>c.key+'-'+m))
export const folder='reports/v1.2'
export const file='scripts/v12/frames.json'
export const digest=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex')
export type Take={key:string,record:Recording,cmd?:Command,ms?:number,at?:number,patterns?:boolean}
export type Meta={key:string,court:number,mode:string,seed:number,role:number,act:number,room:string,turn:number,node:number,tier:number,cmd?:Command,card?:string,at?:number,ms?:number,patterns:boolean,before:string,after:string,stats:ReturnType<typeof count>}
export function count(b:Battle){
  const f=survey(b)
  return {
    danger:f.view.filter(z=>z.caption).length,mirror:f.view.filter(z=>z.mirror).length,
    mixed:f.view.filter(z=>z.hits.length>1).length,hook:f.view.filter(z=>z.hits.some(w=>w.hook)).length,
    oil:b.tiles.filter(t=>t.oil).length,fire:b.tiles.filter(t=>t.fire).length,
    wet:b.tiles.filter(t=>t.wet).length,electric:b.tiles.filter(t=>t.charge||t.trap).length,
    trap:b.tiles.filter(t=>t.trap).length,rune:b.tiles.filter(t=>t.rune).length,
    rigs:b.tiles.filter(t=>t.device).length,hot:f.view.filter(v=>v.hot).length,
    gone:f.view.filter(v=>v.broken).length,cracking:f.view.filter(v=>v.cracking).length,
    live:b.units.filter(u=>u.hp&&u.kind!=='keg').length
  }
}
export function restore(take:Take){
 const s=newSave(),{record:{entry,actions},cmd,key}=take
 s.settings={...s.settings,hideLesson:true,calm:true,patterns:!!take.patterns,fast:false,reduced:false}
 if(entry.tier)s.profile.clears=1
 assert.ok(begin(s,entry),key)
 for(const c of actions)assert.ok(perform(s,c),'失效的操作 '+key+' '+c)
 const r=s.game!,b=r.battle!
 assert.equal(r.stage,'battle')
 const courtId=court(b)
 const raw=encode(s)
 const copy=verifiedBackup(raw)!
 assert.ok(copy,'invalid backup '+key)
 assert.equal(encode(copy),raw)
 const mode=key.replace(courts[courtId].key+'-','')
 const apply=mode==='ultimate'||mode==='fall'||mode==='rainfront'||mode==='storm'
 if(apply){
   assert.ok(cmd&&perform(copy,cmd),key)
   assert.equal(copy.game!.stage,'battle')
 }
 if(cmd?.[0]==='play')assert.ok(preview(b,cmd[1]!,cmd[2]!))
 const after=encode(copy)
 const meta:Meta={key,court:courtId,mode,seed:r.seed,role:r.role,act:r.act!,room:b.room,turn:b.turn,node:b.node,
   tier:b.tier??0,cmd,at:take.at,ms:take.ms,patterns:!!take.patterns,
   card:cmd?.[0]==='play'&&cmd[1]!==STEP?label(b.hand[cmd[1]!]):undefined,
   before:digest(raw),after:digest(after),stats:count(copy.game!.battle!)}
 return {meta,s,raw,after,apply}
}
export const takes=()=>JSON.parse(readFileSync(file,'utf8')) as Take[]

function scout(n:number){
 const picked=new Map<string,{take:Take,score:number}>()
 let states=0,actions=0
 for(let k=0;k<n;k++){
  const seed=123701+Math.floor(k/3)
  tour({seed,role:k%3,tier:k%9===7?6:0,hard:k%5<3,style:k%4?'tactician':'navigator',curate:k%6!==0},(s,c,when)=>{
    const r=s.game!
    if(when!=='before'||r.stage!=='battle')return
    const b=r.battle!,i=court(b)
    const save=(key:string,score:number,options:Partial<Take>={})=>{
      if((picked.get(key)?.score??-Infinity)>=score)return
      const record={entry:r.entry!,actions:r.actions!.slice()}
      picked.set(key,{score,take:{key,record,...options}})
    }
    const x=count(b),alive=x.live,hand=b.hand.length
    const deck=Math.min(5,hand)-Math.abs(5-hand)*.5
    const plain=deck*1.2+(alive>2?1:-1)-.23*alive-.12*Math.max(0,x.rigs-1)
    const key=courts[i].key+'-'
    const red=x.danger+.53*x.mixed+.08*x.live
    const mixed=x.oil>0&&x.fire>0&&x.electric>0
    const elements=Math.min(x.oil,7)+Math.min(x.fire,9)+Math.min(x.electric,10)+Math.min(x.wet,6)
    if(x.hot&&x.cracking)save('edge',x.gone+.11*x.hot+.66*x.danger+.3*deck)
    if(i===1&&b.act===2&&b.room!=='boss'&&b.turn>=3&&x.wet>4&&x.electric>5)save('conduction',.46*elements+.16*x.danger+.3*x.rune+.85*x.electric)
    if(x.rune)save('sigils',3*x.rune-.63*x.danger+.32*deck-.6*x.hot+.17*x.wet)
    const normal=b.room!=='trial'&&!(i===1&&b.act!==2)
    states++
    if(!normal){
      if(b.room==='elite')save('elite',plain+.21*x.danger+.22*x.hook)
      return
    }
    if(x.live>1&&hand>=3){
      const calm=plain-.93*x.danger-.26*elements+.38*Math.min(x.oil,4)-.14*x.gone-.11*x.hot-.9*x.rune
      save(key+'idle',calm+(b.role===[0,2,1,0][i]?3:0)+(b.room==='boss'&&i!==3?-2:0))
    }
    if(i!==2||x.mirror)save(key+'danger',red+Math.min(5,hand)*.13+.48*x.mirror+.15*x.hook-.1*x.hot)
    if(mixed)save(key+'elements',elements+.42*x.danger+.75*x.rune+.18*deck-.16*x.hot)
    if(x.mirror&&b.refuge!=null)save('refuge',red+2*x.mirror+.47*x.cracking+Math.min(x.fire,7)+.12*x.gone)
    if(x.mirror&&x.electric&&x.fire)save('patterns',2*x.mirror+red+.39*elements+Math.min(4,x.hot*.5)+4*Number(mixed),{patterns:true})
    if(i===0&&b.room==='fight'&&hero(b).hp&&legal(b,STEP).length>=5)save('step',legal(b,STEP).length+.2*red+.27*deck)
    if(i===3&&x.danger&&alive>=3)save('vision',.3*elements+red+.46*deck)
    if(x.hook)save('hover',x.hook+.42*x.danger+.11*deck,{at:b.warnings.find(w=>w.hook)?.from})
    if(x.trap)save('traps',x.trap+.23*x.danger+.33*deck)
    if(c[0]==='end'&&b.turn%2===0&&(b.act===2||b.act===3)){
       const copy=structuredClone(s)
       assert.ok(perform(copy,c))
       if(copy.game!.stage==='battle'){
         const next=copy.game!.battle!,events=next.effects,z=count(next)
         if(events.some(e=>e.kind==='rainline'))save('rainfront',z.fire+.46*z.oil+z.electric+.36*z.danger+.28*z.live,{cmd:['end'],ms:260})
         if(events.some(e=>e.kind==='fall'))save('fall',z.gone+.43*z.danger+.53*z.mirror+.24*z.live,{cmd:['end'],ms:244})
       }
    }
    for(const [j,code] of b.hand.entries()){
      const id=code%100,skill=signatures[id]
      if(def(code).aim==='self'||!skill&&c[1]!==j)continue
      const candidates=legal(b,j)
      const optimal=[6,35,22,47][i]
      const target=skill&&(skill.school===['blade','thunder','flame','seal'][i]||id===optimal)
      for(const p of candidates){
        if(!target&&c[2]!==p&&!b.tiles[p].device)continue
        const next=preview(b,j,p)!
        const pos=iso(p),evs=next.effects
        const hits=evs.filter(z=>z.kind==='hit'&&!z.ally&&z.target!=='keg'&&z.value)
        const arcs=evs.filter(z=>z.kind==='spark'&&z.p!==z.from).length
        const blasts=evs.filter(z=>z.kind==='blast').length
        const moved=evs.filter(z=>z.kind==='move').length
        const rig=evs.find(z=>z.kind==='device')
        const centre=-(Math.abs(pos.x-800)*.014+Math.abs(pos.y-364)*.024)
        const cmd:Command=['play',j,p,0]
        actions++
        if(rig&&rig.device&&b.tiles[rig.p].device===rig.device&&b.tiles[p].device===rig.device)
          save(rig.device,(moved+blasts+arcs)*1.3+hits.length+centre+.6*deck,{cmd})
        if(!hits.length)continue
        const score=centre+Math.min(hits.length,6)*2+Math.min(5,arcs+blasts)+.3*x.danger+.5*deck
        if(hand>=3&&pos.y<503&&pos.x<1180&&pos.x>424)save(key+'drag',score*.51+2.65*Math.min(3,moved)+Number(!!rig)*4-.26*arcs-4*Number(id===optimal)-.33*x.danger-.14*x.hot+Number(def(code).aim==='move')*2+2*Number(r.role===[0,1,2,0][i]),{cmd})
        if(!target||!skill||won(next)||!hero(next).hp||highlight(next,prior(b)))continue
        const delay=skill.impact+[99,92,146,91][i]
        save(key+'ultimate',score+.33*Math.min(8,arcs+blasts)+Number(id===optimal)*24+Number(i===1&&[11,35].includes(id))*13+2*Number(r.role===[0,0,1,2][i]),{cmd,ms:delay})
        if(i===1&&x.wet&&x.fire)save('storm',elements+.45*red+arcs*.74+Math.min(8,hits.length),{cmd,ms:delay})
      }
    }
  })
  if(k%24===23)console.log(k+1,states,actions,'missing',[...primary,...extras].filter(key=>!picked.has(key)))
 }
 const catalogue=[...primary,...extras].flatMap(key=>picked.get(key)?.take??[])
 const shots=catalogue.map(t=>restore(t).meta)
 const index={tours:n,states,actions,shots}
 mkdirSync(folder,{recursive:true})
 writeFileSync(folder+'/scout.json',JSON.stringify(index,null,2))
 writeFileSync(folder+'/frames.json',JSON.stringify(catalogue))
 for(const t of shots)console.log(t.key,t.seed,t.role,t.room,t.turn,t.card||'',Object.values(t.stats).join('.'))
 for(const key of primary)assert.ok(picked.has(key),key)
 for(const key of extras)assert.ok(picked.has(key),key)
 if(process.argv.includes('--select')){
   assert.equal(new Set(shots.map(t=>t.before)).size,shots.length,'duplicate starting state')
   assert.equal(new Set(shots.map(t=>t.after)).size,shots.length,'duplicate presented state')
   writeFileSync(file,JSON.stringify(catalogue)+'\n')
 }
}
if(process.argv[1]?.endsWith('frames.ts'))scout(Number(process.argv[2])||180)
