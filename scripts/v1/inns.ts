/** Matched decisions at the two inns. Only the four ordinary buttons change.
 * Share a prefix until a real fork is available. Store unique paths including
 * losses before either choice. Analyse them later without playing them twice. */
import {newSave,start,perform,bankValue,spendable,SETTLE_MARKS,exportReel,importReel,replay,multiplier,type Save} from '../../src/sim'
import {advancePolicy} from './policy'
import {strict as check} from 'node:assert'
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,existsSync,writeFileSync,appendFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
const digest=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex')
const [directory='inns',count='512',startAt='610001',pieces='5',worker]=process.argv.slice(2)
check.match(directory,/^[a-zA-Z0-9_-]+$/)
const base='reports/v1.0/'+directory+'/'
const frozen=JSON.parse(readFileSync('reports/v1.0/final-rules.json','utf8'))
for(const [key,hash] of Object.entries(frozen.files))check.equal(digest(readFileSync(key)),hash,key)
const item=(s:Save)=>{
  const r=s.game!
  return {hp:r.hp,gold:s.profile.gold,marks:s.profile.marks??0,step:r.actions!.length,at:r.act!,
    pot:r.pot,due:bankValue(r),bonus:multiplier(r),hash:digest(JSON.stringify(s))}
}
function match(seed:number,role:number,hard:boolean,include=false){
 const s=newSave()
 check.ok(start(s,role,seed))
 const entry=s.game!.entry!
 check.ok(!entry.contracts&&!entry.pity&&entry.mode==='story'&&!entry.upgrades.length)
 const stops:Record<string,ReturnType<typeof item>>={}
 const leaves:Record<string,{win:boolean,hp:number,act:number,gold:number,marks:number,lost:number,moves:number,turns:number,digest:string}>={}
 const reels:Record<string,string>={}
 let segments=0,illegal=0,paid=0
 function cross(root:Save,prior:string,bet:boolean){
   const u=structuredClone(root),r=u.game!,prev=stops[prior]
   check.equal(digest(JSON.stringify(u)),prev.hash)
   check.equal(r.stage,'inn')
   check.ok(perform(u,['cross',Number(bet)]))
   check.equal(u.profile.gold,prev.gold+(bet?0:prev.due))
   check.equal(u.profile.marks,prev.marks+(bet?0:SETTLE_MARKS))
   check.equal(r.locked,bet?prev.pot:0);check.equal(r.pot,r.locked)
   check.equal(spendable(r),0)
   const cur=JSON.stringify(u)
   check.equal(perform(u,['cross',Number(!bet)]),false)
   check.equal(perform(u,['bank']),false)
   illegal+=2;check.equal(JSON.stringify(u),cur)
   if(!bet)paid++
   go(u,prior+(bet?'G':'S'))
 }
 function go(u:Save,key:string){
   const r=u.game!,bot={rng:(seed^0x11223344)>>>0}
   segments++
   check.equal(r.act,key.length+1)
   for(let i=0;!['defeat','inn','victory'].includes(r.stage);i++){
     check.ok(i<1200)
     const cmd=advancePolicy(r,'navigator',hard,bot,false)
     check.ok(cmd[0]!=='bank'&&cmd[0]!=='cross'&&cmd[0]!=='buy')
     if(cmd[0]==='play')check.equal(cmd[3],0)
     check.ok(perform(u,cmd))
   }
   if(r.stage==='inn'){
     check.ok(key.length<2);check.ok(r.pot>0)
     stops[key]=item(u)
     check.ok(!perform(u,['bank']))
     illegal++
     cross(u,key,false);cross(u,key,true)
     check.equal(digest(JSON.stringify(u)),stops[key].hash)
     return
   }
   const win=r.stage==='victory'
   if(win){
     check.equal(key.length,2)
     const expected=u.profile.gold+bankValue(r)
     check.ok(perform(u,['bank']));paid++
     check.equal(u.profile.gold,expected)
   }else check.equal(r.stage,'defeat')
   check.ok(!perform(u,['bank']));illegal++
   check.equal(u.profile.gold,r.saved)
   const text=exportReel({entry:r.entry!,actions:r.actions!})
   leaves[key]={win,hp:r.hp,act:r.act!,gold:r.saved,marks:u.profile.marks??0,lost:r.lost,moves:r.actions!.length,turns:r.stats.turns,digest:digest(text)}
   if(include){
     const a=importReel(text)!
     check.ok(a)
     const final=replay(a.entry,a.actions).game!
     for(const field of ['saved','lost','stage','hp','act'] as const)check.equal(final[field],r[field])
     reels[key]=text
   }
 }
 go(s,'')
 check.equal(segments,1+2*Object.keys(stops).length)
 check.equal(Object.keys(leaves).length,1+Object.keys(stops).length)
 return {row:{seed,role,hard,stops,leaves,segments,illegal,paid},reels}
}
const seeds=Array.from({length:+count},(_,i)=>(Math.imul(i+Number(startAt),0x9e3779b1)+0x5f356495)>>>0)
if(worker==='proof'){
  const selection=JSON.parse(readFileSync(base+'selection.json','utf8'))
  for(const [id,w] of selection.entries()){
    const {row,reels}=match(w.seed,w.role,w.hard,true)
    check.deepEqual(w,row)
    for(const [k,data] of Object.entries(reels))writeFileSync(base+'choice-'+id+'-'+(k||'start')+'.json',data)
    console.log(id,w.seed,Object.keys(reels))
  }
}else if(worker!==undefined){
  const id=+worker
  for(let k=id;k<seeds.length;k+=+pieces){
    const bundle=[]
    for(const role of [0,1,2])for(const hard of [false,true])bundle.push(match(seeds[k],role,hard).row)
    appendFileSync(base+'part-'+worker+'.jsonl',bundle.map(z=>JSON.stringify(z)).join('\n')+'\n')
    if(!id&&k%(+pieces*10)===0)console.log(k+1,seeds.length)
  }
}else{
  check.ok(!existsSync(base))
  check.equal(new Set(seeds).size,+count)
  mkdirSync(base,{recursive:true})
  const input={started:new Date().toISOString(),version:'1.0.0',style:'navigator',seeds,first:+startAt,pieces:+pieces,
    rules:digest(readFileSync('reports/v1.0/final-rules.json')),study:digest(readFileSync('scripts/v1/inns.ts'))}
  writeFileSync(base+'input.json',JSON.stringify(input,null,2))
  await Promise.all(Array.from({length:+pieces},(_,i)=>new Promise<void>((resolve,reject)=>{
    const child=spawn(process.execPath,['--import','tsx','scripts/v1/inns.ts',directory,count,startAt,pieces,String(i)],{windowsHide:true,stdio:'inherit'})
    child.on('exit',code=>code?reject(Error('worker '+i+' exited '+code)):resolve())
  })))
  console.log('captured',seeds.length,'seeds',new Date().toISOString())
}
