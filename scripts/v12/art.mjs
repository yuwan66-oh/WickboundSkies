import sharp from 'sharp'
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'

const {masters}=JSON.parse(readFileSync('source-art/reforge/prompts.json','utf8'))
for(const {name} of masters){
  const source=sharp('source-art/reforge/'+name+'.png')
  const {width,height,hasAlpha}=await source.metadata()
  assert.deepEqual([width,height,hasAlpha],[1586,992,true])
  // Normalise 8-bit coverage as part of texture import. The masters carry
  // up to three percent residual alpha even in the empty margin and in
  // solid stone. Preserve antialiasing on the silk, chains and carvings.
  const coverage=255/(255-16)
  const info=await source.linear([1,1,1,coverage],[0,0,0,-8*coverage]).webp({quality:96,alphaQuality:100,effort:6,smartSubsample:true}).toFile('assets/art/'+name+'.webp')
  console.log(name,info.width,info.height,info.size)
}
