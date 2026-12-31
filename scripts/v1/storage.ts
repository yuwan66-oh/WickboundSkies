import {chromium} from 'playwright'
import {preview} from 'vite'
import {strict as check} from 'node:assert'
import {readFileSync,writeFileSync} from 'node:fs'
import {click,state,observe,report,snap} from '../lab'
import {journey,sync,ready} from './ui'
import {encode,SAVE_KEY,verifiedBackup,decode} from '../../src/sim'
const sv=await preview({preview:{host:'127.0.0.1',port:4886}})
const browser=await chromium.launch({channel:'msedge',headless:true})
const ctx=await browser.newContext({viewport:{width:1280,height:720}})
const p=await ctx.newPage()
const result:any={o:[observe(p)],cases:[]}
const url=sv.resolvedUrls!.local[0]
try{
 await p.goto(url);const s=await journey(p,2,173)
 await sync(p,s,['visit',0])
 const original=encode(await state(p))
 const x=await p.evaluate(()=>{
   const start=Object.keys(localStorage).length
   let key=0,bytes=0,quota=''
   for(const n of [524288,32768,1024,32,1]){
      for(let j=0;j<64;j++){
         try{localStorage.setItem('qa-fill-'+key,'a'.repeat(n));bytes+=n;key++}
         catch(err){quota=(err as Error).name;break}
      }
   }
   return {bytes,quota,key,start}
 })
 result.quota=x
 check.equal(x.quota,'QuotaExceededError')
 await p.keyboard.press('e')
 await p.locator('#frame[data-backup=pending]').waitFor()
 check.equal(encode(await state(p)),original)
 await click(p,'settings')
 await snap(p,'storage-guard')
 await p.locator('#modal [data-do=slots]').click()
 const file=p.waitForEvent('download')
 await click(p,'exportSave')
 const path=report+'/memory-only.json'
 await (await file).saveAs(path)
 const backup=verifiedBackup(readFileSync(path,'utf8'))!
 check.equal(backup.game!.battle!.turn,2)
 await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(k.startsWith('qa-fill-'))localStorage.removeItem(k)})
 await click(p,'close');await click(p,'settings')
 await p.locator('button[data-key="calm"]').click()
 await click(p,'close')
 check.equal((await state(p)).game?.battle?.turn,2)
 result.cases.push('actual quota','last write safe','export from RAM','retry after quota')
 const a=await ctx.newPage()
 result.o.push(observe(a))
 await a.goto(url);await ready(a,'battle')
 const s2=await state(a)
 await a.keyboard.press('e')
 const after=encode(await state(a))
 check.notEqual(after,encode(s2))
 await p.locator('#frame[data-backup=pending]').waitFor()
 await p.keyboard.press('q');await p.keyboard.press('e')
 check.equal(encode(await state(a)),after)
 result.cases.push('concurrent tabs')
 await a.close()
 const old=await browser.newContext({viewport:{width:1366,height:768}})
 const demo=await old.newPage()
 result.o.push(observe(demo))
 await demo.addInitScript((key:string)=>{
    localStorage.setItem(key,'{invalid...')
    localStorage.setItem(key+'.previous','{incomplete')
 },SAVE_KEY)
 await demo.goto(url);await ready(demo,'hub')
 await click(demo,'role',1)
 check.equal(await demo.evaluate(key=>localStorage.getItem(key),SAVE_KEY),'{invalid...')
 await click(demo,'slots');await click(demo,'slot',1)
 check.equal((await state(demo)).slot,1)
 check.equal(await demo.evaluate(key=>localStorage.getItem(key),SAVE_KEY),'{invalid...')
 result.cases.push('both copies corrupt protected')
 for(const o of result.o){check.deepEqual(o.errors,[]);check.deepEqual(o.outside,[])}
 result.passed=true
 console.log(result)
}finally{
 writeFileSync(report+'/storage.json',JSON.stringify(result,null,2))
 await browser.close();await sv.close()
}
