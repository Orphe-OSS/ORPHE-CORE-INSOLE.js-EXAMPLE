"""Keyboard-driven bridge regression and opening/play/result captures."""
import json
from pathlib import Path
from importlib import import_module
cap=import_module('capture-review')
init="window.testResults=[];window.OrpheSite={result:r=>testResults.push(r),track:()=>{}};Object.defineProperty(navigator,'bluetooth',{value:undefined,configurable:true});"
reports={}
for name in ['sprint','gym-jump','future-step']:
 for size,w,h in [('desktop',1440,900),('mobile',390,844)]:
  simulation="""window.advance=until=>{const app=__starter.app;app.stage.setPlaying(false);while(app.active&&app.time<until){app.stage.instance.update(.025,app.time+.025);const t=app.time;if(NAME==='sprint'&&t>window.nextKey){document.dispatchEvent(new KeyboardEvent('keydown',{code:window.tick++%2?'KeyA':'KeyD',bubbles:true}));window.nextKey=t+.14;}if(NAME==='gym-jump'&&t>=3.025&&window.tick===0){window.tick++;document.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',bubbles:true}));}if(NAME==='future-step'&&window.tick<24&&t>=1.8+window.tick*.65){document.dispatchEvent(new KeyboardEvent('keydown',{code:window.tick++%2?'KeyD':'KeyA',bubbles:true}));}}app.stage.render();return{...__starter.state,results:window.testResults};};window.tick=0;window.nextKey=0;""".replace('NAME',json.dumps(name))
  mid={'sprint':3,'gym-jump':3.45,'future-step':8}[name]
  steps=[{'waitFor':'!!window.__starter','timeout':30000},{'eval':'__starter.app.stage.setPlaying(false)'},{'shot':f'polish-{name}-{size}-opening.png'},{'click':'#start'},{'eval':simulation},{'eval':f'advance({mid})','as':'play'},{'shot':f'polish-{name}-{size}-play.png'},{'eval':'advance(50)','as':'result'},{'eval':"document.querySelector('#result').scrollIntoView({behavior:'instant',block:'end'})"},{'shot':f'polish-{name}-{size}-result.png','full':True},{'eval':"({overflow:document.documentElement.scrollWidth>innerWidth,resultVisible:!document.querySelector('#result').hidden,disabled:[...document.querySelectorAll('[id^=connect]')].map(x=>x.disabled)})",'as':'layout'}]
  if name=='gym-jump':steps.extend([{'click':'#replay'},{'eval':"__starter.app.stage.instance.update(.45,1);__starter.app.stage.render()"},{'shot':f'polish-gym-jump-{size}-replay.png','full':True}])
  result=cap.run(f'ASSET-KIT/starters/{name}/?lang=ja',steps,{'w':w,'h':h,'mobile':size=='mobile'},[init]);reports[name+'-'+size]=result
  Path('ASSET-KIT/polish-starter-results.json').write_text(json.dumps(reports,indent=2)+'\n')
