import {copyFileSync,mkdirSync,readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {importReel,Reel} from '../../src/sim'
import {identify,highlight,prior} from '../../src/view/director'
import {authoring,directory,seals} from './sequences'
const base='assets/replays/thunder'
const names=[...authoring.map(id=>'cast-'+id),...[0,1,2].map(i=>'surge-'+i),'rig-lantern','rig-kiln','rig-vane',...seals.map((_,i)=>'seal-'+i)]
const publish=process.argv.includes('--write')
const recordings=new Set<string>()
if(publish)mkdirSync(base,{recursive:true})
for(const key of names){
 const file=directory+'/'+key+'.json'
 const raw=readFileSync(file,'utf8')
 assert.ok(!recordings.has(raw),'Duplicate recording '+key)
 recordings.add(raw)
 const t=importReel(raw)!
 const reel=new Reel(t)
 const old=prior(reel.seek(reel.length-1).game!.battle!)
 const b=reel.seek(reel.length).game!.battle!
 const [kind,id]=key.split('-')
 if(kind==='cast')assert.equal(identify(b.effects),Number(id))
 if(kind==='surge')assert.ok(b.surge&&b.role===+id)
 if(kind==='rig')assert.ok(b.effects.some(e=>e.kind==='device'&&e.device===id))
 if(kind==='seal')assert.equal(highlight(b,old),seals[+id])
 const target=base+'/'+key+'.json'
 if(publish)copyFileSync(file,target)
 assert.ok(readFileSync(file).equals(readFileSync(target)),key+' differs from the published replay')
}
console.log('Validated',names.length,'study clips.')
