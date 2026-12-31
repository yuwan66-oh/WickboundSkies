const path=require('node:path')
const fs=require('node:fs')
const {randomUUID}=require('node:crypto')
function accessible(dir){
  // Test the actual directory. Windows may allow opening an existing directory
  // but deny creating new files inside it. Only our own probe is removed.
  const probe=path.join(dir,'.probe-'+randomUUID())
  try{
    fs.mkdirSync(dir,{recursive:true})
    fs.writeFileSync(probe,'wick',{flag:'wx'});fs.unlinkSync(probe)
    return true
  }catch{return false}
}
function chooseProfile(root,specified,portable=true){
  if(specified){
    const data=path.resolve(specified)
    if(!accessible(data))throw Error('指定的灯卷目录无法写入。')
    return {data,direct:true}
  }
  const primary=path.join(root,portable?'WickboundData':'.cache/desktop-profile')
  const alt=path.resolve(root,'..','WickboundSkies-Data')
  const db=dir=>path.join(dir,'Local Storage','leveldb')
  const hasSave=dir=>fs.existsSync(path.join(db(dir),'CURRENT'))
  // A writable installation can have a separately read-only Local Storage.
  const available=dir=>accessible(dir)&&['Local Storage',path.join('Local Storage','leveldb')].every(child=>{
    const p=path.join(dir,child)
    return !fs.existsSync(p)||accessible(p)
  })
  if(!portable){
    if(!available(primary))throw Error('开发目录无法写入。')
    return {data:primary}
  }
  // Keep the active database after a read-only -> writable transition. A
  // relative owner label also travels with the two folders when relocated.
  // Never overwrite another install's adjacent profile, or replay a stale
  // primary into an established alternate.
  const ownerFile=path.join(alt,'profile-origin.json')
  const folder=path.basename(root).toLowerCase()
  const owner=()=>{
    try{
      const m=JSON.parse(fs.readFileSync(ownerFile,'utf8'))
      return m.product==='WickboundSkies'&&m.folder===folder?'same':'other'
    }catch(e){return e.code==='ENOENT'?'none':'other'}
  }
  const initial=owner()
  const present=hasSave(primary)
  const redirected=initial==='same'&&hasSave(alt)
  const unclaimed=initial==='none'&&hasSave(alt)&&!present
  if(!redirected&&!unclaimed&&available(primary))return {data:primary}
  if(initial==='other'||(initial==='none'&&present&&hasSave(alt))){
    throw Error('相邻的 WickboundSkies-Data 已有其他进度。请保留两份灯卷，将游戏放在单独的可写目录中。')
  }
  if(!available(alt))throw Error('无法写入相邻的 WickboundSkies-Data。请保留它与游戏文件夹，将两者一起移至可写位置。')
  if(initial==='none'){
    try{fs.writeFileSync(ownerFile,JSON.stringify({product:'WickboundSkies',folder}),{flag:'wx'})}
    catch(e){if(e.code!=='EEXIST'||owner()!=='same')throw e}
  }
  return {data:alt,redirected:true,original:!hasSave(alt)&&present?primary:null}
}
function exportsPath(data,filename){
  if(!/^Wickbound-(?:[123]-\d+|replay-\d+)\.json$/.test(filename))throw Error('无效文件名')
  const out=path.join(data,'Exports')
  fs.mkdirSync(out,{recursive:true})
  let file=path.join(out,filename)
  if(fs.existsSync(file))file=path.join(out,filename.slice(0,-5)+'-'+randomUUID().slice(0,8)+'.json')
  return file
}
module.exports={chooseProfile,exportsPath}
