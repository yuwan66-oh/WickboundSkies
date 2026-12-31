import sharp from 'sharp'
import {existsSync,mkdirSync} from 'node:fs'
const src='source-art/expansion/'
const file=name=>src+name+'.png'
const img=name=>sharp(file(name))
async function atlas(name,cols,rows,paths,pad=0,trim=false){
 const {width,height}=await img(name).metadata()
 for(const [i,dest] of paths.entries()){
   const x=i%cols,y=Math.floor(i/cols)
   const left=Math.round(width*x/cols)+pad,top=Math.round(height*y/rows)+pad
   const w=Math.round(width*(x+1)/cols)-pad-left,h=Math.round(height*(y+1)/rows)-pad-top
   let cut=img(name).extract({left,top,width:w,height:h})
   if(trim)cut=sharp(await cut.png().toBuffer()).trim({threshold:12})
   await cut.webp({quality:94,alphaQuality:100,effort:5}).toFile('assets/'+dest+'.webp')
 }
}
async function scene(name){
 await img(name).webp({quality:95,effort:5}).toFile('assets/art/'+name+'.webp')
}
for(const name of ['orrery','bazaar','atlas-moon','atlas-pine'])await scene(name)
await atlas('ushers',2,1,['units/umbrella','units/hook'],0,true)
await atlas('cards-routes',4,3,Array.from({length:12},(_,i)=>'card/'+(48+i)),3)
const sequence=(len,folder,start=0)=>Array.from({length:len},(_,i)=>folder+'/'+(i+start))
mkdirSync('assets/medal',{recursive:true})
for(const name of ['scribe','rain','rain-king','abyss','abyss-king','map-rain','map-abyss','inn-rain','inn-abyss','ending'])await scene(name)
await atlas('denizens',3,2,['eel','drummer','heron','sentinel','moth','wyrm'].map(n=>'units/'+n),0,true)
await atlas('rulers',3,1,['bell','regent','dragon'].map(n=>'units/'+n),0,true)
await atlas('cards-seals',4,3,sequence(12,'card',60),4)
await atlas('cards-oath',4,3,sequence(12,'card',72),4)
await atlas('relics-museum',6,3,sequence(18,'relic',24),1)
await atlas('specials',2,2,['fx/mandala','fx/shards','fx/glass','fx/water'],1)
await atlas('nearfield',2,1,['art/eaves','art/bridge'])
await atlas('medals-a',4,4,sequence(16,'medal'),4)
await atlas('medals-b',4,4,sequence(16,'medal',16),4)
await img('scribe').extract({left:1090,top:8,width:321,height:321}).webp({quality:94}).toFile('assets/props/face2.webp')
for(const [name,left,width] of [['scribe',0,790],['scribe-attack',790,984]]){
 const a=await img('scholar-body').extract({left,top:0,width,height:887}).png().toBuffer()
 await sharp(a).trim({threshold:10}).resize({height:570}).webp({quality:95,alphaQuality:100}).toFile('assets/units/'+name+'.webp')
}
console.log('All three acts are ready.')
