// Minimal Chrome DevTools Protocol driver (no dependencies; Node >= 22 global WebSocket).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Vendored from the program's tools/cdp.mjs; CHROME_PATH supports Linux/Edge.
const CHROME = process.env.CHROME_PATH || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');

export async function launch({ width = 1280, height = 800, headless = true, extraArgs = [] } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'cdp-prof-'));
  const args = [
    headless ? '--headless=new' : '',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--enable-gpu',
    ...extraArgs,
    ...(process.env.CDP_EXTRA_ARGS ? process.env.CDP_EXTRA_ARGS.split(' ').filter(Boolean) : []),
    'about:blank',
  ].filter(Boolean);
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('chrome launch timeout: ' + buf)), 20000);
    proc.stderr.on('data', (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    proc.on('error', (e) => { clearTimeout(timer); reject(e); });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error('chrome exited ' + code + ': ' + buf)); });
  });

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error('ws error')); });
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message + ' ' + (msg.error.data || '')));
      else resolve(msg.result);
    } else {
      for (const l of listeners) l(msg);
    }
  };
  const sendRaw = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = nextId++;
    // A renderer that hangs or dies never answers: give every call a deadline.
    const timer = setTimeout(() => {
      if (pending.delete(id)) reject(new Error(`${method} got no answer in 45 s`));
    }, 45000);
    pending.set(id, {
      resolve: (value) => (clearTimeout(timer), resolve(value)),
      reject: (error) => (clearTimeout(timer), reject(error)),
    });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  // Files a test page "downloads" must not land in the user's Downloads folder: keep them in the throwaway profile.
  await sendRaw('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: profile, eventsEnabled: false }).catch(() => {});
  const { targetInfos } = await sendRaw('Target.getTargets');
  const pageTarget = targetInfos.find((t) => t.type === 'page');
  const { sessionId } = await sendRaw('Target.attachToTarget', { targetId: pageTarget.targetId, flatten: true });
  const send = (method, params) => sendRaw(method, params, sessionId);

  const logs = [];
  listeners.add((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.consoleAPICalled') {
      const text = msg.params.args.map((a) => a.value ?? a.description ?? JSON.stringify(a.preview?.properties?.map((p) => `${p.name}:${p.value}`) ?? a.type)).join(' ');
      logs.push(`[${msg.params.type}] ${text}`);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      logs.push(`[exception] ${d.text} ${d.exception?.description ?? ''} @${d.url ?? ''}:${d.lineNumber}`);
    } else if (msg.method === 'Log.entryAdded') {
      logs.push(`[log:${msg.params.entry.level}] ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`);
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const page = {
    send,
    logs,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    async goto(url, { waitMs = 1500 } = {}) {
      const loaded = new Promise((res) => {
        const off = page.on((m) => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') { off(); res(); } });
        setTimeout(res, 15000);
      });
      await send('Page.navigate', { url });
      await loaded;
      await sleep(waitMs);
    },
    async eval(expression, { awaitPromise = true } = {}) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error('eval failed: ' + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
      return r.result.value;
    },
    async screenshot(path, { format = 'png', quality } = {}) {
      const r = await send('Page.captureScreenshot', { format, ...(quality ? { quality } : {}) });
      writeFileSync(path, Buffer.from(r.data, 'base64'));
      return path;
    },
    async setViewport(w, h, scale = 1, mobile = false) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile });
    },
    async key(key, { code, type = 'tap', holdMs = 40 } = {}) {
      const def = keyDef(key, code);
      if (type === 'down' || type === 'tap') await send('Input.dispatchKeyEvent', { type: def.text ? 'keyDown' : 'rawKeyDown', ...def });
      if (type === 'tap') await sleep(holdMs);
      if (type === 'up' || type === 'tap') await send('Input.dispatchKeyEvent', { type: 'keyUp', ...def, text: undefined });
    },
    async click(x, y) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    },
    async clickSelector(sel) {
      const box = await page.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (!box) throw new Error('no element ' + sel);
      await page.click(box.x, box.y);
    },
    async close() {
      try { await sendRaw('Browser.close'); } catch {}
      await sleep(200);
      try { proc.kill('SIGKILL'); } catch {}
      try { rmSync(profile, { recursive: true, force: true }); } catch {}
    },
  };
  return page;
}

function keyDef(key, code) {
  const special = {
    Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
    Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
    Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
    ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
    ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
    ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
    ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
    Shift: { key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 },
    Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
  };
  if (special[key]) return special[key];
  const upper = key.toUpperCase();
  const isDigit = /^[0-9]$/.test(key);
  return {
    key,
    code: code ?? (isDigit ? `Digit${key}` : `Key${upper}`),
    windowsVirtualKeyCode: upper.charCodeAt(0),
    text: key,
  };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
