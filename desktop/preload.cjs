const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('wickDesktop',{
  toggle:()=>ipcRenderer.invoke('wick:toggle'),
  isFull:()=>ipcRenderer.invoke('wick:full'),
  directory:()=>ipcRenderer.invoke('wick:directory'),
  notice:listener=>ipcRenderer.on('wick:notice',(_event,message)=>listener(message)),
  pause:fn=>ipcRenderer.on('wick:pause',()=>fn()),
  awake:fn=>ipcRenderer.on('wick:awake',()=>fn())
})
