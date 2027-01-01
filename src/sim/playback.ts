import {newSave,begin} from './run'
import {label} from './catalog'
import {mapOf,chapters} from './atlas'
import {perform,replay} from './replay'
import {parseShare,rulesOf,share} from './charter'
import {validActions,decode} from './save'
import type {Entry,Command,Save,Run,Settings} from './model'
import {choices} from './tales'
import {STEP} from './cards'

export type Recording={entry:Entry;actions:Command[]}
const names:Record<string,string>={end:'结束回合',surge:'极盛狂潮',heal:'温茶回春',open:'打开宝箱',
 leave:'离开',draw:'启暗匣',swap:'交换遗物',bank:'落袋',skip:'不取牌',redraw:'重抽'}
export function describeAction(r:Run,[op,i=-1,p=-1,f=0]:Command){
 switch(op){
 case 'tale':return choices(r)[i].title+' · '+choices(r)[i].reward
 case 'visit':return '前往 '+mapOf(r)[i].name
 case 'cross':return i?'携金入下幕':'落袋入下幕'
 case 'take':return '取 '+label(r.options[i])
 case 'play':return (i===STEP?'踏步':label(r.battle!.hand[i]))+(f?' · 完美':'')+'　'+(p%7+1)+' 列 '+(Math.floor(p/7)+1)+' 行'
 case 'upgrade':case 'thin':return (op==='upgrade'?'淬炼 ':'遗忘 ')+label(r.deck[i])
 case 'buy':return '购入 '+label(r.shop!.offers[i][p])
 default:return names[op]||'行动'
 }
}
export function exportReel(rec:Recording){
 return JSON.stringify({game:'WickboundSkies',rules:rulesOf(rec.entry),code:share(rec.entry),actions:rec.actions})
}
export function importReel(raw:string):Recording|undefined{
 try{
   const z=JSON.parse(raw)
   if(z.game!=='WickboundSkies'||!Array.isArray(z.actions))return
   const e=parseShare(z.code)
   if(e&&z.rules===rulesOf(e)&&validActions(z.actions,e))return {entry:e,actions:z.actions}
 }catch{return}
}
/** Validate the public backup at the file boundary. Run histories and current
 * player input are replayed in an isolated practice save, never in a live slot.
 * Original schema 1 sessions have no action log. Preserve them exactly.
 */
export function verifiedBackup(raw:string):Save|undefined{
 const s=decode(raw)
 if(!s)return
 try{
   if(s.last)replay(s.last.entry,s.last.actions)
   const r=s.game
   if(r&&!r.classic){
     const result=replay(r.entry!,r.actions!).game!
     const normalize=(x:Run)=>{
       const {practice,stamp,newBadges,archived,...kept}=x
       return JSON.stringify(kept,(k,v)=>k==='effects'?[]:v)
     }
     if(normalize(r)!==normalize(result))return
   }
   return s
 }catch{return}
}
export class Reel{
 readonly rec:Recording
 readonly rooms:number[]=[]
 readonly scenes:string[]=[]
 readonly captions:string[]=['提灯出发']
 private stops:Map<number,string>=new Map()
 private interval=32
 view:Save
 index=0
 constructor(rec:Recording,t:Settings=newSave().settings){
    if(!validActions(rec.actions,rec.entry))throw Error('无效战录')
    this.rec=rec
    const s=this.view=newSave()
    s.settings={...t}
    if(!begin(s,rec.entry,true))throw Error('灯码与规则不符')
    this.scenes.push('map')
    const r=s.game!
    const progress=(index:number)=>{
       r.actions=[]
       this.stops.set(index,JSON.stringify(s,(key,v)=>key==='effects'?[]:v))
    }
    progress(0)
    for(const [i,c] of rec.actions.entries()){
      const caption=describeAction(r,c)
      if(!perform(s,c))throw Error('无效战录 · 第 '+(i+1)+' 步')
      if(c[0]==='visit'&&r.stage==='battle')this.rooms.push(i+1)
      this.captions.push(chapters[r.act!-1]+'　'+caption)
      this.scenes.push(r.stage)
      if((i+1)%this.interval===0)progress(i+1)
    }
    this.seek(0)
 }
 get length(){return this.rec.actions.length}
 seek(to:number){
   if(!Number.isInteger(to))throw Error('无效战录位置')
   const dest=Math.min(Math.max(to,0),this.length)
   if(this.index+1!==dest){
     const start=Math.max(0,Math.floor((dest-1)/this.interval)*this.interval)
     this.view=JSON.parse(this.stops.get(start)!)
     this.index=start
   }
   for(;this.index<dest;this.index++){
     if(!perform(this.view,this.rec.actions[this.index]))throw Error('无法重放第 '+(this.index+1)+' 步')
   }
   return this.view
 }
 jump(direction:number){
   return this.seek(direction>0?this.rooms.find(i=>i>this.index)??this.length:this.rooms.slice().reverse().find(i=>i<this.index)??0)
 }
}
