/** Open the report as a player would, directly from disk. This test does
 * not load profiles, call clipboard APIs, install codecs or launch the game. */
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync,readFileSync,existsSync,statSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'

const basedir=pathToFileURL(resolve('docs/v1/index.html')).href
const gallery=new URL('atlas.html',basedir).href
const folder='reports/v1.0/guide'
mkdirSync(folder,{recursive:true})
const root=resolve('.')+'/'
const width=1600,height=900
const state={passed:false,cards:0,relics:0,units:0,badges:0,links:0,files:0,shots:[],tracks:[],chapters:[],faces:[],scans:[],styles:0,issues:[]}
const links=new Set(),files=new Set()
const digest=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
const client=await chromium.launch({channel:'msedge',headless:true})
try{
 const page=await client.newPage({viewport:{width,height},locale:'zh-CN',reducedMotion:'reduce',acceptDownloads:false})
 state.browser=client.version()
 page.setDefaultTimeout(6000)
 page.on('console',m=>{if(m.type()==='error')state.issues.push(m.text())})
 page.on('pageerror',err=>state.issues.push(String(err)))
 page.on('request',r=>{
   const {protocol}=new URL(r.url())
   if(protocol==='file:')files.add(fileURLToPath(r.url()))
   else if(!['data:','blob:'].includes(protocol))state.issues.push('External request '+r.url())
 })
 await page.route(/^https?:/,route=>route.abort())
 const q=x=>page.locator(x)
 const click=x=>q(x).click()
 const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0)))))
 const shot=async name=>{
   await wait()
   await page.mouse.move(1,50)
   const path=folder+'/'+name+'.jpg'
   await page.screenshot({path,type:'jpeg',quality:92,animations:'disabled'})
   state.shots.push({path,sha256:digest(path)})
 }
 const collect=async()=>{
   for(const target of await q('a[href]').evaluateAll(es=>es.map(e=>e.href)))links.add(target)
 }
 async function jump(selector){
   await page.evaluate(p=>document.querySelector(p).scrollIntoView({behavior:'instant',block:'start'}),selector)
   await wait()
 }
 async function assess(where){
   await page.evaluate(async()=>{
     await document.fonts.ready
     await Promise.all([...document.images].map(async im=>{im.loading='eager';try{await im.decode()}catch(x){throw Error('Image failed: '+im.outerHTML+' '+x.message)}}))
   })
   await wait()
   const scan=await page.evaluate(()=>({
     width:innerWidth,height:innerHeight,extent:document.documentElement.scrollWidth,
     images:document.images.length,
     broken:[...document.images].filter(e=>!e.complete||!e.naturalWidth).map(e=>e.src),
     hidden:[...document.querySelectorAll('button,input,select,a')].flatMap(e=>{
       const r=e.getBoundingClientRect()
       if(!r.width||!r.height||e.classList.contains('skip')||e.closest('.tableWrap'))return []
       return r.left < -1||r.right>innerWidth+1?[e.outerHTML.slice(0,100)]:[]
     })
   }))
   state.scans.push({where,...scan})
   if(scan.broken.length||scan.extent>scan.width+1||scan.hidden.length)state.issues.push({where,scan})
   await collect()
 }
 const go=async url=>{
   await page.goto(url)
   await page.waitForFunction(()=>!!window.WICK)
   await page.evaluate(()=>document.fonts.ready)
   await wait()
 }
 await go(basedir)
 const {main:M,book:B}=await page.evaluate(()=>window.WICK)
 assert.deepEqual([B.cards.length,B.relics.length,B.units.length,B.badges.length],[84,42,18,28])
 assert.ok(M.facts.entries===49152&&M.facts.certified===2048&&M.facts.checks===100000)
 assert.ok(M.machines.length===2&&M.machines.every(s=>s.elapsed>=1800))
 assert.equal(await q('#runs tr').count(),2)
 assert.equal(await q('#trials tr').count(),8)
 assert.equal(await q('#packages a').count(),2)
 assert.ok(!(await q('main').innerText()).match(/NaN|undefined|Infinity|\[object Object\]/))
 await assess('report');await shot('opening')
 for(let i=0;i<3;i++){
   await click('[data-role="'+i+'"]')
   assert.equal(await q('#roleName').innerText(),M.cast[i].name)
   await q('#portrait').evaluate(im=>im.decode())
 }
 for(let i=0;i<3;i++){
   await click('[data-act="'+i+'"]')
   await jump('#world')
   assert.equal(await q('#boss').textContent(),['沉钟烬君','三更掌市','烛龙'][i])
   for(let j=0;j<4;j++){
     await click('[data-scene="'+j+'"]')
     await q('#actShot').evaluate(im=>im.decode())
     assert.equal(await q('#actShot').getAttribute('src'),await q('[data-scene="'+j+'"] img').getAttribute('src'))
     if(i===1&&j===2)await shot('bells')
   }
   await click('#world button.painting')
   assert.ok(await q('#large').isVisible())
   await page.keyboard.press('Escape')
   assert.ok(!await q('#large').isVisible())
   await q('#track').selectOption('0')
   for(let j=0;j<3;j++){
     if(!j)await click('#listen');else await q('#track').selectOption(String(j))
     await page.waitForFunction(()=>{const a=document.querySelector('#theme');return a.readyState>=2&&!a.paused&&a.currentTime>0})
     const track=await q('#theme').evaluate(a=>({src:a.src.split('/').at(-1),duration:a.duration}))
     assert.ok(track.duration>=2)
     state.tracks.push(track)
   }
   await click('#listen')
   assert.ok(await q('#theme').evaluate(a=>a.paused))
 }
 assert.equal(new Set(state.tracks.map(t=>t.src)).size,9)
 await q('#stake').focus();await page.keyboard.press('End')
 assert.deepEqual(await q('#totals b').allTextContents(),['3,600','7,200','21,600'])
 await click('#subs')
 for(let i=0;i<2;i++){
   const movie=M.films[i]
   await click('[data-film="'+i+'"]')
   await page.waitForFunction(()=>document.querySelector('#cinema').readyState>=1)
   const props=await q('#cinema').evaluate(el=>({duration:el.duration,track:el.textTracks[0]?.mode,cues:el.textTracks[0]?.cues?.length,video:el.videoWidth}))
   assert.ok(Math.abs(props.duration-movie.seconds)<.25&&props.video===1600,JSON.stringify(props))
   assert.equal(props.track,'showing');assert.equal(props.cues,movie.subtitles.length)
   assert.equal(await q('#filmList button').count(),movie.chapters.length)
   await collect()
   for(const [j,cut] of movie.chapters.entries()){
     await click('[data-cue="'+j+'"]')
     await page.waitForFunction(time=>{
       const c=document.querySelector('#cinema')
       return !c.paused&&!c.seeking&&c.readyState>=2&&c.currentTime>=time&&c.currentTime<time+1.5
     },cut.at)
     const info=await q('#cinema').evaluate(el=>{el.pause();return {at:el.currentTime,video:el.videoWidth}})
     state.chapters.push({clip:movie.name,chapter:cut.title,...info})
     if(i&&j===5){
       await page.waitForFunction(()=>document.querySelector('#caption').textContent.includes(' 手'))
       await jump('#reels')
       await shot('cinema')
     }
   }
 }
 await click('#subs')
 await click('[data-film="0"]')
 assert.equal(await q('#cinema').evaluate(c=>c.textTracks[0].mode),'disabled')
 for(let i=0;i<3;i++){
   await click('[data-combo="'+i+'"]')
   const row=M.combos[i]
   assert.equal(row.name,M.chapters.find(t=>t.id===row.id).title)
   assert.ok(readFileSync('docs/REPLAYS.md','utf8').includes(row.name))
   assert.equal(await q('#lampCode').inputValue(),row.code)
   assert.equal(await q('#beat').innerText(),row.damage.toLocaleString('en-US'))
   for(const [k,x] of row.sequence.entries()){
     await click('[data-beat="'+k+'"]')
     assert.equal(await q('#beat').innerText(),x.amount.toLocaleString('en-US'))
   }
   await collect()
   await assess('combo'+i)
   if(i===1){await jump('#archetypes');await shot('combo')}
 }
 for(let route=0;route<2;route++){
   await click('[data-route="'+route+'"]')
   for(const style of ['tactician','navigator','random','armor','both']){
     await q('#style').selectOption(style)
     const rows=await q('#matrix .av small').allTextContents()
     const expected=M.cast.map((_,role)=>{
       const g=M.group.filter(a=>a.role===role&&a.hard===!!route&&(style==='both'?['tactician','navigator'].includes(a.style):a.style===style))
       assert.equal(g.length,style==='both'?2:1)
       return g.reduce((n,a)=>n+a.wins,0)+' / '+(2048*g.length)
     })
     assert.deepEqual(rows,expected)
     state.styles++
   }
 }
 await jump('#balance');await shot('matrix')
 await q('#wipe').focus()
 for(const [key,value] of [['Home','0%'],['End','100%']]){
   await page.keyboard.press(key)
   assert.equal(await q('#compare').evaluate(t=>t.style.getPropertyValue('--cut')),value)
 }
 await click('details summary')
 await assess('expanded')
 await click('details summary')
 const widths=[[1280,720],[1920,1080],[2560,1080],[390,844]]
 for(const [w,h] of [...widths,[320,660]]){
   await page.setViewportSize({width:w,height:h})
   await jump('#top');await assess('report')
   if(w===390)await shot('narrow')
 }
 await page.setViewportSize({width,height})
 const id=M.combos[0].moves[0].code%100
 await click('[data-combo="0"]')
 await click('.comboRoll a:first-child')
 await page.waitForURL(gallery+'#card/'+id)
 await q('#detail').waitFor()
 assert.equal(await q('#title').innerText(),B.cards[id].name)
 await click('#hide')
 assert.ok(!(await q('#detail').isVisible()))
 const checkFaces=async(plus)=>{
   await page.evaluate(()=>document.fonts.ready)
   await wait()
   const bad=await page.evaluate(()=>{
     const res=[]
     for(const face of document.querySelectorAll('#gallery .cardFace')){
       const box=face.getBoundingClientRect(),n=face.querySelector('.faceName'),r=face.querySelector('.rule'),tags=face.querySelector('.signs')
       const rect=e=>e.getBoundingClientRect()
       const rows={ruleBottom:rect(r).bottom-box.top,tagTop:rect(tags).top-box.top,ruleTop:rect(r).top-box.top,titleBottom:rect(n).bottom-box.top}
       if(rect(r).bottom>rect(tags).top+1||rect(r).top<rect(n).bottom-1||[n,r,tags].some(e=>e.scrollWidth>e.clientWidth+2)||!box.height||rect(tags).bottom>box.bottom)
         res.push({name:n.textContent,desc:r.textContent,rows})
     }
     return res
   })
   const dim=page.viewportSize()
   state.faces.push({dim,plus,count:await q('#gallery .cardFace').count(),bad})
   if(bad.length)state.issues.push({dim,plus,bad})
 }
 await go(gallery)
 for(const [w,h] of [[width,height],...widths,[1024,768],[768,1024],[1400,900]]){
   await page.setViewportSize({width:w,height:h})
   await jump('.books')
   for(const plus of [0,1]){
     await click('[data-plus="'+plus+'"]')
     assert.equal(await q('#gallery .cardFace').count(),84)
     await assess('atlas'+plus)
     await checkFaces(plus)
     if(w===width&&plus===0){await jump('#filters');await shot('cards')}
   }
 }
 await page.setViewportSize({width,height})
 await page.keyboard.press('/')
 assert.ok(await q('#query').evaluate(el=>el===document.activeElement))
 await q('#query').fill('ZZZ不存在的招式')
 assert.equal(await q('#gallery button').count(),0);assert.ok(await q('#missing').isVisible())
 await click('#clear')
 for(const k of ['card','relic','unit','badge']){
   const items=B[k+'s']
   await click('[data-kind="'+k+'"]')
   const buttons=q('#gallery button')
   state[k+'s']=await buttons.count()
   assert.equal(state[k+'s'],items.length)
   await assess(k)
   if(k==='card'||k==='relic'){
     for(const tag of B.tags){
       await click('[data-tag="'+tag+'"]')
       assert.equal(await buttons.count(),items.filter(a=>a.tags.includes(tag)).length)
     }
     await click('#clear')
     if(k==='card'){
       for(const cost of new Set(B.cards.map(z=>z.cost))){
         await q('#cost').selectOption(String(cost))
         assert.equal(await buttons.count(),B.cards.filter(z=>z.cost===cost).length)
       }
       await click('#clear')
     }
   }
   await click('#gallery button:first-child')
   assert.ok(await q('#detail').isVisible())
   for(const [i,t] of items.entries()){
     assert.equal(await q('#title').textContent(),t.name)
     const copy=await q('#inside').textContent()
     assert.ok(copy.includes(t.text),t.name)
     if(k==='card')assert.ok(copy.includes(t.plus))
     if(k==='unit'||k==='badge')assert.ok(!copy.includes('初始遗物'))
     await q('#inside img').evaluateAll(ims=>Promise.all(ims.map(e=>e.decode())))
     await collect()
     if(k==='card'&&i===60)await shot('sigil')
     if(k==='unit'&&t.key==='dragon')await shot('dragon')
     if(i!==items.length-1)await page.keyboard.press('ArrowRight')
   }
   await click('#next')
   assert.equal(await q('#title').innerText(),items[0].name)
   await page.keyboard.press('ArrowLeft')
   assert.equal(await q('#title').innerText(),items.at(-1).name)
   await page.keyboard.press('Escape')
   assert.ok(!await q('#detail').isVisible())
   await q('#query').fill(items[1].name)
   assert.ok(await q('[data-index="1"]').isVisible())
   await click('#clear')
 }
 await click('[data-kind="card"]')
 await click('#gallery [data-index="60"]')
 const href=await q('#inside .links a').first().getAttribute('href')
 await q('#inside .links a').first().click()
 await page.waitForURL(gallery+href)
 await page.waitForFunction(n=>document.querySelector('#title').innerText===n,B.relics[+href.split('/').at(-1)].name)
 await click('#hide')
 await go(gallery+'#badge/27')
 await page.waitForFunction(()=>document.querySelector('#detail').open)
 assert.equal(await q('#title').innerText(),B.badges.at(-1).name)
 await click('#hide')
 await go(basedir)
 await click('.lessonsDoor')
 await page.waitForURL(/lessons.html/)
 const topics=await page.evaluate(()=>window.DECISIONS)
 assert.equal(topics.length,6)
 assert.equal(await q('.pin').count(),2)
 const info=JSON.parse(readFileSync('reports/v1.0/native-lessons.json','utf8'))
 assert.ok(info.passed)
 assert.deepEqual(await page.evaluate(()=>window.WICK_SPOTS),info.targets)
 assert.deepEqual(topics,JSON.parse(readFileSync('reports/v1.0/lessons/review.json','utf8')).lessons)
 state.exercises=[]
 await page.setViewportSize({width,height})
 await page.evaluate(()=>scrollTo(0,0))
 await assess('lessons')
 await shot('lessons')
 for(const [i,c] of topics.entries()){
   await click('[data-case="'+i+'"]')
   await collect()
   await q('#moment').evaluate(im=>im.decode())
   assert.equal(await q('#moment').getAttribute('src'),'../../screenshots/v1.0/native/lessons/'+c.before)
   assert.ok(await q('#answer').isHidden())
   assert.equal(await q('.pin text').count(),2)
   assert.equal(await q('#prompt').innerText(),c.title)
   assert.equal(await q('[data-screen="0"]').isDisabled(),true)
   if(i===2){await click('#expand');assert.ok(await q('#large').isVisible());await page.keyboard.press('Escape')}
   if(i%2)await page.keyboard.press(String(c.best+1))
   else await click('[data-option="'+c.best+'"]')
   assert.equal(await q('[data-option].correct').getAttribute('data-option'),String(c.best))
   assert.ok((await q('#verdict').innerText()).includes('答对了'))
   assert.equal(await q('.pin').count(),0)
   for(const [j,opt] of c.variants.entries()){
     await click('[data-screen="'+j+'"]')
     await q('#moment').evaluate(im=>im.decode())
     assert.ok((await q('#moment').getAttribute('src')).endsWith('/'+opt.frame))
     assert.ok((await q('#tape').getAttribute('href')).endsWith('/'+opt.file))
     assert.ok((await q('[data-option="'+j+'"] em').textContent()).includes(String(opt.value)))
     await collect()
   }
   await page.keyboard.press('0')
   assert.equal(await q('.pin').count(),2)
   await click('[data-option="'+(1-c.best)+'"]')
   assert.ok((await q('#verdict').innerText()).includes('答对了'))
   state.exercises.push({id:c.id,title:c.title,step:c.step,alternatives:c.variants.map(t=>t.value)})
   if(i===3){await jump('#choices');await shot('answer')}
 }
 assert.equal(await q('#result').textContent(),'首次判断正确 6 / 6')
 await click('#reset')
 await page.keyboard.press(String(2-topics[0].best))
 assert.ok((await q('#verdict').textContent()).includes('更好'))
 await page.keyboard.press('ArrowRight')
 assert.equal(await q('#prompt').innerText(),topics[1].title)
 await page.keyboard.press('ArrowLeft')
 assert.ok((await q('#verdict').textContent()).includes('更好'))
 for(const [w,h] of widths){
   await page.setViewportSize({width:w,height:h});await jump('.sheet')
   await assess('lessons')
 }
 await go(basedir)
 await click('#tryInns')
 await page.waitForURL(/inns.html/)
 const study=JSON.parse(readFileSync('reports/v1.0/inns/overview.json','utf8'))
 const choices=await page.evaluate(()=>window.WICK_INNS)
 assert.ok(study.passed&&choices.groups.length===6)
 for(const key of Object.keys(choices))assert.deepEqual(choices[key],study[key])
 state.inns={rows:0,branches:0,examples:[]}
 const number=(v,d=0)=>v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
 await assess('inns')
 await jump('.innHero');await shot('inns')
 for(const panel of choices.groups){
    await click('[data-person="'+panel.role+'"]')
    await click('[data-path="'+Number(panel.hard)+'"]')
    const spot=q('#money button')
    assert.equal(await spot.count(),4)
    await click('[data-one="G"]');await click('[data-two="S"]')
    assert.equal(await q('#case').textContent(),choices.roles[panel.role]+'　·　封押 → 落袋')
    for(const [j,t] of panel.table.entries()){
      await click('[data-plan="'+t.k+'"]')
      const pct=number(t.wins*100/t.n,2)+'%'
      assert.equal(await q('#fraction').textContent(),t.wins+' / '+t.n+' 局')
      assert.equal(await q('#success').textContent(),pct)
      assert.equal(await q('#wealth').textContent(),number(t.gold/t.n))
      assert.equal(await q('#xp').textContent(),number(t.marks/t.n,1))
      assert.deepEqual(await spot.nth(j).locator('span').allTextContents(),[choices.label[j],pct,number(t.gold/t.n),number(t.marks/t.n,1),String(t.empty)])
      assert.equal(await spot.nth(j).getAttribute('aria-pressed'),'true')
      state.inns.rows++
      for(const [k,id] of panel.examples.entries()){
        const demo=choices.examples[id],r=demo.leaves[t.k]
        await click('[data-example="'+k+'"]')
        assert.ok((await q('#seedTitle').textContent()).endsWith(String(demo.seed)))
        const text=await q('#summary').textContent()
        for(const f of [demo.stops[''].step,demo.stops[t.k[0]].step,number(r.gold),r.marks])assert.ok(text.includes(String(f)))
        assert.equal(await q('#links a').count(),4)
        const path=await q('#links a[data-chosen=true]').getAttribute('href')
        assert.ok(path.endsWith('/inns/choice-'+id+'-'+t.k+'.json'))
        assert.equal(digest(fileURLToPath(new URL(path,page.url()))),r.digest)
        await collect()
        if(!state.inns.examples.includes(id))state.inns.examples.push(id)
        state.inns.branches++
      }
    }
 }
 assert.equal(state.inns.branches,48)
 assert.equal(state.inns.examples.length,12)
 await jump('#traces');await shot('inn-choices')
 await assess('inn-alt')
 for(const [w,h] of [...widths,[320,660],[970,710],[680,860]]){
    await page.setViewportSize({width:w,height:h})
    await jump('#switch');await assess('inns')
    const overlaps=await q('#money span, #links a span, .amounts b').evaluateAll(elements=>elements.filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.textContent))
    if(overlaps.length)state.issues.push({width:w,where:'inns',overlaps})
    if(w===390){await jump('.innHero');await shot('inn-narrow')}
 }
 for(const link of links){
   const u=new URL(link)
   assert.equal(u.protocol,'file:',link)
   const p=fileURLToPath(u)
   assert.ok(p.replaceAll('\\','/').startsWith(root.replaceAll('\\','/'))&&existsSync(p),p)
   if(u.hash&&u.pathname.endsWith('html')){
      const [a,b]=u.hash.slice(1).split('/')
      if(b)assert.ok(B[a+'s']?.[+b],u.href)
      else assert.ok(readFileSync(p,'utf8').includes('id="'+a+'"'),u.href)
   }
 }
 for(const p of files)assert.ok(statSync(p).size>0,p)
 state.links=links.size;state.files=files.size
 assert.deepEqual(state.issues,[])
 assert.equal(state.chapters.length,18)
 assert.equal(state.styles,10)
 assert.equal(state.exercises.length,6)
 assert.equal(state.faces.reduce((n,t)=>n+t.count,0),1344)
 state.passed=true
} catch(err) {
 state.issues.push(String(err.stack).substring(0,1200));throw err
} finally {
 await client.close()
 const file=state.passed?'reports/v1.0/guide.json':folder+'/failed.json'
 writeFileSync(file,JSON.stringify(state,null,2))
 console.log(file,state.passed,'links',state.links,'images / scripts / audio / video',state.files,'details',state.cards+state.relics+state.units+state.badges,'chapters',state.chapters.length,'issues',state.issues.length)
}
