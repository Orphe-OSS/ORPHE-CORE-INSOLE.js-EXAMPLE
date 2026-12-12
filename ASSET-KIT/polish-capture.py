"""Refresh authored renders only; never substitutes generated artwork for kit assets."""
import base64,json,sys
from pathlib import Path
from importlib import import_module
cap=import_module('capture-review')
root=Path(__file__).resolve().parent.parent
result=cap.run('ASSET-KIT/fixtures/preset-capture.html',[{'waitFor':'window.ready','timeout':20000},{'eval':'capturePresets()','as':'presets'}],{'w':400,'h':500})
for name,image in result.get('results',{}).get('presets',{}).items():cap.save_data(image,'ASSET-KIT/media/presets/'+name+'.jpg')
(root/'ASSET-KIT/polish-preset-capture.json').write_text(json.dumps({k:v for k,v in result.items() if k!='results'},indent=2))
