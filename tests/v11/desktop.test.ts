import {describe,it,expect,afterEach} from 'vitest'
import {join,resolve,dirname,sep} from 'node:path'
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync,readFileSync,mkdtempSync,rmSync,realpathSync,readdirSync,existsSync} from 'node:fs'
const {inheritGame,inheritDatabase}=createRequire(import.meta.url)('../../desktop/migration.cjs')
const parent=resolve('.tmp/v11')
const homes:string[]=[]
const product='WickboundSkies-win32-x64'
const db=(path:string)=>join(path,'Local Storage','leveldb')
function profile(folder:string,content:string){
 const dest=db(folder)
 mkdirSync(dest,{recursive:true})
 for(const key of ['MANIFEST-000002','000003.ldb','000004.log','000005.sst','LOCK','LOG','LOG.old','.cache'])writeFileSync(join(dest,key),content)
 writeFileSync(join(dest,'CURRENT'),'MANIFEST-000002\n')
 writeFileSync(join(folder,'window.json'),'{}')
}
function rig(){
 mkdirSync(parent,{recursive:true})
 const base=mkdtempSync(join(parent,'roots-'));homes.push(base)
 const root=join(base,'v1.1',product),active=join(root,'WickboundData')
 const home=join(base,'v1.0',product,'WickboundData'),old=join(base,'v0.2',product,'WickboundData')
 const fallback=join(base,'v1.0','WickboundSkies-Data')
 const manual=join(root,'WickboundData-v1.0')
 const content=()=>readFileSync(join(db(active),'000003.ldb'),'utf8')
 return {base,root,active,home,old,fallback,manual,content}
}
afterEach(()=>{
 for(const dir of homes.splice(0)){
   const target=realpathSync(dir)
   if(dirname(target)!==realpathSync(parent)||!target.startsWith(realpathSync('.')+sep+'.tmp'+sep+'v11'+sep+'roots-'))throw Error('Unexpected migration test path')
   rmSync(target,{recursive:true})
 }
})
describe('Windows 便携版首次启动迁移',()=>{
 it('优先 1.0，仅复制完整 LevelDB，原件、日志、窗口与缓存分离',()=>{
   const {home,old,active,root,content}=rig()
   profile(home,'三卷');profile(old,'早期')
   expect(inheritGame(active,root)).toBe(true)
   expect(content()).toBe('三卷')
   expect(readdirSync(db(active)).sort()).toEqual(['000003.ldb','000004.log','000005.sst','CURRENT','MANIFEST-000002'])
   expect(existsSync(join(active,'window.json'))).toBe(false)
   writeFileSync(join(db(active),'000003.ldb'),'新进度')
   expect(inheritGame(active,root)).toBe(false)
   expect(inheritDatabase(active,home)).toBe(false)
   expect(content()).toBe('新进度')
   expect(readFileSync(join(db(home),'000003.ldb'),'utf8')).toBe('三卷')
 })
 it.each(['same','other','missing','corrupt'])('备用目录归属 %s',mode=>{
   const {home,fallback,root,active,content}=rig()
   profile(home,'原装');profile(fallback,'备用')
   if(mode!=='missing')writeFileSync(join(fallback,'profile-origin.json'),mode==='corrupt'?'?':JSON.stringify({product:'WickboundSkies',folder:mode==='same'?product.toLowerCase():'other'}))
   expect(inheritGame(active,root)).toBe(true)
   expect(content()).toBe(mode==='same'?'备用':'原装')
 })
 it.each(['manual','fallback','old'])('支持手动副本、无主备用卷与 v0.2 原路迁入 · %s',key=>{
   const z=rig()
   profile(z.old,'old')
   if(key!=='old')profile(z.fallback,'fallback')
   if(key==='manual'){profile(z.home,'home');profile(z.manual,'manual')}
   expect(inheritGame(z.active,z.root)).toBe(true)
   expect(z.content()).toBe(key)
 })
 it('索引异常需保留源，不得以更老的一卷代替新进度',()=>{
   const {root,active,home,old}=rig()
   profile(home,'1.0');profile(old,'0.2')
   writeFileSync(join(db(home),'CURRENT'),'MANIFEST-000009\n')
   expect(()=>inheritGame(active,root)).toThrow(/索引/)
   expect(existsSync(db(active))).toBe(false)
   expect(readFileSync(join(db(home),'000003.ldb'),'utf8')).toBe('1.0')
 })
 it('不从无关的上级路径迁入、不写入已存在的空数据库',()=>{
   const {root,active,home,base}=rig()
   profile(home,'1.0')
   expect(inheritGame(active,join(base,'not-a-version',product))).toBe(false)
   mkdirSync(db(active),{recursive:true})
   expect(inheritGame(active,root)).toBe(false)
   expect(readdirSync(db(active))).toEqual([])
 })
})
