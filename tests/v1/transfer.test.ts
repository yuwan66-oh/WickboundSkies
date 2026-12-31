import {describe,it,expect} from 'vitest'
import {newSave,begin,share,parseShare,departure,expedition,start,perform,encode,verifiedBackup,decode,validActions,visit,togglePact,closeRun,type Save} from '../../src/sim'
import {advancePolicy} from '../../scripts/v1/policy'
import * as old from '../../archive/v0.2/src/sim'
import {sharePanel} from '../../src/ui/events'

describe('备份文件的独立演练',()=>{
  it.each(['story','daily','endless','practice'] as const)('%s 旅程的每座驿站和每一种场景都能重进',mode=>{
    const seen=new Set<string>()
    for(let seed=182;seed<198;seed++){
      const s=newSave();s.profile.clears=2;s.profile.upgrades=[2,4,5,6,9,11];s.profile.pity=19
      togglePact(s,0);togglePact(s,1)
      if(mode==='practice')begin(s,departure(s,2,seed),true)
      else expedition(s,mode,seed%3,seed,20261231-Math.floor((seed-182)/3))
      const r=s.game!,bot={rng:13}
      for(let i=0;i<680;i++){
        const key=r.act+'-'+r.stage
        const raw=encode(s)
        if(!seen.has(key)||i%113===0){
          const verified=verifiedBackup(raw)
          expect(verified?.game?.stage,key).toBe(r.stage)
          expect(encode(verified!)).toBe(raw)
          seen.add(key)
        }
        if(r.stage==='defeat'||r.stage==='victory'||r.lands!>=4)break
        const c=advancePolicy(r,'navigator',false,bot,true)
        // 枫津古渡的摊位只连下路。先走观星，再从茶坊走精英支路。
        if(c[0]==='visit'&&c[1]===6&&r.layout===2)c[1]=7
        expect(perform(s,c)).toBe(true)
      }
      closeRun(s)
      expect(verifiedBackup(encode(s))?.last).toEqual(s.last)
      if(seen.has('3-battle')&&seen.has('2-trader')&&seen.has('1-trader'))break
    }
    for(const a of [1,2])for(const phase of ['battle','pick','chest','stars','rest','trader','inn'])expect(seen.has(a+'-'+phase),a+'-'+phase).toBe(true)
    expect(seen.has('3-battle')).toBe(true)
  },30000)
  it('原版没有指令记录，保持完整可读',()=>{
    const s=old.newSave();old.start(s,1,4294967295);old.visit(s,0)
    const migrated=verifiedBackup(old.encode(s))
    expect(migrated?.game?.classic).toBe(true)
    expect(migrated?.profile).toEqual(s.profile)
  })
  it('动作外的奖池变化、伪造一步或越界出牌无法作为正常存档导入',()=>{
    const s=newSave();start(s,0,18);visit(s,0)
    const raw=encode(s)
    expect(verifiedBackup(raw)).toBeDefined()
    for(const bogus of [['cross',2],['bank',1],['play',-2,0,1],['take',3],['draw'],['swap',-1,0],['visit',13],['visit'],['skip',null],['play',0,0,7],['upgrade',-1],['buy',0,3],['heal',0],['play',9,20,0],['surge',0]]){
      expect(validActions([bogus])).toBe(false)
    }
    const altered=JSON.parse(raw) as Save
    altered.game!.pot+=1
    expect(decode(encode(altered))).toBeDefined()
    expect(verifiedBackup(encode(altered))).toBeUndefined()
    altered.game!.pot=0
    altered.game!.actions!.push(['open'])
    expect(verifiedBackup(encode(altered))).toBeUndefined()
  })
})
describe('分享的下一次启程',()=>{
 it.each(['story','daily','endless'] as const)('营地 %s 预设与下局出发一致，不能误用上一局的种子',mode=>{
    const s=newSave()
    start(s,1,303);visit(s,0);closeRun(s)
    expect(s.last).toBeDefined()
    s.profile.clears=1;s.role=2;s.profile.upgrades=[9,0];s.profile.pity=19
    togglePact(s,3)
    const date=20261231,seed=4294967295
    const html=sharePanel(s,'',mode,seed,date)
    const code=html.match(/value="(WKS-[^"]+)"/)?.[1]
    expect(expedition(s,mode,2,seed,date)).toBe(true)
    expect(parseShare(code!)).toEqual(s.game!.entry)
    expect(code).toBe(share(s.game!.entry!))
 })
})
