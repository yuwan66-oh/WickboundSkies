import {expect,it,describe} from 'vitest'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
const {localMedia}=createRequire(import.meta.url)('../../desktop/media.cjs') as {
 localMedia:(load?:(filename:string)=>Promise<Buffer>)=>(name:string,req:Request)=>Promise<Response>
}
function request(range?:string,method='GET'){
 return new Request('https://game.invalid/dummy',{method,headers:range?{range}:{}})
}
const data=Buffer.from('ABCDEFGHIJ')
const create=()=>localMedia(async()=>data)
describe('packaged media transport',()=>{
 it('shares a single pending read, but consumption and byte ranges are independent',async()=>{
   let n=0
   const serve=localMedia(async()=>{n++;return data})
   const answers=await Promise.all(Array.from({length:80},(_,i)=>serve('music.mp3',request('bytes='+i%10+'-'))))
   expect(n).toBe(1)
   for(const [i,r] of answers.entries()){
     expect(r.status).toBe(206)
     expect(r.headers.get('Content-Type')).toBe('audio/mpeg')
     expect(r.headers.get('Accept-Ranges')).toBe('bytes')
     expect(r.headers.get('Content-Length')).toBe(String(10-i%10))
     expect(r.headers.get('Content-Range')).toBe('bytes '+i%10+'-9/10')
     expect(await r.text()).toBe('ABCDEFGHIJ'.slice(i%10))
   }
 })
 it('loads both local formats, including one complete loop in small chunks',async()=>{
   const serve=localMedia()
   for(const [file,type] of [['assets/music/bells.mp3','audio/mpeg'],['assets/art/abyss-king.webp','image/webp']]){
     const source=readFileSync(file)
     const r=await serve(file,request())
     expect(r.headers.get('Content-Type')).toBe(type)
     expect(r.status).toBe(200)
     expect(Buffer.from(await r.arrayBuffer()).equals(source)).toBe(true)
     const pieces=[]
     for(let pos=0;pos<source.length;pos+=65507){
       const q=await serve(file,request('bytes='+pos+'-'+(pos+65506)))
       expect(q.status).toBe(206)
       pieces.push(Buffer.from(await q.arrayBuffer()))
     }
     expect(Buffer.concat(pieces).equals(source)).toBe(true)
   }
 })
 it('separates readers, supports cancelling one response and starting over',async()=>{
   const serve=create(),r=await serve('clip.mp3',request('bytes=0-3'))
   await r.body!.cancel()
   expect(await (await serve('clip.mp3',request())).text()).toBe('ABCDEFGHIJ')
 })
 it('computes length for HEAD without returning a body',async()=>{
   const r=await create()('a.webp',request('bytes=8-','HEAD'))
   expect(r.status).toBe(200);expect(r.body).toBeNull()
   expect(r.headers.get('Content-Length')).toBe('10')
 })
 it('does not retain failed reads',async()=>{
   let i=0
   const serve=localMedia(async()=>{if(!i++)throw Error('failed');return data})
   expect((await serve('clip.mp3',request())).status).toBe(404)
   expect(await (await serve('clip.mp3',request())).text()).toBe('ABCDEFGHIJ')
 })
 it.each([['bytes=5-9','FGHIJ'],['bytes=0-0','A'],['Bytes=5-50','FGHIJ'],['bytes=-3','HIJ'],['bytes=-18','ABCDEFGHIJ']])('serves %s',async(spec,body)=>{
   const r=await create()('clip.mp3',request(spec))
   expect(r.status).toBe(206)
   expect(+r.headers.get('Content-Length')!).toBe(body.length)
   expect(await r.text()).toBe(body)
 })
 it.each(['bytes=-0','bytes=10-','bytes=6-2','bytes=999999999999999999999-'])('returns the file length on %s',async spec=>{
   const r=await create()('clip.mp3',request(spec))
   expect(r.status).toBe(416);expect(r.headers.get('Content-Range')).toBe('bytes */10')
   expect(r.body).toBeNull()
 })
 it.each(['bytes=1-2,8-9','bytes=-','invalid','time=4-8'])('uses full response for unsupported %s',async spec=>{
   const r=await create()('clip.mp3',request(spec))
   expect(r.status).toBe(200)
   expect(await r.text()).toBe('ABCDEFGHIJ')
 })
})
