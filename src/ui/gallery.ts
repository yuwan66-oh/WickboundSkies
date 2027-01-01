import {classes,def} from '../sim'
import {signatures,type School} from '../view/director'
import {btn,icon} from './art'

const schools:Record<School,string>={thunder:'惊雷',flame:'燎原',blade:'风剑',seal:'星阵'}
const schoolsOrder=Object.keys(schools) as School[]
export const studies=[
 ...[0,1,2].map(role=>'surge-'+role),
 ...Object.keys(signatures).map(i=>'cast-'+i),
 'rig-lantern','rig-kiln','rig-vane','seal-0','seal-1','seal-2','seal-3'
]
const notes=['悬雷灯 · 借雨','聚火炉 · 余焰','风车幡 · 转势','一雷碎三钟','破护钟阵','一击千钧','烛龙绝杀']
export function theatre(){
 const play=(id:string,html:string,kind='')=>btn('study',html,kind,'data-i="'+studies.indexOf(id)+'"')
 return `<div class="studies">
   <div class="study-guide"><h3>极盛狂潮</h3><span>取自真实战录　·　含终章剧透　·　空格重放，左右逐步，Esc 返回</span></div>
   <div class="surge-plates">${classes.map((c,i)=>play('surge-'+i,`<img alt="" src="./art/surge-${['sword','lamp','scribe'][i]}.webp"><strong>${c.name}</strong>${icon('Play')}`)).join('')}</div>
   <div class="study-spells">${schoolsOrder.map(school=>{
     const ids=Object.keys(signatures).map(Number).filter(i=>signatures[i]!.school===school)
     return `<section><h3>${schools[school]}</h3>${ids.map(id=>play('cast-'+id,
       `<img src="./card/${id}.webp" alt=""><b>${def(id).name}</b>${icon('Play')}`)).join('')}</section>`
   }).join('')}</div>
   <div class="study-guide"><h3>借势破局</h3><span>拖动进度条，可从头细看这一手如何布置。</span></div>
   <div class="study-finish">${notes.map((x,i)=>play(studies.at(i-notes.length)!,icon('Play')+x)).join('')}</div>
 </div>`
}
