/**
 * A packed file: fetch can return the entire MP3 for a small range seek.
 * Keep one immutable Blob per local media file for this app process.
 * Blob.slice shares the bytes; a new response gets a fresh readable stream.
 * No OS cache, disk cache or dynamically generated file is needed.
 */
const {readFile}=require('node:fs/promises')
const {Blob}=require('node:buffer')

function selectRange(value,length){
  // A missing or malformed Range is an ordinary request. This server does
  // not offer multipart ranges. A valid but unsatisfied range needs a 416.
  if(!value||value.length>128)return null
  const hit=/^bytes=(\d*)-(\d*)$/i.exec(value.trim())
  if(!hit||(!hit[1]&&!hit[2]))return null
  const from=hit[1]?Number(hit[1]):Math.max(0,length-Number(hit[2]))
  const to=hit[1]&&hit[2]?Math.min(length-1,Number(hit[2])):length-1
  if(!Number.isSafeInteger(from)||from>=length||from>to)return false
  return {from,to}
}
function localMedia(load=readFile){
  // Only invoked for existing game paths resolved inside the immutable
  // dist tree by main.cjs. Cache pending reads too, including simultaneous
  // WebGL and <img> requests for the same WebP.
  const entries=new Map()
  return async function serve(file,request){
    const type=/\.mp3$/i.test(file)?'audio/mpeg':'image/webp'
    const key=process.platform==='win32'?file.toLowerCase():file
    if(!entries.has(key)){
      const reading=Promise.resolve().then(()=>load(file)).then(bytes=>new Blob([bytes],{type}))
      entries.set(key,reading)
      reading.catch(()=>{if(entries.get(key)===reading)entries.delete(key)})
    }
    let blob
    try{blob=await entries.get(key)}catch{
      return new Response('Missing media',{status:404})
    }
    const size=blob.size,head=request.method==='HEAD'
    const range=head?null:selectRange(request.headers.get('range'),size)
    const headers={'Content-Type':type,'Accept-Ranges':'bytes','Cache-Control':'private, max-age=0, must-revalidate'}
    if(range===false){
      headers['Content-Range']='bytes */'+size
      headers['Content-Length']='0'
      return new Response(null,{headers,status:416})
    }
    if(range){
      headers['Content-Range']='bytes '+range.from+'-'+range.to+'/'+size
      blob=blob.slice(range.from,range.to+1,type)
    }
    headers['Content-Length']=String(blob.size)
    return new Response(head?null:blob,{headers,status:range?206:200})
  }
}
module.exports={localMedia}
