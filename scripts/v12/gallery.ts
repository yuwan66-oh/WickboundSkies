/**
 * Assemble a file://-safe proof sheet from actual, verified frame pairs.
 * Images remain unchanged and the tactical lens is optional. Cell data is
 * derived from the post-action save, not guessed from the visible pixels.
 */
import {strict as assert} from 'node:assert'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import sharp from 'sharp'
import {classes,names,at,deviceNames,verifiedBackup,forecast,preview,legal,STEP,iso, type Battle} from '../../src/sim'
import {timings} from './timings'
import {survey,courts} from '../../src/view/field'
import {digest,takes,restore,extras,primary,modes,folder} from './frames'

const draft=process.argv.includes('--draft')
const dst=draft?'.tmp/v12/compare':'screenshots/v1.2'
const report=JSON.parse(readFileSync((draft?dst:folder)+'/compare.json','utf8'))
assert.ok(report.passed)
assert.deepEqual(report.viewport,[1920,1080])
assert.deepEqual(report.builds.map((v:any)=>v.version),['v1.1','v1.2'])
assert.deepEqual(report.entries.map((e:any)=>e.key),[...primary,...extras])
assert.equal(new Set(report.entries.map((e:any)=>e.before)).size,report.entries.length)
assert.equal(new Set(report.entries.map((e:any)=>e.after)).size,report.entries.length)

const titles:Record<string,string>={
  idle:'静观',drag:'拖牌预览',danger:'敌袭密集',elements:'油火雷交织',ultimate:'绝技瞬间',
  rainfront:'雨线过街',fall:'桥面崩裂',refuge:'金羽避劫',patterns:'色觉辅助',step:'踏步择位',
  vision:'透视地面',hover:'执钩者',elite:'山雨将至',vane:'风车幡',kiln:'聚火炉',
  lantern:'悬雷灯',traps:'伏雷',sigils:'符印',edge:'归墟缩圈',storm:'雨夜引雷',conduction:'水中连电'
}
const scenery=['问钟台','倒悬雨市','烛龙归墟','沉钟殿']
const sights=[
 '看青石缝里的细金刻痕，再顺着台阶找到云雾掠过的石栏。',
 '立柱的倒影落在湿石上，水洼里的涟漪与青蓝电纹各有落点。',
 '看清断桥外缘的岩层与深渊。破碎的石面留在原格，不可落脚。',
 '赤蚀的逆光压低地面明度，殿宇金纹沿台基延伸到远处的钟楼。'
]
const observations:Record<string,string>={
  drag:'实按手牌后拖到目标格，尚未松手。细钩标明范围，金纹与箭头提示受击和位移。',
  danger:'朱砂四角是敌袭范围。看箭头辨认来向，看「合」辨认重叠伤害。',
  elements:'辨认深翠油膜、贴地火舌与青蓝电纹，再用「验格」逐格核对。',
  ultimate:'在两版相同的出招时刻停帧。验格显示规则结算后的站位。',
  rainfront:'雨幕扫过整行，水波向两侧散开。验格记录的是雨线落定后的格位。',
  fall:'回合结束时的碎岩与下坠余烬。验格可核对坍塌后的缺口。',
  refuge:'金羽是本轮避险位置。紫金蚀月标出烛龙镜影，暗红岩隙标出断口。',
  patterns:'水波、油滴、火苗、雷形与交叉刃纹独立标记，同格可并列出现。',
  step:'按下 G 后，玉钩标出可踏之处。琥珀色落点提醒地面仍有危险。',
  vision:'按住 Alt，人物淡出，格线显现，移开的伤害数字归回格心。',
  hover:'鼠标悬在执钩者身上。沿钩线找拦截者，钩旁的箭头指向拖拽方向。',
  elite:'与倒悬雨市共用青石街。第一幕山雨有水洼与雨丝，尚无移动雨线。',
  vane:'这张牌可以触动风车幡。看清机关周围的圆环和沿风向延展的轨迹。',
  kiln:'聚火炉立在石面上。拖牌经过时，圆环标记这次连锁触及的炉身。',
  lantern:'灯下投影贴住石面，闪电预演在机关与相邻目标之间穿行。',
  traps:'伏雷的锐角标记与普通导电水纹分开绘制，沿着电弧寻找相邻伏雷。',
  sigils:'符文略高于地面，金墨圆印下留有投光。符类与威力可逐格核对。',
  edge:'沿外圈看地面灼光。将要坍塌的位置先出现岩缝与「裂」字。',
  storm:'同一刻的雷击与油火余焰。注意主落点外沿的雨线导电路径。',
  conduction:'雨线已经过街。沿湿石上的电纹看相邻格如何连通。'
}
function cells(b:Battle,open:number[],target?:number){
  return survey(b).view.map(({p,hits,caption,mirror,hot,broken,cracking,soon})=>{
    const u=at(b,p),t=b.tiles[p]
    const fields=[t.device?deviceNames[t.device]+(t.heat?' · 余 '+t.heat+' 轮':''):'',
      t.rune?({seal:'篆符',lock:'锁符',storm:'雷符'}[t.rune.mode])+' '+t.rune.power:'',
      t.oil?'油污':'',t.fire?'燃烧 '+t.fire+' 回合':'',t.wet?'潮湿 '+t.wet+' 回合':'',
      t.charge?'带电 '+t.charge+' 回合':'',t.trap?'伏雷 '+t.trap:'',
      b.refuge===p?'金羽':'',cracking?'即将坍塌':'',hot?'灼热禁区':soon?'下轮禁区':'']
    const stand=u?(u.kind==='hero'?classes[b.role].name:names[u.kind])+' '+u.hp+'/'+u.max:''
    const sources=hits.map(w=>{
      const u=b.units.find(z=>z.id===w.source)
      return (w.mirror!=null?'镜影':u?names[u.kind]:'敌袭')+(w.hook?'钩线':'')+' −'+w.dmg
    })
    return [stand,broken?'已坍塌':fields.filter(Boolean).join(' · ')||'石面',
      caption?(mirror?'镜影':hits.length>1?hits.length+' 路敌袭':'敌袭')+' '+caption:'',
      target===p?'目标格':open.includes(p)?'可选落点':'',sources.join('　')]
  })
}
const all:any[]=[]
for(const [idx,take] of takes().entries()){
  const {s,meta:m,after,apply}=restore(take)
  assert.deepEqual(JSON.parse(JSON.stringify(m)),report.entries[idx])
  const {key,mode,court,stats,cmd,card}=m
  const current=verifiedBackup(after)!.game!.battle!
  for(const v of report.builds){
    const r=v.shots[key]
    assert.equal(r.before,m.before);assert.equal(r.after,m.after)
    assert.equal(r.error,0);assert.equal(r.info.fence,'ready')
    const data=readFileSync(dst+'/'+v.version+'/'+key+'.jpg')
    assert.equal(digest(data),r.sha256)
    const {width,height}=await sharp(data).metadata()
    assert.equal(width,1920);assert.equal(height,1080)
  }
  const initial=s.game!.battle!
  const chosen=cmd?.[0]==='play'
  const target=chosen?cmd[2]:m.at
  const move=chosen?cmd[1]:mode==='step'?STEP:undefined
  const open=move!=null&&!apply?legal(initial,move):[]
  const damage=chosen?forecast(initial,preview(initial,cmd[1]!,cmd[2]!)!).damage:undefined
  const note=mode==='idle'?sights[court]:mode==='danger'&&stats.mirror?
     '紫金蚀月是烛龙复刻，朱砂是常规敌袭。两个来源同时命中时，数字给出合计值。':observations[mode]
  assert.ok(note&&titles[mode])
  const detail=mode==='idle'?'第 '+m.turn+' 回合':mode==='drag'?card:mode==='danger'?stats.danger+' 格':
    mode==='elements'?'油'+stats.oil+'  火'+stats.fire+'  雷'+stats.electric:card??''
  all.push({key,mode,court,seed:m.seed,turn:m.turn,act:m.act,role:classes[m.role].name,ms:m.ms,stats,
    title:titles[mode],scene:scenery[court],place:courts[court].name,note,detail,damage,target,card,
    before:m.before,after:m.after,apply,patterns:m.patterns,cell:cells(current,open,apply?undefined:target)})
}
const origins=Array.from({length:49},(_,i)=>iso(i))
// A standalone pair directory works with no movie. Only expose recordings
// from the same packaged build, same playthroughs and verified media bytes.
function video(){
 const file='media/v1.2/WickboundSkies-Reforged.mp4',path=folder+'/reel-web.json'
 if(draft||!existsSync(path)||!existsSync(file))return
 const reel=JSON.parse(readFileSync(path,'utf8'))
 if(!reel.passed||reel.build!==report.builds[1].web)return
 assert.equal(reel.sha256,digest(readFileSync(file)))
 assert.equal(reel.shots.length,16)
 const chapters=reel.media.chapters.map((r:any,i:number)=>{
   const shot=reel.shots[i],pair=all.find(t=>t.key===shot.key)
   assert.equal(r.tags.title,shot.title)
   assert.equal(pair.seed,shot.seed)
   assert.equal(pair.before,shot.fromFrame)
   return {key:shot.key,title:shot.title,from:+r.start_time,to:+r.end_time}
 })
 assert.equal(chapters.length,16)
 return {path:'../../'+file,sha256:reel.sha256,chapters}
}
const table={all,scenery,titles,modes,extras,origins,edge:report.edge,video:video(),meters:draft?undefined:timings(report.builds[1].web,all)}
const payload=JSON.stringify(table).replaceAll('<','\\u003c')
const template=readFileSync('scripts/v12/gallery.html','utf8')
assert.equal(template.split('/*__GALLERY__*/').length,2)
const html=template.replace('/*__GALLERY__*/',()=>payload)
writeFileSync(dst+'/compare.html',html)
console.log('Matched frames',all.length,'× 2, 49 positions per pair. '+dst+'/compare.html',digest(html))
