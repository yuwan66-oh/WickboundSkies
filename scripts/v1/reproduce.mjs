/** Rebuild the current production renderer in memory.
 * No filesystem output from Vite. Compare both generated chunks and the
 * entire static tree against dist, the Web payload and Electron ASAR.
 * This is a reproducibility check within this lockfile and toolchain,
 * not a guarantee of identical runtime executables across other machines.
 */
import {strict as check} from 'node:assert'
import {readFileSync,readdirSync,existsSync,writeFileSync} from 'node:fs'
import {resolve,normalize,relative} from 'node:path'
import {build,version as viteVersion} from 'vite'
import {extractFile} from '@electron/asar'
import {createHash} from 'node:crypto'
const hash=buf=>createHash('sha256').update(buf).digest('hex')
const version=JSON.parse(readFileSync('package.json','utf8')).version
check.match(version,/^1\.[12]\.0$/)
const series='v'+version.slice(0,3)
const report='reports/'+series+'/rebuild.json'
const seal=!existsSync(report)||process.argv.includes('--snapshot')
const asar='releases/'+series+'/WickboundSkies-win32-x64/resources/app.asar'
const front='releases/'+series+'/WickboundSkies-Web/dist/'
const files=(dir)=>readdirSync(dir,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>relative(dir,resolve(f.parentPath,f.name)).replaceAll('\\','/')).sort()
const inventory=files('dist')
const master=files('assets')
const result=await build({logLevel:'error',build:{write:false,copyPublicDir:false,emptyOutDir:false}})
const chunks=(Array.isArray(result)?result:[result]).flatMap(q=>q.output)
const bundle={}
for(const chunk of chunks){
 const {fileName:k,type}=chunk
 check.ok(k&&!bundle[k])
 const buf=Buffer.from(type==='chunk'?chunk.code:chunk.source)
 bundle[k]={kind:type,bytes:buf.length,sha256:hash(buf)}
}
check.ok(Object.hasOwn(bundle,'index.html'))
const generated=Object.keys(bundle)
for(const k of master){
 const b=readFileSync('assets/'+k)
 check.ok(!Object.hasOwn(bundle,k),k)
 bundle[k]={kind:'asset',bytes:b.length,sha256:hash(b)}
}
check.deepEqual(Object.keys(bundle).sort(),inventory)
check.deepEqual(files(front),inventory)
for(const k of inventory){
 const c=bundle[k]
 for(const [dest,data] of [['dist',readFileSync('dist/'+k)],['Web',readFileSync(front+k)],['ASAR',extractFile(asar,normalize('dist/'+k))]]){
   check.equal(c.bytes,data.length,dest+' bytes '+k)
   check.equal(c.sha256,hash(data),dest+' digest '+k)
   if(generated.includes(k)&&/\.(js|css|html)$/.test(k)){
     check.doesNotMatch(data.toString('utf8'),/(?:[a-z]:[\\/]+Users[\\/]+|Codex work[\\/]+Game[\\/]+WickboundSkies|WickboundData[\\/]+Local Storage)/i)
   }
 }
}
const summary={version,vite:viteVersion,node:process.version,passed:true,lock:hash(readFileSync('package-lock.json')),asar:hash(readFileSync(asar)),
 sources:files('src').length,assets:master.length,generated:generated.sort(),files:inventory.length,
 bytes:Object.values(bundle).reduce((n,k)=>n+k.bytes,0),
 bundle:Object.fromEntries(inventory.map(path=>[path,bundle[path]]))}
if(seal){
 if(existsSync(report)){
    const data=readFileSync(report),old=JSON.parse(data)
    const prior='reports/'+series+'/rebuild-'+old.asar+'.json'
    check.match(old.asar,/^[a-f0-9]{64}$/)
    if(!existsSync(prior))writeFileSync(prior,data,{flag:'wx'})
    else check.equal(hash(data),hash(readFileSync(prior)))
 }
 writeFileSync(report,JSON.stringify(summary,null,2))
}
else if(existsSync(report)){
 const original=JSON.parse(readFileSync(report,'utf8'))
 check.deepEqual(summary.bundle,original.bundle)
 check.equal(summary.lock,original.lock);check.equal(summary.asar,original.asar)
}
console.log('PASS production rebuild',summary.generated.length,'generated,',summary.assets,'static,',summary.files,'verified against dist, Web and ASAR')
