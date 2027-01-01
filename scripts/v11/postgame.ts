import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {spawn} from 'node:child_process'
import {tour} from './route'
import {trials,classes,tierRate,verifiedBackup,encode,bankValue} from '../../src/sim'

import {createHash} from 'node:crypto'
const confirm=(path:string,bytes:string)=>{
 if(!existsSync(path))return writeFileSync(path,bytes,{flag:'wx'})
 const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
 assert.equal(digest(bytes),digest(readFileSync(path,'utf8')),'A previous run differs. Use another label to keep independent observations.')
}
const count=Number(process.argv[2])||256,part=Number(process.argv[3]??-1)
const offset=Number(process.env.WKS_TRIAL_SEEDS??8114097),root='reports/v1.1/'+(process.env.WKS_TRIAL_LABEL??'tiers-final')
assert.ok(Number.isSafeInteger(offset)&&offset>=0&&/^reports\/v1\.1\/[a-z0-9-]+$/.test(root))
mkdirSync(root,{recursive:true})
const seedOf=(i:number)=>(Math.imul(offset+i,0x9e3779b1)+0x5f356495)>>>0
type Row=ReturnType<typeof tour>['row']
if(part>=0){
 const list:Row[]=[]
 for(let i=part;i<count;i+=3){
  const seed=seedOf(i)
  for(const role of classes.keys())for(let tier=0;tier<=trials.length;tier++)for(const hard of [false,true]){
    const {row,s}=tour({seed,role,hard,tier,style:'tactician'})
    if(row.win){
      assert.equal(row.bosses,3)
      assert.equal(row.visits.length,6)
      assert.equal(new Set(row.visits).size,6)
      assert.ok(s.game!.entry!.tier===tier)
      for(const [j,level] of [1,4,7,10].entries())assert.equal(s.profile.badges?.includes(28+j),tier>=level)
      assert.equal(bankValue(s.game!),row.bankable)
    }
    if(i<3)assert.ok(verifiedBackup(encode(s)))
    list.push(row)
  }
  if(i%10===0)console.log(i,list.length)
 }
 confirm(root+'/part-'+part+'.jsonl',list.map(r=>JSON.stringify(r)).join('\n')+'\n')
}else{
 await Promise.all([0,1,2].map(j=>new Promise<void>((done,fail)=>{
   const worker=spawn(process.execPath,['--import','tsx','scripts/v11/postgame.ts',String(count),String(j)],{windowsHide:true,stdio:'inherit'})
   worker.once('error',fail);worker.once('close',r=>r?fail(Error(String(r))):done())
 })))
 const rows:Row[]=[0,1,2].flatMap(j=>readFileSync(root+'/part-'+j+'.jsonl','utf8').trim().split('\n').map(x=>JSON.parse(x)))
 assert.equal(rows.length,count*3*11*2)
 const index=new Set(rows.map(r=>[r.role,r.seed,r.hard,r.tier].join('-')))
 assert.equal(index.size,rows.length)
 const levels=Array.from({length:11},(_,tier)=>{
  const routes=[false,true].map(hard=>{
    const rr=rows.filter(r=>r.tier===tier&&r.hard===hard)
    const wins=rr.filter(r=>r.win)
    const groups=classes.map((c,role)=>({name:c.name,n:count,w:wins.filter(r=>r.role===role).length}))
    return {hard,n:rr.length,win:wins.length,pct:+(100*wins.length/rr.length).toFixed(2),groups}
  })
  console.log(tier,tierRate(tier),routes.map(r=>r.pct),routes.map(r=>r.groups.map(g=>g.w)))
  return {tier,multiplier:tierRate(tier),routes}
 })
 const frequencies=(a:number[],n:number)=>Array.from({length:n},(_,i)=>a.filter(v=>v===i).length)
 const studies={offset,count,series:'both routes with all accessible branches, no forge or pacts',n:rows.length,levels,
   gifts:frequencies(rows.flatMap(r=>r.gifts),16),visits:frequencies(rows.flatMap(r=>r.visits),8),
   devices:[0,1,2].map(j=>rows.reduce((n,r)=>n+r.rigs[j],0)),cards:frequencies(rows.flatMap(r=>r.newCards.map(i=>i-84)),9)}
 assert.ok(studies.gifts.every(x=>x>0)&&studies.cards.every(x=>x>0))
 confirm(root+'/results.json',JSON.stringify({...studies,passed:true},null,2))
}
