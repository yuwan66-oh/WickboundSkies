import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
for(const name of process.argv.slice(2)){
 if(!/^v\d+\.\d+$/.test(name))throw Error('版本号格式无效')
 const root='archive/'+name+'/'
 const info=JSON.parse(readFileSync(root+'source.json','utf8'))
 let shared=0
 for(const [path,digest] of Object.entries(info)){
   const file=path.startsWith('assets/')&&!existsSync(root+path)?path:root+path
   if(file===path)shared++
   const expected=createHash('sha256').update(readFileSync(file)).digest('hex')
   assert.equal(digest,expected,name+' '+path)
 }
 console.log(name,Object.keys(info).length,'matched',shared,'shared assets')
}
