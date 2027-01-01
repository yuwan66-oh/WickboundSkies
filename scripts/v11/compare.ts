/** Identical legal v1.0 saves, same viewport, action, presentation timestamp
 * and outcome. Visit the two actual Web builds using separate fresh contexts. */
import {chromium} from 'playwright'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import type {Server} from 'node:http'
import {simulate} from '../../archive/v1.0/scripts/v1/policy'
import * as old from '../../archive/v1.0/src/sim'
import {verifiedBackup,perform,encode,classes} from '../../src/sim'
import {signatures} from '../../src/view/director'
import {ready,point} from '../v1/ui'
import {observe,click,locate,shots,state} from '../lab'
import {grab,inject,record} from './session'

type Shot={name:string;key:string;cost:number;source:string;action:old.Command;time:number;seed:number}
const picked=new Map<string,Shot>()
const ids=[35,22,6,47]
const keys=['map',...ids.map(v=>'cast-'+v),'surge-0','surge-1','surge-2']
const hash=(data:string|Buffer)=>createHash('sha256').update(data).digest('hex')
for(let n=0;n<108;n++){
 const role=n%3,seed=9731+Math.floor(n/3)
 simulate(seed,role,n%2?'navigator':'tactician',n%4>1,n%2===1,(s,c)=>{
    const r=s.game!,b=r.battle!
    const keep=(key:string,name:string,action:old.Command,time:number,cost:number)=>{
      if(picked.has(key)&&picked.get(key)!.cost>=cost)return
      const copy=structuredClone(s)
      Object.assign(copy.settings,{hideLesson:true,calm:true,fast:false,reduced:false})
      picked.set(key,{name,key,cost,action,time,seed,source:old.encode(copy)})
    }
    if(r.stage==='map'&&r.pot&&!r.locked&&c[0]==='visit'&&old.mapOf(r)[c[1]!].gold&&!picked.has('map')){
       keep('map','携金前往',c,0,1)
    }
    if(r.stage!=='battle')return
    if(c[0]==='surge')keep('surge-'+r.role,classes[r.role].name,c,214,(r.act===r.role+1?10:0)+Number(b.room==='boss'))
    for(const [index,code] of b.hand.entries()){
       const id=code%100
       if(!ids.includes(id))continue
       const key='cast-'+id,sig=signatures[id]!
       for(const p of old.legal(b,index)){
          const after=old.preview(b,index,p)!
          if(old.hero(after).hp<1||old.won(after))continue
          const hit=after.effects.filter(x=>x.kind==='hit'&&!x.ally&&x.target!=='keg'&&x.value)
          const score=Math.min(5,hit.length)*3+Math.min(10,hit.reduce((a,x)=>a+x.removed!,0)/11)+Number(r.act===(id===35?2:id===6?1:3))*4-Math.abs(p-24)/25
          if(hit.length)keep(key,old.label(code),['play',index,p,0],sig.impact+(id===22?148:id===6?98:93),score)
       }
    }
 })
 if(n>=17&&picked.size===keys.length&&ids.every(id=>picked.get('cast-'+id)!.cost>6))break
}
assert.deepEqual([...picked.keys()].sort(),[...keys].sort())
const data=keys.map(k=>picked.get(k)!)
const entries=data.map(({key,name,source,action,time,seed})=>{
 const a=old.verifiedBackup(source)!,b=verifiedBackup(source)!
 assert.ok(a&&b)
 assert.equal(encode(b),source)
 if(key!=='map'){assert.ok(old.perform(a,action));assert.ok(perform(b,action))}
 const final=old.encode(a)
 assert.equal(encode(b),final)
 return {key,name,seed,action,time,save:hash(source),final:hash(final),act:a.game!.act}
})
console.log('Comparison set',entries.map(v=>[v.key,v.seed,v.act,v.time]))
const app=await chromium.launch({channel:'msedge',headless:true})
const report:any={entries,builds:[],passed:false}
try{
 for(const [version,folder] of [['v1.0','before'],['v1.1','after']]){
    const home=resolve('releases',version,'WickboundSkies-Web')
    const {serve}=await import(pathToFileURL(resolve(home,'serve.mjs')).href)
    const server:Server=serve(0)
    await once(server,'listening')
    const address=server.address()!
    assert.ok(typeof address==='object'&&address.address==='127.0.0.1')
    const page=await app.newPage({viewport:{width:1920,height:1080}})
    const checks=observe(page),shot:any={version,checks,files:{},web:hash(readFileSync(resolve(home,'dist/index.html')))}
    report.builds.push(shot)
    page.setDefaultTimeout(25000)
    try{
      await page.goto('http://127.0.0.1:'+address.port+'/')
      await ready(page,'hub')
      for(const [i,entry] of entries.entries()){
        const s=verifiedBackup(data[i].source)!
        await inject(page,s)
        assert.equal(hash(encode(await state(page))),entry.save)
        const [op,j=-1,p=-1]=entry.action
        await page.mouse.move(12,305)
        if(op==='visit'){
           await click(page,'node',j)
           await page.mouse.move(45,430)
           const button=await locate(page,'enter',j).innerText()
           assert.equal(button.trim(),version==='v1.0'?'再赌一把':'携金前往')
           assert.ok((await page.locator('.route-go').innerText()).includes('胜后可落袋'))
           assert.equal(await locate(page,'bank').isEnabled(),true)
           shot.button=button.trim()
           await page.waitForTimeout(400)
        }else{
           const aim=op==='play'?await point(page,p):undefined
           if(aim){
             await page.keyboard.press(String(j+1))
             await page.mouse.move(aim.x,aim.y,{steps:2})
             await page.locator('#aim .tip').waitFor()
           }
           await page.waitForTimeout(180)
           await page.evaluate(`(()=>{
             const base=performance.now()
             window.__compare=0
             Object.defineProperty(performance,'now',{value:()=>base+window.__compare})
           })()`)
           if(aim)await page.mouse.click(aim.x,aim.y)
           else await page.keyboard.press('q')
           await page.evaluate(ms=>{
             ;(window as any).__compare=ms
             for(const a of document.querySelector('#fx')!.getAnimations({subtree:true})){a.pause();a.currentTime=ms}
             return new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
           },entry.time)
           if(version==='v1.1'){
             const fx=await page.locator('#world canvas').evaluate((c:HTMLCanvasElement)=>({...c.dataset}))
             assert.equal(entry.key,aim?'cast-'+fx.spell:'surge-'+fx.cut)
           }
        }
        assert.equal(hash(encode(await state(page))),entry.final,version+' '+entry.key)
        const file='contrast/'+folder+'-'+entry.key
        await grab(page,file)
        shot.files[entry.key]=hash(readFileSync(shots+'/'+file+'.jpg'))
        console.log(version,entry.key,entry.time,entry.final.slice(0,10))
      }
      assert.deepEqual(checks,{errors:[],warnings:[],outside:[]})
    }finally{
      await page.close()
      server.closeAllConnections()
      await new Promise<void>((done,fail)=>server.close(e=>e?fail(e):done()))
    }
 }
 for(const k of keys)assert.notEqual(report.builds[0].files[k],report.builds[1].files[k])
 report.passed=true
}finally{await app.close();record('comparison',report)}
