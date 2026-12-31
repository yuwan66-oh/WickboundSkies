const fs=require('node:fs')
const path=require('node:path')
function readJson(file){
  try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch{return null}
}
function validRect(a){
  return a&&['x','y','width','height'].every(k=>Number.isSafeInteger(a[k])&&Math.abs(a[k])<1e6)&&a.width>=400&&a.height>=260
}
function limits(rect,work){
  const minWidth=Math.min(960,work.width),minHeight=Math.min(540,work.height)
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
  const width=clamp(rect?.width??1616,minWidth,work.width)
  const height=clamp(rect?.height??939,minHeight,work.height)
  return {
    width,height,minWidth,minHeight,
    x:clamp(rect?.x??work.x+Math.round((work.width-width)/2),work.x,work.x+work.width-width),
    y:clamp(rect?.y??work.y+Math.round((work.height-height)/2),work.y,work.y+work.height-height)
  }
}
function savedBounds(data,screen){
  const state=readJson(path.join(data,'window.json'))
  const rect=validRect(state?.rect)?state.rect:null
  const display=rect?screen.getDisplayMatching(rect):screen.getPrimaryDisplay()
  return {options:limits(rect,display.workArea),max:!!rect&&state.max===true,full:!!rect&&state.full===true}
}
function remember(win,data,initial){
  let timer
  let normal=win.getNormalBounds(),max=initial.max
  const write=()=>{
    clearTimeout(timer)
    if(win.isDestroyed())return
    const full=win.isFullScreen()
    if(!full&&!win.isMinimized()){
       max=win.isMaximized()
       const rect=win.getNormalBounds()
       if(validRect(rect))normal=rect
    }
    const name=path.join(data,'window.json')
    try{
      fs.writeFileSync(name+'.new',JSON.stringify({rect:normal,max,full}))
      fs.renameSync(name+'.new',name)
    }catch{
      // Storage may be full. The previous valid settings remain intact.
    }
  }
  for(const event of ['resize','move','enter-full-screen','leave-full-screen','maximize','unmaximize'])
    win.on(event,()=>{clearTimeout(timer);timer=setTimeout(write,330)})
  win.on('close',write)
  return write
}
module.exports={validRect,limits,savedBounds,remember}
