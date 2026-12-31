import {it,expect,describe} from 'vitest'
import {newSave,encode,restore,read,SAVE_KEY,act,start,visit,bank,leave,rest,openChest,take,hero,type Save} from '../src/sim'
import {demoHard,demoMove} from '../archive/v0.2/scripts/routes'
import {choose,pathFor,upgrade} from '../archive/v0.2/scripts/strategy'
import * as old from '../archive/v0.2/src/sim'
import {game} from './fixture'

describe('存档恢复的失败边界',()=>{
  it.each(['tile','shape','actor','health','occupied','settings','meter','zone','cards','node','prize'])('%s 损坏时读取最近的另一份有效进度',key=>{
    const s=game(1506),r=s.game!,b=r.battle!,good=encode(s)
    switch(key){
      case 'tile':b.tiles[3].charge=-1;break
      case 'shape':b.tiles.pop();break
      case 'actor':Object.assign(b.units[1],{kind:'lost'});break
      case 'health':b.units[2].hp=999;break
      case 'occupied':hero(b).pos=b.units[1].pos;break
      case 'settings':s.settings.volume=NaN;break
      case 'meter':b.meter=110;break
      case 'zone':b.warnings[0].cells=[49];break
      case 'cards':b.hand[0]=88;break
      case 'node':b.node=9;break
      case 'prize':r.stage='pick';r.options=[11,12];break
    }
    const broken=encode(s)
    expect(restore(broken)).toEqual(newSave())
    expect(encode(read({getItem:k=>k===SAVE_KEY?broken:good,setItem:()=>{throw Error('read should not write')}}))).toBe(good)
  })
  it.each([[0,20261254],[1,20261250],[0,20261335]])('职业 %i 种子 %i 每一步从存档接续也能重放', (role,seed)=>{
    const v=old.newSave()
    old.start(v,role,seed)
    let s:Save=restore(old.encode(v))
    expect(s.game?.classic).toBe(true)
    const bot={rng:667},seen=new Set<string>(),loss=seed===20261335
    for(let n=0;n<300;n++){
      const raw=encode(s)
      s=restore(raw)
      expect(encode(s)).toBe(raw)
      const r=s.game! as unknown as old.Run
      seen.add(r.stage)
      if(r.stage==='map'){
        if(r.path.length===1&&r.pot)bank(s)
        else visit(s,pathFor(r,demoHard(r)))
      }else if(r.stage==='rest'){
        if(!r.restAction)rest(s,'upgrade',upgrade(r,'tactician'))
        else leave(s)
      }else if(r.stage==='battle'){
        const d=demoMove(r,bot,loss)
        expect(act(s,d.op,d.i,d.p)).toBe(true)
      }else if(r.stage==='chest')openChest(s)
      else if(r.stage==='pick')take(s,choose(r,'tactician'))
      else break
    }
    expect([...seen]).toEqual(['map','battle','chest','pick','rest',loss?'defeat':'victory'])
    expect(s.profile.gold).toBe(12)
    expect(s.game?.battle?.effects).toEqual([])
  })
})
