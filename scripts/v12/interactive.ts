/** Read back the uniforms submitted by the running game. No application or
 * simulator test API is exposed. Input, transitions and clocks are live. */
import {type Page,type ElectronApplication} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'
import {launch,native,platform,inject,record} from '../v11/session'
import {point,ready} from '../v1/ui'
import {state,info,shots} from '../lab'
import {survey,courts,Tracery} from '../../src/view/field'
import {activeWarnings,cells,encode,exposed,forecast,iso,legal,preview,STEP,perform,type Battle,type Save} from '../../src/sim'
import {takes,restore,digest} from './frames'
import {selectCard} from './controls'
import {tip as describeCell} from '../../src/ui/feedback'

const capture=`(()=>{
 const c=document.querySelector('#world canvas'),gl=c.getContext('webgl2')
 const shot=window.__marks={calls:0,list:[],orig:gl.uniform4fv,read:null}
 gl.uniform4fv=function(location,buffer,...args){
   const out=shot.orig.call(this,location,buffer,...args)
   if(buffer?.length===196){
     if(!shot.read){
       const program=gl.getParameter(gl.CURRENT_PROGRAM)
       const slot=i=>gl.getUniformLocation(program,'uMarks['+i+']')
       if(!slot(0))return out
       shot.read=()=>{
         const marks=Array.from({length:49},(_,i)=>Array.from(gl.getUniform(program,slot(i))))
         const flow=Array.from(gl.getUniform(program,gl.getUniformLocation(program,'uFlow')))
         return {marks,flow,error:gl.getError(),ticks:shot.calls}
       }
     }
     shot.calls++
     shot.list.push([performance.now(),...buffer])
     if(shot.list.length>128)shot.list.shift()
   }
   return out
 }
})()`
type Uniforms={marks:number[][];flow:number[];error:number;ticks:number}
async function attach(page:Page){
 await page.evaluate(capture)
 await page.waitForFunction(()=>(window as any).__marks.calls>2)
}
async function read(page:Page,b:Battle,patterns:boolean,reduced:boolean){
 const r=await page.evaluate<Uniforms>('window.__marks.read()')
 assert.equal(r.error,0)
 assert.deepEqual(r.marks.map(z=>z[0]),survey(b).view.map(v=>v.flags))
 assert.equal(r.flow[1],+patterns)
 assert.equal(r.flow[3],+reduced)
 for(let i=0;i<49;i++){
   assert.equal(!!(r.marks[i][0]&1),!b.tiles[i].gone&&activeWarnings(b).some(w=>exposed(b,w,i)))
 }
 return r.marks
}
const files=takes()
const find=(key:string)=>files.find(t=>t.key===key)!
const viewports=[
  [1280,720,1],[1440,900,1.25],[2560,1080,1],[960,540,2],
  [1280,720,1.5],[1152,648,1.75]
]
const quick=process.argv.includes('--quick')
const result:any={platform,runs:[],verified:0,centres:0,frames:[],elapsed:0,mode:'Live mouse/keyboard, real BrowserWindow bounds on desktop, WebGL2 uniforms read back per position'}
const begun=Date.now()
const folder=shots+'/field'
mkdirSync(folder,{recursive:true})
async function photo(page:Page,key:string){
 const bytes=await page.screenshot({path:folder+'/'+key+'.jpg',quality:97,type:'jpeg'})
 result.frames.push({file:folder+'/'+key+'.jpg',sha256:digest(bytes)})
}
function focus(m:number[][]){
 return m.flatMap((v,i)=>v[3]?[i]:[])
}
async function shape(slot:number){
 const [width,height,dpr]=viewports[slot],id=width+'x'+height+'-'+dpr*100
 const {app,page,checks,end}=await launch(width,height,dpr,undefined,native?['--force-device-scale-factor='+dpr]:[])
 const row:any={id,checks,marks:0,centres:[],tips:0,flags:0,drags:[],preview:[]}
 result.runs.push(row)
 page.setDefaultTimeout(8600)
 const patterns=slot!==2, reduced=slot===1||slot===4, font=slot===2?0:slot===4?1:2
 const probe=(key:string)=>{
   const {s}=restore(find(key))
   s.settings={...s.settings,font,patterns,reduced,fast:slot>=4}
   return s
 }
 const show=async(s:Save)=>{
   await page.mouse.move(10,294)
   await inject(page,s)
   await page.evaluate(()=>document.fonts.ready.then(()=>{}))
   await attach(page)
   assert.equal(encode(await state(page)),encode(s))
   await page.waitForTimeout(390)
   return s.game!.battle!
 }
 const current=async(b:Battle)=>{
   const data=await read(page,b,patterns,reduced)
   row.marks+=49;result.verified+=49
   return data
 }
 try{
   await ready(page,'hub')
   if(native){
     row.bounds=await (app as ElectronApplication).evaluate(({BrowserWindow,screen},[w,h])=>{
       const win=BrowserWindow.getAllWindows()[0]
       // Moving a resized window can round both edges again at fractional
       // DPI. Place it first, then solve for the exact logical content area.
       const work=screen.getPrimaryDisplay().workArea
       win.setPosition(Math.max(0,(work.width-w-38)>>1),Math.max(0,(work.height-h-64)>>1))
       let a=w,b=h,box=win.getContentBounds()
       for(let n=0;n<6;n++){
         win.setContentSize(a,b)
         box=win.getContentBounds()
         if(box.width===w&&box.height===h)break
         a+=w-box.width;b+=h-box.height
       }
       return box
     },[width,height])
     assert.equal(row.bounds.width,width)
     assert.equal(row.bounds.height,height)
     await page.waitForTimeout(140)
   }
   await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height])
   row.device=await info(page)
   assert.ok(Math.abs(row.device.dpr-dpr)<.001)
   assert.equal(row.device.width,width);assert.equal(row.device.height,height)
   const still=probe(['patterns','yu-jie-danger','chen-zhong-danger','gui-xu-danger','yu-jie-elements','traps'][slot])
   const b=await show(still)
   row.seed=still.game!.seed;row.font=font;row.patterns=patterns;row.reduced=reduced
   const data=await current(b)
   assert.ok(data.every(v=>!v[1]&&!v[3]))
   await photo(page,id+'-rest')
   const rect=(await page.locator('#frame').boundingBox())!
   row.rect=rect
   assert.deepEqual(await page.evaluate(()=>[innerWidth,innerHeight]),[width,height])
   assert.ok(rect.width<=width+.6&&rect.height<=height+.6&&rect.x>=-1&&rect.y>=-1)
   for(const p of cells){
     const {x,y}=iso(p)
     await page.mouse.move(rect.x+rect.width*x/1600,rect.y+rect.height*y/900)
     await page.waitForFunction(pos=>(window as any).__marks.list.at(-1)[4+4*pos]===1,p)
     const lit=await current(b)
     assert.deepEqual(focus(lit),[p])
     assert.ok(lit[p][1]>.04)
     const element=page.locator('#aim .tip')
     const expected=!!describeCell(b,p)
     assert.equal(await element.count(),Number(expected),id+' hover tooltip '+p)
     const tip=expected?await element.boundingBox():null
     if(expected)assert.ok(tip)
     if(tip){
       row.tips++
       assert.ok(tip.x>=-1&&tip.y>=-1&&tip.x+tip.width<=width+1&&tip.y+tip.height<=height+1,id+' '+p)
       assert.ok(tip.x+tip.width<=rect.x+rect.width*302/1600+1||tip.x>=rect.x+rect.width*1298/1600-1,id+' tip intrudes '+p+' '+JSON.stringify([tip,rect]))
     }
     row.centres.push(p);result.centres++
   }
   await page.mouse.move(7,Math.floor(height/2))
   await page.waitForTimeout(reduced?64:480)
   assert.ok((await current(b)).every(m=>m[1]===0&&!m[3]))
   await page.evaluate('window.__marks.list=[]')
   await page.keyboard.down('Alt')
   await page.waitForTimeout(reduced?66:265)
   const ground=await current(b)
   for(const p of cells)assert.ok(b.tiles[p].gone?ground[p][1]===0:Math.abs(ground[p][1]-.72)<.012)
   const anchor=cells.find(p=>!b.tiles[p].gone)!
   const trace=()=>page.evaluate<number[]>('window.__marks.list.map(m=>m['+(2+4*anchor)+'])')
   const enter=(await trace()).filter(v=>v>0)
   assert.ok(enter.length)
   if(reduced)assert.ok(enter.every(x=>Math.abs(x-.72)<.001))
   else assert.ok(enter.some(x=>x<.69))
   assert.ok(enter.every((v,i)=>!i||v>=enter[i-1]))
   await photo(page,id+'-alt')
   // At 88.6% of the path from a centre to each edge midpoint, the
   // stroke is close but the requested tile is unambiguous. Alt targets
   // the ground, so a tall unit must not snap to its own feet here.
   row.edges=[]
   for(const [dx,dy] of [[33,16.5],[33,-16.5],[-33,16.5],[-33,-16.5]]){
     const trail:number[]=[]
     for(const p of cells){
       const {x,y}=iso(p)
       await page.mouse.move(rect.x+rect.width*(x+dx)/1600,rect.y+rect.height*(y+dy)/900)
       await page.waitForFunction(pos=>(window as any).__marks.list.at(-1)[4+4*pos]===1,p)
       const active=focus(await current(b))
       assert.deepEqual(active,[p],id+' '+p+' edge '+dx+','+dy)
       trail.push(active[0])
     }
     row.edges.push({dx,dy,trail})
   }
   await page.mouse.move(7,Math.floor(height/2))
   await page.waitForTimeout(reduced?65:420)
   assert.ok((await current(b)).every(v=>!v[3]))
   await page.evaluate('window.__marks.list=[]')
   await page.keyboard.up('Alt')
   await page.waitForTimeout(reduced?66:460)
   const leave=await trace()
   assert.ok(leave.every((v,i)=>!i||v<=leave[i-1]))
   if(!reduced)assert.ok(leave.some(x=>x>0&&x<.675))
   assert.ok((await current(b)).every(m=>m[1]===0&&!m[3]))
   row.fade={enter,leave}
   assert.equal(encode(await state(page)),encode(still))
   const walk=probe('step'),wb=await show(walk)
   await page.keyboard.press('g')
   await page.waitForTimeout(reduced?60:289)
   const range=await current(wb),steps=legal(wb,STEP)
   assert.ok(steps.length>=5)
   const marked=range.flatMap((v,p)=>v[1]>.1?[p]:[])
   assert.deepEqual(marked,steps)
   row.step={steps,marked,pick:focus(range)}
   await photo(page,id+'-step')
   await page.keyboard.press('Escape')
   await page.mouse.move(24,305)
   await page.waitForTimeout(reduced?75:475)
   assert.ok((await current(wb)).every(m=>m[1]===0&&!m[3]))
   assert.equal(encode(await state(page)),encode(walk))
   const keys=[['wen-zhong-drag','lantern'],['gui-xu-drag'],['yu-jie-drag','vane'],['chen-zhong-drag','kiln'],['gui-xu-drag'],['wen-zhong-drag']][slot]
   for(const key of keys){
     const t=find(key),run=probe(key),board=await show(run)
     const [,i,p]=t.cmd!
     assert.ok(i!=null&&p!=null)
     const actual=preview(board,i,p)!,marks=new Tracery()
     assert.ok(actual)
     marks.set(board,survey(board))
     marks.aim(p,actual,i);marks.tick(124,true)
     const loc=await point(page,p)
     await selectCard(page,i)
     await page.mouse.move(loc.x,loc.y,{steps:5})
     await page.locator('.hand .dragging').waitFor()
     await page.locator('#aim .tip').waitFor()
     await page.waitForTimeout(reduced?80:424)
     const shown=await current(board)
     assert.deepEqual(focus(shown),[p])
     for(const q of cells){
       assert.equal(shown[q][0],marks.values[q*4])
       assert.ok(Math.abs(shown[q][1]-marks.values[q*4+1])<.01,key+' '+q)
       if(shown[q][1])assert.equal(shown[q][2],marks.values[q*4+2])
     }
     assert.equal(encode(await state(page)),encode(run))
     const tip=await page.locator('#aim .tip').evaluate(el=>{
       const {x,y,width,height}=el.getBoundingClientRect()
       const overlap=[...el.querySelectorAll('.victim')].map(z=>Array.from(z.children).map(c=>c.getBoundingClientRect()))
         .filter(([a,b,c])=>a.right>b.left+1||b.right>c.left+1).length
       return {x,y,width,height,overlap,overflow:el.scrollWidth-el.clientWidth,text:el.querySelector('.total')?.textContent}
     })
     assert.equal(tip.overlap,0)
     assert.ok(tip.overflow<2)
     assert.ok(tip.y>=-1&&tip.y+tip.height<=height+1&&tip.x>=-1&&tip.x+tip.width<=width+1)
     const damage=forecast(board,actual).damage
     assert.ok(tip.text?.includes('预计伤害 '+damage))
     await photo(page,id+'-'+key)
     const before=digest(encode(run))
     assert.ok(perform(run,t.cmd!))
     await page.mouse.up()
     await page.waitForTimeout(780)
     const next=await state(page)
     assert.equal(digest(encode(next)),digest(encode(run)),key+' action or landing mismatch')
     if(next.game?.battle)await current(next.game.battle)
     row.drags.push({key,i,p,damage,tip,before,after:digest(encode(run))})
   }
   assert.deepEqual(checks,{errors:[],warnings:[],outside:[]})
   console.log(id,'PASS',row.centres.length,'centres',row.tips,'tips',row.edges.length*49,'edges',row.marks,'uniforms',row.drags.length,'drags')
 }finally{
   await end()
 }
}
try{
 for(const i of quick?[0]:viewports.keys())await shape(i)
 result.passed=true
}finally{
 result.elapsed=Date.now()-begun
 record(quick?'pointer-pilot':'pointer',result)
}
