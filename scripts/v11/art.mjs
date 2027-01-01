// Pack the approved masters without rewriting any v1.0 assets.
import sharp from 'sharp'
import {mkdirSync,existsSync} from 'node:fs'
const root='source-art/thunder/'
const sequence=(n,first)=>Array.from({length:n},(_,i)=>i+first)
async function sheet(name,folder,names,cols,rows,inset,trim=false){
 const source=root+name+'.png'
 const {width:w,height:h}=await sharp(source).metadata()
 mkdirSync('assets/'+folder,{recursive:true})
 for(const [i,id] of names.entries()){
   const x=i%cols,y=Math.floor(i/cols),left=Math.round(w*x/cols)+inset,top=Math.round(h*y/rows)+inset
   const width=Math.round(w*(x+1)/cols)-left-inset,height=Math.round(h*(y+1)/rows)-top-inset
   let tile=sharp(source).extract({left,top,width,height})
   if(trim)tile=sharp(await tile.png().toBuffer()).trim({threshold:8})
   if(name==='mechanisms')tile=tile.resize(410,520,{fit:'inside'})
   if(name==='crowns')tile=tile.resize(384,384)
   if(name==='relics')tile=tile.resize(352,352)
   await tile.webp({quality:94,alphaQuality:100,effort:5}).toFile('assets/'+folder+'/'+id+'.webp')
 }
}
await sheet('cards','card',sequence(9,84),3,3,4)
await sheet('relics','relic',sequence(6,42),3,2,1)
await sheet('crowns','medal',sequence(4,32),2,2,4)
await sheet('mechanisms','units',['lantern','kiln','vane'],3,1,0,true)
for(let i=0;i<8;i++){
 const key='tale-'+i
 if(!existsSync(root+key+'.png')&&process.argv.includes('--partial'))continue
 await sheet(key,'art',[key],1,1,0)
}
await sharp(root+'autumn.png').resize(550,306,{fit:'cover'}).webp({quality:95}).toFile('assets/card/86.webp')
for(const id of ['sword','lamp','scribe'])await sheet('surge-'+id,'art',['surge-'+id],1,1,0)
console.log('Packed the Thunder expansion.')
