import {writeFileSync} from 'node:fs'
import {report} from './lab'
import {recordRun} from './match'
const matchups=[
 recordRun(20261254,0,true),recordRun(20261254,0,false),
 recordRun(20261250,1,true),recordRun(20261250,1,false),recordRun(20261335,0,true,true)
]
for(const m of matchups)console.log(m.seed,m.role,m.breach,m.stage,m.bossTurns,m.relics)
writeFileSync(report+'/combos.json',JSON.stringify(matchups,null,2))
