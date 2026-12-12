// The repository checker assumes every example is one directory deep. These
// starters are nested, so resolve their links before deciding they escape root.
import { readFile, readdir, stat, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)), own=fileURLToPath(new URL('./',import.meta.url));
const issues=[];
async function visit(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())await visit(file);else if(file.endsWith('.html')){
  const html=await readFile(file,'utf8');
  for(const match of html.matchAll(/\b(?:src|href)="([^"]+)"/g)){
    const value=match[1];if(/^(?:[a-z]+:|\/\/|#)/i.test(value))continue;
    const target=path.resolve(path.dirname(file),decodeURIComponent(value.split(/[?#]/)[0]));
    if(!target.startsWith(root)){issues.push(`${file}: outside repository: ${value}`);continue;}
    try{await access(target);}catch{issues.push(`${file}: missing ${value}`);}
  }
}}}
await visit(own);
for(const name of ['sprint','gym-jump','future-step']){
  let lines=0;for(const file of ['index.html','game.js'])lines+=(await readFile(path.join(own,'starters',name,file),'utf8')).trim().split('\n').length;
  if(lines>=200)issues.push(`${name}: ${lines} lines (must be under 200)`);
  console.log(`${name}: ${lines} HTML + game lines`);
}
const image=await stat(path.join(own,'thumbnail.jpg'));if(image.size>200000)issues.push(`Gallery thumbnail is ${image.size} bytes`);
console.log(`Gallery thumbnail: ${image.size} bytes`);
if(issues.length){console.error(issues.join('\n'));process.exitCode=1;}else console.log('Owned HTML paths and starter sizes: OK');
