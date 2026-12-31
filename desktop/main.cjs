const {app,protocol,BrowserWindow,ipcMain,net,Menu,screen,dialog,powerMonitor}=require('electron')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chooseProfile,exportsPath}=require('./profiles.cjs')
const {savedBounds,remember}=require('./window.cjs')
const {localMedia}=require('./media.cjs')
const {inheritDatabase,inheritGame}=require('./migration.cjs')

const rootDir=app.isPackaged?path.dirname(process.execPath):app.getAppPath()
function launch(){
  const profile=chooseProfile(rootDir,app.commandLine.getSwitchValue('user-data-dir'),app.isPackaged)
  const {data}=profile
  app.setPath('userData',data)
  app.setPath('sessionData',data)
  app.setAppLogsPath(path.join(data,'logs'))
  app.setPath('crashDumps',path.join(data,'Crashpad'))
  if(!app.requestSingleInstanceLock()){app.exit(0);return}
  let win
  app.on('second-instance',()=>{
    if(!win||win.isDestroyed())return
    if(win.isMinimized())win.restore()
    win.show();win.focus()
  })
  if(app.isPackaged&&!profile.direct){
    if(profile.original)inheritDatabase(data,profile.original)
    inheritGame(data,rootDir)
  }
  protocol.registerSchemesAsPrivileged([{scheme:'wick',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true,corsEnabled:true}}])
  app.whenReady().then(()=>{
    const root=path.resolve(app.getAppPath(),'dist')
    const media=localMedia()
    protocol.handle('wick',req=>{
      const url=new URL(req.url)
      const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname))
      if(url.host!=='game'||!file.startsWith(root+path.sep))return new Response('Forbidden',{status:403})
      if(/\.(mp3|webp)$/i.test(file))return media(file,req)
      return net.fetch(pathToFileURL(file).toString())
    })
    Menu.setApplicationMenu(null)
    const stored=savedBounds(data,screen)
    win=new BrowserWindow({...stored.options,show:false,autoHideMenuBar:true,
      backgroundColor:'#0b1719',title:'烬海悬灯 · Wickbound Skies',icon:path.join(__dirname,'icon.ico'),
      webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,preload:path.join(__dirname,'preload.cjs')}})
    const wc=win.webContents
    wc.setWindowOpenHandler(()=>({action:'deny'}))
    wc.on('will-navigate',(e,url)=>{if(!url.startsWith('wick://game/'))e.preventDefault()})
    wc.session.setPermissionRequestHandler((_wc,_p,reply)=>reply(false))
    wc.session.on('will-download',(event,item,origin)=>{
      try{
        if(origin!==wc||!item.getURL().startsWith('blob:wick://game/'))throw Error('来源无效')
        const file=exportsPath(data,item.getFilename())
        item.setSavePath(file)
        item.once('done',(_,state)=>{
          if(!wc.isDestroyed())wc.send('wick:notice',state==='completed'?'已导出至 '+path.basename(data)+' / Exports':'导出未完成，请检查空间')
        })
      }catch{event.preventDefault();if(!wc.isDestroyed())wc.send('wick:notice','无法导出，请检查保存路径')}
    })
    ipcMain.handle('wick:toggle',()=>{win.setFullScreen(!win.isFullScreen());return win.isFullScreen()})
    ipcMain.handle('wick:full',()=>win.isFullScreen())
    ipcMain.handle('wick:directory',()=>path.basename(data))
    const flush=remember(win,data,stored)
    powerMonitor.on('suspend',()=>{
      if(!wc.isDestroyed()){
        flush();wc.session.flushStorageData();wc.send('wick:pause')
      }
    })
    powerMonitor.on('resume',()=>{if(!wc.isDestroyed())wc.send('wick:awake')})
    win.on('close',()=>{if(!wc.isDestroyed())wc.session.flushStorageData()})
    wc.on('render-process-gone',(_e,details)=>{
      if(!win.isDestroyed()&&!wc.isDestroyed()&&!['clean-exit','killed'].includes(details.reason))wc.reload()
    })
    win.once('ready-to-show',()=>{
      if(stored.max)win.maximize()
      if(stored.full)win.setFullScreen(true)
      win.show()
    })
    win.loadURL('wick://game/index.html')
  }).catch(fault)
}
function fault(err){
  dialog.showErrorBox('未能打开灯卷','请关闭其他游戏窗口并检查磁盘空间或目录权限，旧档不会被覆盖。\n'+err.message)
  app.exit(1)
}
try{launch()}catch(err){fault(err)}
app.on('window-all-closed',()=>app.quit())
