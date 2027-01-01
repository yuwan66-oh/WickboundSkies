import {deviceNames,deviceLore,windArrow,imprintText,aftermath,exposed,activeWarnings,at,burnedRings,classes,def,forecast,hero,iso,label,lore,names,nextRing,ring,STEP,warded,won,type Battle,type Fx,type Settings} from '../sim'
import {cutDuration,signatures,identify} from '../view/director'
import type {Soundscape} from '../view/sound'
import {floating,impactSummary} from '../view/annotations'

const unitName=(u:Battle['units'][number],b:Battle)=>u.kind==='hero'?classes[b.role].name:names[u.kind]
const who=(e:Fx)=>e.target?names[e.target]:'地格'
const formula=(e:Fx)=>e.beats?.map((t,n)=>n?t.label:String(t.amount)).join(' → ')||''
const largest=(events:Fx[])=>events.filter(e=>e.kind==='hit'&&!e.ally&&e.target!=='keg').sort((a,z)=>z.value!-a.value!)[0]
const group=(items:string[])=>items.filter(Boolean).join(' · ')

export function tip(b:Battle,p:number,expected?:Battle,idx?:number){
  const u=at(b,p),t=b.tiles[p],left=iso(p).x>1185?'left':''
  const fixture=t.device?deviceNames[t.device]+(t.device==='kiln'?t.heat?' · 余 '+t.heat+' 轮':' · 未燃':''):''
  const field=group([fixture,t.gone?'已坍塌':b.cracking?.includes(p)?'即将坍塌 −6':'',b.refuge===p?'金羽 · 本轮敌袭免伤':'',t.rune?({seal:'篆符',lock:'锁符',storm:'雷符'}[t.rune.mode])+' '+t.rune.power:'',t.oil?'地面油污':'',t.fire?'燃烧 '+t.fire+' 回合':'',t.wet?'潮湿 '+t.wet+' 回合':'',t.charge?'带电 '+t.charge+' 回合':'',t.trap?'伏雷 '+t.trap:'',ring(p)<burnedRings(b)?'禁区 −12':ring(p)===nextRing(b)?'下回合禁区':''])
  let caption='',body=''
  if(idx!=null){
    const card=idx===STEP?undefined:def(b.hand[idx])
    caption=idx===STEP?'踏步':label(b.hand[idx])
    if(!expected){
      const reasons={move:'需要范围内的空格',line:'请沿棋盘横纵轴瞄准',foe:'请选择有效目标',empty:'请选择空格',wind:'请朝外吹风',self:'选择自身',any:'目标无效'} as const
      const blocked=idx>=0&&[84,87].includes(b.hand[idx]%100)&&t.device
      body='<p class="warn">'+(blocked?'已有其他机关，请另择一格':card?reasons[card.aim]:'请选择亮起的空格')+'</p>'
    }else{
      const f=forecast(b,expected),main=largest(expected.effects)
      const n=(kind:Fx['kind'])=>expected.effects.filter(e=>e.kind===kind).length
      const blast=expected.effects.filter(e=>e.msg==='爆燃').length,
            sparks=expected.effects.filter(e=>e.kind==='spark'&&e.p!==e.from).length
      const shield=hero(expected).guard-hero(b).guard,heal=f.postHP-hero(b).hp
      const rig=[...new Set(expected.effects.flatMap(e=>e.kind==='device'||e.device&&e.kind==='buff'?[e.msg+(e.direction!==undefined?' '+windArrow[e.direction]+' 2 格':e.device==='kiln'?' 2 轮':'')]:[]))].join(' · ')
      const list=group([rig,blast?'爆燃 '+blast+' 格':n('blast')?'点燃':'',sparks?'跳电 '+sparks+' 格':'',
        n('rune')?'布符 '+n('rune'):'',n('trigger')?'起符 '+n('trigger'):'',n('stun')?'眩晕':'',shield>0?'护盾 +'+shield:'',heal>0?'恢复 '+heal:'',
        n('oil')?'铺油 '+n('oil')+' 格':'',n('move')?'位移':'',n('trap')?'布雷':'',
        warded(b)&&!warded(expected)?'破阵':'',!b.phase2&&expected.phase2?'进入二阶':''])
      const rows=f.hits.map(h=>{
        const a=b.units.find(z=>z.id===h.uid)!
        const moved=h.pos!==h.oldPos
        return `<div class="victim"><span>${unitName(a,b)}${moved?' ↗':''}${h.stunned?' 晕':''}</span><b>${h.amount?'−'+h.amount:'移位'}</b><span class="${h.after?'':'warn'}">${h.after?'余 '+h.after:'击破'}</span></div>`
      }).join('')
      const result=f.endHP===0?'将阵亡':won(expected)?'结束战斗':f.danger?'敌方回合 −'+f.danger:'已避险'
      body=`${list?'<p class="safe">'+list+'</p>':''}
        <strong class="total">预计伤害 ${f.damage}${f.damage>f.removed?`<small>实扣 ${f.removed}</small>`:''}</strong>
        ${rows}
        ${f.self?`<p class="warn">自身受伤 −${f.self}　余 ${f.postHP}</p>`:''}
        ${f.assists.map(a=>`<p class="safe">借刀 · ${unitName(expected.units.find(z=>z.id===a.uid)!,b)} 将受 ${a.damage}</p>`).join('')}
        <p class="after ${f.danger||!f.endHP?'warn':'safe'}">${result}　体力 ${f.endHP}</p>
        ${expected.imprint?`<p class="mirror-note">下轮镜影　${imprintText(expected)}</p>`:''}
        <p>剩 ${expected.energy} 灵火 · ${expected.chain} 连携${card?.timed?' · 普通时机':''}</p>
        ${main?.beats&&main.beats.length>1?`<p class="formula">单击　${formula(main)} = ${main.value}</p>`:''}`
    }
  }else{
    const sources=activeWarnings(b).filter(w=>exposed(b,w,p))
    const strike=b.warnings.find(w=>w.source===u?.id)
    if(!u&&!field&&!sources.length)return ''
    caption=u?unitName(u,b):t.device?deviceNames[t.device]:field?'地形':'攻击预警'
    body=`${u?`<p>${lore[u.kind]}</p>`:''}${t.device?`<p>${deviceLore[t.device]}</p>`:''}${field?`<p class="safe">${field}</p>`:''}
      ${strike?`<p>${strike.name} · ${u?.stun||u?.fear?'已打断':strike.dmg+' 点'}</p>`:''}
      ${sources.map(w=>`<p class="warn">${w.name}　−${w.dmg}</p>`).join('')}`
  }
  const dense=expected&&expected.units.length>7
  return `<aside class="tip ${left} ${dense?'dense':''}"><h3>${caption}</h3>${body}</aside>`
}

export function enemyTip(b:Battle){
  const out=aftermath(b)
  const hits=out.events.filter(e=>e.kind==='hit'&&(e.ally||e.msg==='借刀'))
  const line=hits.map(e=>`<div class="victim"><span>${e.cause||e.element}</span><b>−${e.value}</b><span>${e.ally?'自己':who(e)}</span></div>`).join('')
  return `<aside class="tip"><h3>结束回合</h3>
    ${out.events.filter(e=>e.kind==='device').slice(0,4).map(e=>`<p class="safe">${e.msg}　${e.p%7+1} 列 ${Math.floor(e.p/7)+1} 行</p>`).join('')}
    ${line||'<p>本次没有直接伤害。</p>'}
    <p class="after ${out.take?'warn':'safe'}">${out.endHP?'剩余体力 '+out.endHP:'将阵亡'}　护盾已计入</p></aside>`
}
export type TurnRecord={turn:number;title:string;events:Fx[]}
export function logAction(b:Battle,turn:number):TurnRecord{
  const first=b.effects[0]
  return {turn,title:first?.kind==='cast'?first.msg!:first?.kind==='surge'?'极盛狂潮':'敌方行动',events:b.effects}
}
export function logMarkup(records:TurnRecord[]){
  const items=records.map(({turn,title,events})=>{
    const lines=events.map(e=>{
      if(e.kind==='hit')return `<li class="${e.ally?'harm':''}"><b>${who(e)} · ${e.msg||e.cause||e.element}</b><span>${formula(e)}</span><strong>−${e.value}</strong><em>实扣 ${e.removed}</em></li>`
      if(['device','trigger','rune','gust','rainline','mirror','bell','fall','phase'].includes(e.kind))return `<li>${e.msg}　${e.p%7+1} 列 ${Math.floor(e.p/7)+1} 行 ${e.value?' · '+e.value:''}</li>`
      if(e.kind==='energy'||e.kind==='block'||e.kind==='heal'||e.kind==='draw')return `<li>${e.msg?e.msg+' · ':''}${{energy:'灵火',block:'护盾',heal:'恢复',draw:'抽牌'}[e.kind]} +${e.value}</li>`
      return ''
    }).join('')
    return `<article><h3>第 ${turn} 回合　${title}</h3><ul>${lines||'<li>没有伤害</li>'}</ul></article>`
  })
  return `<div class="ledger"><p>本次打开战场后的最近 20 次行动。伤害计入溢出，实扣按命中前体力封顶。</p>${items.join('')||'<p>还没有行动，出牌后可按 L 核对每一击。</p>'}</div>`
}
export const beatTime=(t:Settings)=>t.fast?77:176
export function sceneFx(layer:HTMLElement,b:Battle,sound:Soundscape,t:Settings,pulse:(p:number,f:number)=>void){
  sound.resolve(b)
  const main=largest(b.effects)
  // Each input starts its own sequence. A still-running cadence never talks over a new move.
  layer.replaceChildren()
  const push=(className:string,html:string,duration:number)=>{
    const el=document.createElement('div')
    el.className=className;el.innerHTML=html;layer.appendChild(el)
    setTimeout(()=>el.remove(),duration)
    return el
  }
  const cut=b.effects.some(e=>e.kind==='surge')&&!t.reduced
  const primary=signatures[identify(b.effects)]
  const delayHit=primary&&!t.reduced?Math.round((primary.impact-15)*(t.fast?.46:1)):0
  if(primary&&!t.reduced){
    const span=Math.round(primary.duration*(t.fast?.46:1))
    const title=push('spell-name '+primary.school,b.effects[0].msg??'',span)
    title.style.setProperty('--cast-time',span+'ms')
  }
  if(cut){
    const ms=Math.round(cutDuration*(t.fast?.46:1))
    const banner=push('surge-band',`<span><i></i>${classes[b.role].name}<i></i></span><strong>极盛狂潮</strong>`,ms)
    banner.style.setProperty('--surge-time',ms+'ms')
  }
  const notices=b.effects.filter(e=>['phase','surge','perfect'].includes(e.kind)&&!(cut&&e.kind==='surge'))
    .map(e=>e.kind==='phase'?e.msg||'进入二阶':e.kind==='perfect'?'完美 · 三倍':'极盛狂潮')
  for(const hit of floating(b.effects)){
    const el=push('pop '+hit.kind+(hit.ally?' ally':'')+(hit.minor?' minor':''),hit.msg,920+delayHit)
    if(delayHit){el.style.animationFillMode='both';el.style.animationDelay=delayHit+'ms'}
    el.style.left=hit.box.x+'px';el.style.top=(hit.box.y+12)+'px'
    if(hit.count>1)el.classList.add('burst-total')
  }
  if(notices.length)push('mode-note',notices.join('　'),1350)
  const stamp=impactSummary(b)
  if(stamp){
    const delay=t.reduced?0:Math.max(0,(main?.beats?.length||1)-1)*beatTime(t)
    const el=push('impact-seal',`<strong>${stamp.seal}</strong><div><span>敌方总实扣</span><b>${stamp.removed}</b></div>`,delay+(t.fast?1120:1830))
    if(!t.reduced)el.style.animationDelay=delay+'ms'
  }
  if(main?.beats&&main.beats.length>=2){
    const beats=main.beats,interval=beatTime(t)
    const mini=beats.length>8?' dense':''
    const box=push('calculation'+mini,`<div class="victim-name">${who(main)}　·　${main.element}</div><div class="steps"></div><div class="gauge"></div>`,interval*beats.length+3200)
    const steps=box.querySelector('.steps')!,gauge=box.querySelector('.gauge')!
    beats.forEach((step,n)=>{
      setTimeout(()=>{
        if(!box.isConnected)return
        const last=n===beats.length-1,big=main.value!>=60
        sound.ring(n+1)
        pulse(main.p,last?(big?.58:.24):.10)
        const row=document.createElement('div')
        row.innerHTML=`<span>${step.label}</span><strong>${step.amount}</strong>`
        steps.appendChild(row)
        gauge.innerHTML=`<div class="thump ${last&&big?'grand':''}" style="--grow:${Math.min(82,43+n*7)}px"><b>${step.amount}</b><em>${last?`单击 · 实扣 ${main.removed}`:'第 '+(n+1)+' 步'}</em></div>`
        // Keep even the longest multiplier chain clear of the end-turn forecast.
        const available=688-box.offsetTop
        if(available>0&&box.offsetHeight>available)box.style.transform='scale('+(available/box.offsetHeight)+')'
        const world=document.getElementById('world')!
        if(!t.reduced&&!primary&&main.value!<200&&last&&!document.querySelector('#world canvas[data-finish]')){
          world.classList.add('shake');setTimeout(()=>world.classList.remove('shake'),185)
        }
      },interval*n)
    })
  }
}
