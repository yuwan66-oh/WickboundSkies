/** A witness of a legal escape from each mirrored warning in the tested cases.
 * The deterministic anti-stall tax starts at round 8 and is checked separately.
 */
import {strict as check} from 'node:assert'
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {newSave,start,encounter,hero,king,at,intact,valid,legal,predict,remember,cast,preview,STEP,cards,aftermath,endTurn,cells,near,type Battle,duplicate,Rules} from '../../src/sim'
const base='reports/v'+JSON.parse(readFileSync('package.json','utf8')).version.slice(0,3)
mkdirSync(base,{recursive:true})
const report={generated:0,entered:0,fallback:0,safe:0,relocated:0,phases:[0,0],templates:[] as any[],checks:0,tax:0}
const sample=()=>{
 const s=newSave()
 start(s,0,244)
 Object.assign(s.game!,{act:3,lands:2})
 const b=encounter(s.game!,'boss',10,[],6)
 b.relics=[]
 return b
}
const templates:NonNullable<Battle['imprint']>[]=[]
for(let i=0;i<cards.length;i++)for(const id of [i,100+i]){
 const b=sample()
 b.hand=[id,0,3,13,2]
 let longest:Battle['imprint']
 const goals=legal(b,0)
 check.ok(goals.length)
 for(const q of goals){
    const next=preview(b,0,q)!
    check.equal(b.imprint,undefined)
    if(!next.imprint)continue
    check.equal(next.imprint.code,id)
    check.equal(new Set(next.imprint.offsets.map(a=>a.join('.'))).size,next.imprint.offsets.length)
    report.generated++
    if(!longest||next.imprint.offsets.length>longest.offsets.length)longest=next.imprint
 }
 if(longest){templates.push(longest);report.templates.push({id,shape:longest.offsets})}
}
check.equal(templates.length,100)
for(const template of templates)for(const p of cells)for(const trial of [0,1,2,3]){
 const b=sample(),h=hero(b),k=king(b)!
 const other=b.units.slice(1).find(u=>u.pos===p)
 if(other)other.pos=h.pos
 h.pos=p;h.hp=1;h.guard=0
 delete b.tiles[p].gone
 h.oil=trial!==0
 b.wind=trial
 b.turn=trial+2
 b.energy=2
 b.phase2=trial%2===1
 k.hp=b.phase2?150:k.max
 b.imprint=template
 b.echo=h.pos
 if(trial===2){
   for(const t of b.tiles)if(!t.gone){t.fire=3;t.trap=6;t.charge=3;t.oil=true}
 }
 if(trial===3){
    const r=new Rules(b,['符印'])
    for(const q of cells)if(intact(b,q))r.mark(q,1,'storm')
    b.effects=[]
 }
 predict(b)
 const mark=b.warnings.find(x=>x.mirror===template.code)
 check.ok(mark)
 check.equal(mark.dmg,b.phase2?18:14)
 report.phases[Number(b.phase2)]++
 check.equal(b.imprint,undefined)
 const dest=b.refuge!
 check.ok(intact(b,dest))
 check.ok(b.warnings.every(w=>!w.cells.includes(dest)))
 if(dest!==p){
    check.ok(valid(b,STEP,dest))
    check.ok(cast(b,STEP,dest))
    report.entered++
 }else report.fallback++
 check.equal(h.pos,dest)
 check.equal(h.hp,1)
 const forecast=aftermath(b)
 check.equal(forecast.take,0)
 check.ok(endTurn(b))
 if(h.pos!==dest)report.relocated++
 check.equal(h.hp,1)
 check.equal(h.hp,forecast.endHP)
 check.ok(intact(b,h.pos))
 check.equal(b.sheltered,undefined)
 check.ok(!b.warnings.some(w=>w.mirror!=null),JSON.stringify({code:template.code,p,trial,turn:b.turn,dragon:k.hp,hero:h.hp,triggered:b.triggers,dest}))
 report.safe++;report.checks++
}
for(const turn of [8,9,10]){
 const b=sample(),h=hero(b)
 b.turn=turn;h.hp=30;b.imprint=templates[0]
 predict(b)
 if(h.pos!==b.refuge)check.ok(cast(b,STEP,b.refuge!))
 const before=h.hp
 endTurn(b);check.equal(before-h.hp,3*(turn-7))
 report.tax++
}
check.equal(report.safe,19600);check.equal(report.relocated,200)
writeFileSync(base+'/feather.json',JSON.stringify(report,null,2))
console.log({...report,templates:report.templates.length})
