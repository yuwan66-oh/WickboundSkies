/** Public replay audit. Reconstruct every board and verify the claimed events
 * including removed HP rather than measuring the damage pop-up alone. */
import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {Reel,importReel,exportReel,encode,perform,describeAction,newSave,begin,classes,share,label,king,hero,bells,bankValue,type Run,type Fx} from '../../src/sim'
const version=JSON.parse(readFileSync('package.json','utf8')).version
const root='reports/v'+version.slice(0,3)
const folder=root+'/replays'
const showcase=JSON.parse(readFileSync(root+'/showcase.json','utf8')).best
const voltage=JSON.parse(readFileSync(root+'/high-voltage.json','utf8')).chosen
const out:any[]=[],featured:Record<string,unknown>={}
const allAttacks=['一式 · 落钟','二式 · 逆潮','三式 · 招魂','悬市 · 追魂','终曲 · 逆雨','探爪 · 逐日','衔烛 · 昼夜']
const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
let doc='# 登阶战录　'+version+'\n\n在营地进「编年史」，按「打开战录」选择链接对应的 JSON。战录按原动作重放，状态与本地灯卷隔离。拖动进度条到目标前一步，再按右方向键看结算。同一灯码也可从头自行演练。\n\n'
const desc:Record<string,string>={
 'duel':'孤灯过海 · 七式尽览',
 'signature-0':'御风客 · 乘风引雷',
 'signature-1':'提灯使 · 油火漫江',
 'signature-2':'篆阵师 · 移星换斗',
 'breakthrough':'烛尽天明 · 跨阶段击杀',
 'high-voltage':'一雷三钟 · 雨线碎钟',
 'triple':'开局跳电',
 'full-sequence':'首领长战',
 'story-0':'御风客 · 真实输入',
 'story-1':'提灯使 · 真实输入',
 'story-2':'篆阵师 · 真实输入'
}
const list=readdirSync(folder).filter(x=>x.endsWith('.json'))
for(const file of list){
 const key=file.slice(0,-5),raw=readFileSync(folder+'/'+file,'utf8')
 const rec=importReel(raw)
 assert.ok(rec,file)
 assert.equal(exportReel(rec),raw)
 assert.deepEqual(rec.entry.upgrades,[])
 const q=new Reel(rec)
 const s=newSave();assert.ok(begin(s,rec.entry,true))
 const r=s.game!
 const board=(r:Run)=>JSON.stringify({...r,actions:[]},(k,v)=>k==='effects'?[]:v)
 const target=key==='high-voltage'?voltage:showcase[key]
 const all:Record<string,number>={}
 const trace:any[]=[]
 const peaks:any[]=[]
 const seen=new Set<string>()
 const turnActions:string[]=[]
 for(const [j,cmd] of rec.actions.entries()){
   const b=r.battle,turn=b?.turn,k=b&&king(b),hp=k?.hp,firstStage=!b?.phase2,phase=r.stage
   const t=describeAction(r,cmd)
   const here=r.act+'-'+r.path.at(-1)+'-'+turn
   if(phase==='battle')turnActions.push(t)
   const seedAtStart=b?.rainRow
   const bellsAlive=b?bells(b).length:0
   assert.ok(perform(s,cmd))
   const z=q.seek(j+1)
   assert.equal(board(z.game!),board(r),file+' step '+(j+1))
   const effects=phase==='battle'?b!.effects:[]
   for(const e of effects)if(e.kind==='attack'&&e.uid===k?.id&&e.msg)all[e.msg]??=j+1
   const hits=effects.filter(e=>e.kind==='hit'&&e.uid===k?.id)
   const jump=effects.filter(e=>e.kind==='hit'&&e.target==='bell'&&e.element==='雷'&&e.beats?.some(x=>x.label.includes('高压雨线')))
   if(j+1===target?.step){
      const snap={step:j+1,act:r.act,turn,name:t,actions:turnActions.slice(),boss:k?.kind,hp,max:k?.max,after:k?.hp,hits,jump,clock:seedAtStart,remaining:hero(b!).hp}
      if(key.startsWith('signature-')){
        const e=hits.find(e=>e.value===target.value&&e.removed===target.removed&&e.element===target.element)
        assert.ok(e,key)
        assert.deepEqual(e.beats,target.sequence)
        assert.ok(target.sequence.length>=5)
        assert.equal(k?.kind,'dragon')
      }
      if(key==='high-voltage'){
        assert.equal(turn,3);assert.equal(seedAtStart,2);assert.equal(bellsAlive,3);assert.equal(bells(b!).length,0)
        assert.deepEqual(jump.map(e=>e.p).sort((a,b)=>a-b),[14,17,20])
        assert.equal(jump.reduce((n,e)=>n+e.value!,0),target.total)
      }
      if(key==='breakthrough'){
        assert.ok(firstStage&&hp!>k!.max/2)
        assert.equal(k?.hp,0)
        assert.ok(hero(b!).hp>0)
      }
      peaks.push(snap)
   }
   if(cmd[0]==='end'||r.stage!=='battle')turnActions.splice(0)
 }
 assert.equal(r.stage,'victory',key)
 assert.equal(r.stats.bosses,3)
 assert.equal(q.rooms.length,18)
 if(key==='duel'){
    assert.ok(allAttacks.every(x=>all[x]))
    assert.ok(Object.keys(all).some(n=>n.startsWith('镜影')))
 }
 assert.deepEqual(s.profile,newSave().profile)
 for(const j of [1,0,q.length,...q.rooms.slice().reverse()]){
   const row=q.seek(j).game!
   if(j===q.length)assert.equal(row.stage,'victory')
   if(j>0&&j<q.length)assert.equal(row.stage,'battle')
 }
 const details={key,title:desc[key],seed:rec.entry.seed,role:rec.entry.role,code:share(rec.entry),length:rec.actions.length,rooms:q.rooms.length,attacks:all,amount:r.saved+bankValue(r),hp:r.hp,turns:r.stats.turns,sha256:hash(raw),peak:peaks[0]}
 out.push(details)
 console.log(file,details.seed,details.length,details.peak?.actions?.join(' / '),details.hp)
}
for(const n of Object.keys(desc))assert.ok(out.some(row=>row.key===n),n)
const path='../'+folder+'/'
for(const n of ['signature-0','signature-1','signature-2','high-voltage','breakthrough','duel','story-0','story-1','story-2']){
 const r=out.find(row=>row.key===n)
 doc+='## ['+desc[n]+']('+path+n+'.json)\n\n'+classes[r.role].name+'，种子 '+r.seed+'，全程 '+r.length+' 步。击败三幕首领，结局剩余 '+r.hp+' 体力，可累计落袋 '+r.amount+' 秘金。\n\n'
 const peak=r.peak
 if(peak){
   doc+='第 '+peak.step+' 步，首领战第 '+peak.turn+' 回合。依次使用 '+peak.actions.join(' → ')+'。\n\n'
   if(n.startsWith('signature-')){
     const x=showcase[n]
     doc+='本击显示 '+x.value+'，实际扣掉 '+x.removed+' 体力。'+x.sequence.map((p:any)=>p.label+'（'+p.amount+'）').join(' → ')+'。每一行只显示四舍五入的整数，下一步使用舍入前的值。\n\n'
   }else if(n==='high-voltage'){
     doc+='第二轮末等待第 3 行雨线。第三轮向第一列落雷，同次出牌命中三口浮钟。雷伤显示 '+peak.jump.map((e:Fx)=>e.value).join('、')+'，三口浮钟实际失去 '+peak.jump.map((e:Fx)=>e.removed).join('、')+' 点体力。掌市由 '+peak.hp+' 降到 '+peak.after+'。\n\n'
   }else if(n==='breakthrough')doc+='打出前烛龙为 '+peak.hp+' / '+peak.max+' 体力。结算后剩余 0 体力，本轮没有留给它再出手的机会。\n\n'
 }
 if(n==='duel')doc+='首次看到各招式的步数为 '+Object.entries(r.attacks).map(([k,n])=>k+'（'+n+'）').join('、')+'。\n\n'
 doc+='灯码 `'+r.code+'`\n\n'
}
writeFileSync(root+'/replay-audit.json',JSON.stringify(out,null,2))
writeFileSync('docs/REPLAYS.md',doc)
