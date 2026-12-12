/* Private recordings are read at runtime. Only sensor fields are retained; metadata,
 * participant names, device names, source paths and free-text events are discarded. */
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export function parseCSV(text) {
  text=text.replace(/^\uFEFF/,'');
  const rows=[]; let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++) { const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(!quoted&&(c===','||c==='\n')){row.push(cell.replace(/\r$/,''));cell='';if(c==='\n'){if(row.some(Boolean)&&!row[0].startsWith('#'))rows.push(row);row=[];}}
    else cell+=c;
  }
  if(quoted)throw new Error('Unclosed CSV quote');
  if(cell||row.length){row.push(cell.replace(/\r$/,''));if(!row[0].startsWith('#'))rows.push(row);}
  const headers=rows.shift()?.map(x=>x.replace(/^\uFEFF/,'').trim())||[];
  return rows.map(row=>Object.fromEntries(headers.map((h,i)=>[h,row[i]??''])));
}
function number(row,keys) { for(const k of keys)if(row[k]!==''&&row[k]!=null&&Number.isFinite(Number(row[k])))return Number(row[k]);return undefined; }
const axes=['x','y','z'];
function vector(row,type) {
  const v={};for(const axis of type==='quat'?['w',...axes]:axes) {
    const A=axis.toUpperCase();
    const keys=type==='acc'?[`acc${A}`,`acc_${axis}_g`,`a${axis}_g`,`a${axis}_G`,`acc_${axis}`,`a${axis}`]:type==='gyro'?[`gyro${A}`,`gyro_${axis}_dps`,`g${axis}_dps`,`gyro_${axis}`,`g${axis}`]:[`quat${A}`,`quat_${axis}`,`q${axis}`];
    v[axis]=number(row,keys);
  }
  return Object.values(v).every(Number.isFinite)?v:undefined;
}
function decodeRow(row,format,options) {
  const id=row.device_id??row.device??row.dev??row.player??row.foot??0;
  let t=number(row,format==='sdk'?['timestamp']:['elapsed_ms','t_ms','t','time_ms','time_s','device_time_ms']);
  if(t===undefined)return null;
  if(format==='sdk'||row.time_s!=null)t*=1000;
  const f={t};for(const type of ['acc','gyro','quat']){const v=vector(row,type);if(v)f[type]=v;}
  let press=Array.from({length:6},(_,i)=>number(row,[`press_${i+1}_adc`,`press_${i}`,`p${i+1}`]));
  if(format==='sdk') {
    const pressureN=Array.from({length:6},(_,i)=>number(row,[`press${i+1}`]));
    if(pressureN.every(Number.isFinite)&&options.pressureToADC)press=pressureN.map(options.pressureToADC);
    // N cannot be relabelled as ADC counts; no unverified inverse calibration is applied.
  }
  if(press.every(Number.isFinite))f.press=press;
  return Object.keys(f).length>1?{id,f}:null;
}
function objects(columns,rows) {return rows.map(row=>Object.fromEntries(columns.map((k,i)=>[k,row[i]])));}
export function adaptRecording(data,{format='auto',device,kind,pressureToADC,offsetMs=0}={}) {
  let rows=[],mode=format,steps=[],limitations=[];
  if(typeof data==='string') {
    rows=parseCSV(data);
    if(mode==='auto')mode=rows[0]?.accX!=null?'sdk':rows[0]?.press_1_adc!=null?'lab':rows[0]?.stream!=null?'hurdle-csv':'flat-csv';
    if(mode==='hurdle-csv') {
      const streams={};for(const r of rows){if(!streams[r.stream])streams[r.stream]=[];streams[r.stream].push([+r.t_ms,...Object.keys(r).filter(k=>/^v\d+$/.test(k)).map(k=>r[k]===''?null:Number(r[k]))]);}
      data={streams};mode='hurdle';
    }
  }
  if(typeof data==='object') {
    if(data.sessions||data.runs||Array.isArray(data))throw new Error('Select one session/run before replay; collections have separate clocks');
    if(data.streams)mode='hurdle';
    else if(data.samples?.L||data.samples?.R){mode='boxing';rows=['L','R'].flatMap(hand=>objects(data.samples.columns,data.samples[hand]||[]).map(r=>({...r,device:hand})));}
    else if(Array.isArray(data.samples)&&data.sampleColumns){mode='sports';rows=objects(data.sampleColumns,data.samples);}
    else if(mode!=='hurdle')throw new Error('Unsupported JSON recording. Expected sports sampleColumns, boxing samples.columns or hurdle streams');
  }
  const frames={};const ids=new Map();
  const idFor=id=>{const key=String(id);if(!ids.has(key))ids.set(key,ids.size);return ids.get(key);};
  const add=(id,f)=>{const key=idFor(id);(frames[key]??=[]).push(f);};
  if(mode==='hurdle') {
    // Merge streams by device timestamp + serial + packet index, not host receive time:
    // four samples in one BLE notification can have identical host arrival times.
    const groups=new Map();
    for(const field of ['acc','gyro','quat','press'])for(const row of data.streams[field]||[]){
      const size=field==='quat'?4:field==='press'?6:3;
      const [t,id,...rest]=row,ts=rest[size],serial=rest[size+1],packet=rest[size+2];
      const key=JSON.stringify([id,ts??t,serial??null,packet??null]);
      if(!groups.has(key))groups.set(key,{id,f:{t:ts??t}});const g=groups.get(key);
      g.f[field]=field==='press'?rest.slice(0,6):Object.fromEntries((field==='quat'?['w','x','y','z']:axes).map((a,i)=>[a,rest[i]]));
    }
    for(const {id,f} of groups.values())add(id,f);
    limitations.push('Hurdle gait streams use a different arrival clock; this adapter replays IMU/pressure only.');
  } else for(const row of rows){const r=decodeRow(row,mode,{pressureToADC});if(r)add(mode==='sdk'?(device??r.id):r.id,r.f);}
  if(!Object.keys(frames).length)throw new Error('No recognized sensor samples in recording');
  const start=Math.min(...Object.values(frames).map(rows=>rows.reduce((m,f)=>Math.min(m,f.t),Infinity)));
  let end=0;
  for(const list of Object.values(frames)){list.sort((a,b)=>a.t-b.t);for(const f of list){f.t=f.t-start+offsetMs;end=Math.max(end,f.t);}}
  const fields=[...new Set(Object.values(frames).flatMap(list=>list.flatMap(f=>Object.keys(f).filter(k=>k!=='t'))))];
  if(mode==='sdk'&&!pressureToADC)limitations.push('SDK sample-data pressure is N, not ADC. Pressure omitted; provide pressureToADC with verified calibration to replay it.');
  if(!fields.includes('quat'))limitations.push('No recorded quaternion: orientation packets use identity. Do not gate orientation consumers with this recording.');
  if(!fields.includes('acc'))limitations.push('No recorded acceleration: packets use stationary gravity. Do not gate acceleration consumers with this recording.');
  if(!fields.includes('gyro'))limitations.push('No recorded gyro: packets use zero angular velocity. Do not gate gyro consumers with this recording.');
  if(!fields.includes('press'))limitations.push('No raw pressure: packets use zero pressure. Do not gate pressure consumers with this recording.');
  limitations.push('Samples are held to the next sample and resampled to the selected wire rate. Original packet loss and timestamps are not reproduced.');
  return {duration:Math.max(20,Math.ceil((end+20)/20)*20),devices:Object.keys(frames).map(id=>({id:Number(id),kind:kind||(mode==='lab'||mode==='sdk'?'insole':'core'),model:'CR-3',side:Number(id)%2?'right':'left'})),timeline:[],frames,steps,recording:{format:mode,fields,limitations}};
}
export async function readRecording(path,options={}) {
  if((await stat(path)).isDirectory())return readDataset(path,options);
  const text=await readFile(path,'utf8');return adaptRecording(/^\s*[\[{]/.test(text)?JSON.parse(text):text,options);
}

// The dataset's sync offsets align the pair before selecting a common replay origin.
export async function readDataset(directory,options={}) {
  const [left,right,trial]=await Promise.all([readFile(join(directory,'sensor-left.csv'),'utf8'),readFile(join(directory,'sensor-right.csv'),'utf8'),readFile(join(directory,'trial.json'),'utf8').then(JSON.parse)]);
  const sync=trial.sync;if(!Number.isFinite(sync?.tZeroUnix)||!Number.isFinite(sync?.rightOffsetMs))throw new Error('Dataset trial.sync needs tZeroUnix and rightOffsetMs; do not guess alignment');
  const fields=['timestamp','device_id','accX','accY','accZ','gyroX','gyroY','gyroZ','quatW','quatX','quatY','quatZ','press1','press2','press3','press4','press5','press6'];
  const rows=[left,right].flatMap((text,id)=>parseCSV(text).map(r=>({...r,device_id:id,timestamp:Number(r.timestamp)-sync.tZeroUnix-(id?sync.rightOffsetMs/1000:0)})));
  const csv=[fields.join(','),...rows.map(r=>fields.map(f=>r[f]??'').join(','))].join('\n');
  const result=adaptRecording(csv,{...options,format:'sdk'});
  result.recording.alignment='trial.sync: rightOffsetMs applied; both devices share normalized origin';return result;
}
