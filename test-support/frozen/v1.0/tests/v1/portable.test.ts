import {describe,it,expect} from 'vitest'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {createRequire} from 'node:module'
const {chooseProfile,exportsPath}=createRequire(import.meta.url)('../../desktop/profiles.cjs')

function fixture(){
 const work=resolve('.tmp/v1')
 mkdirSync(work,{recursive:true})
 const dir=mkdtempSync(join(work,'path-'))
 const root=join(dir,'WickboundSkies-win32-x64')
 mkdirSync(root)
 const main=join(root,'WickboundData'),alternate=join(dir,'WickboundSkies-Data')
 const marker=join(alternate,'profile-origin.json')
 const claim=()=>writeFileSync(marker,JSON.stringify({product:'WickboundSkies',folder:'wickboundskies-win32-x64'}))
 const local=(p:string)=>join(p,'Local Storage','leveldb')
 const db=(p:string)=>{
   mkdirSync(local(p),{recursive:true})
   writeFileSync(join(local(p),'CURRENT'),'MANIFEST-000001\n')
 }
 return {root,main,alternate,dir,db,marker,claim}
}
describe('Windows installation and profile selection',()=>{
 it('uses an isolated explicit profile, including when a redirect exists',()=>{
   const {root,main,alternate,dir,db,claim}=fixture()
   db(alternate);claim()
   const other=join(dir,'mocks')
   expect(chooseProfile(root,other)).toEqual({data:other,direct:true})
   expect(existsSync(main)).toBe(false)
 })
 it('normal launch stays local with or without an existing database',()=>{
   const {root,main,alternate,db}=fixture()
   expect(chooseProfile(root)).toEqual({data:main})
   db(main)
   expect(chooseProfile(root)).toEqual({data:main})
   expect(existsSync(alternate)).toBe(false)
 })
 it('keeps the most recent fallback when primary becomes writable again',()=>{
   const {root,main,alternate,db,claim}=fixture()
   db(main);db(alternate);claim()
   expect(chooseProfile(root)).toEqual({data:alternate,redirected:true,original:null})
   expect(chooseProfile(root).data).toBe(alternate)
 })
 it('does not replace a known fallback with an empty installation',()=>{
   const {root,main,alternate,db,claim}=fixture()
   db(alternate);claim()
   expect(chooseProfile(root).data).toBe(alternate)
   expect(existsSync(main)).toBe(false)
 })
 it('does not merge separate local databases with unknown origins',()=>{
   const {root,main,alternate,db,marker}=fixture()
   db(main);db(alternate)
   expect(chooseProfile(root).data).toBe(main)
   expect(existsSync(marker)).toBe(false)
 })
 it('reuses an old fallback when it is the only database',()=>{
   const {root,main,alternate,db,marker}=fixture()
   db(alternate)
   expect(chooseProfile(root).data).toBe(alternate)
   expect(existsSync(marker)).toBe(true)
   expect(existsSync(main)).toBe(false)
 })
 it('ignores fallbacks used by other sibling folders while primary is usable',()=>{
   const {root,dir,alternate,db,claim}=fixture()
   db(alternate);claim()
   const twin=join(dir,'Second Install')
   mkdirSync(twin)
   expect(chooseProfile(twin).data).toBe(join(twin,'WickboundData'))
   expect(chooseProfile(root).data).toBe(alternate)
 })
 it('refuses to write through a conflicting origin marker',()=>{
   const {root,main,alternate,db,marker}=fixture()
   db(alternate);writeFileSync(main,'blocked')
   writeFileSync(marker,'unknown')
   expect(()=>chooseProfile(root)).toThrow(/已有其他进度/)
   expect(readFileSync(main,'utf8')).toBe('blocked')
   expect(readFileSync(marker,'utf8')).toBe('unknown')
 })
 it('uses a sibling on a clean unwritable install',()=>{
   const {root,main,alternate,marker}=fixture()
   writeFileSync(main,'blocked')
   expect(chooseProfile(root).data).toBe(alternate)
   expect(existsSync(marker)).toBe(true)
 })
 it('rejects unrelated downloads and gives colliding exports distinct names',()=>{
   const {main}=fixture()
   expect(()=>exportsPath(main,'../save.json')).toThrow()
   const f='Wickbound-1-1818000000030.json'
   const p=exportsPath(main,f)
   writeFileSync(p,'preserved')
   expect(exportsPath(main,f)).not.toBe(p)
   expect(readFileSync(p,'utf8')).toBe('preserved')
 })
})
