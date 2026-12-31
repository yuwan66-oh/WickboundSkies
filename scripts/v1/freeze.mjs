import {readdirSync,readFileSync,writeFileSync,copyFileSync,existsSync,mkdirSync} from 'node:fs'
import {join,dirname,relative,resolve} from 'node:path'
import {createHash} from 'node:crypto'
const label='v'+JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)
const target=resolve('archive',label)
if(existsSync(target))throw Error('快照已经存在，禁止覆盖')
const save=(p,f)=>{mkdirSync(dirname(f),{recursive:true});copyFileSync(p,f)}
const digest=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
const manifest={}
for(const tree of ['src','scripts','tests','desktop','archive/v0.2/src/sim','archive/v0.2/scripts','assets','docs']){
 for(const x of readdirSync(tree,{recursive:true,withFileTypes:true})){
   if(!x.isFile())continue
   const f=join(x.parentPath,x.name).replaceAll('\\','/')
   if(tree==='archive/v0.2/scripts'&&!/\/(strategy|routes|match)\.ts$/.test(f))continue
   if(tree!=='assets'){save(f,join(target,f));if(digest(f)!==digest(join(target,f)))throw Error(f)}
   manifest[f]=digest(f)
 }
}
for(const f of ['package.json','package-lock.json','tsconfig.json','index.html','vite.config.ts','.npmrc','README.md']){
 save(f,join(target,f));manifest[f]=digest(f)
}
writeFileSync(join(target,'source.json'),JSON.stringify(manifest,null,2))
console.log(label,Object.keys(manifest).length,'files including assets shared by SHA-256')
