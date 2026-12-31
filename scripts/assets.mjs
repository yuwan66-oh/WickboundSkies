// Atlas coordinates were measured on the generated PNG masters. Never key out painted whites.
import sharp from 'sharp'
import {copyFile, mkdir, writeFile} from 'node:fs/promises'
import pngToIco from 'png-to-ico'
const base='source-art/'
const image=(name)=>sharp(base+name+'.png')
for(const name of ['card','art','props','fonts','units','relic','fx'])await mkdir('assets/'+name,{recursive:true})
for(const name of ['atlas','cloudsea','tea','sword','lamp','eclipse','jade-storm','kiln']){
  await image(name).webp({quality:94,effort:5}).toFile('assets/art/'+name+'.webp')
}
async function part(src,dest,[left,top,right,bottom]){
  await image(src).extract({left,top,width:right-left,height:bottom-top}).webp({quality:94,alphaQuality:100}).toFile('assets/'+dest+'.webp')
}
for(const [n,sheet] of ['gale','ember','storm','fate'].entries()){
  const source='cards-'+sheet
  const {width,height}=await image(source).metadata()
  for(let i=0;i<12;i++){
    const a=i%4,b=Math.floor(i/4)
    await part(source,'card/'+(n*12+i),[Math.round(width*a/4)+3,Math.round(height*b/3)+4,Math.round(width*(a+1)/4)-3,Math.round(height*(b+1)/3)-4])
  }
}
for(let i=0;i<24;i++){
  const a=(i%6)*256,b=Math.floor(i/6)*256
  await part('relics','relic/'+i,[a+2,b+2,a+254,b+254])
}
const props={
 tile:[31,83,391,339],oil:[448,95,813,318],fire:[860,36,1232,350],cloud:[8,464,408,740],
 lantern:[497,422,757,829],brazier:[887,426,1202,775],deck:[36,860,379,1229],orb:[425,856,825,1229],chest:[852,887,1236,1211],
}
const lacquer={
 red:[83,39,713,233],black:[812,69,1543,225],brush:[37,269,765,489],gold:[823,279,1515,465],
 label:[118,506,663,681],life:[767,539,1542,632],curl:[43,730,735,900],halo:[947,642,1355,987]
}
const units={
 sword:[3,9,420,392],lamp:[433,8,825,391],fox:[848,20,1254,373],
 bow:[11,397,419,768],guard:[422,405,816,761],wolf:[840,409,1254,759],
 mage:[0,771,405,1237],king:[407,762,836,1251],keg:[840,811,1241,1175]
}
for(const [key,v] of Object.entries(props))await part('props','props/'+key,v)
for(const [key,v] of Object.entries(lacquer))await part('lacquer','props/'+key,v)
for(const [key,v] of Object.entries(units))await part('actors','units/'+key,v)
await image('jade-duelist').resize(620).webp({quality:96,alphaQuality:100}).toFile('assets/units/duelist.webp')
// Four cutouts for the scrolling, projected VFX planes. A soft transparency border
// prevents the seams of neighbouring translucent glows from appearing in the game.
const {width:sw,height:sh}=await image('spells').metadata()
for(const [index,key] of ['slash','flare','arc','seal'].entries()){
 const width=Math.floor(sw/2),height=Math.floor(sh/2),left=(index%2)*width,top=(index>>1)*height
 const mask=Buffer.from('<svg width="'+width+'" height="'+height+'"><defs><radialGradient id="a"><stop offset="0.72" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#a)"/></svg>')
 await image('spells').extract({left,top,width,height}).composite([{input:mask,blend:'dest-in'}])
   .webp({quality:93,alphaQuality:100}).toFile('assets/fx/'+key+'.webp')
}
for(const [id,x] of [20,528,1035].entries())await part('papers','props/frame'+id,[x,106,x+481,882])
await part('sword','props/face0',[1080,47,1370,337])
await part('lamp','props/face1',[1105,95,1430,420])
for(const [pkg,weight,name] of [['ma-shan-zheng',400,'brush'],['noto-serif-sc',600,'song'],['zcool-xiaowei',400,'title']]){
 const source='node_modules/@fontsource/'+pkg
 await copyFile(source+'/files/'+pkg+'-chinese-simplified-'+weight+'-normal.woff2','assets/fonts/'+name+'.woff2')
 await copyFile(source+'/LICENSE','assets/fonts/'+name+'-LICENSE.txt')
}
await sharp('assets/props/lantern.webp').resize(256,256,{fit:'contain',background:'#0000'}).png().toFile('assets/icon.png')
await writeFile('desktop/icon.ico',await pngToIco('assets/icon.png'))
console.log('Atlas extraction completed')
