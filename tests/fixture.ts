import {newSave, start, visit, hero, spawn, cells, tile, xy, type Battle} from '../src/sim'
export function game(seed=405,role=0){
  const s=newSave()
  start(s,role,seed);visit(s,0)
  return s
}
export function board():Battle{
  const b=game().game!.battle!
  b.units=b.units.slice(0,1)
  hero(b).pos=xy(1,3)
  b.tiles=cells.map(tile)
  b.relics=[];b.warnings=[]
  spawn(b,'fox',xy(3,3),500)
  spawn(b,'bow',xy(5,3),500)
  b.energy=3
  return b
}
