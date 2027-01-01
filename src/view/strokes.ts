import {Texture} from 'pixi.js'

type Brush=CanvasRenderingContext2D
const tau=2*Math.PI
const noise=(n:number)=>{const v=Math.sin(n*97.345+245.84)*237.631;return v-Math.floor(v)}
/** The ink, metal and spark primitives are painted once during prewarm and
 * remain in GPU memory. No canvas reads or path tessellation during combat. */
function texture(w:number,h:number,paint:(c:Brush)=>void){
 const paper=document.createElement('canvas')
 paper.width=w;paper.height=h
 const c=paper.getContext('2d')!
 c.lineCap='round';c.lineJoin='round'
 paint(c)
 const tx=Texture.from(paper)
 tx.source.autoGenerateMipmaps=true;tx.source.autoGarbageCollect=false
 return tx
}
function ink(c:Brush,color:string,w:number){c.strokeStyle=color;c.lineWidth=w;c.stroke()}
function ring(c:Brush,r:number,w:number,color:string,start=0,end=tau){
 c.beginPath();c.arc(0,0,r,start,end);ink(c,color,w)
}
function spoke(c:Brush,a:number,b:number,w:number,color:string){
 c.beginPath();c.moveTo(a,0);c.lineTo(b,0);ink(c,color,w)
}
function dial(c:Brush){
 c.translate(420,420)
 const metal='#ffdb88',hot='#ffffd9',burn='#d77933'
 for(const [r,w] of [[390,3],[382,1],[359,1],[350,4],[260,3],[255,2],[234,1],[185,4],[180,1],[136,1],[85,4],[77,1],[29,3]])ring(c,r,w,metal)
 for(let i=0;i<144;i++){
   spoke(c,365,i%6===0?392:375,i%6===0?3.5:1.4,i%6===0?hot:metal)
   if(i%12===0)ring(c,245,4,burn,0,.27)
   c.rotate(tau/144)
 }
 // Eight trigrams. Read from inner line to outer line.
 for(const pattern of [7,3,5,1,0,4,2,6]){
   c.fillStyle=hot
   for(let k=0;k<3;k++){
     const x=278+21*k
     if(pattern&(1<<k))c.fillRect(x,-47,11,94)
     else{c.fillRect(x,-47,11,36);c.fillRect(x,11,11,36)}
   }
   c.rotate(Math.PI/8)
   spoke(c,260,352,2,metal)
   ring(c,318,2,metal,-.111,.111)
   c.rotate(Math.PI/8)
 }
 const points=Array.from({length:8},(_,i)=>[224*Math.sin(i*Math.PI/4),224*Math.cos(i*Math.PI/4)])
 for(let k=0;k<8;k++){
   const [x,y]=points[k],[a,b]=points[(k+3)%8]
   c.beginPath();c.moveTo(x,y);c.lineTo(a,b);ink(c,metal,2.6)
   c.beginPath();c.arc(x,y,8,0,tau);c.fillStyle='#ffffdc';c.fill()
   c.save();c.translate(x,y);ring(c,13,2,hot);c.restore()
 }
 // Seven stars of a dipper rising out of the central seal.
 c.beginPath()
 const stars=[[122,77],[89,19],[26,14],[-2,-27],[-53,-81],[-114,-58],[-63,0],[-2,-27]]
 for(const [x,y] of stars)c.lineTo(x,y)
 ink(c,metal,3)
 for(const [x,y] of stars){
   c.save();c.translate(x,y);c.beginPath();c.arc(0,0,7,0,tau);c.fillStyle='#ffffff';c.fill();ring(c,13,2,metal);c.restore()
 }
}
function slip(c:Brush){
 const g=c.createLinearGradient(0,0,118,240)
 g.addColorStop(0,'#541119');g.addColorStop(.5,'#d72f0f');g.addColorStop(1,'#651013')
 c.fillStyle=g;c.fillRect(7,5,104,232)
 c.strokeStyle='#ffd17a';c.lineWidth=3;c.strokeRect(7,5,104,232)
 c.lineWidth=1.4;c.strokeRect(13,11,92,219)
 c.fillStyle='#ffe699'
 c.textAlign='center';c.font='69px Brush,serif';c.fillText('敕',59,86)
 c.beginPath()
 for(const [x,y] of [[25,29],[44,16],[59,31],[74,16],[92,29],[59,24],[59,213],[37,193],[74,153],[27,130],[91,112],[74,93],[45,95],[29,109],[85,163],[79,198],[49,183],[39,214]])c.lineTo(x,y)
 ink(c,'#ffdc80',4)
}
function thunder(c:Brush,seed:number){
 const points=Array.from({length:33},(_,j)=>{
   const k=j/32
   return [160+Math.sin(Math.PI*k)*(Math.sin(12*k+seed)*22+(noise(seed*301+j)-.5)*53),660*k]
 })
 for(let i=3;i<28;i+=3){
   let [x,y]=points[i]
   c.beginPath();c.moveTo(x,y)
   const sign=noise(i+seed)>.5?1:-1
   for(let j=0;j<5;j++){
     x+=sign*(noise(i*2+j*77+seed)*33+2);y+=(noise(i*4+j*92+seed)-.17)*74
     c.lineTo(x,y)
   }
   ink(c,'#65dbffd9',2.4)
 }
 c.beginPath()
 for(const [x,y] of points)c.lineTo(x,y)
 ink(c,'#198fff38',42);ink(c,'#31caff85',21);ink(c,'#9afcff',10);ink(c,'#ffffff',5)
}
function wave(c:Brush){
 const curve=(dx:number,dy:number,short:number)=>{
   c.beginPath();c.moveTo(18+dx+short,313+dy)
   c.bezierCurveTo(224+dx,40+dy,580+dx,-50+dy,943+dx-short,235+dy)
 }
 const g=c.createLinearGradient(18,0,930,0)
 g.addColorStop(0,'#07312b00');g.addColorStop(.19,'#074846ae');g.addColorStop(.43,'#1b978c')
 g.addColorStop(.76,'#75f4db');g.addColorStop(1,'#ffffe6')
 curve(0,0,0)
 c.bezierCurveTo(568,38,187,224,18,313)
 c.fillStyle=g;c.fill()
 for(let i=0;i<60;i++){
   const width=noise(i+61),short=Math.pow(noise(i*34+19),2)*210
   curve((noise(i)-.5)*33,(noise(i+33)-.44)*116,short)
   ink(c,i%6===0?'#ffc86fa1':i%2===0?'#caffe993':'#21443892',width*2.7+.5)
 }
 curve(0,0,0);ink(c,'#ffd468',13);ink(c,'#fffde6',6)
 curve(2,-15,16);ink(c,'#f9e897cc',2)
}
function petal(c:Brush){
 const g=c.createLinearGradient(0,0,0,322)
 g.addColorStop(0,'#fff4bc');g.addColorStop(.14,'#ffbb37');g.addColorStop(.38,'#eb5209')
 g.addColorStop(.73,'#b0130600');g.addColorStop(1,'#ffbd49')
 c.beginPath();c.moveTo(70,316);c.bezierCurveTo(-17,228,6,113,93,4);c.bezierCurveTo(79,128,195,146,70,316)
 c.fillStyle=g;c.fill();ink(c,'#ffb54d',4)
 c.beginPath();c.moveTo(70,316);c.bezierCurveTo(49,224,17,172,93,4);ink(c,'#ffefbc',4)
}
function breakInk(c:Brush){
 c.translate(430,430)
 for(let j=0;j<15;j++){
   let x=0,y=0
   const len=173+noise(j+78)*231
   c.beginPath()
   for(let k=1;k<10;k++){
     const prevX=x,prevY=y
     x=k*len/9;y=(noise(321*j+13*k)-.5)*len*.102
     c.beginPath();c.moveTo(prevX,prevY);c.lineTo(x,y)
     if(k===4||k===7)c.lineTo(x*1.25,y+(noise(j+k)-.5)*133)
     ink(c,'#391819ad',Math.max(1,(10-k)*.75))
     ink(c,'#ffdb81',Math.max(.7,(10-k)*.246))
   }
   c.rotate(.31+noise(42+j)*.22)
 }
}
function streak(c:Brush){
 const g=c.createLinearGradient(0,0,520,0)
 g.addColorStop(0,'#ffffff00');g.addColorStop(.6,'#ffffff60');g.addColorStop(.92,'#ffffff');g.addColorStop(1,'#ffffff00')
 c.beginPath();c.moveTo(0,28);c.lineTo(470,14);c.lineTo(520,28);c.lineTo(470,42);c.closePath();c.fillStyle=g;c.fill()
}
function crest(c:Brush,label:string){
 c.translate(150,150)
 c.fillStyle='#160e09e6'
 c.beginPath()
 for(let j=0;j<180;j++){
   const a=tau*j/180,r=110+noise(j)*23
   c.lineTo(r*Math.cos(a),r*Math.sin(a))
 }
 c.fill()
 for(let i=0;i<340;i++){
   const a=noise(i)*tau,r=110+noise(i+753)*36
   c.fillStyle=i%3===0?'#ffe4a5':'#1e110a'
   c.beginPath();c.arc(r*Math.sin(a),r*Math.cos(a),noise(i+75)*3+.4,0,tau);c.fill()
 }
 c.fillStyle='#9d230fe0';c.fillRect(-86,-86,172,172)
 c.strokeStyle='#ffd883';c.lineWidth=4;c.strokeRect(-86,-86,172,172)
 c.lineWidth=1.7;c.strokeRect(-80,-80,160,160)
 c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff4b0';c.font='82px Brush,serif'
 c.fillText(label[0],-14,-29);c.fillText(label[1],16,40)
}
export async function strokes(){
 await document.fonts.load('82px Brush')
 const result:Record<string,Texture>={
   dial:texture(840,840,dial),paperSeal:texture(118,242,slip),inkArc:texture(960,415,wave),
   petal:texture(146,322,petal),fissure:texture(860,860,breakInk),speedLine:texture(520,56,streak),
   goldWave:texture(540,540,c=>{c.translate(270,270);ring(c,251,3.1,'#ffffff');ring(c,245,10,'#ffffff33');ring(c,237,1,'#ffffffaf')})
 }
 for(let i=0;i<4;i++)result['bolt'+i]=texture(320,660,c=>thunder(c,i))
 for(const s of ['碎钟','破阵','千钧','绝杀'])result['seal-'+s]=texture(300,300,c=>crest(c,s))
 return result
}
