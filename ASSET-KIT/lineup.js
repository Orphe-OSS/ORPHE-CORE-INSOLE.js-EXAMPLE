import { choiceLabel } from '../assets/vs-kit/core/options.js';
import { presets } from '../assets/vs-kit/characters/index.js';
const lang=new URLSearchParams(location.search).get('lang')==='en'?'en':'ja',tr=(ja,en)=>lang==='ja'?ja:en;
document.documentElement.lang=lang;
document.querySelector('#back').href='./?lang='+lang;
document.querySelector('#language').href='?lang='+(lang==='ja'?'en':'ja');
document.querySelector('#language').textContent=lang==='ja'?'EN':'日本語';
document.querySelector('#title').textContent=tr('体格から、選ぶ。','Start with a physique.');
document.querySelector('#intro').textContent=tr('同じ縮尺で、体格と衣装を比べられます。選ぶと3Dで設定を変えられます。','Compare physiques and outfits at the same scale. Choose a preset to customise it in 3D.');
document.querySelector('#count').textContent=Object.keys(presets).length;
for(const [id,preset] of Object.entries(presets)){
  const card=document.createElement('a'),image=document.createElement('img'),name=document.createElement('strong'),details=document.createElement('small');
  const url=new URL('./',location.href);url.searchParams.set('lang',lang);url.searchParams.set('asset','character-athlete');
  for(const [key,value] of Object.entries(preset.options))if(key!=='number')url.searchParams.set('opt.'+key,value);
  card.className='roster-card';card.href=url.href;image.src=`media/presets/${id}.jpg`;image.alt=preset.name[lang];image.width=400;image.height=500;image.loading='lazy';
  name.textContent=preset.name[lang];details.textContent=`${preset.options.height.toFixed(2)} m · ${choiceLabel(preset.options.build,lang)}`;
  card.append(image,name,details);document.querySelector('#lineup').append(card);
}
