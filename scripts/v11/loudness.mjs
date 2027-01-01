import {spawnSync} from 'node:child_process'
import {strict as assert} from 'node:assert'

/** Measure the decoded delivery file including intersample peaks. */
export function inspectSound(file){
 const args=['-nostdin','-hide_banner','-nostats','-v','info','-i',file,'-vn','-map','0:a:0','-af','ebur128=peak=true:framelog=verbose','-f','null','-']
 const run=spawnSync('ffmpeg',args,{windowsHide:true,encoding:'utf8',maxBuffer:4*1024*1024})
 assert.equal(run.status,0,run.stderr.slice(-650))
 const summary=run.stderr.split('Summary:').at(-1)
 const field=expr=>{
   const match=summary.match(expr)
   assert.ok(match,summary)
   const v=Number(match[1])
   assert.ok(Number.isFinite(v))
   return v
 }
 return {integratedLufs:field(/I:\s*(-?[\d.]+)\s*LUFS/),rangeLu:field(/LRA:\s*(-?[\d.]+)\s*LU/),truePeakDbtp:field(/Peak:\s*(-?[\d.]+)\s*dBFS/)}
}
