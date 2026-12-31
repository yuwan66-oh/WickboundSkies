import {spawnSync} from 'node:child_process'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
const base='reports/v1.0/'
const type=process.argv[2]
const run=(...args)=>{
 const p=spawnSync(process.execPath,['--import','tsx',...args],{stdio:'inherit',windowsHide:true})
 if(p.status!==0)throw p.error||Error('验证失败 '+args.join(' '))
}
const hash=v=>createHash('sha256').update(v).digest('hex')
const read=path=>JSON.parse(readFileSync(base+path+'.json','utf8'))
const note='replica-'+Date.now()
const frozen=read('final-rules')
const started=new Date()
const attest=(title,data)=>{
  const out={type,passed:true,label:note,started:started.toISOString(),finished:new Date().toISOString(),rulesHash:hash(readFileSync(base+'final-rules.json')),...data}
  writeFileSync(base+note+'-'+title+'.json',JSON.stringify(out,null,2),{flag:'wx'})
}
for(const [key,digest] of Object.entries(frozen.files))assert.equal(hash(readFileSync(key)),digest,key)
if(type==='matrix'){
 const ref=read(frozen.title+'/audit')
 run('scripts/v1/matrix.ts',note,String(frozen.offset),String(frozen.n),'tactician,navigator,random,armor','8')
 const dir=base+note
 const reader=d=>readdirSync(d).filter(f=>f.endsWith('.jsonl')).flatMap(f=>readFileSync(d+'/'+f,'utf8').trim().split('\n')).sort()
 const all=reader(dir),control=reader(base+frozen.title)
 assert.equal(all.length,ref.entries)
 const observed=hash(all.join('\n')),expected=hash(control.join('\n'))
 assert.equal(observed,expected)
 for(const [i,val] of all.entries())assert.equal(val,control[i])
 attest('agreement',{entries:all.length,seeds:frozen.n,expected,observed,seedHash:frozen.sha256})
 console.log(note,ref.entries,'条结果逐行一致。复验沿用原种子。')
}else if(type==='pressure'){
 const a=read('stress')
 run('scripts/v1/stress.ts',note,String(a.target),String(a.salt))
 const b=read(note)
 delete a.actualMs;delete b.actualMs
 assert.deepEqual(b,a)
 const observed=hash(JSON.stringify(b)),expected=hash(JSON.stringify(a))
 assert.equal(observed,expected)
 attest('agreement',{states:b.states,salt:b.salt,expected,observed})
 console.log(note,b.states,'个状态逐项计数一致')
}else throw Error('请选择 matrix 或 pressure')
