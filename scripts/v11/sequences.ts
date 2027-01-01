import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {setup,tour,type Controls} from './route'
import {highlight,identify,prior,signatures,type Highlight} from '../../src/view/director'
import {hero,legal,preview,iso,exportReel,importReel,begin,newSave,perform,Reel,encode,verifiedBackup,def,type Battle,type Command,type Save,type Recording} from '../../src/sim'
export const directory=process.argv.includes('--review')?'.tmp/v11/sequences-review':'reports/v1.1/sequences'
export const subset=[35,11,2,22,17,13,12,6,34,9,0,47,65,26,61]
export const authoring=Object.keys(signatures).map(Number)
export const labels=['sword','lamp','scribe']
export const seals=['碎钟','破阵','千钧','绝杀'] as const
export type Take={title:string;id:number;role:number;seed:number;act:number;node:number;turn:number;hits:number;removed:number;blasts:number;arcs:number;triggers:number;rigs:string[];big:number;down:number;bell:number;stamp?:Highlight;score:number;command:Command;length:number}
type Candidate={meta:Take;rec:Recording}
export function checkpoint(name:string){
 const rec=importReel(readFileSync(directory+'/'+name+'.json','utf8'))!
 assert.ok(rec)
 const s=newSave()
 s.settings={...s.settings,hideLesson:true,calm:true}
 assert.ok(begin(s,rec.entry))
 for(const c of rec.actions.slice(0,-1))assert.ok(perform(s,c))
 assert.ok(verifiedBackup(encode(s)))
 const cmd=rec.actions.at(-1)!
 return {s,cmd,rec}
}
export function directorSearch(n:number){
 mkdirSync(directory,{recursive:true})
 const pick=new Map<string,Candidate>()
 let tests=0
 const rank=(s:Save,c:Command,b:Battle,next:Battle,lampOnly=false)=>{
   const r=s.game!,id=identify(next.effects),sig=signatures[id]
   const events=next.effects,role=b.role,stamp=highlight(next,prior(b))
   const cut=events[0]?.kind==='surge'
   const device=events.filter(e=>e.kind==='device')
   if(!sig&&!stamp&&!cut&&!device.length)return
   const hits=events.filter(e=>e.kind==='hit'&&!e.ally&&e.target!=='keg')
   const down=events.filter(e=>e.kind==='kill'&&e.msg!=='keg'&&e.msg!=='hero')
   const bell=down.filter(e=>e.msg==='bell').length
   const big=Math.max(0,...hits.map(e=>e.value!))
   const removed=hits.reduce((a,z)=>a+z.removed!,0)
   const arcs=events.filter(e=>e.kind==='spark'&&e.p!==e.from).length
   const blasts=events.filter(e=>e.kind==='blast'&&e.msg==='爆燃').length
   const triggers=events.filter(e=>e.kind==='trigger').length
   const rigs=device.map(e=>e.device!)
   const pos=iso(events[0]?.p??24),act=r.act!
   const middle=-(Math.abs(pos.x-800)*.014+Math.abs(pos.y-374)*.026)
   const style=sig?.school
   const bonus=(style==='thunder'?(act===2?5:1)+Math.min(9,arcs)*1.05:
     style==='blade'?Math.min(7,hits.length*2)+(act===1?3:0):
     style==='flame'?(act===3?4:0)+Math.min(6,blasts)*1.5:Math.min(7,triggers*2))+(r.role===(style==='flame'?1:style==='seal'?2:0)?3:0)
   const score=middle+Math.min(5,hits.length)+Math.min(5,removed/16)+Math.min(3,device.length)*1.1+bonus
   const baseScore=score-(stamp?19:0)-(b.room==='boss'?2:0)-(events.some(e=>e.ally&&e.kind==='hit'&&e.value)?3:0)
   if(!hero(next).hp)return
   const capture=(name:string,title:string,value:number)=>{
     const old=pick.get(name)
     if(old&&old.meta.score>=value)return
     const rec={entry:r.entry!,actions:[...r.actions!,c]}
     const meta:Take={title,id,role,seed:r.seed,act,node:b.node,turn:b.turn,hits:hits.length,removed,blasts,arcs,triggers,rigs,big,down:down.length,bell,stamp,score:value,command:c,length:rec.actions.length}
     pick.set(name,{meta,rec})
   }
   if(sig&&!lampOnly)capture('cast-'+id,def(id).name,baseScore)
   if(cut)capture('surge-'+role,labels[role],(act===role+1?16:0)+(b.room==='boss'?5:0)+b.hand.length+.1*b.turn)
   if(stamp&&!lampOnly){
     const key=seals.indexOf(stamp)
     capture('seal-'+key,stamp,score+(sig?5:0)+(stamp==='绝杀'&&act===3?27:0)+(stamp==='碎钟'?bell*12:0)+(stamp==='破阵'&&act===1?12:0)+(stamp==='千钧'?Math.min(15,big/30):0))
   }
   if(bell===3&&!lampOnly)capture('all-bells','三钟尽碎',score+arcs*1.5)
   for(const e of device){
     if(lampOnly&&e.device!=='lantern')continue
     // Teach the rain interaction on a wet tile after the rain front
     // actually advanced. The ordinary 万钧临 showcase already hits a lamp.
     if(e.device==='lantern'&&(act!==2||b.turn<3||id===11||stamp||c[0]!=='play'||!b.tiles[e.p].device||
          !events.some(x=>x.kind==='spark'&&b.tiles[x.p].wet)))continue
     const pushes=events.filter(x=>x.kind==='move'||x.element==='推撞').length
     const bonus=e.device==='lantern'?Math.min(arcs,24)+Math.min(down.length,3)*12+Math.min(5,hits.length)*4+Math.min(12,removed/10):e.device==='kiln'?blasts*3+(e.msg==='炉火四溅'?40:0):pushes*3
     capture('rig-'+e.device,e.msg!,score+bonus)
     if(c[0]==='play'&&b.tiles[e.p].device)capture('aim-'+e.device,e.msg!,score+bonus)
   }
 }
 for(let j=0;j<n;j++){
   const opt:Controls={role:j%3,seed:2017+Math.floor(j/3),curate:true,hard:!!(j%2),style:'tactician'}
   tour(opt,(s,c,when)=>{
     const r=s.game!,b=r.battle!
     if(when!=='before'||r.stage!=='battle')return
     if(c[0]!=='play'){
       const tmp=structuredClone(s)
       assert.ok(perform(tmp,c))
       rank(s,c,b,tmp.game!.battle!)
     }
     for(const [i,code] of b.hand.entries()){
       const id=code%100
       if(!signatures[id]&&!(c[0]==='play'&&c[1]===i))continue
       const best=pick.get('cast-'+id)?.meta.score
       const targets=best!=null&&best>=16&&j>=24?(c[0]==='play'&&c[1]===i?[c[2]!]:[]):legal(b,i)
       for(const p of targets){
         const next=preview(b,i,p)!
         rank(s,['play',i,p,0],b,next)
         tests++
       }
       if(b.act===2&&b.turn>=3&&id!==11&&b.tiles.some(t=>t.device==='lantern')){
         for(const p of legal(b,i)){
           if(targets.includes(p))continue
           const next=preview(b,i,p)!
           if(next.effects.some(e=>e.kind==='device'&&e.device==='lantern'))rank(s,['play',i,p,0],b,next,true)
           tests++
         }
       }
     }
   })
   if(j%15===14)console.log(j+1,tests,pick.size,'missing',authoring.filter(id=>!pick.has('cast-'+id)))
 }
 const index:Record<string,Take>={},seen=new Set<string>()
 for(const [k,{meta,rec}] of pick){
   const raw=exportReel(rec)
   if(!k.startsWith('aim-')&&k!=='all-bells'){
     assert.ok(!seen.has(raw),'Duplicate stage recording '+k)
     seen.add(raw)
   }
   const reel=new Reel(importReel(raw)!)
   const before=reel.seek(reel.length-1)
   const last=prior(before.game!.battle!)
   const b=reel.seek(reel.length).game!.battle!
   assert.equal(identify(b.effects),meta.id)
   assert.equal(highlight(b,last),meta.stamp)
   writeFileSync(directory+'/'+k+'.json',raw)
   index[k]=meta
   console.log(k,meta.title,'A'+meta.act,meta.seed,meta.hits,meta.down,meta.bell,meta.stamp??'',Math.round(meta.score))
 }
 writeFileSync(directory+'/index.json',JSON.stringify({tours:n,tests,index},null,2))
 for(const key of [...authoring.map(i=>'cast-'+i),...labels.map((_,i)=>'surge-'+i),...seals.map((_,i)=>'seal-'+i),'all-bells',...['lantern','kiln','vane'].flatMap(k=>['aim-'+k,'rig-'+k])])assert.ok(index[key],'未捕获 '+key)
}
if(process.argv[1]?.endsWith('sequences.ts'))directorSearch(Number(process.argv[2])||96)
