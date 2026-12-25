import {initStudio} from './studio.mjs';
import {align,fingerprint,recommendation,median,clamp} from './analysis.mjs';
import {grid,selectDrill,transferConfig} from './patterns.mjs';
import {calibrate} from './dsp.mjs';
import {saveSession,sessions,clearSessions} from './storage.mjs';
const $=id=>document.getElementById(id),set=(id,text)=>$(id).textContent=text,show=(id,visible)=>$(id).classList.toggle('hidden',!visible);
let studio=null,starting=false;
let active=null,selected=null,purpose='baseline',baseline=null,drillId=null,latestDrill=null,stored=[],saveInFlight=false;
let audio=null,clip=null,clipName='',sourceNodes=[],micStream=null,micNode=null,micSource=null,midiAccess=null,midiInputs=[],calibration=null,calibrationRun=null;
function notice(message,error=false){set('notice',message);$('notice').classList.toggle('error',error);}
function num(x,unit='ms'){return Number.isFinite(x)?(Math.abs(x)<.05?'0':x.toFixed(1))+' '+unit:'—';}
function signed(x){return Number.isFinite(x)?(x>0?'+':'')+x.toFixed(1)+' ms':'—';}
function goto(view){
 if((active||starting)&&view!=='practice'){notice('Finish the active performance before switching views.');return;}
 document.querySelectorAll('.view').forEach(x=>x.classList.toggle('hidden',x.id!==view));
 document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x.dataset.view===view));
 if(view==='history')refreshHistory();studio?.view(view);window.scrollTo({top:0,behavior:'instant'});
}
document.querySelectorAll('.nav').forEach(b=>b.addEventListener('click',()=>goto(b.dataset.view)));
document.querySelectorAll('[data-nav]').forEach(b=>b.addEventListener('click',()=>goto(b.dataset.nav)));
document.querySelector('.brand').addEventListener('click',e=>{e.preventDefault();goto('practice');});
function readConfig(){
 const raw=$('silence').value.trim();if(raw&&!/^\d+(\s*,\s*\d+)*$/.test(raw))throw Error('Enter silent bar numbers separated by commas.');
 return {bpm:+$('bpm').value,meter:+$('meter').value,bars:+$('bars').value,subdivision:+$('subdivision').value,swing:+$('swing').value,silence:raw?raw.split(',').map(Number):[],variant:$('variant').value};
}
function updatePreview(){
 if(active)return;
 set('bpmValue',$('bpm').value+' BPM');set('swingValue',$('swing').value+' : '+(100-+$('swing').value));$('swing').disabled=+$('subdivision').value!==2;
 try{const g=grid(readConfig());set('sessionStatus',g.config.bars+' bars · '+g.expected.length+' targets · '+g.config.subdivision+' count(s) per beat');renderDots(g.config.meter,-1);}
 catch(e){notice(e.message,true);}
}
for(const id of ['bpm','meter','bars','subdivision','swing','variant','silence'])$(id).addEventListener('input',updatePreview);
function configInto(c){
 for(const id of ['bpm','meter','bars','subdivision','swing','variant'])if(c[id]!=null)$(id).value=c[id];
 $('silence').value=(c.silence??[]).join(', ');updatePreview();
}
function renderDots(n,activeBeat){const node=$('beatDots');if(node.children.length!==n){node.replaceChildren(...Array.from({length:n},()=>document.createElement('i')));}Array.from(node.children).forEach((x,i)=>x.classList.toggle('active',i===activeBeat));}
async function ensureAudio(){
 if(!audio){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('Web Audio is unavailable in this browser. Use visual tapping.');audio=new C();}
 await audio.resume();return audio;
}
function cancelClicks(){for(const s of sourceNodes)try{s.stop();}catch{}sourceNodes=[];}
function scheduleClick(time,gain=.55){
 if(!clip||!audio)return;
 const s=audio.createBufferSource();s.buffer=clip;const volume=audio.createGain();volume.gain.value=gain;s.connect(volume).connect(audio.destination);s.start(time);sourceNodes.push(s);s.onended=()=>{s.disconnect();volume.disconnect();};
}
function invalidateCalibration(reason){calibration=null;$('micIsolated').checked=false;set('calStatus',reason??'Calibration must be repeated for a changed route.');}
$('clickFile').addEventListener('change',async()=>{
 const file=$('clickFile').files[0];if(!file)return;
 try{if(file.size>2_000_000)throw Error('Choose a short click file, up to 2 MB.');const ctx=await ensureAudio();const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
  if(buffer.duration>.35||buffer.duration<.005)throw Error('Use one short authorized click (5–350 ms), not a song.');
  clip=buffer;clipName=file.name;set('clickStatus','Ready: '+file.name+' · '+Math.round(buffer.duration*1000)+' ms');$('removeClick').disabled=false;
  invalidateCalibration('Click file changed. Recalibrate if using microphone.');updateMode();
 }catch(e){notice(e.message,true);$('clickFile').value='';}
});
$('removeClick').addEventListener('click',()=>{clip=null;clipName='';$('clickFile').value='';$('removeClick').disabled=true;set('clickStatus','Silent visual cues (default).');invalidateCalibration();updateMode();});
async function disconnectMic(){
 if(micNode){try{micNode.disconnect();micNode.port.close();}catch{}micNode=null;}
 if(micSource){try{micSource.disconnect();}catch{}micSource=null;}
 if(micStream){for(const track of micStream.getTracks())track.stop();micStream=null;}
 invalidateCalibration('Mic disconnected.');set('micLevel','');$('micLevel').style.width='0%';
}
function disconnectMidi(){for(const input of midiInputs)input.onmidimessage=null;midiInputs=[];if(midiAccess)midiAccess.onstatechange=null;midiAccess=null;}
async function connectMic(){
 if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode)throw Error('Microphone analysis needs a supported browser on localhost or HTTPS.');
 const ctx=await ensureAudio();
 const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
 try{
  await ctx.audioWorklet.addModule('./src/worklet.mjs');micStream=stream;micSource=ctx.createMediaStreamSource(stream);
  micNode=new AudioWorkletNode(ctx,'rhythm-onsets',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  micSource.connect(micNode).connect(ctx.destination); // worklet outputs zeros, never plays mic signal
  micNode.port.onmessage=e=>{const m=e.data;if(m.type==='level')$('micLevel').style.width=clamp(m.level*100,0,100)+'%';if(m.type==='events')for(const ev of m.events){
    const raw=ev.time*1000;
    if(calibrationRun)calibrationRun.detected.push(raw);
    if(active?.mode==='mic'){if(ev.confidence>=.15)capture(raw-(active.confidence==='mic-calibrated-provisional'?(calibration?.offsetMs??0):0),ev.confidence,'mic');else active.weakDetections++;}
  }};
  for(const track of stream.getAudioTracks())track.addEventListener('ended',()=>{invalidateCalibration('Input stopped. Reconnect and recalibrate.');if(active?.mode==='mic')active.routeLost=true;notice('Microphone input stopped.',true);});
  set('inputStatus','Connected · local analysis only');notice('Microphone enabled. Raw audio is not recorded by the analyzer. Optional Studio recording requires explicit opt-in. Precision remains unscored until calibrated.');
 }catch(e){stream.getTracks().forEach(t=>t.stop());await disconnectMic();throw e;}
}
async function connectMidi(){
 if(!navigator.requestMIDIAccess)throw Error('Web MIDI is unavailable. Use Chrome/Edge with a wired device or tap mode.');
 midiAccess=await navigator.requestMIDIAccess({sysex:false});
 const bind=()=>{for(const input of midiInputs)input.onmidimessage=null;midiInputs=[...midiAccess.inputs.values()];for(const input of midiInputs)input.onmidimessage=e=>{
  if((e.data[0]&0xf0)===0x90&&e.data[2]>0&&active?.mode==='midi')capture(eventClock(e.timeStamp),1,'midi');
 };set('inputStatus',midiInputs.length?midiInputs.length+' MIDI input(s) available.': 'No wired inputs detected. Plug in your device.');};
 midiAccess.onstatechange=bind;bind();notice('MIDI access granted. Connect a wired device and play note-on events; pitch and velocity are not stored.');
}
function updateMode(){
 const mode=$('mode').value;show('connectionRow',mode!=='tap');show('micOptions',mode==='mic');
 set('modeShort',mode.toUpperCase());set('clockFlag',clip?'Audio sample clock':'Visual clock');
 set('connect',mode==='mic'?(micStream?'Disconnect mic':'Enable microphone'):(midiAccess?'Disconnect MIDI':'Enable MIDI'));
 set('inputStatus',mode==='mic'?(micStream?'Connected · local analysis only':'Not connected.'):mode==='midi'?(midiInputs.length?midiInputs.length+' MIDI input(s) available.':'Not connected / no device.'):'');
 $('calibrate').disabled=!(mode==='mic'&&micStream&&clip)||!!calibrationRun;
}
$('mode').addEventListener('change',async()=>{await disconnectMic();disconnectMidi();updateMode();});
$('connect').addEventListener('click',async()=>{
 if(active||calibrationRun)return;
 try{if($('mode').value==='mic'){if(micStream)await disconnectMic();else await connectMic();}else{if(midiAccess)disconnectMidi();else await connectMidi();}}
 catch(e){notice('Input unavailable: '+e.message,true);}updateMode();
});
$('calibrate').addEventListener('click',async()=>{
 if(!clip||!micStream||active||calibrationRun)return;
 invalidateCalibration('Calibrating…');$('calibrate').disabled=true;$('start').disabled=true;$('configFields').disabled=true;
 const ctx=await ensureAudio(),first=ctx.currentTime+.4;
 calibrationRun={expected:Array.from({length:8},(_,i)=>(first+i*.7)*1000),detected:[]};
 notice('Loopback test: eight repetitions of your uploaded click. Keep the same output/input route and minimize other sounds.');
 calibrationRun.expected.forEach(t=>scheduleClick(t/1000,.5));
 const run=calibrationRun;
 setTimeout(()=>{
  calibrationRun=null;calibration=calibrate(run.expected,run.detected.sort((a,b)=>a-b));
  if(calibration.valid){set('calStatus','Provisional offset '+num(calibration.offsetMs)+'; spread '+num(calibration.spreadMs)+'. Confirm route & cue isolation.');notice('Calibration passed. The offset combines output/input/detector delay; it is not pure microphone latency.');}
  else{set('calStatus',calibration.reason);notice(calibration.reason,true);calibration=null;}
  $('start').disabled=false;$('configFields').disabled=false;updatePreview();updateMode();
 },Math.ceil((first+7*.7+.6-ctx.currentTime)*1000));
});
function nowClock(){return active?.audioClock&&audio?audio.currentTime*1000:performance.now();}
function eventClock(ts){
 if(!Number.isFinite(ts)||Math.abs(ts-performance.now())>10000)ts=performance.now();
 return active?.audioClock?nowClock()+(ts-performance.now()):ts;
}
function capture(clock,confidence=1,source='tap'){
 const s=active;if(!s||s.mode!==source||s.finishing)return;
 const rel=clock-s.start;if(rel < -s.grid.windowMs||rel>s.grid.duration+s.grid.windowMs||s.events.length>=512)return;
 const previous=s.events.at(-1);if(previous&&rel-previous.time<12)return;
 if(document.visibilityState!=='visible')s.hidden=true;
 s.events.push({time:rel,confidence});set('eventCount',s.events.length);
 if(s.confidence==='unscored'){set('liveFeedback','Detected');studio?.capture(s);return;}
 // Nearest event estimate is explicitly provisional; final one-to-one DP may revise.
 let closest=s.grid.expected[0];for(const e of s.grid.expected){if(Math.abs(e.time-rel)<Math.abs(closest.time-rel))closest=e;}
 set('liveFeedback',Math.abs(rel-closest.time)<=s.grid.windowMs?signed(rel-closest.time)+'*':'Extra?');studio?.capture(s);
 $('tapPad').classList.add('tapped');setTimeout(()=>$('tapPad').classList.remove('tapped'),100);
}
$('tapPad').addEventListener('pointerdown',e=>{e.preventDefault();if(active?.mode==='tap')capture(eventClock(e.timeStamp),1,'tap');});
$('tapPad').addEventListener('click',e=>{if(e.detail===0&&active?.mode==='tap')capture(eventClock(e.timeStamp),1,'tap');});
window.addEventListener('keydown',e=>{
 if(e.code!=='Space'||e.repeat||!active||active.mode!=='tap'||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
 e.preventDefault();capture(eventClock(e.timeStamp),1,'tap');
});
document.addEventListener('visibilitychange',()=>{if(active&&document.visibilityState!=='visible')active.hidden=true;});
function getConfidence(mode){
 if(mode==='mic')return calibration?.valid&&clip&&$('micIsolated').checked?'mic-calibrated-provisional':'unscored';
 return clip?(mode==='midi'?'MIDI-event; audio route uncalibrated':'tap-event; audio route uncalibrated'):(mode==='midi'?'MIDI event timestamp; visual reference':'tap event timestamp; visual reference');
}
$('start').addEventListener('click',async()=>{
 if(active||calibrationRun||saveInFlight||starting)return;
 starting=true;$('start').disabled=true;$('configFields').disabled=true;
 try{
  const g=grid(readConfig()),mode=$('mode').value;
  if(mode==='mic'&&!micStream)throw Error('Enable microphone input first.');
  if(mode==='midi'&&!midiInputs.length)throw Error('Enable MIDI and connect a wired input first.');
  if(clip||mode==='mic')await ensureAudio();
  await studio?.beforeStart();
  const musician=studio?.meta()??{performance:'practice',countInBars:1};
  const audioClock=!!(clip||mode==='mic'),zero=audioClock?audio.currentTime*1000:performance.now();
  active={grid:g,mode,audioClock,start:zero+g.barMs*musician.countInBars+120,musician,events:[],confidence:getConfidence(mode),hidden:false,weakDetections:0,routeLost:false,finishing:false,purpose,drillId,baselineId:baseline?.id??null,click:!!clip,
    calibration:mode==='mic'&&calibration?.valid?{offsetMs:calibration.offsetMs,spreadMs:calibration.spreadMs,observations:calibration.observations}:null,renderDelays:[],cueIndex:-1};
  const s=active;studio?.start(s);$('configFields').disabled=true;$('start').disabled=true;$('finish').disabled=false;$('tapPad').disabled=mode!=='tap';
  set('clockFlag',audioClock?'Audio context clock':'Visual monotonic clock');set('eventCount','0');set('liveFeedback','—');
  if(clip){for(let i=0;i<g.config.meter*musician.countInBars;i++)scheduleClick((s.start-g.barMs*musician.countInBars+i*g.beatMs)/1000,i%g.config.meter===0?.65:.45);for(const e of g.expected)scheduleClick((s.start+e.time)/1000,e.sub===0&&e.beat===0?.65:.45);}
  notice('Count in for '+musician.countInBars+' bar(s). '+(musician.performance==='mock'?'Mock performance: feedback is shown only after completion.':'Live deviation* is provisional; the final report solves one-to-one matching.'));requestAnimationFrame(frame);
 }catch(e){notice(e.message,true);$('start').disabled=false;$('configFields').disabled=false;}finally{starting=false;}
});
function frame(){
 const s=active;if(!s)return;
 const elapsed=nowClock()-s.start,g=s.grid,c=g.config;
 if(elapsed>=g.duration+g.windowMs+80){finishSession(false);return;}
 const countIn=elapsed<0;
 const pos=countIn?elapsed+g.barMs*(s.musician?.countInBars||1):elapsed;
 const bar=Math.floor(Math.max(0,pos)/g.barMs);
 const beat=Math.floor(Math.max(0,pos)%g.barMs/g.beatMs);
 const barIndex=countIn?-1:Math.min(c.bars-1,bar);
 const rest=!countIn&&c.silence.includes(barIndex+1);
 const beatFrac=(Math.max(0,pos)%g.beatMs)/g.beatMs;
 const cue=countIn?Math.floor(Math.max(0,pos)/g.beatMs):g.expected.findIndex(x=>Math.abs(x.time-elapsed)<65);
 const nearest=countIn?null:g.expected.find(x=>elapsed>=x.time&&elapsed<x.time+Math.min(95,g.beatMs/c.subdivision*.43));
 const pulse=!rest&&(countIn?beatFrac<.13:!!nearest);
 const ring=$('beatRing');ring.classList.toggle('pulse',pulse);ring.classList.toggle('rest',rest);ring.style.setProperty('--progress',rest?'0deg':(beatFrac*360)+'deg');
 set('beatLabel',countIn?'COUNT-IN':rest?'SILENT BAR':'BAR '+(barIndex+1)+' / '+c.bars);
 set('beatNum',rest?'REST':beat+1);
 set('subLabel',rest?'Wait without a cue':countIn?'Get ready':pulse?'TAP TARGET':('Count '+(c.subdivision===2?(beatFrac>=c.swing/100?'2':'1'):Math.floor(beatFrac*c.subdivision)+1)));
 renderDots(c.meter,rest?-1:beat);
 set('sessionStatus',countIn?'Count-in '+(bar+1)+' / '+(s.musician?.countInBars||1)+': prepare to perform':rest?'Rest · keep time internally':('Bar '+(barIndex+1)+' of '+c.bars+(s.musician?.performance==='mock'?'': ' · '+s.events.length+' events')));
 $('sessionProgress').querySelector('span').style.width=clamp(elapsed/g.duration*100,0,100)+'%';
 studio?.frame(s,{pulse,cue,elapsed});
 if(nearest&&cue!==s.cueIndex){s.cueIndex=cue;s.renderDelays.push(Math.max(0,elapsed-nearest.time));}
 requestAnimationFrame(frame);
}
async function finishSession(early){
 const s=active;if(!s||s.finishing)return;s.finishing=true;let elapsed=nowClock()-s.start;
 active=null;cancelClicks();$('configFields').disabled=false;$('start').disabled=true;$('finish').disabled=true;$('tapPad').disabled=true;updatePreview();updateMode();
 $('beatRing').classList.remove('pulse','rest');$('beatRing').style.setProperty('--progress','0deg');set('beatLabel','COMPLETE');set('beatNum','✓');set('subLabel','Analyzing…');
 const expected=early?s.grid.expected.filter(e=>e.time<=Math.max(-1,elapsed-s.grid.windowMs)):s.grid.expected;
 if(!expected.length){notice('Session ended before any targets; nothing saved.');$('start').disabled=false;await studio?.finish(null);return;}
 const observations=s.events.filter(e=>e.time<=elapsed).sort((a,b)=>a.time-b.time);
 const weakFraction=s.weakDetections/Math.max(1,s.events.length+s.weakDetections);const confidence=s.hidden||s.routeLost||(s.mode==='mic'&&weakFraction>.20)?'unscored':s.confidence;
 const aligned=align(expected,observations,{windowMs:s.grid.windowMs});const fp=fingerprint(aligned,confidence);const rec=recommendation(fp);
 const drill=selectDrill(rec.skill,stored.map(x=>x.drillId).filter(Boolean),s.grid.config.subdivision);
 const id=globalThis.crypto?.randomUUID?.()??String(Date.now())+'-'+Math.random().toString(16).slice(2);
 const session={schemaVersion:2,musician:s.musician,id,date:new Date().toISOString(),config:s.grid.config,mode:s.mode,clock:s.audioClock?'audio-context':'monotonic-visual',confidence,partial:early,backgrounded:s.hidden,routeLost:s.routeLost,weakDetections:s.weakDetections,purpose:s.purpose,drillId:s.drillId,baselineId:s.baselineId,clickProvided:s.click,calibration:s.calibration,expected,observations,alignment:confidence==='unscored'?null:aligned,fingerprint:fp,recommendation:rec,nextDrill:drill,visualFrameLatenessEstimate:{medianMs:median(s.renderDelays),sampleCount:s.renderDelays.length},notes:'Visual dispatch lateness is not end-to-end device latency.'};
 if(s.purpose==='baseline'&&!early&&confidence!=='unscored')baseline=session;
 selected=session;try{saveInFlight=true;await saveSession(session);notice('Session analyzed and saved locally.');await refreshHistory();}
 catch(e){notice('Session analyzed but local history could not save: '+e.message,true);}
 finally{saveInFlight=false;$('start').disabled=false;}
 try{await studio?.finish(session)}catch(e){notice('Timing saved; studio update failed: '+e.message,true)}
 displayReport(session);goto('results');set('subLabel','Report ready');
}
$('finish').addEventListener('click',()=>finishSession(true));
function make(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function stat(label,value,desc){const n=make('div',null,'stat');n.append(make('small',label),make('b',value),make('p',desc));return n;}
function metric(label,value,desc){const n=make('div',null,'metric-row');const left=make('div',label);if(desc)left.append(make('small',desc));n.append(left,make('b',value));return n;}
function svgElem(name,attributes){const el=document.createElementNS('http://www.w3.org/2000/svg',name);Object.entries(attributes).forEach(([k,v])=>el.setAttribute(k,String(v)));return el;}
function drawTimeline(session){
 const node=$('timeline');node.replaceChildren();
 if(!session.alignment){node.append(make('p','Residual chart withheld for this unscored input / backgrounded session.','muted'));return;}
 const a=session.alignment,W=700,H=220,left=44,right=690,top=20,bottom=180;
 const max=Math.max(25,Math.ceil(Math.max(...a.matched.map(x=>Math.abs(x.error)),25)/25)*25);
 const end=Math.max(1,session.expected.at(-1).time),x=t=>left+(right-left)*clamp(t/end,0,1),y=v=>top+(bottom-top)*(max-v)/(max*2);
 const svg=svgElem('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Signed deviations by expected onset'});
 for(const v of [-max,0,max]){svg.append(svgElem('line',{x1:left,x2:right,y1:y(v),y2:y(v),stroke:v===0?'#9a9eb9':'#e2e4ec','stroke-dasharray':v===0?'0':'5 4'}));const t=svgElem('text',{x:0,y:y(v)+4,fill:'#747887','font-size':'10'});t.textContent=(v>0?'+':'')+v;svg.append(t);}
 for(const m of a.matched){const dot=svgElem('circle',{cx:x(m.target.time),cy:y(m.error),r:4,fill:m.error<0?'#6755cc':'#b46e34',opacity:.88});const title=svgElem('title',{});title.textContent='Target '+Math.round(m.target.time)+' ms, error '+signed(m.error);dot.append(title);svg.append(dot);}
 for(const e of a.missed){const cx=x(e.time),cy=199;svg.append(svgElem('path',{d:'M '+(cx-4)+' '+(cy-4)+' L '+(cx+4)+' '+(cy+4)+' M '+(cx-4)+' '+(cy+4)+' L '+(cx+4)+' '+(cy-4),stroke:'#ac5149','stroke-width':1.5}));}
 const text=svgElem('text',{x:W-8,y:214,'text-anchor':'end','font-size':10,fill:'#777'});text.textContent='Practice time →';svg.append(text);node.append(svg);
}
function displayReport(session){
 selected=session;show('emptyResult',false);show('report',true);$('exportReport').disabled=false;
 const fp=session.fingerprint,a=session.alignment,c=session.config;
 set('reportMeta',c.bpm+' BPM · '+c.meter+' counts · '+c.bars+' bars · '+c.subdivision+' subdivision(s) · '+session.purpose+' · '+session.confidence+(session.partial?' · PARTIAL':'')+(session.backgrounded?' · backgrounded: timing withheld':''));
 const summary=$('summaryCards');summary.replaceChildren();
 if(a){summary.append(stat('MATCHED',a.matched.length+'/'+a.expected,'One-to-one matched targets'),stat('MEDIAN ABSOLUTE',num(fp.medianAbsoluteMs),'Lower = closer to reference'),stat('MISSED / EXTRA',a.missed.length+' / '+a.extras.length,'Timing-window exclusions'),stat('JITTER (MAD)',num(fp.jitterMs),'Robust residual spread'));}
 else{summary.append(stat('TARGETS',session.expected.length,'Planned grid events'),stat('DETECTED',session.observations.length,'Input events only'),stat('PRECISE SCORE','—','Withheld'),stat('CONFIDENCE','Low','Calibrate / keep page visible'));}
 drawTimeline(session);
 const list=$('fingerprintList');list.replaceChildren();
 if(a){
  list.append(metric('Median signed offset',signed(fp.medianSignedMs),'Negative early · positive late'),metric('Residual variability',num(fp.jitterMs),'After robust model, if enough events'));
  for(const [key,e] of Object.entries(fp.estimates??{})){
    if(key==='intercept')continue;
    const title=key==='drift'?'Tempo drift':key==='recovery'?'Post-silence shift':'Subdivision '+(+key.slice(4)+1)+' vs first';
    const desc=e.ci?'95% bar-bootstrap: '+e.ci.map(v=>v.toFixed(1)).join(' to ')+(key==='drift'?' ms/s':' ms')+(e.stable?' · stable direction':' · uncertain direction'):'Provisional · not enough reliable bars for interval';
    list.append(metric(title,num(e.value,key==='drift'?'ms/s':'ms'),desc));
  }
  list.append(make('p',fp.advice,'muted'));
 }else list.append(make('p',fp.advice,'muted'));
 set('skillName',session.recommendation.skill==='steady'?'Build a steady baseline':session.recommendation.skill.charAt(0).toUpperCase()+session.recommendation.skill.slice(1)+' focus');
 set('skillReason',session.recommendation.reason);set('drillName',session.nextDrill.name);set('drillMeta',session.nextDrill.bars+' bars · '+session.nextDrill.subdivision+' subdivision(s) · visual drill '+session.nextDrill.id);
 $('loadDrill').disabled=session.confidence==='unscored';$('loadTransfer').disabled=!baseline||session.partial||!session.alignment;
 let transfer='An unseen grid uses the same tempo and subdivisions but a different count arrangement. Compare only compatible complete sessions. Different grids can change difficulty; no causal claim.';
 if(session.purpose==='transfer'){
  const b=stored.find(x=>x.id===session.baselineId)||(baseline?.id===session.baselineId?baseline:null);
  if(b&&b.alignment&&a&&!b.partial&&!session.partial&&b.config.bpm===c.bpm&&b.config.subdivision===c.subdivision&&b.config.meter===c.meter&&b.config.swing===c.swing&&b.config.bars===c.bars&&b.mode===session.mode&&b.confidence===session.confidence){
   transfer='Baseline median error '+num(b.fingerprint.medianAbsoluteMs)+' → transfer '+num(fp.medianAbsoluteMs)+'. Counts: '+b.expected.length+' → '+session.expected.length+'. '+(b.expected.length===session.expected.length?'Equal target count and matched settings; pattern differs.':'Unequal target count; difficulty may differ.')+' Descriptive only, not proof of improved learning.';
  }else transfer='No comparable complete scored baseline found for this transfer check.';
 }
 set('transferText',transfer);studio?.report(session,stored);
}
$('loadDrill').addEventListener('click',()=>{
 if(!selected||!selected.alignment)return;studio?.resetExercise();const d=selected.nextDrill;
 if(selected.purpose==='baseline'&&!selected.partial)baseline=selected;
 latestDrill=d;purpose='drill';drillId=d.id;
 configInto({...selected.config,subdivision:d.subdivision,bars:d.bars,swing:d.swing,variant:d.variant,silence:d.silence});
 set('purposeTag','Drill '+d.id);notice('Targeted visual drill loaded: '+d.name+'. Start a new session.');goto('practice');
});
$('loadTransfer').addEventListener('click',()=>{
 if(!baseline)return;studio?.resetExercise();purpose='transfer';drillId=null;configInto(transferConfig(baseline.config));
 set('purposeTag','Unseen transfer');notice('Transfer grid loaded at baseline tempo and subdivision. Different count targets; compare descriptively.');goto('practice');
});
$('newBaseline').addEventListener('click',()=>{if(active)return;studio?.resetExercise();purpose='baseline';drillId=null;set('purposeTag','Baseline');notice('New baseline ready. Change settings as desired.');});
$('pairedBaseline').addEventListener('click',()=>{if(active)return;studio?.resetExercise();purpose='baseline';drillId=null;configInto({...readConfig(),variant:'skip-first'});set('purposeTag','Matched baseline');notice('Matched protocol: baseline skips the first beat of each bar; unseen transfer skips the last. Same target count and settings.');});
function download(name,data){
 const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('exportReport').addEventListener('click',()=>{if(selected)download('RhythmDNA-'+selected.id+'.json',selected);});
$('exportAll').addEventListener('click',async()=>{try{download('RhythmDNA-session-journal.json',{schemaVersion:1,sessions:await sessions(Number.MAX_SAFE_INTEGER)});}catch(e){set('historyStatus','Export failed: '+e.message);}});
$('clearHistory').addEventListener('click',async()=>{
 if(active){set('historyStatus','Finish the current session first.');return;}
 if(!confirm('Delete all locally saved RhythmDNA sessions? This cannot be undone.'))return;
 try{await clearSessions();stored=[];selected=null;baseline=null;purpose='baseline';drillId=null;set('purposeTag','Baseline');show('report',false);show('emptyResult',true);$('exportReport').disabled=true;await refreshHistory();}catch(e){set('historyStatus','Delete failed: '+e.message);}
});
async function refreshHistory(){
 try{stored=await sessions();if(!baseline)baseline=stored.find(x=>x.purpose==='baseline'&&!x.partial&&x.alignment)??null;
 const node=$('historyList');node.replaceChildren();set('historyStatus',stored.length?stored.length+' saved session(s) shown, newest first (up to 100).':'No sessions saved yet.');
 for(const s of stored){
  const item=make('div',null,'history-row'),left=make('div');left.append(make('b',(s.musician?.title||s.purpose)+' · '+s.config.bpm+' BPM'),make('small',new Date(s.date).toLocaleString()+' · '+s.mode+(s.partial?' · partial':'')));
  const mid=make('div',null,'history-metric');mid.append(make('b',s.alignment?num(s.fingerprint.medianAbsoluteMs):'Unscored'),make('small',s.alignment?'Median absolute error':'Timing withheld'));
  const b=make('button','Open report','secondary');b.addEventListener('click',()=>{displayReport(s);goto('results');});item.append(left,mid,b);node.append(item);
 }
 }catch(e){set('historyStatus','Local storage unavailable: '+e.message);}
}
window.addEventListener('pagehide',()=>{cancelClicks();disconnectMic();disconnectMidi();try{audio?.close();}catch{}});
if('serviceWorker'in navigator&&location.protocol.startsWith('http')){
 const registerOffline=async()=>{for(let i=0;i<5;i++){try{await navigator.serviceWorker.register('./sw.js?v=musician-2');return;}catch{await new Promise(r=>setTimeout(r,300*(i+1)));}}};
 registerOffline();
}
updatePreview();updateMode();
studio=initStudio({
 active:()=>!!active,config:()=>grid(readConfig()).config,history:()=>stored,
 loadConfig:(c,p='drill',d=null)=>{purpose=p;drillId=d;configInto(c);set('purposeTag',p==='baseline'?'Baseline':p==='transfer'?'Unseen transfer':'Musician drill');},
 goto,notice,start:()=>$('start').click(),finish:()=>$('finish').click(),
 setMode:mode=>{$('mode').value=mode;$('mode').dispatchEvent(new Event('change'))}
});
refreshHistory();
