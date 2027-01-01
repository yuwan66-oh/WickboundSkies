const fs=require('node:fs')
const path=require('node:path')
// The source is never opened as a Chromium profile. Copy only the local database,
// validate its snapshot, and publish to a new directory in one rename.
function inheritDatabase(data,legacyRoot){
 const source=path.join(legacyRoot,'Local Storage','leveldb')
 const target=path.join(data,'Local Storage','leveldb')
 if(fs.existsSync(target)||!fs.existsSync(path.join(source,'CURRENT')))return false
 if(path.resolve(source)===path.resolve(target))return false
 const ordinary=p=>fs.lstatSync(p).isDirectory()
 if(![legacyRoot,path.dirname(source),source].every(ordinary)||!fs.lstatSync(path.join(source,'CURRENT')).isFile())throw Error('旧版存档目录无法核验，原件已保留。')
 const manifest=fs.readFileSync(path.join(source,'CURRENT'),'ascii').trim()
 if(!/^MANIFEST-\d+$/.test(manifest)||!fs.existsSync(path.join(source,manifest)))throw Error('旧版存档索引损坏，原件已保留。')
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
 const temp=fs.mkdtempSync(path.join(parent,'wick-import-'))
 try{
   for(const [f,buf] of before)fs.writeFileSync(path.join(temp,f),buf,{flag:'wx'})
   const after=snapshot()
   if(before.size!==after.size||[...before].some(([k,b])=>!after.get(k)?.equals(b)))throw Error('旧版存档正在变化，请先关闭旧版本')
   if(fs.existsSync(target))return false
   if(fs.realpathSync(path.dirname(temp))!==fs.realpathSync(parent)||path.basename(target)!=='leveldb')throw Error('无法核验新目录')
   fs.renameSync(temp,target)
   return true
 }finally{
   // Only remove files this attempt created. Never walk an existing profile.
   if(fs.existsSync(temp)&&path.dirname(fs.realpathSync(temp))===fs.realpathSync(parent)){
     for(const [name] of before){
       const file=path.join(temp,name)
       if(fs.existsSync(file))fs.unlinkSync(file)
     }
     fs.rmdirSync(temp)
   }
 }
}
function inheritGame(data,dir){
 if(fs.existsSync(path.join(data,'Local Storage','leveldb')))return false
 const local=path.resolve(dir)
 const adjacent=path.resolve(local,'..','..')
 const newer=['v1.1','v1.1.0','v1.0','v1.0.0'].map(v=>path.join(local,'WickboundData-'+v))
 const older=[path.join(local,'WickboundData-v0.2')]
 // Recognise only the documented version tree. An explicit copy has priority.
 const version=path.basename(path.dirname(local))
 if(/^v1\.[12](?:\.0)?$/i.test(version)){
   const folder='WickboundSkies-win32-x64'
   const ancestors=/^v1\.2/i.test(version)?['v1.1','v1.1.0','v1.0','v1.0.0']:['v1.0','v1.0.0']
   for(const prior of ancestors){
     const home=path.join(adjacent,prior)
     const primary=path.join(home,folder,'WickboundData')
     const alt=path.join(home,'WickboundSkies-Data'),owner=path.join(alt,'profile-origin.json')
     let marked=false,unclaimed=false
     try{
       const m=JSON.parse(fs.readFileSync(owner,'utf8'))
       marked=m.product==='WickboundSkies'&&m.folder===folder.toLowerCase()
     }catch(e){unclaimed=e.code==='ENOENT'}
     if(marked)newer.push(alt)
     newer.push(primary)
     if(unclaimed)newer.push(alt)
   }
   older.push(path.join(adjacent,'v0.2',folder,'WickboundData'))
 }
 return [...newer,...older].some(old=>inheritDatabase(data,old))
}
module.exports={inheritDatabase,inheritGame}
