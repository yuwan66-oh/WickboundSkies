const fs=require('node:fs')
const path=require('node:path')
// The source is never opened as a Chromium profile. Copy only the local database,
// validate its snapshot, and publish to a new directory in one rename.
function inheritDatabase(data,legacyRoot){
 const source=path.join(legacyRoot,'Local Storage','leveldb')
 const target=path.join(data,'Local Storage','leveldb')
 if(fs.existsSync(target)||!fs.existsSync(path.join(source,'CURRENT')))return false
 if(path.resolve(source)===path.resolve(target))return false
 const manifest=fs.readFileSync(path.join(source,'CURRENT'),'ascii').trim()
 if(!/^MANIFEST-\d+$/.test(manifest)||!fs.existsSync(path.join(source,manifest)))return false
 const snapshot=()=>{
   const files=new Map()
   for(const f of fs.readdirSync(source)){
     if(!/^(?:CURRENT|MANIFEST-\d+|\d+\.(?:log|ldb|sst))$/.test(f))continue
     const p=path.join(source,f)
     if(!fs.lstatSync(p).isFile())throw Error('旧版目录并非普通文件')
     files.set(f,fs.readFileSync(p))
   }
   return files
 }
 const before=snapshot()
 const parent=path.dirname(target)
 fs.mkdirSync(parent,{recursive:true})
 const temp=fs.mkdtempSync(path.join(parent,'read-0.2-'))
 for(const [f,buf] of before)fs.writeFileSync(path.join(temp,f),buf,{flag:'wx'})
 const after=snapshot()
 if(before.size!==after.size||[...before].some(([k,b])=>!after.get(k)?.equals(b)))throw Error('旧版存档正在变化，请先关闭旧版本')
 if(fs.existsSync(target))return false
 fs.renameSync(temp,target)
 return true
}
function inheritGame(data,dir){
 const sources=[path.join(dir,'WickboundData-v0.2'),path.resolve(dir,'..','..','v0.2','WickboundSkies-win32-x64','WickboundData')]
 return sources.some(old=>inheritDatabase(data,old))
}
module.exports={inheritDatabase,inheritGame}
