import {it,expect,afterEach} from 'vitest'
import {join,resolve,dirname} from 'node:path'
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync,readFileSync,realpathSync,rmSync,mkdtempSync,existsSync} from 'node:fs'
const {inheritGame}=createRequire(import.meta.url)('../../desktop/migration.cjs')
const roots:string[]=[]
const scratch=resolve('.tmp/v12')
const product='WickboundSkies-win32-x64'
const db=(p:string)=>join(p,'Local Storage','leveldb')
function init(){
 mkdirSync(scratch,{recursive:true})
 const top=mkdtempSync(join(scratch,'v12-slots-'))
 roots.push(top)
 const root=join(top,'v1.2',product),active=join(root,'WickboundData')
 const old=join(top,'v1.0',product,'WickboundData')
 const newer=join(top,'v1.1',product,'WickboundData')
 const backup=join(top,'v1.1','WickboundSkies-Data')
 const text=(path=active)=>readFileSync(join(db(path),'000003.ldb'),'utf8')
 function write(path:string,tag:string){
   mkdirSync(db(path),{recursive:true})
   for(const f of ['MANIFEST-000002','000003.ldb','LOCK','LOG'])writeFileSync(join(db(path),f),tag)
   writeFileSync(join(db(path),'CURRENT'),'MANIFEST-000002\n')
 }
 write(old,'1.0');write(newer,'1.1')
 return {root,active,newer,backup,text,write}
}
afterEach(()=>{
 for(const path of roots.splice(0)){
   expect(dirname(realpathSync(path))).toBe(realpathSync(scratch))
   expect(realpathSync(path)).toBe(path)
   rmSync(path,{recursive:true})
 }
})
it('自动选择相邻的 v1.1，旧文件原封保留',()=>{
 const {active,newer,text,root}=init()
 expect(inheritGame(active,root)).toBe(true)
 expect(text()).toBe('1.1');expect(text(newer)).toBe('1.1')
 expect(existsSync(join(db(active),'LOG'))).toBe(false)
 writeFileSync(join(db(active),'000003.ldb'),'1.2')
 expect(inheritGame(active,root)).toBe(false)
 expect(text()).toBe('1.2');expect(text(newer)).toBe('1.1')
})
it.each(['v1.1','v1.1.0','v1.0'])('明确放置的 %s 副本优先',v=>{
 const {active,text,root,write}=init()
 write(join(root,'WickboundData-'+v),v+' manual')
 expect(inheritGame(active,root)).toBe(true);expect(text()).toBe(v+' manual')
})
it.each([true,false])('按归属确定是否读取备用卷 · %s',own=>{
 const {active,backup,text,root,write}=init()
 write(backup,'alternate')
 writeFileSync(join(backup,'profile-origin.json'),JSON.stringify({product:'WickboundSkies',folder:own?product.toLowerCase():'other'}))
 expect(inheritGame(active,root)).toBe(true);expect(text()).toBe(own?'alternate':'1.1')
})
it('旧版索引缺损时不退回更早的卷，不产生副本',()=>{
 const {root,active,newer,text}=init()
 writeFileSync(join(db(newer),'CURRENT'),'MANIFEST-000007\n')
 expect(()=>inheritGame(active,root)).toThrow(/索引/)
 expect(existsSync(db(active))).toBe(false);expect(text(newer)).toBe('1.1')
})
