/** Build only files visible to a future git checkout. No archive, profile,
 * prior dist, media or node_modules is copied to this isolated directory. */
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {spawnSync,execFileSync} from 'node:child_process'
import {mkdirSync,existsSync,lstatSync,readFileSync,writeFileSync,readdirSync,copyFileSync,realpathSync,mkdtempSync,rmSync} from 'node:fs'
import {dirname,resolve,join,relative,sep} from 'node:path'
import {stripVTControlCharacters} from 'node:util'
const root=realpathSync('.')
const version=JSON.parse(readFileSync('package.json','utf8')).version
assert.match(version,/^1\.[12]\.0$/)
const tag='v'+version.slice(0,3),series=tag.replace('.','')
const work=resolve('.tmp',series),report=resolve('reports',tag)
mkdirSync(work,{recursive:true});mkdirSync(report,{recursive:true})
assert.equal(realpathSync(work),join(root,'.tmp',series))
const sha=(data)=>createHash('sha256').update(data).digest('hex')
const sorted=from=>readdirSync(from,{recursive:true,withFileTypes:true}).filter(d=>d.isFile())
 .map(d=>relative(from,join(d.parentPath,d.name)).replaceAll('\\','/')).sort()
const tracked=()=>execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{windowsHide:true,encoding:'utf8'}).split('\0').filter(Boolean).sort()
const inventory=()=>{
 const files=tracked(),rows=[]
 for(const path of files){
   assert.doesNotMatch(path,/(^|\/)(releases|screenshots|dist|archive|node_modules|media|\.cache|\.tmp|reports|WickboundData[^/]*|WickboundSkies-Data|Exports|\.env[^/]*)(\/|$)|\.(zip|mp4|exe|log|ldb|pfx|p12|key|pem)$/i)
   const file=resolve(path)
   assert.ok(file.startsWith(root+sep)&&realpathSync(file)===file)
   const stat=lstatSync(file)
   assert.ok(stat.size<=50000000&&stat.isFile(),path)
   const payload=readFileSync(file)
   if(/\.(m?js|cjs|ts|css|json|yml|xml|md|txt|html|ps1|glsl|frag|vert)$/i.test(path)){
      assert.doesNotMatch(payload.toString(),/(?:gh[pousr]_[A-Za-z0-9]{32,}|github_pat_[a-zA-Z0-9_]{48,}|-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|AKIA[A-Z0-9]{16})/,'Check secrets in '+path)
   }
   rows.push({path,size:stat.size,sha256:sha(payload)})
 }
 for(const dir of ['assets','src','desktop','scripts','tests','test-support']){
   for(const name of sorted(dir))assert.ok(files.includes(dir+'/'+name),'Unexpected ignored file '+dir+'/'+name)
 }
 assert.ok(files.includes('README.md')&&files.includes('docs/QA.md'))
 return rows
}
const rows=inventory()
const out={passed:false,files:rows.length,bytes:rows.reduce((a,x)=>a+x.size,0),largest:rows.reduce((a,b)=>a.size>b.size?a:b),
 treeHash:sha(JSON.stringify(rows)),inputs:JSON.parse(readFileSync('test-support/inputs.json','utf8')).length,source:rows,log:[]}
const scratch=mkdtempSync(join(work,'clean-')),npm=process.env.npm_execpath||join(dirname(process.execPath),'node_modules','npm','bin','npm-cli.js')
const execute=(name,args,optional=false)=>{
 const run=spawnSync(process.execPath,[npm,...args],{windowsHide:true,cwd:scratch,
   env:{...process.env,TMP:work,TEMP:work,TMPDIR:work,ELECTRON_SKIP_BINARY_DOWNLOAD:'1',NO_COLOR:'1',npm_config_cache:join(root,'.cache','npm')},
   encoding:'utf8',maxBuffer:20*1024**2})
 const lines=stripVTControlCharacters((run.stdout||'')+'\n'+(run.stderr||''))
 writeFileSync(join(report,'checkout-'+name+'.log'),lines)
 out.log.push({step:name,exit:run.status})
 console.log(name,run.status,lines.split('\n').filter(t=>/(Tests +[0-9]|^Historical test inputs|built in |added [0-9]+ packages)/.test(t)).map(t=>t.trim()))
 if(run.status!==0&&!optional)throw run.error??Error(name+' '+lines.slice(-1450))
 return run.status===0
}
try{
 for(const {path,sha256} of rows){
   const dest=join(scratch,path)
   mkdirSync(dirname(dest),{recursive:true})
   copyFileSync(path,dest)
   assert.equal(sha(readFileSync(dest)),sha256)
 }
 const args=['ci','--ignore-scripts','--no-fund','--no-audit','--cache',join(root,'.cache','npm')]
 if(!execute('offline',[...args,'--offline'],true))execute('install',[...args,'--prefer-offline'])
 const tools=JSON.parse(readFileSync(join(scratch,'package.json'),'utf8')).devDependencies
 for(const [name,expected] of Object.entries(tools)){
    const pkg=join(scratch,'node_modules',name,'package.json')
    assert.equal(JSON.parse(readFileSync(pkg,'utf8')).version,expected)
    assert.ok(realpathSync(pkg).startsWith(scratch+sep))
 }
 out.dependencies=Object.keys(tools).length
 execute('build',['run','build'])
 execute('test',['test'])
 const dist=join(scratch,'dist')
 const local=sorted('dist'),fresh=sorted(dist)
 assert.deepEqual(fresh,local)
 for(const f of local){
   const expected=sha(readFileSync(join('dist',f)))
   assert.equal(sha(readFileSync(join(dist,f))),expected,'Build mismatch '+f)
 }
 assert.deepEqual(inventory(),rows,'Source tree changed during verification')
 out.matched=local.length;out.passed=true
}finally{
 assert.equal(realpathSync(scratch),scratch)
 assert.ok(dirname(scratch)===realpathSync(work)&&scratch.startsWith(join(root,'.tmp',series,'clean-')))
 rmSync(scratch,{recursive:true,maxRetries:6,retryDelay:200})
 assert.ok(!existsSync(scratch))
 out.cleaned=true
 writeFileSync(join(report,'clean-checkout.json'),JSON.stringify(out,null,2))
}
console.log('PASS clean checkout',out.files,'files',out.bytes,'bytes',out.matched,'identical build files')
