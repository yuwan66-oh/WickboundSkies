/** Open every legal, fresh no-lightning solution from the system file picker.
 * Validate the full trace first. The UI seeks to each boss and the ending. */
import {chromium,_electron,type Page,type Browser,type ElectronApplication} from 'playwright'
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {preview} from 'vite'
import {strict as check} from 'node:assert'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {ready} from './ui'
import {report,observe,info,click,pathExe,snap} from '../lab'
import {Reel,share,importReel,STEP,def,label,king,hostile} from '../../src/sim'
const native=process.argv.includes('--native'),name=(native?'native':'web')+'-paths'
const base=report+'/no-thunder/'
const trials=JSON.parse(readFileSync(base+'outcomes.json','utf8'))
check.equal(trials.games,4096)
const notes:string[]=['# 雨市不用雷牌，能否从零通关','',
'这些挑战用另外 512 颗种子，分别走四种出牌限制和两条路线。共 4,096 局。每局从职业原始十张牌开始，不入手指定套牌，保留正常升级、掉落与茶歇。无永久锻造、启程契约和完美时机。抽到不能用的牌就占据手牌位，茶肆仍可按正常规则删牌。','',
'全程禁用所有含雷标签的牌，另按构筑限定可选牌。风系只许使用指定风牌和中性辅助，禁用起手两张引雷诀、雷鼓、钟摆和崩山。推撞允许逐风斩等推敌风牌。详见 [完整白名单](../reports/v1.0/no-thunder/inputs.json)。雨市列的分母是击败第一幕首领的局数。通关列的分母从出发开始计算。','',
'| 流派 | 路线 | 通过雨市 / 进入 | 三幕通关 / 出发 | 示例战录与种子 | 三更钟楼起点 | 烛龙战起点 | 剩余体力 |','|---|---|---|---|---|---:|---:|---:|']
const extra:string[]=[]
let server:Awaited<ReturnType<typeof preview>>|undefined
let app:Browser|ElectronApplication,page:Page
if(native){
 app=await _electron.launch({executablePath:pathExe,args:['--user-data-dir='+mkdtempSync(resolve('.tmp/v1/paths-'))]})
 page=await app.firstWindow()
}else{
 server=await preview({build:{outDir:'releases/v1.0/WickboundSkies-Web/dist'},preview:{host:'127.0.0.1',port:4150}})
 app=await chromium.launch({channel:'msedge',headless:true})
 page=await app.newPage({viewport:{width:1600,height:900}})
}
const o=observe(page)
const log:any={o,rows:[],passed:false}
try{
 if(server)await page.goto(server.resolvedUrls!.local[0])
 await ready(page,'hub')
 log.device=await info(page)
 await click(page,'role',1)
 const snapshot=()=>page.evaluate(()=>JSON.stringify(localStorage))
 const untouched=await snapshot()
 await click(page,'journal')
 for(const row of trials.results){
   const {detail:d,best:t}=row,path=base+d.file
   const contents=readFileSync(path,'utf8')
   check.equal(d.sha256,createHash('sha256').update(contents).digest('hex'))
   const q=new Reel(importReel(contents)!)
   check.equal(share(q.rec.entry),d.code);check.equal(q.rooms.length,18)
   check.equal(q.rec.entry.upgrades.length,0)
   check.equal(q.rec.entry.contracts,0)
   const hand:Record<string,number>={},moves:string[]=[],turns:number[]=[]
   let hits=0,bellHits=0,broken=0,cards=0
   for(const [i,c] of q.rec.actions.entries()){
     const b=q.view.game!.battle
     if(c[0]==='play'&&c[1]!==STEP){
        const z=b!.hand[c[1]!]
        check.ok(!def(z).tags.includes('雷')&&!c[3])
        hand[z]=(hand[z]||0)+1
        if(b!.node===10&&b!.act===2){
          cards++;if(b!.turn<=2){moves.push(label(z));turns.push(b!.turn)}
        }
     }
     const z=q.seek(i+1).game!
     if(b&&['play','end','surge'].includes(c[0])){
       const effects=z.battle!.effects
       hits+=effects.filter(e=>e.kind==='hit'&&e.element==='雷'&&!e.ally&&e.target!=='keg'&&e.removed).length
       if(b.node===10&&b.act===2){
         bellHits+=effects.filter(e=>e.kind==='hit'&&e.target==='bell'&&e.removed).length
         broken=Math.max(broken,3-z.battle!.units.filter(u=>hostile(u)&&u.kind==='bell').length)
       }
     }
   }
   check.equal(q.view.game!.stage,'victory')
   check.deepEqual(hand,d.ledger)
   check.equal(hits,0)
   check.equal(q.view.game!.stats.bosses,3)
   check.equal(q.view.game!.hp,t.hp)
   const f=page.waitForEvent('filechooser')
   await click(page,'loadTape');await (await f).setFiles(resolve(path))
   const scrub=page.locator('#scrub');await scrub.waitFor()
   check.equal(await scrub.getAttribute('max'),String(q.length))
   for(const [a,i] of t.bossAt.entries()){
     await scrub.fill(String(i))
     await ready(page,'battle')
     const b=q.seek(i).game!.battle!
     check.ok(king(b)&&b.act===a+1)
     check.equal(+await scrub.inputValue(),i)
     await page.keyboard.press('ArrowRight')
     check.equal(+await scrub.inputValue(),i+1)
     if(a===1&&row.hard)await snap(page,'29-no-thunder-'+row.key,520)
   }
   await scrub.fill(String(q.length));await ready(page,'victory')
   await click(page,'stopTape')
   check.equal(await snapshot(),untouched)
   const route=row.hard?'险境':'稳妥',open=(k:number)=>moves.filter((_,j)=>turns[j]===k).join('、')||'未出牌'
   const step=t.bossAt[1]
   notes.push('| '+[row.name,route,row.clears[1]+' / '+row.clears[0],row.wins+' / '+row.n,'['+t.seed+'](../'+path+')',step,t.bossAt[2],t.hp].join(' | ')+' |')
   if(row.hard)extra.push('### '+row.name+'　'+t.seed+'\n\n[打开战录](../'+path+')。第 '+step+' 步入场。第一回合用'+open(1)+'，第二回合用'+open(2)+'。共 '+t.turns[1]+' 回合，浮钟有 '+bellHits+' 次实际受伤，碎钟 '+broken+' 口。\n\n灯码 `'+d.code+'`\n')
   log.rows.push({file:d.file,sha256:d.sha256,seed:t.seed,visits:t.bossAt,actions:q.length,hits,bellHits,broken,cards,turns,win:true})
   console.log(d.file,'all',q.length,'bell hits',bellHits,'broken',broken,'thunder',hits)
 }
 check.deepEqual(o.errors,[]);check.deepEqual(o.outside,[])
 log.passed=true
 if(!native)writeFileSync('docs/NO-THUNDER.md',[...notes,'','在编年史点「打开战录」，选表中 JSON，按进度条定位到三更钟楼。八条战录都经逐手复验，每条都打完十八战，对敌实扣的雷属性伤害为零。样例按流派牌在首领战中的使用情况挑选，只用来展示解法。单独的预设牌组首领实验见 [solutions.json](../reports/v1.0/solutions.json)。','','## 险境的前两轮','','以下只列出牌顺序。具体走位、目标、狂潮时点请看战录。','',...extra].join('\n')+'\n')
}finally{
 writeFileSync(report+'/'+name+'.json',JSON.stringify(log,null,2))
 await app.close();await server?.close()
}
