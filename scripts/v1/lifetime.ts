import {strict as check} from 'node:assert'
import {writeFileSync,mkdirSync} from 'node:fs'
import {advancePolicy} from './policy'
import {newSave,classes,togglePact,expedition,perform,buy,bank,closeRun,decode,encode,upgrades,badges,exportReel,verifiedBackup,multiplier,def,STEP,dailySeed,share,bankValue,type Entry,type Save} from '../../src/sim'
import {report} from '../lab'
const s=newSave(),p=s.profile
const rows:any[]=[]
const root=report+'/lifetime'
mkdirSync(root,{recursive:true})
let passes=0,loadCount=0,maxDeck=0
const submit=(mode:Entry['mode'],role:number,seed:number,flags=0,hard=true,day=0)=>{
 for(let i=0;i<4;i++)if((s.contracts!&1<<i)&&!(flags&1<<i))check.ok(togglePact(s,i))
 for(let i=0;i<4;i++)if(!(s.contracts!&1<<i)&&(flags&1<<i))check.ok(togglePact(s,i))
 const bankBefore=p.gold,marks=p.marks||0,history=p.history?.length??0
 check.ok(expedition(s,mode,role,seed,day))
 const r=s.game!,bot={rng:seed^0x845},touched=[] as number[]
 let empty=0,topRate=1
 for(let j=0;j<3200&&r.stage!=='defeat'&&r.stage!=='victory'&&r.lands!<9;j++){
    const c=advancePolicy(r,'navigator',hard,bot,true)
    if(c[0]==='cross'&&mode==='endless')c[1]=1
    if(c[0]==='play'&&c[1]!==STEP&&def(r.battle!.hand[c[1]!]).timed)c[3]=1
    if(c[0]==='visit'&&c[1]===10)touched.push(r.act!)
    check.ok(perform(s,c))
    if(c[0]==='open'&&r.prize===-1)empty++
    if(j%31===0||r.stage==='inn'){
       const raw=encode(s)
       check.equal(encode(decode(raw)!),raw)
       loadCount++
    }
    maxDeck=Math.max(maxDeck,r.deck.length)
    topRate=Math.max(topRate,multiplier(r))
 }
 if(r.stage==='victory')check.ok(bank(s)>0)
 if(mode==='daily'){
    check.equal(bankBefore,p.gold)
    check.equal(marks,p.marks??0)
    check.equal(dailySeed(day),r.seed);check.equal(r.entry!.contracts,0)
    check.deepEqual(r.entry!.upgrades,[]);check.equal(r.entry!.pity,0)
 }
 const row={id:r.stamp,mode,day,code:share(r.entry!),role,seed:r.seed,hard,touched,state:r.stage,lands:r.lands,hp:r.hp,won:r.stage==='victory',turns:r.stats.turns,steps:r.actions!.length,
    peak:r.stats.bestHit,marks:p.marks||0,earned:p.gold-bankBefore,lost:r.lost,relics:r.relics.length,deck:r.deck.length,empty,topRate,fresh:r.newBadges}
 rows.push(row)
 if(r.stage==='victory')passes++
 check.ok(closeRun(s));check.equal(p.history?.length,history+1)
 if(mode!=='daily')for(let i=0;i<upgrades.length;i++)if(!p.upgrades.includes(i))buy(s,i)
 check.equal(s.last!.actions.length,row.steps)
 check.equal(encode(verifiedBackup(encode(s))!),encode(s))
 writeFileSync(root+'/run-'+row.id+'.json',exportReel(s.last!))
 console.log(row.id,mode,row.role,row.state,row.lands,row.fresh, p.badges?.length)
 return row
}
try{
 for(let n=0;n<18;n++){
   const role=n%3
   submit('story',role,6100+n,n<3?0:n%2?3:6,n%4!==2)
   if(n>=5&&p.badges?.length===25&&![23,24,27].some(a=>p.badges?.includes(a)))break
 }
 check.ok(p.clears)
 for(let k=0;k<6;k++){
   const row=submit('endless',k%3,941+k,0,false)
   if(row.lands!>=8)break
 }
 const date=20261231
 for(let i=0;i<12;i++)submit('daily',i%3,211+i,6,i%2===1,date)
 const top=p.board!
 check.equal(top.length,10)
 for(let j=1;j<10;j++)check.ok(top[j].score<=top[j-1].score)
 check.ok(top.every(z=>z.day===date&&z.seed===dailySeed(date)))
 for(let k=0;!p.badges?.includes(24)&&k<8;k++)submit('daily',k%3,204+k,0,false,20270101+k)
 const done=encode(s)
 check.equal(encode(decode(done)!),done)
 check.equal(p.history!.length,p.attempts)
 check.equal(new Set(p.history!.map(x=>x.id)).size,p.attempts)
 check.equal(new Set(p.badges!).size,badges.length,'未解锁 '+badges.flatMap((b,i)=>p.badges!.includes(i)?[]:[b.name]).join('、'))
 check.ok(rows.some(x=>x.empty>0),'未到全遗物补偿层')
 check.ok(rows.some(x=>x.topRate===108))
 check.equal(p.endlessBest!>=18,true)
 console.log('创档到全部成就',p.badges!.length,rows.length,p.endlessBest,top[0])
}finally{
 const missing=badges.flatMap((b,i)=>p.badges?.includes(i)?[]:[b.name])
 writeFileSync(root+'/summary.json',JSON.stringify({missing,profile:p,rows,passes,maxDeck,loadCount,bytes:Buffer.byteLength(encode(s))},null,2))
 writeFileSync(root+'/profile.json',encode(s))
}
