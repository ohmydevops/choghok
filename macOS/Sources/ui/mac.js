if(!floating){
  for(const id of ['captions','windowOptions','updates'])$(id).style.setProperty('display','none','important')
  const labels=designLabels
  designLabels=()=>{
    labels()
    $('shortcut').textContent=desktop.hot?t('میکروفون شناور  ⌘⌥Space','Floating mic  ⌘⌥Space'):''
  }
  const prefs=preferences
  preferences=()=>{
    prefs()
    $('recordHelp').textContent=t('برای ادامهٔ ضبط پنجره را کوچک کن. بستن پنجره برنامه را می‌بندد.','Minimize to keep recording. Closing the main window quits Choghok.')
    $('privacy').textContent=t('صدا روی مک پردازش می‌شود. پیش از خروج متن را ذخیره کن. دانلود زبان‌ها اینترنت می‌خواهد.','Audio is processed on your Mac. Save your text before quitting. Language downloads require internet access.')
  }
  const guide=openGuide
  openGuide=()=>{
    guide()
    const topics=Array.from($('topics').children)
    for(const i of [1,2,3])topics[i]?.remove()
  }
  const example=showExample
  showExample=()=>{
    example(false)
    $('floatGuide').textContent=t('«کپی کل متن» را بزن و با ⌘V در برنامهٔ مقصد بچسبان.','Choose Copy all and paste with ⌘V in the destination app.')
  }
  render()
  if(desktop.smoke){
    selectLanguage('fa')
    fetch('sample.mp3').then(r=>r.blob()).then(blob=>macHost.load([new File([blob],'sample.mp3')]))
  }
}
