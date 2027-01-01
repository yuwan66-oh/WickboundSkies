import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
const base='reports/v1.1/'
mkdirSync(base,{recursive:true})
const type=process.argv[2]
const run=(...args)=>{
 const p=spawnSync(process.execPath,['--import','tsx',...args],{stdio:'inherit',windowsHide:true})
 if(p.status!==0)throw p.error||Error('验证失败 '+args.join(' '))
}
const hash=v=>createHash('sha256').update(v).digest('hex')
const read=path=>JSON.parse(readFileSync(base+path+'.json','utf8'))
const note='replica-'+Date.now()
const trial='final-4096',pressure='stress'
const files=[...readdirSync('src/sim',{recursive:true}).filter(p=>p.endsWith('.ts')).map(p=>'src/sim/'+p.replaceAll('\\','/')),'scripts/v1/policy.ts','scripts/v1/matrix.ts','scripts/v11/route.ts','scripts/v11/stress.ts'].sort()
const freeze=()=>Object.fromEntries(files.map(p=>[p,hash(readFileSync(p))]))
const frozen={title:trial,n:4096,offset:4507001,files:freeze()}
const record=base+'rules-'+type+'.json'
const started=new Date()
const attest=(title,data)=>{
  const out={type,passed:true,label:note,started:started.toISOString(),finished:new Date().toISOString(),rulesHash:hash(JSON.stringify(frozen.files)),...data}
  writeFileSync(base+note+'-'+title+'.json',JSON.stringify(out,null,2),{flag:'wx'})
}
if(existsSync(record))assert.deepEqual(JSON.parse(readFileSync(record,'utf8')).files,frozen.files,'检测到规则变化，请用新组号独立测试。')
else writeFileSync(record,JSON.stringify(frozen,null,2),{flag:'wx'})
if(type==='matrix'){
 if(!existsSync(base+trial+'/summary.json'))run('scripts/v1/matrix.ts',trial,String(frozen.offset),String(frozen.n),'tactician,navigator,random,armor','6')
 const previous=existsSync(base+trial+'/audit.json')
 run('scripts/v11/balance-report.mjs',trial)
 if(!previous)process.exit(0)
 const ref=read(frozen.title+'/audit')
 frozen.sha256=ref.seedListSha256
 run('scripts/v1/matrix.ts',note,String(frozen.offset),String(frozen.n),'tactician,navigator,random,armor','6')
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
 if(!existsSync(base+pressure+'.json')){
    run('scripts/v11/stress.ts',pressure,'250000','7804102')
    assert.deepEqual(freeze(),frozen.files)
    process.exit(0)
 }
 const a=read(pressure)
 run('scripts/v11/stress.ts',note,String(a.target),String(a.salt))
 const b=read(note)
 delete a.actualMs;delete b.actualMs
 assert.deepEqual(b,a)
 const observed=hash(JSON.stringify(b)),expected=hash(JSON.stringify(a))
 assert.equal(observed,expected)
 attest('agreement',{states:b.states,salt:b.salt,expected,observed})
 console.log(note,b.states,'个状态逐项计数一致')
}else throw Error('请选择 matrix 或 pressure')
assert.deepEqual(freeze(),frozen.files)
