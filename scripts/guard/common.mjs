import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { resolve, posix, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { loadedURLs } from './loads.mjs';

export const sha = value => createHash('sha256').update(value).digest('hex');
export const lf = value => value.replace(/\r\n?/g, '\n');
export const unique = values => [...new Set(values)];
export const external = value => /^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(value);
export function localPath(file, url) {
  if (!url || external(url) || url.includes('${')) return null;
  try {
    const clean = decodeURIComponent(url.split(/[?#]/)[0]);
    const path = posix.normalize(clean.startsWith('/') ? clean.slice(1) : posix.join(posix.dirname(file), clean));
    return path && !path.startsWith('../') ? path : null;
  } catch { return null; }
}
export function diskSnapshot(root) {
  root = resolve(root);
  const list = prefix => {
    const files = [];
    function visit(path) {
      let st;
      try { st = lstatSync(resolve(root, path)); } catch { return; }
      // A symlink must not let a guard inspect a different tree.
      if (st.isSymbolicLink()) throw new Error(`Symlink is not supported: ${path}`);
      if (st.isDirectory()) for (const name of readdirSync(resolve(root, path)).sort()) visit(posix.join(path, name));
      else files.push(path);
    }
    visit(prefix);
    return files;
  };
  return { list, read(file) {
    if (file.startsWith('../') || file.startsWith('/')) throw new Error(`Outside root: ${file}`);
    try { if (lstatSync(resolve(root, file)).isSymbolicLink()) throw new Error(`Symlink: ${file}`); return readFileSync(resolve(root, file)); }
    catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; throw e; }
  } };
}
export function gitSnapshot(repo, ref) {
  const git = args => execFileSync('git', args, { cwd:repo, maxBuffer:128*1024*1024, stdio:['ignore','pipe','pipe'] });
  const commit = git(['rev-parse', '--verify', `${ref}^{commit}`]).toString().trim();
  const files = git(['ls-tree','-r','--name-only','-z',commit]).toString().split('\0').filter(Boolean);
  const set = new Set(files), cache = new Map();
  return { commit, list:prefix => files.filter(p=>p === prefix || p.startsWith(prefix+'/')), read(file) {
    if (!set.has(file)) return null;
    if (!cache.has(file)) cache.set(file, git(['show',`${commit}:${file}`]));
    return cache.get(file);
  } };
}
export const source = (snapshot, file) => snapshot.read(file)?.toString('utf8') ?? null;
export function decodeHTML(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (m, key) => {
    if (key[0] === '#') return String.fromCodePoint(key[1].toLowerCase() === 'x' ? parseInt(key.slice(2),16) : +key.slice(1));
    return {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'}[key.toLowerCase()] || m;
  });
}
export function attributes(text) {
  const result = {};
  for (const m of text.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) result[m[1].toLowerCase()] = decodeHTML(m[2] ?? m[3] ?? m[4] ?? '');
  return result;
}
// A quote-aware HTML scanner: script/style bodies are raw text, never parsed as markup.
export function parseHTML(text) {
  const nodes = [], scripts = [], styles = [], order = [], stack = [];
  const voids = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
  const re = /<!--[\s\S]*?-->|<![^>]*>|<\/?([a-z][\w:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let m;
  while ((m = re.exec(text))) {
    if (!m[1]) continue;
    const tag = m[1].toLowerCase();
    if (m[0][1] === '/') {
      const at = stack.map(n=>n.tag).lastIndexOf(tag);
      if (at >= 0) stack.length = at;
      continue;
    }
    const names=[...m[2].matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/g)].map(a=>a[1].toLowerCase());
    const node = {tag,duplicateAttrs:names.filter((name,i)=>names.indexOf(name)!==i),attrs:attributes(m[2]),parent:stack.at(-1) ?? null,index:nodes.length,offset:m.index,line:text.slice(0,m.index).split('\n').length,body:''};
    nodes.push(node);
    if (['script','style','textarea','title','option'].includes(tag)) {
      const end = new RegExp(`</${tag}\\s*>`, 'ig'); end.lastIndex = re.lastIndex;
      const closing = end.exec(text);
      node.body = text.slice(re.lastIndex, closing?.index ?? text.length);
      re.lastIndex = closing ? end.lastIndex : text.length;
      if (tag === 'script') { node.ordinal = scripts.length; scripts.push(node); order.push(node); }
      if (tag === 'style') { node.ordinal = styles.length; styles.push(node); order.push(node); }
    } else {
      if (tag === 'link' && /(?:^|\s)stylesheet(?:\s|$)/i.test(node.attrs.rel ?? '')) { node.ordinal = styles.length; styles.push(node); order.push(node); }
      if (!voids.has(tag) && !/\/\s*$/.test(m[2])) stack.push(node);
    }
  }
  return {nodes,scripts,styles,order};
}
export const attrsKey = attrs => JSON.stringify(Object.entries(attrs).sort(([a],[b])=>a.localeCompare(b)));
export function references(text) {
  const result = [];
  // Include constants in arrays/maps, not just direct loadImage/fetch calls. Dynamic paths get a separate record.
  for (const m of text.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\r\n])*?)\1/g)) {
    const value = m[2];
    if (/\.(?:js|mjs|css|png|jpe?g|gif|svg|webp|mp3|wav|ogg|mp4|webm|json|ttf|woff2?|obj|stl|wasm|bin|task)(?:[?#].*)?$/i.test(value)) result.push(value);
  }
  for (const m of text.matchAll(/url\(\s*["']?([^\s)'";]+)["']?\s*\)/gi)) result.push(m[1]);
  return unique(result);
}
export function collect(snapshot, example) {
  const files = snapshot.list(example), texts = new Map(), html = new Map(), scripts = new Set(), resources = new Set(), missing = [];
  const queue = files.filter(f=>/\.(?:html?|m?js|css|json|svg)$/i.test(f));
  while (queue.length) {
    const file = queue.shift();
    if (texts.has(file)) continue;
    const code = source(snapshot,file);
    if (code === null) { missing.push(file); continue; }
    texts.set(file,code);
    if (/\.(?:m?js)$/i.test(file)) scripts.add(file);
    const refs = loadedURLs(file,code);
    if (/\.html?$/i.test(file)) {
      const parsed = parseHTML(code); html.set(file,parsed);
    }
    for (const ref of refs) {
      const path = localPath(file,ref);
      if(path) resources.add(path);
      if (path && /\.(?:m?js|css|json|svg)$/i.test(path) && !texts.has(path)) queue.push(path);
    }
  }
  return { files, texts, html, scripts, resources, missing:unique(missing) };
}
export function diffHash(file, before, after) {
  // Exact before/after content prevents reusing an approval for a later edit. No unstable git context lines.
  return sha(JSON.stringify({file,before:before === null ? null : lf(before),after:after === null ? null : lf(after)}));
}
export function issue(kind, example, file, message) { return {kind,example,file,message}; }
export function applyAllow(issues, entries, base, head) {
  return issues.map(item=>{
    const hash = diffHash(item.file,source(base,item.file),source(head,item.file));
    const allow = entries.find(e=>e.example === item.example && e.file === item.file && typeof e.reason === 'string' && e.reason.trim().length >= 10 && e['hash-of-diff'] === hash);
    return {...item,hash,...(allow ? {waived:true,reason:allow.reason} : {})};
  });
}
