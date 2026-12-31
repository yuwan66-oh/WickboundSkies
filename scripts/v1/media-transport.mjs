/** Verify bytes inside the packaged app over its own origin, including
 * simultaneous overlapping media reads. Never open the user's profile. */
import {_electron} from 'playwright'
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathExe,observe,info,report} from '../lab.ts'
import {ready} from './ui.ts'

const sha=b=>createHash('sha256').update(b).digest('hex')
const asar=resolve(pathExe,'../resources/app.asar')
const published=JSON.parse(readFileSync(report+'/assets.json','utf8'))
assert.equal(sha(readFileSync(asar)),published.asar)
const result={asar:published.asar,passed:false,files:0,ranges:0,bytes:0,assets:[]}
const app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp/v1','media-read-'))]})
try{
 const page=await app.firstWindow(),o=result.o=observe(page)
 await ready(page,'hub')
 result.device=await info(page)
 const entries=published.assets.filter(t=>/\.(mp3|webp)$/.test(t.path))
 for(const row of entries){
   const file=row.path.slice('assets/'.length),bytes=readFileSync(row.path),n=bytes.length
   assert.equal(n,row.bytes)
   const audio=file.endsWith('mp3')
   const ranges=audio?[[0,0],[1,Math.min(n,8192)-1],[Math.floor(n/2),n-1],[n-53,n-1]]:[]
   const response=await page.evaluate(async ({file,ranges})=>{
     const ask=async(range)=>{
       const req=await fetch('./'+file,range?{headers:{Range:'bytes='+range.join('-')}}:{})
       const buf=await req.arrayBuffer()
       const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),x=>x.toString(16).padStart(2,'0')).join('')
       return {status:req.status,type:req.headers.get('content-type'),count:buf.byteLength,size:req.headers.get('content-length'),at:req.headers.get('content-range'),sha256:hash}
     }
     return Promise.all([ask(),...ranges.map(ask)])
   },{file,ranges})
   const [all,...slices]=response
   assert.equal(all.type,audio?'audio/mpeg':'image/webp')
   assert.equal(all.status,200)
   assert.equal(all.size,String(n));assert.equal(all.count,n)
   assert.equal(all.sha256,row.sha256,file)
   for(const [i,q] of slices.entries()){
     const [a,b]=ranges[i]
     assert.equal(q.status,206,file+' '+JSON.stringify(q))
     assert.equal(q.type,all.type)
     assert.equal(q.at,'bytes '+a+'-'+b+'/'+n)
     assert.equal(q.size,String(b-a+1));assert.equal(q.count,b-a+1)
     assert.equal(q.sha256,sha(bytes.subarray(a,b+1)),file)
   }
   result.files++
   result.bytes+=n
   result.ranges+=slices.length
   result.assets.push({file:row.path,all,slices})
 }
 assert.equal(result.ranges,100)
 assert.equal(result.files,entries.length)
 assert.equal(sha(readFileSync(asar)),result.asar)
 assert.deepEqual(o.errors,[]);assert.deepEqual(o.outside,[])
 result.passed=true
 console.log('PASS',result.files,'media files,',result.ranges,'range requests,',result.bytes,'bytes')
}finally{
 writeFileSync(report+'/native-transport.json',JSON.stringify(result,null,2))
 await app.close()
}
