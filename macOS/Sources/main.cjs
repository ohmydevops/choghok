const {app,BrowserWindow,dialog,clipboard,globalShortcut,ipcMain,protocol,net,shell,systemPreferences,ShareMenu,session}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {createHash}=require('node:crypto')
const {execFile}=require('node:child_process')
const ui=path.join(__dirname,'ui')
const models=path.join(app.getPath('userData'),'models')
const catalog=fs.readFileSync(path.join(ui,'languages.json'),'utf8')
const packs=JSON.parse(catalog)
const smoke=process.env.CHOGHOK_SMOKE
const modelPath=key=>path.join(models,key+'.tzf.pack')
let main,panel,hot,download
protocol.registerSchemesAsPrivileged([{scheme:'chog',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
function emit(win,...args){
  if(win&&!win.isDestroyed()) win.webContents.send('event',args)
}
function windowFor(options){
  const win=new BrowserWindow({...options,title:'Choghok',webPreferences:{
    preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,
    nodeIntegration:false,backgroundThrottling:false
  }})
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  return win
}
ipcMain.on('config',event=>{
  event.returnValue={catalog,version:app.getVersion(),hot,smoke:!!smoke,
    installed:['fa',...packs.filter(p=>fs.existsSync(modelPath(p.key))).map(p=>p.key)]}
})
async function install(key,local){
  const pack=packs.find(p=>p.key===key)
  if(!pack||download)return
  const controller=download=new AbortController()
  const {signal}=controller
  const status=(s,n=0)=>emit(main,'transfer',s,n,key)
  try{
    let data
    if(local){
      const {filePaths}=await dialog.showOpenDialog(main,{properties:['openFile']})
      if(!filePaths.length)return status('cancelled')
      if(fs.statSync(filePaths[0]).size!==pack.size)return status('invalid')
      data=await fs.promises.readFile(filePaths[0])
    }else{
      for(const base of ['https://raw.githubusercontent.com/dkaraush/tinyasr/39021c5372df3d311c9968583c60331e03ab097b/models/','https://dkaraush.github.io/tinyasr/models/']){
        try{
          const response=await fetch(base+key+'.tzf.gz',{signal})
          if(!response.ok)continue
          let length=0,percent=-1
          const buffers=[]
          for await(const part of response.body){
            length+=part.length
            if(length>pack.size)throw Error('size')
            buffers.push(part)
            const next=Math.floor(length*100/pack.size)
            if(next!==percent)status('transfer',percent=next)
          }
          data=Buffer.concat(buffers)
          if(data.length===pack.size)break
        }catch{signal.throwIfAborted()}
        status('checking',1)
      }
    }
    signal.throwIfAborted()
    if(!data)return status('network')
    if(data.length!==pack.size||createHash('sha256').update(data).digest('hex')!==pack.hash)return status('invalid')
    fs.mkdirSync(models,{recursive:true})
    fs.writeFileSync(modelPath(key)+'.tmp',data)
    fs.renameSync(modelPath(key)+'.tmp',modelPath(key))
    status('done')
  }catch{status(signal.aborted?'cancelled':'storage')}
  finally{download=null}
}
async function save(text,format,name,reveal){
  if(!['pdf','txt','docx'].includes(format))return
  const {filePath}=await dialog.showSaveDialog(main,{defaultPath:path.basename(name)+'.'+format})
  if(!filePath)return emit(main,'saved',false,format)
  try{
    let data=text
    if(format==='pdf')data=await main.webContents.printToPDF({pageSize:'A4'})
    if(format==='docx')data=await new Promise((resolve,reject)=>{
      const child=execFile('/usr/bin/textutil',['-convert','docx','-format','txt','-encoding','UTF-8','-stdin','-stdout'],
        {encoding:'buffer',maxBuffer:32*1024*1024},(err,result)=>err?reject(err):resolve(result))
      child.stdin.end(text)
    })
    await fs.promises.writeFile(filePath,data)
    if(reveal==='true')new ShareMenu({filePaths:[filePath]}).popup({window:main})
    emit(main,'saved',true,format)
  }catch{emit(main,'saved',false,format)}
}
ipcMain.on('command',async(event,[cmd,a,b,c,d])=>{
  const win=BrowserWindow.fromWebContents(event.sender)
  if(!win||event.senderFrame!==event.sender.mainFrame)return
  switch(cmd){
    case 'mic':
      try{if(await systemPreferences.askForMediaAccess('microphone'))return emit(win,'granted')}
      catch{}
      return emit(win,'error')
    case 'copy':return clipboard.writeText(a)
    case 'share':return new ShareMenu({texts:[a]}).popup({window:win})
    case 'website':return shell.openExternal('https://choghok.fun')
    case 'model':return install(a,b==='true')
    case 'abort':return download?.abort()
    case 'export':return save(a,b,c,d)
    case 'overlay':
      if(panel)return panel.focus()
      panel=windowFor({width:246,height:54,frame:false,transparent:true,alwaysOnTop:true,resizable:false})
      panel.on('closed',()=>{panel=null})
      return panel.loadURL('chog://app/panel.html?'+new URLSearchParams({device:false,en:b,code:c,model:d}))
    case 'resize':if(win===panel)win.setSize(...[[246,54],[460,84],[480,320]][Number(a)]);break
    case 'close':if(win===panel)win.close();break
    case 'smoke':
      if(smoke){console.log('Speech test:',a);app.exit(a==='passed'?0:1)}
  }
})
app.whenReady().then(()=>{
  protocol.handle('chog',request=>{
    const url=new URL(request.url)
    if(url.host!=='app')return new Response(null,{status:403})
    const name=url.pathname.slice(1)
    if(smoke&&name==='sample.mp3')return net.fetch(pathToFileURL(smoke).href)
    if(!/^(models\/)?[\w.-]+$/.test(name)||name.includes('..'))return new Response(null,{status:404})
    return net.fetch(pathToFileURL(name.startsWith('models/')?path.join(models,path.basename(name)):path.join(ui,name)).href)
  })
  session.defaultSession.setPermissionRequestHandler((wc,type,cb,details)=>
    cb(type==='media'&&wc.getURL().startsWith('chog://app/')&&details.mediaTypes?.every(m=>m==='audio')===true))
  hot=globalShortcut.register('Command+Option+Space',()=>emit(panel||main,'toggle'))
  main=windowFor({width:1040,height:760,minWidth:540,minHeight:620})
  main.on('closed',()=>app.quit())
  if(smoke){
    main.webContents.on('console-message',(_,details)=>console.log(details.message))
    setTimeout(()=>app.exit(1),120000)
  }
  main.loadURL('chog://app/index.html')
}).catch(err=>{console.error(err);app.exit(1)})
