"""Authoring-only bridge capture. No runtime dependency or page build."""
import base64,json,urllib.request,time
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent

def run(url,steps,viewport=None,initSource=None):
    body={'root':'ex-assets','url':url,'viewport':viewport or {'w':1440,'h':900},'steps':steps,'timeoutMs':300000}
    if initSource:body['initSource']=initSource
    request=urllib.request.Request('http://127.0.0.1:4300/run',data=json.dumps(body).encode(),headers={'content-type':'application/json'})
    with urllib.request.urlopen(request,timeout=310) as response: result=json.load(response)
    print(url, 'OK' if result.get('ok') else result.get('error'), result.get('logs',[]),flush=True)
    return result

def save_data(value,path):
    if not value:return
    path=ROOT/path;path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(base64.b64decode(value.split(',')[1]))

if __name__=='__main__':
    import sys
    mode=sys.argv[1] if len(sys.argv)>1 else 'media'
    if mode=='media':
        result=run('ASSET-KIT/',[{'waitFor':'!!window.__assetKit?.showcase','timeout':25000},{'eval':"(()=>{let h=__assetKit.showcase;h.setPaused(true);h.camera.aspect=1.6;h.camera.updateProjectionMatrix();let r=__assetKit.thumbStage.renderer;r.setSize(1152,720,false);r.render(h.scene,h.camera);return r.domElement.toDataURL('image/jpeg',.84)})()",'as':'hero'}])
        save_data(result.get('results',{}).get('hero'),'ASSET-KIT/thumbnail.jpg')
        for game in ['sprint','gym-jump','future-step']:
            result=run(f'ASSET-KIT/starters/{game}/',[{'waitFor':'!!window.__starter','timeout':18000},{'wait':500},{'eval':"(()=>{__starter.app.stage.setPlaying(false);__starter.app.stage.render();return __starter.app.stage.canvas.toDataURL('image/jpeg',.86)})()",'as':'image'},{'shot':f'viewer-{game}-desktop.png'}])
            save_data(result.get('results',{}).get('image'),f'ASSET-KIT/media/{game}.jpg')
        for venue in ['athletics-stadium','gymnasium','future-arena']:
            result=run('ASSET-KIT/?asset=venue-'+venue,[{'waitFor':'!!window.__assetKit?.active?.stats','timeout':20000},{'eval':"(()=>{let s=__assetKit.stage;s.setPlaying(false);s.frame('player');s.render();return s.canvas.toDataURL('image/jpeg',.86)})()",'as':'image'}])
            save_data(result.get('results',{}).get('image'),'ASSET-KIT/media/'+('stadium' if venue=='athletics-stadium' else venue)+'.jpg')
    if mode=='audit':
        ids=[x['id'] for x in json.loads((ROOT/'assets/vs-kit/core/manifest.json').read_text())['modules']]
        for offset in range(0,len(ids),15):
            steps=[{'waitFor':'!!window.__assetKit','timeout':25000},{'eval':'__assetKit.showcase?.setPaused(true)'}]
            for id in ids[offset:offset+15]:
                steps.extend([{'eval':f"__assetKit.select('{id}');document.querySelector('#turntable').checked=false;__assetKit.stage.setTurntable(false);__assetKit.stage.setPlaying(false);__assetKit.stage.seek(.3);__assetKit.stage.render();"},{'eval':"__assetKit.stage.canvas.toDataURL('image/jpeg',.86)",'as':id}])
            if offset==0:steps.append({'eval':'__assetKit.inspectAll()','as':'audit'})
            result=run('ASSET-KIT/',steps)
            for id in ids[offset:offset+15]:
                value=result.get('results',{}).get(id);save_data(value,f'.shots/viewer-after-{id}.jpg');save_data(value,f'ASSET-KIT/thumbs/{id}.jpg')
            if 'audit' in result.get('results',{}):(ROOT/'ASSET-KIT/review-data.json').write_text(json.dumps(result['results']['audit'],indent=2)+'\n')

    if mode=='thumbs':
        ids=[x['id'] for x in json.loads((ROOT/'assets/vs-kit/core/manifest.json').read_text())['modules']]
        for offset in range(0,len(ids),15):
            steps=[{'waitFor':'!!window.__assetKit','timeout':25000},{'eval':'__assetKit.showcase?.setPaused(true)'}]
            for id in ids[offset:offset+15]: steps.append({'eval':f"__assetKit.thumbnailData('{id}')",'as':id})
            result=run('ASSET-KIT/',steps)
            from PIL import Image
            from io import BytesIO
            for id in ids[offset:offset+15]:
                data=result.get('results',{}).get(id)
                if data: Image.open(BytesIO(base64.b64decode(data.split(',')[1]))).convert('RGB').save(ROOT/f'ASSET-KIT/thumbs/{id}.jpg',quality=86)
