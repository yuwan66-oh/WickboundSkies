/** Make only the inputs used by the four test suites on a clean checkout.
 * Existing archived inputs are never replaced. Releases, saves, reports and
 * binary reference builds are not required for the unit tests. */
import {readFileSync,writeFileSync,existsSync,lstatSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,dirname} from 'node:path'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
const root=fileURLToPath(new URL('../../',import.meta.url))
const list=JSON.parse(readFileSync(join(root,'test-support/inputs.json'),'utf8'))
const unique=new Set()
const pending=[]
function pathFor(p){
 assert.match(p,/^[a-zA-Z0-9_.\/-]+$/)
 let path=root
 for(const component of p.split('/')){
   assert.ok(component&&component!=='.'&&component!=='..')
   path=join(path,component)
   if(existsSync(path))assert.ok(!lstatSync(path).isSymbolicLink(),'Unexpected link at '+p)
 }
 return path
}
const sha=buf=>createHash('sha256').update(buf).digest('hex')
for(const [name,source,expected] of list){
 assert.match(name,/^v(?:0\.[28]|1\.0)\/(src|desktop|scripts|tests|assets|archive|package\.json|vite\.config\.ts)(?:\/|$)/)
 assert.match(source,/^(?:assets\/card|desktop|scripts|src|tests|test-support)\/|^vite\.config\.ts$/)
 assert.ok(!unique.has(name));unique.add(name)
 const destination=pathFor('archive/'+name)
 if(existsSync(destination)){
   assert.equal(sha(readFileSync(destination)),expected,'Modified historical input: '+name)
   continue
 }
 const bytes=readFileSync(pathFor(source))
 assert.equal(sha(bytes),expected,'Historical fixture source differs: '+source)
 pending.push({destination,bytes,expected})
}
for(const {destination,bytes,expected} of pending){
 mkdirSync(dirname(destination),{recursive:true})
 writeFileSync(destination,bytes,{flag:'wx'})
 assert.equal(sha(readFileSync(destination)),expected)
}
console.log('Historical test inputs verified:',unique.size,'created:',pending.length)
