/** Open the external inn examples without modifying a player profile. */
import {chromium,_electron} from 'playwright'
import {preview} from 'vite'
import {mkdirSync,readFileSync,mkdtempSync,writeFileSync} from 'node:fs'
import {strict as ok} from 'node:assert'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {observe,report,pathExe,click,info,shots} from '../lab.ts'
import {ready} from './ui.ts'
import {Reel,importReel} from '../../src/sim/index.ts'
const native=process.argv.includes('--native')
const host=native?'native':'web'
const sha=b=>createHash('sha256').update(b).digest('hex')
const root=report+'/inns/',guide=JSON.parse(readFileSync(root+'overview.json','utf8'))
const original=native?resolve(pathExe,'../resources/app.asar'):'releases/v1.0/WickboundSkies-Web/dist/index.html'
const record={passed:false,host,fingerprint:sha(readFileSync(original)),source:sha(readFileSync(root+'overview.json')),tapes:[],photos:[],steps:0,inns:0}
const dir=shots+'/choices'
mkdirSync(dir,{recursive:true})
let server,app
if(!native)server=await preview({build:{outDir:'releases/v1.0/WickboundSkies-Web/dist'},preview:{host:'127.0.0.1',port:4207}})
try{
 app=native?await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp/v1','inn-read-'))]}):await chromium.launch({channel:'msedge',headless:true})
 const page=native?await app.firstWindow():await app.newPage({viewport:{width:1600,height:900}})
 record.o=observe(page)
 if(server)await page.goto(server.resolvedUrls.local[0])
 await ready(page,'hub')
 record.device=await info(page)
 await click(page,'role',2);await click(page,'journal')
 const stored=async()=>sha(await page.evaluate(()=>JSON.stringify(localStorage)))
 record.before=await stored()
 async function photo(key){
   const image=dir+'/'+key+'.jpg'
   await page.mouse.move(1,1);await page.waitForTimeout(300)
   await page.screenshot({path:image,type:'jpeg',quality:96})
   record.photos.push({path:image,sha256:sha(readFileSync(image))})
 }
 for(const [i,f] of guide.files.entries()){
   const path=resolve(root,f.file),raw=readFileSync(path,'utf8')
   const g=guide.examples[f.id],end=g.leaves[f.k]
   ok.equal(sha(raw),f.digest)
   const t=new Reel(importReel(raw))
   ok.equal(t.length,f.steps)
   const chooser=page.waitForEvent('filechooser')
   await click(page,'loadTape')
   await (await chooser).setFiles(path)
   const range=page.locator('#scrub')
   await range.waitFor();ok.equal(Number(await range.getAttribute('max')),t.length)
   const logged=[]
   for(const j of [0,1]){
     const st=g.stops[f.k.slice(0,j)]
     await range.fill(String(st.step))
     await ready(page,'inn')
     ok.equal(Number(await range.inputValue()),st.step)
     const now=await page.locator('.station .vault strong').textContent()
     const terms=await page.locator('.station .vault small').textContent()
     const rate=await page.locator('.station .gamble strong').textContent()
     const explanation=await page.locator('.station .gamble span').textContent()
     const next=st.bonus*(j?3:2)
     ok.equal(+now.trim(),st.due)
     ok.equal(terms,st.pot+' 本金 × '+st.bonus)
     ok.equal(rate,'押入下幕　×'+next)
     ok.ok(explanation.includes('当前本金届时值 '+st.pot*next))
     if(f.id===11&&f.k==='SS')await photo(j?'settle-next':'first')
     if(f.id===11&&f.k==='GG'&&j)await photo('carry-next')
     await click(page,'nextStep')
     await ready(page,'map')
     ok.equal(Number(await range.inputValue()),st.step+1)
     const caption=await page.locator('.transport label span').textContent()
     ok.ok(caption.endsWith(f.k[j]==='G'?'封押入下幕':'落袋入下幕'))
     logged.push({step:st.step,now:+now.trim(),pot:st.pot,rate:st.bonus,next,caption})
     record.inns++
   }
   await range.fill(String(t.length))
   await ready(page,end.win?'victory':'defeat')
   ok.equal(Number(await range.inputValue()),t.length)
   if(end.win)ok.equal(Number((await page.locator('.end-reward b').textContent()).trim()),end.gold)
   else{
     const text=await page.locator('.loss-info p').last().textContent()
     ok.ok(text.includes('已落袋 '+end.gold+' 秘金')&&text.includes('失去 '+end.lost+' 秘金'))
   }
   if(f.id===11)await photo('ending-'+f.k)
   await click(page,'stopTape')
   await page.locator('[data-do="loadTape"]').waitFor()
   ok.equal(record.before,await stored())
   record.steps+=t.length
   record.tapes.push({f:f.file,digest:f.digest,logged,gold:end.gold,lost:end.lost,win:end.win})
   if(i%4===3)console.log(host,i+1,record.steps,record.inns)
 }
 record.after=await stored()
 ok.equal(record.after,record.before)
 ok.equal(record.steps,guide.actions);ok.equal(record.inns,96)
 ok.equal(record.photos.length,7)
 ok.deepEqual(record.o.errors,[]);ok.deepEqual(record.o.outside,[])
 ok.equal(record.fingerprint,sha(readFileSync(original)))
 record.passed=true
}finally{
 writeFileSync(report+'/'+host+'-inns.json',JSON.stringify(record,null,2))
 await app?.close();await server?.close()
}
