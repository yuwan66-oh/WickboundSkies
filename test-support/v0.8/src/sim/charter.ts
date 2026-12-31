import {classes,upgrades} from './catalog'
import type {Entry,Save,Run} from './model'
export const RULESET='080'
export const contracts=[
 {name:'薄命书',benefit:'每战初手 +1 张',risk:'体力上限 −8'},
 {name:'金甲约',benefit:'落袋倍率从 ×1.5 起',risk:'敌人登场护盾 +1'},
 {name:'急鼓令',benefit:'出发狂潮 +45',risk:'每回合首张牌不补狂潮'},
 {name:'逆旅契',benefit:'战斗奖池本金多收 50%',risk:'战后商路不再恢复体力'}
]
export const maxPacts=2
export const hasPact=(flags:number|undefined,i:number)=>!!((flags||0)&(1<<i))
export const pactNames=(flags:number|undefined)=>contracts.flatMap((c,i)=>hasPact(flags,i)?[c.name]:[])
export const validPacts=(v:number)=>Number.isInteger(v)&&v>=0&&v<1<<contracts.length&&pactNames(v).length<=maxPacts
export function togglePact(s:Save,i:number){
 if(s.game||!Number.isInteger(i)||!contracts[i])return false
 const next=(s.contracts??0)^(1<<i)
 if(!validPacts(next))return false
 s.contracts=next
 return true
}
export const seedOK=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff
export function dateOK(day:number){
 if(!Number.isInteger(day)||day<20260101||day>21991231)return false
 const y=Math.floor(day/10000),m=Math.floor(day/100)%100,d=day%100
 return m>=1&&m<=12&&d>=1&&d<=[31,(y%4===0&&(y%100!==0||y%400===0))?29:28,31,30,31,30,31,31,30,31,30,31][m-1]
}
export const dailySeed=(day:number)=>(Math.imul(day,0x85ebca6b)^0x574b5331)>>>0
export function dailyEntry(day:number,role:number):Entry{
 return {day,seed:dailySeed(day),role,contracts:0,pity:0,upgrades:[],mode:'daily'}
}
export function validateEntry(e:Entry):boolean{
 return !!e&&seedOK(e.seed)&&Number.isInteger(e.role)&&!!classes[e.role]&&validPacts(e.contracts)
 &&Array.isArray(e.upgrades)&&e.upgrades.length<=upgrades.length&&e.upgrades.every((n,i)=>Number.isInteger(n)&&!!upgrades[n]&&(i===0||n>e.upgrades[i-1]))
 &&Number.isInteger(e.pity)&&e.pity>=0&&e.pity<20&&((['story','endless'].includes(e.mode)&&e.day===0)||
    (e.mode==='daily'&&dateOK(e.day)&&e.seed===dailySeed(e.day)&&!e.contracts&&!e.pity&&!e.upgrades.length))
}
export const departure=(s:Save,role:number,seed:number):Entry=>({
 role,seed,contracts:s.contracts??0,pity:s.profile.pity,upgrades:s.profile.upgrades.slice().sort((a,b)=>a-b),mode:'story',day:0
})
// Human transcription check, not a signature. Imported runs are sandboxed practice.
const pack=(v:number)=>v.toString(36).toUpperCase()
function checksum(s:string){
 let a=7,b=13
 for(const c of s){a=(a+c.charCodeAt(0))%65521;b=(b+a)%65521}
 return pack(b*65536+a)
}
export function share(e:Entry){
 if(!validateEntry(e))throw Error('启程配置无效')
 const fields=[e.role,e.contracts,e.seed,e.pity,e.upgrades.reduce((m,n)=>m+2**n,0),['story','daily','endless'].indexOf(e.mode),e.day]
 const prefix='WKS-'+RULESET+'-'+fields.map(pack).join('-')
 return prefix+'-'+checksum(prefix)
}
export function parseShare(input:string):Entry|undefined{
 if(typeof input!=='string'||input.length>80||!/^[A-Z0-9-]+$/.test(input))return
 const [brand,version,...f]=input.split('-')
 if(brand!=='WKS'||version!==RULESET||f.length!==8||!f.every(x=>x.length>0&&x.length<=8))return
 const [role,contracts,seed,pity,mask,mode,day]=f.map(x=>Number.parseInt(x,36))
 if(mask>=2**upgrades.length||mode>2)return
 const e:Entry={role,seed,contracts,pity,upgrades:upgrades.flatMap((_,i)=>mask&(1<<i)?[i]:[]),mode:(['story','daily','endless'] as const)[mode],day}
 if(validateEntry(e)&&share(e)===input)return e
}
export const learned=(r:Run)=>r.entry?.upgrades||[]
export function log(r:Run,cmd:string,i?:number,p?:number,v?:number){
 if(!r.actions)return
 if(v!==undefined)r.actions.push([cmd,i,p,v])
 else if(p!==undefined)r.actions.push([cmd,i,p])
 else if(i!==undefined)r.actions.push([cmd,i])
 else r.actions.push([cmd])
}
