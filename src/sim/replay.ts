import {crossAct,redraw,skip,begin, newSave, bank, visit, openChest, take, act, rest, leave} from './run'
import {chooseTale} from './tales'
import {trade} from './market'
import type {Command,Entry,Save} from './model'

export function perform(s:Save,[op,i=-1,p=-1,f=0]:Command):boolean{
 switch(op){
  case 'cross':return (i===1||i===0)&&crossAct(s,!!i)
  case 'skip':return skip(s)
  case 'redraw':return redraw(s)
  case 'tale':return chooseTale(s,i)
  case 'visit':return visit(s,i)
  case 'open':return openChest(s)
  case 'take':return take(s,i)
  case 'end':case 'surge':case 'play':return act(s,op,i,p,!!f)
  case 'bank':return bank(s)>0
  case 'heal':case 'upgrade':case 'thin':return rest(s,op,i)
  case 'leave':return leave(s)
  case 'swap':case 'draw':case 'buy':return trade(s,op,i,p)
  default:return false
 }
}
export function replay(entry:Entry,actions:Command[]){
 const s=newSave()
 if(!begin(s,entry,true))throw Error('启程配置无效')
 for(const [j,a] of actions.entries()){
   if(!perform(s,a))throw Error('无法复盘第 '+(j+1)+' 步 '+a[0])
 }
 return s
}
