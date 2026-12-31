import {createServer} from 'node:http'
import {existsSync,createReadStream,statSync} from 'node:fs'
import {extname,dirname,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawn} from 'node:child_process'
const dir=dirname(fileURLToPath(import.meta.url))
const root=existsSync(resolve(dir,'dist','index.html'))?resolve(dir,'dist'):resolve(dir,'..','dist')
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
 '.woff2':'font/woff2','.webp':'image/webp','.mp3':'audio/mpeg','.png':'image/png','.json':'application/json; charset=utf-8','.md':'text/plain; charset=utf-8','.txt':'text/plain; charset=utf-8'}
export function serve(port=4192){
 if(!existsSync(resolve(root,'index.html')))throw Error('缺少 dist 资源，请完整解压浏览器版或先运行 npm run build。')
 const site=createServer((req,res)=>{
   const finish=(code)=>{res.writeHead(code);res.end()}
   if(!['GET','HEAD'].includes(req.method))return finish(405)
   try{
     const p=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname)
     const file=resolve(root,p==='/'?'index.html':'.'+p)
     const type=types[extname(file)]
     if(!file.startsWith(root+sep)||!type||!existsSync(file))return finish(404)
     const {size}=statSync(file)
     const header={'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'}
     const part=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
     const start=part?Number(part[1]):0
     const end=part?.[2]?Math.min(size-1,Number(part[2])):size-1
     if(start<0||start>end||start>=size)return finish(416)
     if(part)header['Content-Range']=`bytes ${start}-${end}/${size}`
     res.writeHead(part?206:200,{...header,'Content-Length':end-start+1})
     if(req.method==='HEAD')return res.end()
     const stream=createReadStream(file,{start,end})
     stream.on('error',()=>res.destroy())
     res.on('close',()=>stream.destroy())
     stream.pipe(res)
   }catch{finish(400)}
 })
 return site.listen(port,'127.0.0.1')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const site=serve()
 site.once('listening',()=>{
   const url='http://127.0.0.1:'+site.address().port+'/'
   console.log('烬海悬灯  '+url+'   Ctrl+C 退出')
   if(process.argv.includes('--open')&&process.platform==='win32'){
     spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'}).unref()
   }
 })
 site.once('error',err=>{
   console.error(err.code==='EADDRINUSE'?'端口 4192 正在使用，请先关闭已打开的游戏服务。':err.message)
   process.exitCode=1
 })
}
