const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('desktop',ipcRenderer.sendSync('config'))
contextBridge.exposeInMainWorld('nativeMac',{
  send:args=>ipcRenderer.send('command',args),
  listen:callback=>ipcRenderer.on('event',(_,args)=>callback(args))
})
