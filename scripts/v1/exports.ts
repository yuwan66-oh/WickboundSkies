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
 await click(page,button)
 for(let i=0;i<140;i++){
   const written=all().filter(f=>!before.has(f))
   if(written.length){
     check.equal(written.length,1)
     check.match(written[0],button==='exportTape'?/^Wickbound-replay-/:/^Wickbound-[123]-/)
     const file=join(folder,written[0])
     if(statSync(file).size){copyFileSync(file,path);return}
   }
   await delay(50)
 }
 throw Error('下载没有写入隔离用户目录')
}
