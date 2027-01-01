import type {Page,Browser,ElectronApplication} from 'playwright'
import {click} from '../lab'
import {copyFileSync,existsSync,readdirSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {strict as check} from 'node:assert'
import {setTimeout as delay} from 'node:timers/promises'
/** Native downloads deliberately bypass the browser's "Save as" dialog.
 * Verify the new file in this isolated executable profile and retain a copy.
 */
export async function receive(app:Browser|ElectronApplication,page:Page,button:string,path:string){
 if(!('firstWindow' in app)){
   const download=page.waitForEvent('download')
   await click(page,button);await (await download).saveAs(path)
   return
 }
 const folder=join(await app.evaluate(({app})=>app.getPath('userData')),'Exports')
 const all=()=>existsSync(folder)?readdirSync(folder).filter(f=>f.endsWith('.json')):[]
 const before=new Set(all())
 // File size may become nonzero while Chromium is still renaming/locking the file.
 // Observe the same native download as the game and require its completion first.
 const observer=await app.evaluateHandle(({session})=>{
   const done=new Promise<string>(resolve=>{
     const timer=setTimeout(()=>resolve('timed out'),12000)
     session.defaultSession.once('will-download',(_event,item)=>{
       item.once('done',(_e,state)=>{clearTimeout(timer);resolve(state)})
     })
   })
   return {done}
 })
 try{
   await click(page,button)
   check.equal(await observer.evaluate(o=>o.done),'completed','native download')
 }finally{await observer.dispose()}
 for(let i=0;i<140;i++){
   const written=all().filter(f=>!before.has(f))
   if(written.length){
     check.equal(written.length,1)
     check.match(written[0],button==='exportTape'?/^Wickbound-replay-/:/^Wickbound-[123]-/)
     const file=join(folder,written[0])
     try{
       if(statSync(file).size){copyFileSync(file,path);return}
     }catch(err){
       if((err as NodeJS.ErrnoException).code!=='EBUSY'||i===139)throw err
     }
   }
   await delay(50)
 }
 throw Error('下载没有写入隔离用户目录')
}
