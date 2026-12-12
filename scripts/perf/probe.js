/* Test instrumentation only. Inject after page-mock.js, before application scripts. */
(() => {
  'use strict';
  const now = performance.now.bind(performance);
  const raf = requestAnimationFrame.bind(window);
  const nativeTimeout=setTimeout.bind(window), nativeClear=clearTimeout.bind(window);
  const checkpointTimers=[];
  for (const name of ['setInterval','setTimeout']) {
    const original=window[name].bind(window);
    window[name]=(fn,ms,...args)=>original(typeof fn==='function'?()=>timed(()=>fn(...args),'timer'):fn,ms);
  }
  let active = false, start = 0, durationMs = 0, lastFrame = 0, pending = null, depth = 0;
  let busy = 0, inputBusy = 0, bridgeBusy = 0, rafBusy = 0, packets = 0, chartCalls = 0, chartMs = 0, shots=0;
  const wireArrivals=new Map();
  const serialArrivals=new Map();
  const intervals = [], delays = [], scheduleDelays = [], instances = [], checkpoints = [];
  const rows = new WeakMap();
  const percentile = (xs, p) => xs.length ? [...xs].sort((a,b)=>a-b)[Math.min(xs.length-1,Math.floor(xs.length*p))] : null;
  const stats = xs => ({p50:percentile(xs,.5),p95:percentile(xs,.95),max:xs.length?Math.max(...xs):null});
  function timed(fn, kind) {
    const outer = depth++ === 0, t = now();
    try { return fn(); } finally {
      const ms = now()-t; depth--;
      if (active && outer) busy += ms;
      if (active && kind === 'input') inputBusy += ms;
      if (active && kind === 'bridge') bridgeBusy += ms;
      if (active && kind === 'raf') rafBusy += ms;
    }
  }
  const dispatch = EventTarget.prototype.dispatchEvent;
  const message=window.BroadcastChannel&&Object.getOwnPropertyDescriptor(BroadcastChannel.prototype,'onmessage');
  if(message?.set&&message.configurable)Object.defineProperty(BroadcastChannel.prototype,'onmessage',{
    ...message,set(callback){message.set.call(this,typeof callback==='function'?function(event){
      const batch=event.data?.batch;
      const serial=batch?.serial_number??batch?.acc?.serial_number??batch?.quat?.serial_number;
      const arrival=batch?(serial===undefined?wireArrivals.get(event.data.deviceId):serialArrivals.get(`${event.data.deviceId}:${serial}`)):undefined;
      if(active&&arrival!==undefined)pending=pending===null?arrival:Math.min(pending,arrival);
      return timed(()=>callback.call(this,event),'bridge');
    }:callback);}
  });
  EventTarget.prototype.dispatchEvent = function(event) {
    if (event.type !== 'characteristicvaluechanged') return dispatch.call(this,event);
    if (active) {
      if (this.uuid === ReplayHarness.UUID.sensor) packets++;
      wireArrivals.set(this.service?.device?.fixture?.id,now());
      if(this.uuid===ReplayHarness.UUID.sensor&&this.value?.byteLength>=3&&this.value.getUint8(0)!==40)serialArrivals.set(`${this.service.device.fixture.id}:${this.value.getUint16(1)}`,now());
      pending ??= now();
      scheduleDelays.push(Math.max(0,now()-start-__replay.time));
    }
    return timed(()=>dispatch.call(this,event),'input');
  };
  window.requestAnimationFrame = callback => raf(t => {
    const result = timed(()=>callback(t),'raf');
    // This is a render opportunity, not proof of compositor presentation.
    if(active && pending !== null) { delays.push({at:now()-start,ms:now()-pending});pending=null; }
    return result;
  });
  function observeFrame(t) {
    if(active && lastFrame) intervals.push(t-lastFrame);
    if(active) lastFrame=t;
    if(active && pending !== null) {delays.push({at:now()-start,ms:now()-pending});pending=null;}
    raf(observeFrame);
  }
  raf(observeFrame);
  function register(core, originalOn) {
    if(rows.has(core))return rows.get(core);
    const row={index:instances.length,id:core.id,core,wild:0,serials:new Set(),fields:{},calls:{},listenerMs:0};
    rows.set(core,row);instances.push(row);
    originalOn.call(core,'*',(s,meta)=>{
      if(!active)return;
      if(['acc','converted_acc','press','quat'].some(k=>s[k]!==undefined))row.wild++;
      const serial=s.serial_number ?? s.acc?.serial_number ?? s.converted_acc?.serial_number ?? s.quat?.serial_number;
      if(serial!==undefined)row.serials.add(serial);
      for(const k of Object.keys(s))row.fields[k]=(row.fields[k]||0)+1;
    });
    return row;
  }
  function instrument(C) {
    if(!C?.prototype?.on || C.prototype.__perfInstrumented)return C;
    const p=C.prototype, on=p.on, begin=p.begin;
    p.__perfInstrumented=true;
    p.on=function(field, listener){
      const row=register(this,on);
      const caller=(new Error().stack||'').split('\n')[2]||'';
      const body=Function.prototype.toString.call(listener);
      // Opaque game bundles include the SDK in the same URL; identify its two known consumers.
      const internal=/\.broadcastBatch\(/.test(body)||(field==='ble_frequency'&&/innerHTML/.test(body)&&/Hz/.test(body));
      const own=!internal&&!/orphe-core-insole|site-kit|example-shell|probe\.js/.test(caller);
      return on.call(this,field,function(...args){
        if(!active||!own)return listener.apply(this,args);
        const t=now();row.calls[field]=(row.calls[field]||0)+1;
        try{return listener.apply(this,args);}finally{row.listenerMs+=now()-t;}
      });
    };
    if(p.onRaw){
      const onRaw=p.onRaw;
      p.onRaw=function(listener){
        const row=register(this,on);
        const own=!/orphe-core-insole|site-kit|example-shell|probe\.js/.test((new Error().stack||'').split('\n')[2]||'');
        return onRaw.call(this,function(...args){
          if(!active||!own)return listener.apply(this,args);
          const t=now();row.calls.onRaw=(row.calls.onRaw||0)+1;
          try{return listener.apply(this,args);}finally{row.listenerMs+=now()-t;}
        });
      };
    }
    p.begin=function(...args){const row=register(this,on);row.begin=args[0];return begin.apply(this,args);};
    return C;
  }
  let ctor;
  Object.defineProperty(window,'OrpheCoreInsole',{configurable:true,get:()=>ctor,set:value=>{ctor=instrument(value);}});
  let sdk;
  Object.defineProperty(window,'OrpheCoreInsoleJS',{configurable:true,get:()=>sdk,set:value=>{
    sdk=value;let exported;
    Object.defineProperty(value,'OrpheCoreInsole',{configurable:true,enumerable:true,get:()=>exported,set:C=>{exported=instrument(C);}});
  }});
  // Bundled games may export toolkit instances without exporting the SDK namespace.
  for(const name of ['cores','bles']) {
    let value;
    Object.defineProperty(window,name,{configurable:true,get:()=>value,set:next=>{
      value=next;for(const core of Array.isArray(next)?next:[])instrument(core.constructor);
    }});
  }
  window.__perf={
    instances,
    start(duration=60000){
      if(typeof window.shoot==='function'){const shoot=window.shoot;window.shoot=function(...args){const before=(0,eval)('lastShotTime');const result=shoot.apply(this,args);if((0,eval)('lastShotTime')!==before)shots++;return result;};}
      if(window.Chart?.prototype?.update){const update=Chart.prototype.update;Chart.prototype.update=function(...args){const t=now();try{return update.apply(this,args);}finally{if(active){chartCalls++;chartMs+=now()-t;}}};}
      start=now();durationMs=duration;active=true;lastFrame=0;
      for(const at of [...new Set([5000,30000,duration])].filter(at=>at<=duration))checkpointTimers.push(nativeTimeout(()=>this.checkpoint(at),at));
      return true;
    },
    checkpoint(expectedAt){const at=now()-start;const recent=delays.filter(d=>d.at>at-2000).map(d=>d.ms);const x={at,expectedAt,renderOpportunityMs:stats(recent),scheduledArrivalMs:stats(scheduleDelays.slice(-200))};checkpoints.push(x);return x;},
    finish(){
      // The replay completion promise can win the final checkpoint timer by a few milliseconds.
      if(!checkpoints.some(c=>c.expectedAt===durationMs))this.checkpoint(durationMs);
      active=false;checkpointTimers.forEach(nativeClear);const seconds=(now()-start)/1000;
      return {seconds,clock:__replay.clock,packets,shots,notifications:__replay.state.devices.reduce((n,d)=>n+d.notifications,0),packetsPerSecond:packets/seconds,inputBusyMsPerSecond:inputBusy/seconds,bridgeBusyMsPerSecond:bridgeBusy/seconds,callbackBusyMsPerSecond:busy/seconds,rafBusyMsPerSecond:rafBusy/seconds,chartCallsPerSecond:chartCalls/seconds,chartMsPerSecond:chartMs/seconds,frameMs:stats(intervals),checkpoints,
        instances:instances.map(r=>({index:r.index,id:r.id,role:r.core.sharedBridgeRole,begin:r.begin,wild:r.wild,wildPerSecond:r.wild/seconds,serialPackets:r.serials.size,wildPerSerialPacket:r.serials.size?r.wild/r.serials.size:null,callsPerSecond:Object.fromEntries(Object.entries(r.calls).map(([k,v])=>[k,v/seconds])),listenerMsPerSecond:r.listenerMs/seconds,fields:r.fields})),replay:__replay.state};
    }
  };
})();
