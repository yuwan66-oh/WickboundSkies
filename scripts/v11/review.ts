import {readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {classes,chapters,trials} from '../../src/sim'
import {report,shots} from '../lab'
const proof=process.argv.includes('--proof')
const json=(name:string)=>JSON.parse(readFileSync(report+'/'+name+'.json','utf8'))
const pairs=json('comparison-web'),main=json('final-4096/audit'),side=json('detours/outcomes'),steps=json('tiers-final/results')
assert.ok(pairs.passed&&side.passed&&steps.passed)
const captions=[
 '携金在身时，出发按钮写作「携金前往」。右侧依旧可以落袋，行前就能看清此行的进账。',
 '先压暗天光，白金雷柱劈落，电弧再沿真正导通的湿地和水线散开。',
 '追着赤金的陨星看它落在棋盘上的位置。焰环从这里向外绽开，火星随冲击溅出。',
 '青金剑气从身前扫出，人物掠过的地方留下墨影，剑锋相接时停顿 55 毫秒。',
 '星宿沿金轮旋转，符笺依次燃起。连爆的先后取自这一手的结算记录。',
 '风过剑鞘。按下 Q，御风客的半身像随斜切金光掠过棋盘。',
 '灯火映红衣袖。狂潮开启时，琵琶变奏与立绘一同切入。',
 '朱符与阵纹之间，篆阵师现身。三职业的狂潮特写均为 450 毫秒。'
]
const roles=classes.map(c=>c.name)
const comparisons=pairs.entries.map((v:any,i:number)=>({...v,act:chapters[v.act-1],label:i===0?'地图':v.name,name:v.key.startsWith('surge-')?v.name+' · 极盛狂潮':v.name,desc:captions[i]}))
assert.deepEqual(comparisons.map((v:any)=>v.key),['map','cast-35','cast-22','cast-6','cast-47','surge-0','surge-1','surge-2'])
const counts=[main.seedCount,side.n],matrix=[]
for(const extra of [0,1])for(const risk of [0,1])for(const [style,method] of ['paired','tactician','navigator','random','armor'].entries())for(let role=0;role<3;role++){
 const methods=style===0?['tactician','navigator']:[method]
 const acts=[0,0,0]
 let n=0
 for(const key of methods){
   const g=extra?side.campaigns.find((u:any)=>u.style===key&&u.hard===!!risk).byRole[role]:
     main.groups.find((u:any)=>u.role===role&&u.style===key&&u.hard===!!risk)
   n+=g.n
   for(let i=0;i<3;i++)acts[i]+=extra?g.ends[i]:g.acts[i].won
 }
 assert.equal(n,counts[extra]*methods.length)
 assert.ok(n>=acts[0]&&acts[0]>=acts[1]&&acts[1]>=acts[2])
 matrix.push({style,side:extra,risk,n,acts})
}
const names=json('effects-web').samples
const measure=(proof?['first-idle-native']:['burst-native','burst-web']).map((file,i)=>{
 const p=json(file)
 assert.ok(p.passed&&p.sessions.length===40)
 return {label:i?'浏览器':'Windows 桌面',gpu:p.device.renderer,all:p.during,shaders:p.compiled+p.links,shots:p.sessions.map((v:any)=>{
  const key=v.name
  const times=v.trace.list.slice(v.j).map((z:number[],k:number)=>+(z[0]-v.trace.list[v.j+k-1][0]).toFixed(2))
  assert.equal(times.length,v.burst.n)
  const name=key.startsWith('surge-')?roles[+key.slice(-1)]+' · 极盛狂潮':names.find((s:any)=>s.name===key).title
  return {name,key,input:v.inputToFirst,frames:v.burst,times}
 })}
})
if(!proof)assert.deepEqual(measure[0].shots.map((x:any)=>x.key),measure[1].shots.map((x:any)=>x.key))
const data={shots:comparisons,roles,matrix,counts,tiers:steps.levels,rules:trials,measure}
const css=readFileSync('scripts/v11/album.html','utf8').split('<style>')[1].split('sup{')[0]
const html=readFileSync('scripts/v11/review.html','utf8').replace('__BASE__',()=>css)
 .replace('__REVIEW__',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
writeFileSync(shots+'/review.html',html)
console.log('同卷对照',comparisons.length,'组，通关统计',matrix.length,'行，劫数',data.tiers.length,'档，帧率',measure.length*40,'段')
