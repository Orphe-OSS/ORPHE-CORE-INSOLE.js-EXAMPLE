import { readFileSync } from 'node:fs';
import vm from 'node:vm';
export const source=readFileSync(new URL('../page-mock.js',import.meta.url),'utf8');
const context=vm.createContext({});vm.runInContext(source,context);
export const H=context.ReplayHarness;
export function browser(config={}) {
  const sandbox={window:null,navigator:{},document:{addEventListener(){}},Event,EventTarget,DOMException,console,
    setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,performance:{now:()=>performance.now()},__REPLAY_CONFIG__:{clock:'virtual',...config}};
  sandbox.window=sandbox;const context=vm.createContext(sandbox);vm.runInContext(source,context);return context;
}
