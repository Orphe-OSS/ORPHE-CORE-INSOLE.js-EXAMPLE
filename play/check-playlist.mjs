import { readFileSync, existsSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
const root = new URL('../', import.meta.url);
const catalog = JSON.parse(readFileSync(new URL('catalog.json',root)));
const playlist = JSON.parse(readFileSync(new URL('play/playlist.json',root)));
const publicEntry = e => ['public','public-candidate'].includes(e.status) && e.public_navigation !== 'hidden' && e.type !== 'internal-test';
const seen = new Set();
for (const course of playlist.courses) {
  assert.equal(new Set(course.stops.map(s=>s.id)).size,course.stops.length,'Duplicate stop in '+course.id);
  for (const stop of course.stops) {
    const entry=catalog.entries.find(e=>e.id===stop.id), meta=playlist.entries[stop.id];
    assert(entry&&publicEntry(entry),'Nonpublic / missing stop '+stop.id);
    assert(meta,'Missing metadata '+stop.id);
    assert(stop.minutes>0&&stop.wear&&stop.space&&stop.players&&stop.modes.length,'Incomplete stop '+stop.id);
    assert(existsSync(new URL(entry.links.demo,root)),'Missing demo '+stop.id);
    assert(existsSync(new URL(meta.thumbnail||entry.thumbnail,root)),'Missing thumbnail '+stop.id);
    for (const source of meta.sources) assert(existsSync(new URL(source.split('#')[0],root)),'Missing source '+source);
    if (course.id==='none') {
      assert(stop.modes.every(m=>['keyboard','pointer','touch'].includes(m)),'Device mode in no-device course');
      assert(meta.controls.ja&&meta.controls.en,'Missing no-device instructions');
    } else {
      const req=meta.requirements[course.id==='insole'?'insole':'core'];
      assert(req&&req.min<=(course.id==='core-1'?1:2),'Too many devices for '+course.id+': '+stop.id);
    }
    seen.add(stop.id);
  }
}
for (const entry of catalog.entries.filter(e=>publicEntry(e)&&['playable-app','virtual-sports'].includes(e.category))) assert(seen.has(entry.id),'Uncovered game '+entry.id);
const hub=readFileSync(new URL('HUB/index.html',root),'utf8');
for (const id of playlist.hub.ids) {
  const e=catalog.entries.find(e=>e.id===id);
  assert(hub.includes("path: '"+e.path+"'"),'Unsupported HUB game '+id);
}
for (const meta of Object.values(playlist.entries)) for (const image of [meta.thumbnail,meta.still_thumbnail]) {
  if (image?.startsWith('_thumbnails/play-')) assert(statSync(new URL(image,root)).size<=200000,'Thumbnail too large: '+image);
}
console.log(`OK: ${seen.size} public games, ${playlist.courses.length} courses, ${playlist.hub.ids.length} HUB games`);
