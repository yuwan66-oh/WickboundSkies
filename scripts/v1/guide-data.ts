/** Compile static, same-folder data for opening the guide with file://.
 * All card effects, timelines and verdict counts come from the game or QA logs.
 * The report is display-only. No executable game save or private profile is read.
 */
import {strict as check} from 'node:assert'
import {writeFileSync,readFileSync,existsSync} from 'node:fs'
import {cards,classes,tags,relics,legendary,rules,label,names,lore,badges,contracts,Reel,importReel,STEP,type Kind} from '../../src/sim'
import {scenes} from '../../src/ui/chronicle'
const prefix='reports/v1.0/'
const read=(k:string)=>JSON.parse(readFileSync(prefix+k+'.json','utf8'))
const demos=read('showcase').best
const complete=read('web-impacts').rows
const roleNotes=[
 {intro:'用飞燕换影触发风系加成。双鲤给下一击蓄势，开狂潮后再出万钧临，借导电贯穿两敌。',warn:'对手站在导体上时记得检查脚下，跳电也能折返。'},
 {intro:'追电换到油路一侧，倾囊弃掉最右手牌，最后补一张倾油，把火种与烛龙脚下的油接通。',warn:'倾油本身不会凭空生火。先看火源，别把自己连进油路。'},
 {intro:'先用转星、笔锋布下阵眼。狂潮中接雷牢击晕烛龙，保留踏步，自己走进符格触发四邻伤害。',warn:'此步自身失去 5 体力，烛龙失去 102。镜影仍记着雷牢。'}
]
const combos=roleNotes.map((note,i)=>{
 const id='signature-'+i,meta=scenes.find(t=>t.id===id)!,d=demos[id]
 const rec=importReel(readFileSync(prefix+'replays/'+id+'.json','utf8'))!
 const q=new Reel(rec)
 const moves=q.rec.actions.slice(meta.from,d.step).map(([op,c],k)=>{
   const b=q.seek(meta.from+k).game!.battle!
   const code=op==='play'&&c!==STEP?b.hand[c!]:null
   return {code,name:code!=null?label(code):op==='surge'?'极盛狂潮':'踏步',step:meta.from+k+1}
 })
 const hit=complete.find((t:any)=>t.id===id)
 const items=[...new Set<number>(d.items.map((text:string)=>{
   const idx=relics.findIndex(o=>text.startsWith(o.name+' '))
   check.ok(idx>=0,text)
   return idx
 }))]
 check.equal(q.length,d.actions)
 check.equal(q.seek(d.step).game!.battle!.turn,d.turn)
 check.equal(hit.displayed,d.value)
 return {...note,name:meta.title,id,moves,items,from:meta.from,total:hit.removed,step:d.step,seed:d.seed,turn:d.turn,damage:d.value,removed:d.removed,sequence:d.sequence,code:d.code}
})
const targets={self:'自身',foe:'敌方或瓮',any:'任意格',empty:'空格',move:'位移',wind:'选方向',line:'直线'}
const cardsData=cards.map((c,id)=>({id,name:c.name,cost:c.cost,tags:c.tags,rarity:c.rarity,aim:targets[c.aim],timed:!!c.timed,text:rules(id),plus:rules(id+100)}))
const relicData=relics.map((z,id)=>({id,name:z.name,tags:z.tags,legendary:legendary(id),text:z.desc}))
const unitData=(Object.keys(names) as Kind[]).filter(t=>t!=='hero').map(key=>({key,name:names[key],text:lore[key]}))
const badgeData=badges.map((m,id)=>({id,name:m.name,text:m.desc}))
for(const [j,collection] of [cardsData,relicData,unitData,badgeData].entries()){
 for(const it of collection){
   const key='key' in it?it.key:it.id
   check.ok(existsSync('assets/'+['card','relic','units','medal'][j]+'/'+key+'.webp'))
 }
}
check.deepEqual([cardsData.length,relicData.length,unitData.length,badgeData.length],[84,42,18,28])
const balance=read('certified/audit')
const timing=read('captions')
const films=read('films').results.map((f:any)=>{
 const z=read('film-'+f.name)
 let shifts:number[]=[]
 let events:{at:number;step:number;text:string}[]=[]
 if(f.name==='FullRun'){
  const actions=z.clips[0].actions
  const markers=actions.filter((x:any)=>x.cmd[0]==='visit'&&[0,10].includes(x.cmd[1])||x.before==='inn'||x.cmd[0]==='bank')
  check.equal(markers.length+1,f.chapters.length)
  shifts=markers.map((x:any,i:number)=>x.at-1000*f.chapters[i+1].at)
  const correction=[...shifts].sort((a,b)=>a-b)[Math.floor(shifts.length/2)]
  check.ok(Math.max(...shifts)-Math.min(...shifts)<50)
  events=actions.map((x:any)=>({at:+((x.at-correction)/1000).toFixed(3),step:x.step,text:x.text}))
  check.equal(events.length,260)
 }
 return {...f,events,subtitles:timing[f.name]}
})
const group=balance.groups.map(({style,role,hard,wins,n,rate,wilson95,acts}:any)=>({style,role,hard,wins,n,rate,wilson95,acts:acts.map((x:any)=>[x.won,x.entered])}))
const cast=classes.map((c,i)=>({...c,art:['sword','lamp','scribe'][i]}))
const results=read('no-thunder/outcomes').results.map((v:any)=>({key:v.key,name:v.name,hard:v.hard,file:v.detail.file,code:v.detail.code,seed:v.best.seed,hp:v.best.hp,boss:v.best.bossAt[1],clears:v.clears,n:v.n}))
const shots=read('web-display'),screen=read('native-display'),shell=read('native-recovery'),web=read('web-recovery'),battle=read('stress')
const sm=read('sessions/overview')
const native=read('native-load').desktop,load=read('web-load')
const main={cast,combos,group,films,results,chapters:scenes,
 facts:{
  controls:screen.controls+shots.controls,cards:screen.cards+shots.cards,views:screen.views+shots.views,
  checks:battle.states,certified:balance.seedCount,entries:balance.entries,controlsFailed:balance.controls.n,
  tries:battle.playPredictions,chain:battle.maxChain,triggers:battle.triggers,hits:battle.actualHits,
  webHot:web.p95,pcHot:shell.p95,webMax:web.max,pcMax:shell.max,pcLoad:native.toNextFrame.median,
  early:load.prior.toNextFrame.median,latest:load.release.toNextFrame.median,
  pcFrames:native.longFrames.total,webFrames:load.release.longFrames.total,
  tests:['active','legacy','m2'].map(x=>read('verified-'+x).numPassedTests)
 },
 machines:['arcDesktop','arcWeb'].map(k=>({label:sm[k].label,gl:sm[k].gl,elapsed:read('sessions/'+k).elapsed})),
 outputs:read('archives').packages.map(({archive,compressedBytes,sha256}:any)=>({archive,compressedBytes,sha256}))
}
const book={tags,cards:cardsData,relics:relicData,units:unitData,badges:badgeData,contracts}
writeFileSync('docs/v1/data.js','window.WICK='+JSON.stringify({main,book}).replaceAll('<','\\u003c')+';\n')
console.log('Compiled',main.combos.length,main.films.length,book.cards.length,book.relics.length)
