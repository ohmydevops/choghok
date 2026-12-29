const macInstalled=[...desktop.installed]
const macHost=(()=>{
  let listener,stream,context,node,request,pcm,offset=0,queue=[],files=[],pending=false,ended=false
  const deliver=(...data)=>listener({data})
  function pump(){
    if(request===undefined)return
    let samples=queue.shift()
    if(pcm&&offset<pcm.length){
      samples=pcm.subarray(offset,offset+16000)
      offset+=samples.length
    }
    if(!samples&&!ended)return
    const id=request
    request=undefined
    let value='end'
    if(samples){
      const ints=Int16Array.from(samples,x=>Math.max(-32768,Math.min(32767,x*32768)))
      value=btoa(String.fromCharCode(...new Uint8Array(ints.buffer)))
    }
    queueMicrotask(()=>deliver('chunk',id,value))
  }
  function stop(){
    node?.disconnect()
    stream?.getTracks().forEach(track=>track.stop())
    context?.close()
    node=stream=context=null
    ended=true
    pump()
  }
  async function record(){
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true})
      context=new AudioContext({sampleRate:16000})
      const source=context.createMediaStreamSource(stream)
      node=context.createScriptProcessor(2048,1,1)
      node.onaudioprocess=e=>{
        if(!ended){queue.push(e.inputBuffer.getChannelData(0).slice());pump()}
      }
      source.connect(node)
      node.connect(context.destination)
      await context.resume()
      ended=false
      deliver('started')
    }catch{stop();deliver('error')}
    finally{pending=false}
  }
  async function nextFile(){
    pending=true
    while(files.length){
      const file=files.shift()
      try{
        const decoder=new OfflineAudioContext(1,1,16000)
        const buffer=await decoder.decodeAudioData(await file.arrayBuffer())
        pcm=buffer.getChannelData(0)
        for(let i=1;i<buffer.numberOfChannels;i++){
          const channel=buffer.getChannelData(i)
          for(let j=0;j<pcm.length;j++)pcm[j]+=channel[j]
        }
        if(buffer.numberOfChannels>1)for(let j=0;j<pcm.length;j++)pcm[j]/=buffer.numberOfChannels
        offset=0
        ended=true
        pending=false
        return deliver('file',file.name,files.length)
      }catch{deliver('skip',file.name)}
    }
    pending=false
    deliver('finished')
    if(desktop.smoke)nativeMac.send(['smoke',/[\u0600-\u06ff]{3}/.test(out.value)?'passed':'failed'])
  }
  function load(list){
    if(pending||busy)return
    files=Array.from(list)
    nextFile()
  }
  nativeMac.listen(args=>{
    if(args[0]==='granted')return record()
    if(args[0]==='error')pending=false
    if(args[0]==='saved')document.getElementById('print')?.remove()
    deliver(...args)
  })
  return {
    load,
    addEventListener:(_,fn)=>{listener=fn},
    postMessageWithAdditionalObjects:(_,list)=>load(list),
    postMessage(args){
      const [cmd,a,b]=args
      switch(cmd){
        case 'mic':
          if(pending||stream)return
          pending=true
          break
        case 'pick':{
          if(pending)return
          const input=document.createElement('input')
          input.type='file'
          input.multiple=true
          input.accept=a==='true'?'video/*':'audio/*'
          input.onchange=()=>load(input.files)
          return input.click()
        }
        case 'read':request=a;return pump()
        case 'nextFile':return nextFile()
        case 'cancel':
          request=pcm=undefined
          queue=[]
          if(!floating&&!batch)files=[]
          return stop()
        case 'stop':return stop()
        case 'export':if(b==='pdf')printText(a);break
        case 'appearance':case 'preferences':case 'updateStatus':return
      }
      nativeMac.send(args)
    }
  }
})()
