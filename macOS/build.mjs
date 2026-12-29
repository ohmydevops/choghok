import {packager} from '@electron/packager'
import {cpSync, readFileSync, writeFileSync} from 'node:fs'

const arch=process.argv[2]
if(!['x64','arm64'].includes(arch)) throw Error('Choose arm64 or x64')
cpSync('Sources','stage',{recursive:true})
cpSync('../Windows/ui','stage/ui',{recursive:true})
cpSync('../LICENSE','stage/LICENSE')
function adapt(file,transform){
  const path='stage/ui/'+file
  writeFileSync(path,transform(readFileSync(path,'utf8')))
}
adapt('live.js',s=>s.replace('https://models.local/','models/'))
adapt('desktop.js',s=>s.replace('chrome.webview','macHost').replace('desktop.installed.push(key)','macInstalled.push(key)').replace('desktop.installed.includes','macInstalled.includes'))
for(const page of ['index.html','panel.html']){
  adapt(page,s=>s.replace('<script src="desktop.js">','<script src="audio.js"></script><script src="desktop.js">')
    .replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'unsafe-inline\' \'wasm-unsafe-eval\'; style-src \'self\' \'unsafe-inline\'; worker-src blob: \'self\'; object-src \'none\'">')
    .replace('</html>','<script src="mac.js"></script></html>'))
}
await packager({
  dir:'stage',out:'out',arch,platform:'darwin',electronVersion:'45.8.2',
  name:'Choghok',appBundleId:'fun.choghok.preview',icon:'bird.icns',
  extendInfo:{NSMicrophoneUsageDescription:'Choghok transcribes your microphone locally on this Mac.'},
  prune:false,overwrite:true,osxSign:false
})
