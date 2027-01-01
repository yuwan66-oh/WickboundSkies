import {chromium} from 'playwright'
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
import {once} from 'node:events'
import type {Server} from 'node:net'
import {preview} from 'vite'
import {ready} from '../v1/ui'
import {observe} from '../lab'
import {stageFrame,releaseFrame} from './controls'
import {takes,restore,digest,folder,primary,extras} from './frames'

const draft=process.argv.includes('--draft')
const filter=process.argv.find(x=>x.startsWith('--keys='))?.slice(7).split(',')
const samples=takes().filter(t=>!filter||filter.some(k=>t.key.includes(k)))
assert.ok(samples.length)
const saveTo=draft||filter?'.tmp/v12/compare':'screenshots/v1.2'
const report=saveTo.startsWith('.tmp')?saveTo:folder
for(const path of [saveTo,report])mkdirSync(path,{recursive:true})
const images=draft?['v1.2'] as const:['v1.1','v1.2'] as const
const edge=await chromium.launch({channel:'msedge',headless:true})
const run:any={edge:edge.version(),viewport:[1920,1080],entries:samples.map(t=>restore(t).meta),builds:[],passed:false}
if(!filter)assert.deepEqual(run.entries.map((m:any)=>m.key),[...primary,...extras])
try{
 for(const version of images){
   const home=resolve('releases',version,'WickboundSkies-Web')
   const path=saveTo+'/'+version
   mkdirSync(path,{recursive:true})
   let server:Server
   if(draft){
      const host=await preview({preview:{host:'127.0.0.1',port:0}})
      server=host.httpServer
   }else{
      const {serve}=await import(pathToFileURL(resolve(home,'serve.mjs')).href)
      server=serve(0);await once(server,'listening')
   }
   const address=server.address()!
   assert.ok(typeof address==='object'&&address.address==='127.0.0.1')
   const page=await edge.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
   const checks=observe(page)
   page.setDefaultTimeout(18500)
   const batch:any={version,draft,checks,web:digest(readFileSync(draft?'dist/index.html':resolve(home,'dist/index.html'))),shots:{}}
   run.builds.push(batch)
   try{
      await page.goto('http://127.0.0.1:'+address.port+'/')
      await ready(page,'hub')
      for(const t of samples){
        const status=await stageFrame(page,t,version)
        const file=path+'/'+t.key+'.jpg'
        const bytes=await page.screenshot({path:file,type:'jpeg',quality:97,scale:'device'})
        await releaseFrame(page,t)
        const {meta,...evidence}=status
        batch.shots[t.key]={...evidence,sha256:digest(bytes),bytes:bytes.length}
        console.log(version,t.key,evidence.before.slice(0,9),evidence.after.slice(0,9),evidence.clock,evidence.target??'')
        assert.deepEqual(checks,{errors:[],warnings:[],outside:[]})
      }
   }finally{
      await page.context().close()
      await new Promise<void>(done=>server.close(()=>done()))
   }
 }
 if(!draft){
   for(const {key} of samples){
     const [a,b]=run.builds.map((v:any)=>v.shots[key])
     for(const k of ['before','after','target','tile','clock','dragging'])assert.equal(a[k],b[k],key+' '+k)
     assert.notEqual(a.sha256,b.sha256,key+' had identical pixels')
   }
 }
 run.passed=true
 console.log('PASS',samples.length,images.length)
}finally{
 writeFileSync(report+'/compare.json',JSON.stringify(run,null,2))
 await edge.close()
}
