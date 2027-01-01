import {iso,rainIndex,X,Y,type Battle} from '../sim'
import type {Box} from './annotations'
import type {Survey} from './field'

export type Inscription=Box & {p:number} & (
  {kind:'text';text:string;px:number;color:string} |
  {kind:'element';icon:number} | {kind:'cross'}
)
type Legend={text:string;px:number;color:string}

/**
 * The same rectangles are used for drawing and placement. Each row has
 * 37 design pixels of pitch. A 30 px high warning leaves a strip above
 * and below it for counters. Both sides accept two 19 px pictograms.
 * Their centres stay in the cell even when all four channels are on.
 */
export function inscriptions(b:Battle,map:Survey,patterns:boolean){
 const items:Inscription[]=[]
 const row=b.act===2?rainIndex(b):-1
 for(const {p,broken,caption,cracking,hot,soon} of map.view){
   if(broken)continue
   const t=b.tiles[p],{x,y}=iso(p)
   const word=(s:Legend,dx:number,dy:number,w:number,h:number)=>{
     items.push({kind:'text',...s,p,x:x+dx,y:y+dy,w,h})
   }
   if(X(p)===0&&Y(p)===row)word({text:'雨',px:20,color:'#97f7ff'},-84,-14,26,26)
   const cross=patterns&&!!caption
   const symbols:number[]=patterns?[t.oil,hot||t.fire,t.wet,t.charge||t.trap].flatMap((v,i)=>v?[i]:[]):[]
   const notes:Legend[]=[]
   if(t.rune){
      const s=t.rune.mode==='lock'?'锁':t.rune.mode==='storm'?'雷':'符'
      notes.push({text:s+t.rune.power,px:15,color:'#ffdb80'})
   }
   if(cracking){
     // Every imminent collapse belongs to the perimeter. Use the wing
     // facing the missing neighbour, leaving the rupture itself visible.
     const [dx,dy]=X(p)===0?[-25,-24]:X(p)===6?[25,24]:Y(p)===0?[25,-24]:[-25,24]
     word({text:'裂',px:16,color:'#ffe087'},dx,dy,17,17)
   }
   if(soon&&(X(p)===Y(p)||X(p)+Y(p)===6))notes.push({text:'烬',px:16,color:'#ffd684'})
   if(t.device==='kiln'&&t.heat){
      const separate=notes.length===0
      notes.push({text:(separate?'炉':'')+t.heat,px:separate?15:17,color:'#ffe6a4'})
   }
   if(b.refuge===p)word({text:'金羽',px:18,color:'#fffb8e'},0,notes.length?0:patterns?3:11,44,23)

   // A long inscription (seal + strength) owns the lower line. Give a
   // burning kiln its counter above the brazier when that space is free.
   const topFirst=!cross&&notes.length===1&&!t.rune
   const south=topFirst?undefined:notes.shift()
   const north=cross?undefined:notes.shift()
   const side=notes.splice(0,4-symbols.length)
   if(south)word(south,0,25.5,30,19)
   // With all four channels full, a final digit can flank the cross.
   const twin=notes.length>0
   if(cross)items.push({kind:'cross',p,x:x-(twin?8:0),y:y-24,w:14,h:13})
   if(north)word(north,twin?-8:0,-25.5,twin?14:30,19)
   if(twin)word({...notes[0],text:notes.map(n=>n.text).join('')},8,-25.5,14,19)
   const slots=symbols.length+side.length
   for(let i=0;i<slots;i++){
      const dx=i%2?49:-49
      const dy=slots>=3+i%2?(i>=2?10.25:-10.25):0
      if(i<symbols.length)items.push({kind:'element',p,x:x+dx,y:y+dy,w:19,h:19,icon:symbols[i]})
      else word(side[i-symbols.length],dx,dy,19,19)
   }
 }
 return items
}
