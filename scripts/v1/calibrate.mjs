// Evaluate observed variants in isolated snapshots, no hooks in the game.
import {readFileSync as read,writeFileSync as write,existsSync,cpSync,mkdirSync,copyFileSync as copy} from 'node:fs'
import {spawn} from 'node:child_process'
import {resolve} from 'node:path'
const stem=process.argv[2]||'runes'
const dir=resolve('.tmp/v1/calibration-'+stem)
if(existsSync(dir))throw Error('Refusing to overwrite a previous lab')
mkdirSync(dir,{recursive:true})
const candidates=JSON.parse(read('scripts/v1/'+stem+'.json','utf8'))
const {offset,count,modes,workers,experiments}=candidates
for(const [test,{roles,deck,edits}] of Object.entries(experiments)){
 const root=dir+'/'+test
 mkdirSync(root+'/scripts/v1',{recursive:true})
 cpSync('src/sim',root+'/src/sim',{recursive:true})
 for(const f of ['package.json','scripts/strategy.ts','scripts/v1/policy.ts','scripts/v1/matrix.ts'])copy(f,root+'/'+f)
 for(const [fkey,changes] of Object.entries(edits||{})){
   const f=root+'/'+(fkey.includes('/')?fkey:'src/sim/'+fkey+'.ts')
   let code=read(f,'utf8')
   for(const [from,to] of changes){
     if(!code.includes(from))throw Error(f+' '+from)
     code=code.replace(from,to)
   }
   write(f,code)
 }
 const matrix=root+'/scripts/v1/matrix.ts'
 const change=Object.entries(deck||{}).map(([role,arr])=>'classes['+role+'].deck='+JSON.stringify(arr)).join('\n')
 write(matrix,read(matrix,'utf8').replaceAll('of classes.keys()', 'of '+JSON.stringify(roles)).replace('const root=',change+'\nconst root='))
 const label=stem+'-'+test
 const proc=spawn(process.execPath,['--import','tsx','scripts/v1/matrix.ts',label,''+offset,''+count,modes,''+workers],{cwd:root,windowsHide:true,stdio:'inherit'})
 await new Promise((ok,fail)=>proc.on('exit',n=>n?fail(Error('Calibration failed '+test)):ok()))
 const where='reports/v'+JSON.parse(read('package.json','utf8')).version.slice(0,3)+'/'+label
 cpSync(root+'/'+where,where,{recursive:true,errorOnExist:true,force:false})
 write(where+'/conditions.json',JSON.stringify(candidates,null,2))
}
