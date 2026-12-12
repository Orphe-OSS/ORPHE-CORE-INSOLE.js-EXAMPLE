/* Replay-only Bluetooth boundary. Never load this on the public site.
 * Wire layouts: SDK v0.5.0 src/profiles/{core,insole}.ts, protocol/*.ts.
 * All motion, names, IDs and dates below are synthetic test fixtures, not hardware claims.
 */
(function (host) {
  'use strict';
  const G = 9.80665, TAU = 2 * Math.PI;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const vec = (x = 0, y = 0, z = 0) => ({ x, y, z });
  const conj = q => ({ w: q.w, x: -q.x, y: -q.y, z: -q.z });
  const mul = (a, b) => ({
    w: a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z,
    x: a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y,
    y: a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,
    z: a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w,
  });
  function quat(roll = 0, pitch = 0, yaw = 0) {
    const r = roll / 2, p = pitch / 2, y = yaw / 2;
    return mul(mul({ w: Math.cos(y), x: 0, y: 0, z: Math.sin(y) },
      { w: Math.cos(p), x: 0, y: Math.sin(p), z: 0 }),
    { w: Math.cos(r), x: Math.sin(r), y: 0, z: 0 });
  }
  const rotate = (q, v) => { const r = mul(mul(q, { w: 0, ...v }), conj(q)); return vec(r.x, r.y, r.z); };
  function random(seed) {
    let state = Number(seed) >>> 0;
    return () => { state += 0x6D2B79F5; let t = state; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  // Quintic Hermite segments keep position, velocity and acceleration continuous at flight boundaries.
  function hermite(t, duration, z0, v0, a0, z1, v1, a1) {
    const u = clamp(t / duration, 0, 1), T = duration;
    const c0 = z0, c1 = v0*T, c2 = a0*T*T/2;
    const A = z1-c0-c1-c2, B = v1*T-c1-2*c2, C = a1*T*T-2*c2;
    return c0+c1*u+c2*u*u+(10*A-4*B+C/2)*u**3+(-15*A+7*B-C)*u**4+(6*A-3*B+C/2)*u**5;
  }
  function pose(motion, t, p = {}) {
    const duration = p.duration ?? 2, phase = p.phase ?? 0;
    const cadence = p.cadence ?? (motion === 'run' ? 180 : 120);
    const period = 120 / cadence; // cadence counts both feet; each device completes a stride.
    let pos = vec(), angles = { roll: 0, pitch: 0, yaw: 0 };
    if (['walk', 'run', 'stamp'].includes(motion)) {
      const cycles = t / period + phase, f = ((cycles % 1) + 1) % 1;
      const active = t >= 0 && (p.steps == null || t < p.steps * period);
      if (active) {
        const swing = motion === 'run' ? 0.62 : 0.4;
        const u = (f - (1-swing)) / swing;
        const lift = u >= 0 && u < 1 ? Math.sin(Math.PI * u)**4 : 0;
        pos.z = (p.height ?? (motion === 'run' ? 0.16 : motion === 'stamp' ? 0.10 : 0.055)) * lift;
        pos.y = (motion === 'stamp' ? 0 : (p.stride ?? 0.18)) * lift;
        angles.pitch = (p.angle ?? 0.6) * lift;
        angles.roll = (p.pronation ?? 0.1) * lift;
      }
    } else if (motion === 'tilt') {
      const a = (p.amplitude ?? 0.9) * Math.sin(TAU * t / (p.period ?? 2) + phase * TAU);
      angles[p.axis ?? 'pitch'] = a;
    } else if (['kick', 'punch', 'tap', 'shake'].includes(motion)) {
      if (motion === 'shake') {
        const a = TAU * (p.hz ?? 6) * t + phase * TAU;
        pos[p.axis ?? 'x'] = (p.distance ?? 0.025) * Math.sin(a);
        angles.pitch = (p.angle ?? 0.25) * Math.sin(a);
      } else if (t > 0 && t < duration) {
        const u = t / duration, pulse = Math.sin(Math.PI*u)**4;
        pos[p.axis ?? (motion === 'tap' ? 'z' : 'y')] = (p.distance ?? (motion === 'tap' ? 0.018 : 0.4)) * pulse;
        angles.pitch = (p.angle ?? (motion === 'kick' ? 1.1 : 0)) * pulse;
      }
    } else if (motion === 'jump') {
      const flight = p.flight ?? 0.45, v = G * flight/2;
      if (t < 0) pos.z = 0;
      else if (t < 0.35) pos.z = hermite(t, 0.35, 0, 0, 0, -0.15, 0, 0);
      else if (t < 0.6) pos.z = hermite(t-0.35, 0.25, -0.15, 0, 0, 0, v, -G);
      else if (t < 0.6+flight) { const s = t-0.6; pos.z = v*s-G*s*s/2; }
      else if (t < 0.85+flight) pos.z = hermite(t-0.6-flight, 0.25, 0, -v, -G, -0.15, 0, 0);
      else if (t < 1.2+flight) pos.z = hermite(t-0.85-flight, 0.35, -0.15, 0, 0, 0, 0, 0);
    } else if (motion !== 'stand') throw new Error('Unknown motion: ' + motion);
    return { pos, quat: quat(angles.roll, angles.pitch, angles.yaw) };
  }
  // Pressure peaks and wrapped Gaussian shapes from SDK src/simulator/synthetic.ts.
  // Only pressure shapes are reused: IMU is derived from one pose trajectory below.
  function pressure(motion, t, p = {}, revision = 'INSL1.0') {
    if (motion === 'stand' || motion === 'tilt') return [350, 600, 300, 450, 300, 600];
    const period = 120 / (p.cadence ?? (motion === 'run' ? 180 : 120));
    const phase = ((t / period + (p.phase ?? 0)) % 1 + 1) % 1;
    const peaks = [[7600,.52,.09],[12000,.42,.12],[5800,.48,.09],
      ...(revision === 'INSL1.1' ? [[9000,.40,.11],[5200,.24,.14]] : [[10500,.38,.12],[6400,.25,.14]]),[13500,.12,.11]];
    return peaks.map(([peak, center, width]) => { let d = Math.abs(phase-center); d = Math.min(d, 1-d); return Math.round(peak*Math.exp(-d*d/(2*width*width))); });
  }
  function frame(motion, timeMs, p = {}, revision) {
    const t = timeMs / 1000, h = 0.0001;
    const a = pose(motion, t-h, p), b = pose(motion, t, p), c = pose(motion, t+h, p);
    const accWorld = vec(...['x','y','z'].map(k => (c.pos[k]-2*b.pos[k]+a.pos[k])/(h*h*G)));
    accWorld.z += 1;
    const dq = mul(conj(a.quat), c.quat), sign = dq.w < 0 ? -1 : 1;
    const gyro = vec(...['x','y','z'].map(k => sign*dq[k]/h*180/Math.PI));
    return { position:b.pos, quat: b.quat, acc: rotate(conj(b.quat), accWorld), gyro, press: pressure(motion, t, p, revision) };
  }
  const UUID = {
    information: '01a9d6b5-ff6e-444a-b266-0be75e85c064', info: '24354f22-1c46-430e-a4ab-a1eeabbcdfc0',
    time: 'f53eeeb1-b2e8-492a-9673-10e0f1c29026', other: 'db1b7aca-cda5-4453-a49b-33a53d3f0833',
    sensor: 'f3f9c7ce-46ee-4205-89ac-abe64e626c0f', step: '4eb776dc-cf99-4af7-b2d3-ad0f791a79dd',
    fw: '690ecd23-c460-4ce3-8b5c-c0de65eb02d2',
  };
  // These optional firmware fixtures mirror the SDK tests, not supported-FW assertions.
  function firmwarePacket(preset) {
    const d=new DataView(new ArrayBuffer(23));
    if(!preset||preset==='unknown')return d;
    if(!['core-test','insole-test'].includes(preset))throw new Error('Unknown firmware fixture');
    const id=preset==='core-test'?'OL4R535xxBCTTRT':'OL4R535xxBCINSL';
    for(let i=0;i<id.length;i++)d.setUint8(i,id.charCodeAt(i));
    d.setUint8(15,preset==='core-test'?3:1);d.setUint16(16,1);d.setUint16(18,2026);d.setUint8(20,preset==='core-test'?9:10);d.setUint8(21,5);d.setUint8(22,1);return d;
  }
  const i16 = n => clamp(Math.round(n), -32768, 32767);
  function sensorPacket({ kind = 'core', model = 'CR-3', mode = 4, serial = 0, time, frames, accRange = 16, gyroRange = 2000 }) {
    const legacy = kind === 'core' && model === 'CR-2';
    const header = legacy ? 40 : kind === 'core' || mode === 1 ? 50 : mode === 3 ? 55 : 56;
    const d = new DataView(new ArrayBuffer(legacy ? 20 : 104));
    d.setUint8(0, header);
    const putQuat = (o, q = {w:1,x:0,y:0,z:0}) => ['w','x','y','z'].forEach((k,i)=>d.setInt16(o+i*2, i16(q[k]*16384)));
    const putVec = (o, v = vec(), scale) => ['x','y','z'].forEach((k,i)=>d.setInt16(o+i*2,i16(v[k]*scale)));
    if (legacy) {
      const f = frames.at(-1); putQuat(1, f.quat);
      ['x','y','z'].forEach((k,i)=> { d.setInt8(9+i, clamp(Math.round((f.gyro?.[k] ?? 0)/(gyroRange*.000035*256)), -127, 127)); d.setInt8(14+i, clamp(Math.round((f.acc?.[k] ?? 0)/accRange*127), -127,127)); });
      return d;
    }
    d.setUint16(1, serial & 65535); d.setUint8(3,time.getHours()); d.setUint8(4,time.getMinutes()); d.setUint8(5,time.getSeconds()); d.setUint16(6,time.getMilliseconds());
    const count = header === 56 ? 2 : 4;
    for (let k=0;k<count;k++) {
      const i = count-1-k, f = frames[k], o = 8+(header===50 ? 21 : header===55 ? 24 : 32)*i;
      if (header !== 55) putQuat(o, f.quat);
      const v = o+(header===55 ? 0 : 8);
      putVec(v,f.gyro,1/(gyroRange*.000035)); putVec(v+6,f.acc,32768/accRange);
      if (header!==50) for(let ch=0;ch<6;ch++) d.setUint16(v+12+ch*2, clamp(Math.round(f.press?.[ch] ?? 0),0,65535));
      // CORE offsets are cumulative; INSOLE header 50 uses successive deltas.
      if(header===50 && i<3) d.setUint8(o+20, kind==='core' ? (i+1)*5 : 5);
    }
    return d;
  }
  function half(value) {
    const sign=value<0?0x8000:0,a=Math.abs(value);if(!a)return sign;
    if(!Number.isFinite(a))return sign|0x7c00;
    let e=Math.floor(Math.log2(a));if(e < -14)return sign|Math.min(1023,Math.round(a/2**-24));
    let m=Math.round((a/2**e-1)*1024);if(m===1024){m=0;e++;}if(e>15)return sign|0x7c00;return sign|((e+15)<<10)|m;
  }
  function mergedStepPacket(count,f,p={}) {
    const d=new DataView(new ArrayBuffer(51));d.setUint8(0,59);d.setUint16(1,count&65535);d.setUint8(3,p.type??1);d.setUint8(4,p.direction??1);
    for(const [o,v] of [[7,count*(p.stride??.6)],[11,.6],[15,.4],[19,p.footAngle??12],[23,0],[27,p.stride??.6],[31,0],[35,Math.hypot(f.acc.x,f.acc.y,f.acc.z)],[39,p.pronation??12],[43,p.pronation??12],[47,p.pronation??12]])d.setFloat32(o,v);
    return d;
  }
  function stepPacket(sub, count, f, p = {}) {
    const d = new DataView(new ArrayBuffer(20)); d.setUint8(0, 51); d.setUint8(1,sub); d.setUint16(2,count & 65535);
    if(sub===0) { d.setUint8(4, ((p.type ?? 1)<<6)|((p.direction ?? 1)<<3)); d.setFloat32(8,count*(p.stride ?? .6)); d.setFloat32(12,.6); d.setFloat32(16,.4); }
    if(sub===1) { d.setFloat32(4,p.footAngle ?? 12); d.setFloat32(8,0); d.setFloat32(12,p.stride ?? .6); d.setFloat32(16,0); }
    if(sub===2) { d.setFloat32(4,Math.hypot(f.acc.x,f.acc.y,f.acc.z)); d.setFloat32(8,p.pronation ?? 12); d.setFloat32(12,p.pronation ?? 12); d.setFloat32(16,p.pronation ?? 12); }
    if(sub===4){['w','x','y','z'].forEach((k,i)=>d.setUint16(6+i*2,half(f.quat[k])));['x','y','z'].forEach((k,i)=>d.setUint16(14+i*2,half(p.delta?.[k]??0)));}
    return d;
  }
  function sample(scenario, id, ms) {
    const recorded = scenario.frames?.[id];
    if (recorded?.length) {
      let lo=0, hi=recorded.length-1;
      while(lo<hi) { const m=Math.ceil((lo+hi)/2); if(recorded[m].t<=ms)lo=m;else hi=m-1; }
      return { ...frame('stand',0), press:[0,0,0,0,0,0], ...recorded[lo] };
    }
    const e = (scenario.timeline || []).filter(e=>String(e.device)===String(id) && e.at<=ms).at(-1);
    if(!e) return frame('stand',0);
    const p = e.params || {};
    if(p.duration != null && ms-e.at>p.duration*1000 && !['walk','run','stamp'].includes(e.motion)) return frame('stand',0);
    return frame(e.motion,ms-e.at,p,scenario.devices?.find(d=>String(d.id)===String(id))?.revision);
  }
  const api = { G, quat, mul, conj, rotate, random, pose, frame, pressure, sensorPacket, stepPacket, mergedStepPacket, sample, firmwarePacket, UUID };
  host.ReplayHarness = api;
  if (typeof window === 'undefined' || !host.navigator) return;
  if (host.__replay) throw new Error('Replay mock already installed');

  // An empty fixture icon avoids an unrelated origin-root /favicon.ico request.
  document.addEventListener('DOMContentLoaded', () => { if (!document.querySelector('link[rel~=icon]')) { const icon=document.createElement('link');icon.rel='icon';icon.href='data:,';document.head.append(icon); } }, {once:true});
  const native = { Date: host.Date, now: performance.now.bind(performance), timeout: setTimeout.bind(host), clearTimeout: clearTimeout.bind(host), interval: setInterval.bind(host), clearInterval: clearInterval.bind(host) };
  const config = host.__REPLAY_CONFIG__ || {};
  const virtual = config.clock === 'virtual';
  const epoch = config.epoch ?? 1704067200000;
  let clockMs = 0, nextTimer = 1, scenarioTime = 0, running = false, tickTimer, resolveDone, startedAt = null;
  let pendingFetches=0, lastNetworkActivity=native.now();
  // Native network readiness must not consume virtual game time. The cloned body
  // lets page code keep its original Response and its own consumption semantics.
  if(typeof host.fetch==='function') {
    const fetch=host.fetch.bind(host);
    host.fetch=(...args)=>{
      pendingFetches++;lastNetworkActivity=native.now();
      const finish=()=>{pendingFetches--;lastNetworkActivity=native.now();};
      return fetch(...args).then(response=>{
        try{response.clone().arrayBuffer().then(finish,finish);}catch{finish();}
        return response;
      },error=>{finish();throw error;});
    };
  }
  const timers = new Map(), writes = [], log = [], failures = [], devices = [];
  let scenario = { duration: 1000, timeline: [] }, done;
  const now = () => virtual ? clockMs : native.now();
  const wallNow = () => virtual ? epoch+clockMs : native.Date.now();
  const note = (event, detail={}) => log.push({ at: scenarioTime, event, ...detail });
  const microtasks = async () => { for(let i=0;i<32;i++) await Promise.resolve(); };
  function schedule(fn, ms, interval, raf, args) {
    const id = nextTimer++;
    const at = raf ? (Math.floor(clockMs/(1000/60)+1e-7)+1)*1000/60 : clockMs+Math.max(1, Number(ms)||0);
    timers.set(id,{id,at,fn,interval,raf,args}); return id;
  }
  if(virtual) {
    const RealDate = native.Date;
    function ReplayDate(...args) { if(!new.target)return new RealDate(wallNow()).toString(); return new RealDate(...(args.length ? args : [wallNow()])); }
    Object.setPrototypeOf(ReplayDate,RealDate); ReplayDate.prototype=RealDate.prototype; ReplayDate.now=wallNow; host.Date=ReplayDate;
    Object.defineProperty(performance,'now',{configurable:true,value:()=>clockMs});
    Object.defineProperty(performance,'timeOrigin',{configurable:true,value:epoch});
    host.setTimeout=(fn,ms,...args)=>schedule(fn,ms,0,false,args);
    host.setInterval=(fn,ms,...args)=>schedule(fn,ms,Math.max(1,Number(ms)||0),false,args);
    host.clearTimeout=host.clearInterval=id=>timers.delete(id);
    host.requestAnimationFrame=fn=>schedule(fn,0,0,true,[]);
    host.cancelAnimationFrame=id=>timers.delete(id);
    // Media decoding still uses Chrome; only the observable playback clock is virtual, opt-in.
    if(config.mediaClock && host.HTMLMediaElement) {
      const states = new WeakMap(), proto=HTMLMediaElement.prototype;
      const get=e=>{if(!states.has(e))states.set(e,{offset:0,start:clockMs,playing:false});return states.get(e);};
      Object.defineProperty(proto,'currentTime',{configurable:true,get(){const s=get(this);return s.offset+(s.playing?(clockMs-s.start)/1000:0);},set(t){const s=get(this);s.offset=Number(t);s.start=clockMs;}});
      const play=proto.play, pause=proto.pause;
      proto.play=function(){const s=get(this);if(!s.playing){s.start=clockMs;s.playing=true;}return play.call(this);};
      proto.pause=function(){const t=this.currentTime,s=get(this);s.offset=t;s.playing=false;return pause.call(this);};
    }
  }
  Math.random=random(config.seed ?? 1);
  async function advance(ms) {
    if(!virtual) { await new Promise(r=>native.timeout(r,ms)); return scenarioTime; }
    if(!Number.isFinite(ms)||ms<0)throw new Error('advance expects non-negative milliseconds');
    const target=clockMs+ms; let limit=1000000;
    await microtasks();
    for(;;) {
      let next;
      for(const t of timers.values())if(t.at<=target+1e-8&&(!next||t.at<next.at||t.at===next.at&&t.id<next.id))next=t;
      if(!next)break;
      if(--limit===0)throw new Error('Virtual timer runaway');
      clockMs=next.at;
      if(next.interval)next.at+=next.interval;else timers.delete(next.id);
      try { if(typeof next.fn==='function')next.fn(...(next.raf?[clockMs]:next.args));else (0,eval)(String(next.fn)); }
      catch(e){ note('callback-error',{name:e.name,message:e.message}); throw e; }
      await microtasks();
    }
    clockMs=target; await microtasks(); return scenarioTime;
  }
  function fail(operation,id) {
    const index=failures.findIndex(f=>f.operation===operation&&(f.device==null||String(f.device)===String(id)));
    if(index>=0) { const f=failures.splice(index,1)[0]; note('failure',{operation,device:id,name:f.name}); throw new DOMException('Injected replay failure',f.name||'NetworkError'); }
  }
  const view = bytes => new DataView(Uint8Array.from(bytes).buffer);
  class Characteristic extends EventTarget {
    constructor(service,uuid) { super();this.service=service;this.uuid=uuid;this.notifying=false;this.value=null;this.properties={read:true,write:true,writeWithoutResponse:true,notify:true}; }
    check(op) { if(!this.service.device.gatt.connected)throw new DOMException('GATT disconnected','NetworkError');fail(op,this.service.device.fixture.id); }
    async readValue() {
      this.check('read');const d=this.service.device;
      if(this.uuid===UUID.info)this.value=view(d.info);
      else if(this.uuid===UUID.time){const t=new native.Date(wallNow());this.value=view([t.getFullYear()-2000,t.getMonth()+1,t.getDate(),t.getHours(),t.getMinutes(),t.getSeconds(),Math.floor(t.getMilliseconds()/10)]);}
      else if(this.uuid===UUID.fw)this.value=d.fixture.firmwareBytes?view(d.fixture.firmwareBytes):firmwarePacket(d.fixture.firmwarePreset);
      else throw new DOMException('Characteristic is not readable in this fixture','NotSupportedError');
      return this.value;
    }
    async writeValue(value) {
      this.check('write');const d=this.service.device,b=Array.from(new Uint8Array(value.buffer||value,value.byteOffset||0,value.byteLength));
      writes.push({device:d.fixture.id,at:scenarioTime,clock:now(),characteristic:Object.keys(UUID).find(k=>UUID[k]===this.uuid)||this.uuid,bytes:b});
      if(this.uuid===UUID.info) {
        if(b[0]===1){if(b[1]!==255)d.info[1]=b[1];d.info[4]=b[2];d.info[3]=b[4];d.info[6]=b[5];d.info[7]=b[6];d.info[8]=b[7];d.info[9]=b[8];}
        else if(b[0]===13&&d.fixture.kind==='insole'){if(![1,3,4].includes(b[1]))throw new DOMException('Unsupported streaming mode','NotSupportedError');d.mode=b[1];}
        else if(b[0]===4){d.steps=0;d.stepSeen.clear();}
        else if(b[0]===16&&b[1]===0){const p=new DataView(new ArrayBuffer(43));p.setUint8(0,57);p.setUint8(1,b[2]);for(let i=0;i<5;i++)p.setFloat64(3+i*8,1);queueMicrotask(()=>d.characteristic(UUID.sensor).emit(p));}
        else if(![2,3].includes(b[0])){note('unsupported-write',{device:d.fixture.id,opcode:b[0]});throw new DOMException('Replay does not emulate this command','NotSupportedError');}
      }
    }
    writeValueWithResponse(v){return this.writeValue(v);}
    writeValueWithoutResponse(v){return this.writeValue(v);}
    async startNotifications(){this.check('notify');this.notifying=true;note('notify',{device:this.service.device.fixture.id,characteristic:this.uuid});return this;}
    async stopNotifications(){this.check('notify');this.notifying=false;return this;}
    emit(data){if(!this.notifying||!this.service.device.gatt.connected)return;this.value=data;this.dispatchEvent(new Event('characteristicvaluechanged'));this.service.device.notifications++;}
  }
  class Service {
    constructor(device,uuid){this.device=device;this.uuid=uuid;this.isPrimary=true;this.chars=new Map();}
    async getCharacteristic(uuid){const allowed=this.uuid===UUID.information?[UUID.info,UUID.time]:[UUID.sensor,UUID.step,UUID.fw];if(!allowed.includes(uuid))throw new DOMException('Unknown characteristic','NotFoundError');if(!this.chars.has(uuid))this.chars.set(uuid,new Characteristic(this,uuid));return this.chars.get(uuid);}
  }
  class Device extends EventTarget {
    constructor(fixture,index){
      super();this.fixture={id:index,kind:'core',model:'CR-3',...fixture};this.id='replay-'+this.fixture.id;
      this.name=this.fixture.name ?? (this.fixture.kind==='insole'?'INS':this.fixture.model)+'-REPLAY-'+this.fixture.id;
      this.info=new Array(20).fill(0);this.info[0]=2;this.info[1]=fixture.side==='right'?1:0;this.info[4]=100;this.info[8]=fixture.accIndex??3;this.info[9]=fixture.gyroIndex??3;
      this.mode=4;this.serial=0;this.steps=0;this.stepSeen=new Set();this.notifications=0;this.services=new Map([UUID.information,UUID.other].map(u=>[u,new Service(this,u)]));
      this.gatt={device:this,connected:false,connect:async()=>{fail('connect',this.fixture.id);this.gatt.connected=true;note('connect',{device:this.fixture.id});return this.gatt;},
        disconnect:()=>{if(!this.gatt.connected)return;this.gatt.connected=false;for(const s of this.services.values())for(const c of s.chars.values())c.notifying=false;note('disconnect',{device:this.fixture.id});this.dispatchEvent(new Event('gattserverdisconnected'));},
        getPrimaryService:async uuid=>{fail('service',this.fixture.id);if(!this.gatt.connected)throw new DOMException('GATT disconnected','NetworkError');if(!this.services.has(uuid))throw new DOMException('Unknown service','NotFoundError');return this.services.get(uuid);}};
    }
    characteristic(uuid){for(const s of this.services.values()){const c=s.chars.get(uuid);if(c)return c;}return {emit(){}};}
    async watchAdvertisements(){this.watchingAdvertisements=true;}
    async forget(){this.gatt.disconnect();this.chosen=false;}
  }
  let choice=0;
  const bluetooth=new EventTarget();
  bluetooth.getAvailability=async()=>true;
  bluetooth.getDevices=async()=>devices.filter(d=>d.chosen);
  bluetooth.requestDevice=async options=>{
    fail('requestDevice');const order=scenario.choices||[];const requested=order[choice];
    const matches=d=>options?.acceptAllDevices||(options?.filters||[]).some(f=>(!f.name||f.name===d.name)&&(!f.namePrefix||d.name.startsWith(f.namePrefix))&&(!f.services||f.services.every(u=>d.services.has(u))));
    const excluded=d=>(options?.exclusionFilters||[]).some(f=>(f.name&&f.name===d.name)||(f.namePrefix&&d.name.startsWith(f.namePrefix)));
    const candidates=devices.filter(d=>matches(d)&&!excluded(d));
    const d=requested!=null?candidates.find(d=>String(d.fixture.id)===String(requested)):candidates.find(d=>!d.gatt.connected)||candidates[0];
    if(!d)throw new DOMException('No matching replay device','NotFoundError');
    choice++;d.chosen=true;note('choose',{device:d.fixture.id});return d;
  };
  Object.defineProperty(navigator,'bluetooth',{configurable:true,value:bluetooth});
  function tick() {
    scenarioTime=Math.min(scenario.duration,scenarioTime+20);
    for(const event of scenario.events||[])if(event.at<=scenarioTime&&!event.fired){event.fired=true;if(event.disconnect!=null)devices.find(d=>String(d.fixture.id)===String(event.disconnect))?.gatt.disconnect();if(event.failure)failures.push({...event.failure});}
    for(const d of devices) {
      if(!d.gatt.connected)continue;
      const f=d.fixture,count=f.kind==='insole'&&d.mode===4?2:f.model==='CR-2'?1:4;
      const frames=Array.from({length:count},(_,i)=>sample(scenario,f.id,scenarioTime-(count-1-i)*(20/count)));
      d.characteristic(UUID.sensor).emit(sensorPacket({...f,mode:d.mode,frames,serial:d.serial++,time:new native.Date(epoch+scenarioTime-(f.kind==='insole'&&d.mode===1?15:0)),accRange:[2,4,8,16][d.info[8]],gyroRange:[250,500,1000,2000][d.info[9]]}));
      const events=(scenario.steps||[]).filter(e=>String(e.device)===String(f.id)&&e.at<=scenarioTime&&e.at>scenarioTime-20);
      // Step Analysis is a declared synthetic firmware output, not a reimplementation of its proprietary estimator.
      const stepOnly=f.kind==='insole'&&(f.firmwarePreset==='insole-test'||f.stepFormat==='merged');
      for(const e of events){d.steps++;if(stepOnly)d.characteristic(UUID.step).emit(mergedStepPacket(d.steps,frames.at(-1),e));else for(const sub of [0,1,2]){const packet=stepPacket(sub,d.steps,frames.at(-1),e);d.characteristic(UUID.step).emit(packet);if(f.kind==='insole')d.characteristic(UUID.step).emit(packet);}}
      if(!stepOnly){const last=frames.at(-1),prev=sample(scenario,f.id,Math.max(0,scenarioTime-20));const delta=vec(...['x','y','z'].map(k=>(last.position?.[k]??0)-(prev.position?.[k]??0)));d.characteristic(UUID.step).emit(stepPacket(4,d.steps,last,{delta}));}
    }
    if(scenarioTime>=scenario.duration){pause();resolveDone({time:scenarioTime});note('done');}
  }
  function pause(){running=false;if(tickTimer!=null)host.clearInterval(tickTimer);tickTimer=null;}
  function play(){if(running||scenarioTime>=scenario.duration)return done;if(startedAt===null)startedAt=now();running=true;const anchor=native.now()-scenarioTime;tickTimer=host.setInterval(()=>{if(virtual)tick();else{const target=Math.min(scenario.duration,native.now()-anchor);while(running&&scenarioTime+20<=target)tick();}},20);return done;}
  function load(input){
    pause();scenario=JSON.parse(JSON.stringify(input));if(!Number.isFinite(scenario.duration)||scenario.duration<=0)throw new Error('scenario.duration must be positive milliseconds');
    Math.random=random(scenario.seed??config.seed??1);
    scenario.duration=Math.ceil(scenario.duration/20)*20;
    scenario.timeline=(scenario.timeline||[]).sort((a,b)=>a.at-b.at);scenarioTime=0;startedAt=null;choice=0;writes.length=0;log.length=0;failures.length=0;devices.length=0;
    for(const [i,f] of (scenario.devices||config.devices||[{id:0},{id:1,side:'right'}]).entries())devices.push(new Device(f,i));
    failures.push(...(scenario.failures||[]));
    for(const e of scenario.timeline){if(!Number.isFinite(e.at)||e.at<0||!devices.some(d=>String(d.fixture.id)===String(e.device)))throw new Error('Invalid timeline device or time');pose(e.motion,0,e.params||{});}
    if(new Set(devices.map(d=>String(d.fixture.id))).size!==devices.length)throw new Error('Duplicate device IDs');
    // Generate contact events independently of notification subscription, preserving the paired phase offset.
    scenario.steps=scenario.steps||[];
    for(const e of scenario.timeline){if(!['walk','run','stamp'].includes(e.motion))continue;const p=e.params||{},period=120000/(p.cadence??(e.motion==='run'?180:120));const end=Math.min(scenario.duration,e.at+(p.duration??Infinity)*1000,scenario.timeline.find(n=>n.at>e.at&&String(n.device)===String(e.device))?.at??Infinity);for(let n=1;n<=(p.steps??Math.ceil((end-e.at)/period));n++){const at=e.at+(n-(p.phase??0))*period;if(at<=end)scenario.steps.push({at,device:e.device,type:e.motion==='run'?2:1,...p,pronation:p.pronationDegrees??12});}}
    done=new Promise(r=>resolveDone=r);note('load');return {duration:scenario.duration,devices:devices.length};
  }
  function seek(ms){if(running)throw new Error('Pause before seek');if(!Number.isFinite(ms)||ms<0||ms>scenario.duration||ms%20!==0)throw new Error('Seek requires a 20 ms boundary inside scenario');scenarioTime=ms;note('seek');if(ms<scenario.duration)done=new Promise(r=>resolveDone=r);return ms;}
  function hashCanvas(selector, region){const c=document.querySelector(selector);if(!c)throw new Error('Canvas missing: '+selector);const r=region||[0,0,c.width,c.height];const copy=document.createElement('canvas');copy.width=r[2];copy.height=r[3];const ctx=copy.getContext('2d');ctx.drawImage(c,...r,0,0,r[2],r[3]);let h=2166136261;for(const b of ctx.getImageData(0,0,r[2],r[3]).data)h=Math.imul(h^b,16777619);return (h>>>0).toString(16).padStart(8,'0');}
  // Canvas buttons have no DOM node. Route a pointer gesture through DOM listeners,
  // scaling logical canvas coordinates so presentation-only layout changes remain harmless.
  function canvasClick({selector,x,y}) {
    const c=document.querySelector(selector);
    if(!c || typeof c.getContext!=='function')throw new Error('Canvas missing: '+selector);
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1||y<0||y>1)throw new Error('Canvas coordinates must be fractions in [0,1]');
    c.scrollIntoView({behavior:'instant',block:'center'});
    const rect=c.getBoundingClientRect();
    for(const type of ['mousemove','mousedown','mouseup','click'])c.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,view:host,clientX:rect.left+rect.width*x,clientY:rect.top+rect.height*y,button:0,buttons:type==='mousedown'?1:0}));
    return true;
  }
  host.__replay={load,play,pause,seek,advance,writes,log,canvasClick,
    probe(value){const visit=(v)=>{if(v===undefined||typeof v==='function'||typeof v==='number'&&!Number.isFinite(v))throw new Error('Probe contains undefined/non-finite value');if(v&&typeof v==='object')for(const x of Object.values(v))visit(x);};visit(value);return value;},injectFailure:f=>failures.push({...f}),disconnect:id=>devices.find(d=>String(d.fixture.id)===String(id))?.gatt.disconnect(),hashCanvas,
    get done(){return done;},get time(){return scenarioTime;},get clock(){return virtual?'virtual':'real';},get clockTime(){return now();},
    get state(){return {time:scenarioTime,startedAt,running,devices:devices.map(d=>({id:d.fixture.id,connected:d.gatt.connected,notifications:d.notifications,steps:d.steps,mode:d.mode}))};},
    async settle({quietMs=100,timeout=60000}={}) {
      const start=native.now();let readyAt=null;
      for(;;){
        const current=native.now();
        if(document.readyState==='complete'&&pendingFetches===0){if(readyAt===null)readyAt=current;if(current-Math.max(readyAt,lastNetworkActivity)>=quietMs)return true;}else readyAt=null;
        if(current-start>timeout)throw new Error('Page/network readiness timed out');
        await new Promise(r=>native.timeout(r,10));
      }
    },
    async until(expression,{timeout=15000,step=20}={}) {const start=native.now();while(!(0,eval)(expression)){if(native.now()-start>timeout)throw new Error('Replay wait timed out: '+expression);await advance(step);await new Promise(r=>native.timeout(r,10));}return true;},
    async to(ms){if(!Number.isFinite(ms)||ms<0||ms>scenario.duration||ms%20!==0)throw new Error('to expects a 20 ms boundary within duration');if(ms>scenarioTime&&!running)throw new Error('Call play before to');if(ms<scenarioTime)throw new Error('Cannot replay backwards; reload the page');if(virtual)await advance(ms-scenarioTime);else await this.until('__replay.time >= '+Number(ms),{timeout:Math.max(15000,ms-scenarioTime+5000)});return scenarioTime;},
  };
  load(config.scenario||{duration:1000,devices:config.devices});
})(globalThis);
