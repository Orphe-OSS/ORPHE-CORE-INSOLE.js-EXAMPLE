import json
from pathlib import Path
from importlib import import_module
cap=import_module('capture-review')
steps=[{'waitFor':'!!window.__assetKit?.active?.stats','timeout':30000},{'eval':"__assetKit.showcase?.setPaused(true);__assetKit.stage.setPlaying(false);__assetKit.stage.setTurntable(false);document.querySelector('#workbench').scrollIntoView({behavior:'instant'})"}]
for h in [1.50,2.08]:
 steps.extend([{'eval':f"(()=>{{const c=document.querySelector('[data-option=height]');c.disabled=false;c.value={h};c.dispatchEvent(new Event('change'));__assetKit.stage.setPlaying(false);__assetKit.stage.setTurntable(false);return {{height:__assetKit.stage.instance.options.height,bounds:__assetKit.stage.instance.bounds,builds:[...document.querySelector('[data-option=build]').options].map(o=>o.value)}}}})()",'as':f'height-{h}'},{'shot':f'polish-viewer-height-{h}-desktop.png'}])
 steps.extend([{'viewport':{'w':390,'h':844,'mobile':True}},{'wait':150},{'shot':f'polish-viewer-height-{h}-mobile.png'},{'viewport':{'w':1440,'h':900}}])
for venue in ['athletics-stadium','boxing-hall','future-arena','gymnasium','street-course','training-room']:
 steps.extend([{'eval':f"(()=>{{const c=document.querySelector('#context-venue');c.value='venue-{venue}';c.dispatchEvent(new Event('change'));__assetKit.stage.setPlaying(false);__assetKit.stage.render();return {{height:__assetKit.stage.instance.options.height,scale:__assetKit.stage.instance.object.scale.toArray(),position:__assetKit.stage.instance.object.position.toArray()}}}})()",'as':venue},{'shot':f'polish-viewer-in-{venue}-desktop.png'},{'viewport':{'w':390,'h':844,'mobile':True}},{'wait':100},{'shot':f'polish-viewer-in-{venue}-mobile.png'},{'viewport':{'w':1440,'h':900}}])
steps.extend([{'eval':"({overflow:document.documentElement.scrollWidth>innerWidth,count:document.querySelector('#asset-count').textContent,errors:__assetKit.records.filter(r=>r.error||r.problems.length).map(r=>({id:r.id,error:r.error,problems:r.problems}))})",'as':'final'}])
r=cap.run('ASSET-KIT/?asset=character-athlete',steps);Path('ASSET-KIT/polish-viewer-results.json').write_text(json.dumps(r,indent=2))
