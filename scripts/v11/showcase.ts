import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {tales,chapters,classes,devices,deviceLore,deviceNames,rules} from '../../src/sim'
import {signatures} from '../../src/view/director'
import {report,shots} from '../lab'
import {authoring,subset} from './sequences'
const json=(p:string)=>JSON.parse(readFileSync(report+'/'+p+'.json','utf8'))
const proof=process.argv.includes('--proof')
const movie=json(proof?'film-proof':'film')
const moves=json('effects-web')
const desk=json('effects-native')
assert.ok(movie.passed&&moves.passed&&desk.passed)
const variants=proof?[]:['fast','reduced','combined'].map(k=>json(k+'-web'))
const entries:any[]=[]
function add(type:string,file:string,title:string,note:string,extra:Record<string,unknown>={}){
 const png=file+'.jpg'
 assert.ok(existsSync(shots+'/'+png),png)
 const native=existsSync(shots+'/native/'+png)
 entries.push({type,file:png,native,title,note,...extra})
}
const schools={thunder:'惊雷',flame:'燎原',blade:'风剑',seal:'星阵'}
const sample=(id:string)=>moves.samples.find((v:any)=>v.name===id)
const match=(id:string)=>movie.shots.findIndex((z:any)=>z.key===id)
const motion=(key:string)=>{
 const z=sample(key)
 const watch=match(key)
 const modes=/^(cast|surge|seal)-/.test(key)&&!proof?[moves,...variants].map(run=>{
    const shot=run.samples.find((v:any)=>v.name===key)
    assert.ok(run.passed&&shot&&shot.stateHash===z.stateHash)
    const file=shot.file+'.jpg'
    for(const prefix of ['','native/'])assert.ok(existsSync(shots+'/'+prefix+file),file)
    return {file,duration:+shot.frame.duration,pause:+shot.frame.stop}
 }):undefined
 return {modes,scene:chapters[z.act-1],turn:z.turn,role:classes[z.role].name,seed:z.seed,duration:+z.frame.duration,pause:+z.frame.stop,watch,preview:z.expected}
}
for(const id of [...subset,...authoring.filter(i=>!subset.includes(i))]){
 const key='cast-'+id,z=sample(key)
 add('招式',z.file,z.title,rules(id).replaceAll('豪赌','行险'),{...motion(key),school:schools[signatures[id]!.school],art:'card/'+id,upgrade:rules(id+100).replaceAll('豪赌','行险')})
}
for(let i=0;i<3;i++){
 const k='surge-'+i
 add('狂潮与金印',sample(k).file,classes[i].name+' · 极盛狂潮','按 Q 借一轮狂潮。牌费减一，元素伤害翻倍。',motion(k))
}
for(const [i,line] of ['雨市里一雷同碎三钟，沿水路击断分担。','把首领推出钟座，打开破防的机会。','这一击跨过了二百伤害。金印落下时可分清伤害与实扣。','烛龙倒下。保住这盏灯，别忘了回营前亲自落袋。'].entries()){
 const k='seal-'+i,z=sample(k)
 add('狂潮与金印',z.file,z.title,line,motion(k))
}
for(const k of devices){
 const key='aim-'+k,z=sample(key)
 add('机关',z.file,deviceNames[k],deviceLore[k],{...motion(key),watch:match(k==='kiln'?'rig-kiln':key),art:'units/'+k,before:'ultimates/'+key+'.jpg',pair:'瞄准预览',final:'落招之后'})
}
add('机关','ultimates/rig-kiln','炉火四溅','结束回合，余火落向四邻。',{...motion('rig-kiln'),before:'ultimates/rig-kiln-before.jpg',pair:'回合末预报',final:'火星落下'})
const alternatives=json('choices-web')
assert.ok(alternatives.passed)
for(const [i,t] of tales.entries()){
 const answers=t.ends.map((ending,opt)=>{
   const row=alternatives.rows.find((v:any)=>v.id===i&&v.opt===opt)
   assert.ok(row)
   const path='choices/tale-'+i+'-'+opt+'.jpg'
   for(const prefix of proof?['']:['','native/'])assert.ok(existsSync(shots+'/'+prefix+path),path)
   return {...row,ending,path}
 })
 add('奇遇','tales/'+i,t.name,t.text,{answers,before:answers[0].path,school:t.subtitle})
}
for(const [key,title,note] of [
 ['story/carry-1','携金前往','可在地图落袋，也能带着未落袋的本金继续登阶。'],
 ['story/inn-1','驿站 · 入雨市','安心落袋能多得历练。携金入下幕会将这笔本金封存至下一位首领。'],
 ['story/inn-2','驿站 · 入归墟','再往前便是断桥，留意踏步的余火。'],
 ['trials/unlocked','悬灯劫数','通关三幕后，可在营地选一至十阶。词条逐阶叠加，十阶基础倍率翻倍。'],
 ['trials/ending','十阶归来','篆阵师以未锻造的灯卷踏过三幕。'],
 ['trials/badges','劫数徽章','第一、四、七、十阶通关各有一枚新章。'],
 ['camp/theatre','万象图鉴 · 演武台','营地可查阅四十三段战录。点击招式，按空格重放，按左右键单步查看。'],
 ['migration/native-slots','三卷接续','桌面旧卷在隔离目录里续行，三卷分别停在营地、地图和战斗中。'],
 ['migration/native-replay','故卷重温','旧版战录依原规则推演至三幕结局。']
])add('旅程',key,title,note)
const chaptersList=movie.media.chapters.map((v:any,i:number)=>({start:+v.start_time,end:+v.end_time,name:movie.shots[i].name,key:movie.shots[i].key}))
const data={entries,chapters:chaptersList,movie:proof?'../../.tmp/v11/sample-film.mp4':'../../media/v1.1/WickboundSkies-Ultimates.mp4',duration:+movie.media.format.duration}
const html=readFileSync('scripts/v11/album.html','utf8').replace('__GALLERY__',()=>JSON.stringify(data).replace(/</g,'\\u003c'))
writeFileSync(shots+'/index.html',html)
console.log(entries.length+' 组实机图，'+chaptersList.length+' 段影片章节')
