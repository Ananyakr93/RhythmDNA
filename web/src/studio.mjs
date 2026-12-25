import {instruments,musicianDrills,assessmentConfig,makePlan,sameExerciseTrend,normalizeFeel,mistakeGroups} from './musician.mjs';
import {studioGet,studioPut,studioList,studioRemove,studioClear} from './studio-storage.mjs';
import {detectOnsets,estimateTempo,analyzePerformance,compareTracks,compareAttempts,liveTempo} from './studio-dsp.mjs';

const $=x=>document.getElementById(x),text=(x,v)=>$(x).textContent=v, val=x=>$(x).value;
const el=(tag,content,cls)=>{const n=document.createElement(tag);if(content!=null)n.textContent=content;if(cls)n.className=cls;return n};
const button=(label,fn,cls='secondary')=>{const n=el('button',label,cls);n.type='button';n.addEventListener('click',fn);return n};
const fmt=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'—';
const uuid=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(16).slice(2);
const num=(id,lo,hi,d=0)=>{const n=+val(id);return Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):d};
function dl(blob,name){const u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
function jsonDL(data,name){dl(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),name)}
function row(label,desc,actions=[]){const n=el('div',null,'rd-item'),body=el('div'),a=el('div',null,'rd-actions');body.append(el('b',label));if(desc)body.append(el('small',desc));a.append(...actions);n.append(body,a);return n}
function safeValue(x,limit=100){return String(x||'').trim().slice(0,limit)}
function today(){const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')}
const DEFAULT={instrument:'Other',level:'Beginner',goal:'steady',theme:'light',cue:'normal',detail:'beginner',haptics:false};
export function initStudio(api){
 let prefs={...DEFAULT},exercises=[],audioItems=[],setlist={id:'setlist',name:'My rehearsal',items:[],mode:'rehearsal'},daily=null,loaded=null,setIndex=-1,selection=null,objectURL=null,loop=false,loopTimer=null,rec=null,recStream=null,recTimer=null,lastOnsets=null,lastAudioReport=null,lastComparison=null,lastEnsemble=null,recordingForSession=false,runBusy=false,lastPulse=-1,liveResult=null;
 let toastTimer;
 const safe=fn=>async(...args)=>{try{await fn(...args)}catch(e){text('rdPrivacyStatus','Local action failed: '+e.message);api.notice('Studio: '+e.message,true);text('rdToast',e.message);$('rdToast').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('rdToast').classList.add('hidden'),4500)}};
 const on=(id,event,fn)=>$(id).addEventListener(event,safe(fn));
 async function persistPrefs(){await studioPut({id:'prefs',...prefs});applyPrefs()}
 function applyPrefs(){
  for(const [id,value] of Object.entries({rdInstrument:prefs.instrument,rdLevel:prefs.level,rdGoal:prefs.goal,rdTheme:prefs.theme,rdCue:prefs.cue,rdDetail:prefs.detail}))$(id).value=value;
  $('rdHaptics').checked=!!prefs.haptics;$('rdHaptics').disabled=typeof navigator.vibrate!=='function';
  text('rdHapticStatus',typeof navigator.vibrate==='function'?'Supported by this browser. Timing is approximate, not calibrated.':'This browser does not provide vibration. Visual cues remain available.');
  document.documentElement.classList.toggle('rd-dark',prefs.theme==='dark');
  for(const v of ['large','reduced','contrast'])document.documentElement.classList.toggle('rd-cue-'+v,prefs.cue===v);
  document.documentElement.classList.toggle('rd-advanced-hidden',prefs.detail!=='advanced');
  text('rdToggleAnalytics',prefs.detail==='advanced'?'Beginner summary':'Advanced details');
 }
 function canLoad(){if(api.active())throw Error('Finish the active session first')}
 function choose(config,metadata={},purpose='drill',drillId=null){
  canLoad();loaded={...metadata};api.loadConfig(config,purpose,drillId);
  text('rdPracticeLabel',metadata.title||'Your timing workspace');text('rdPracticeHint',metadata.description||'Follow your own reference and capture the timing.');
  api.goto('practice');
 }
 function freshDaily(){return {id:'daily',day:today(),plan:makePlan(prefs,api.history()),done:{}}}
 async function buildPlan(reset=false){
  if(reset||!daily||daily.day!==today())daily=freshDaily();
  await studioPut(daily);renderPlan()
 }
 function renderPlan(){
  const list=$('rdPlanList');list.replaceChildren();if(!daily)return;
  text('rdPlanReason',daily.plan.reason+' Focus: '+daily.plan.skill+'.');
  for(const step of daily.plan.steps){
   const done=daily.done[step.id],r=row((done?'✓ ':'')+step.name,step.description+' · '+step.config.bpm+' BPM, '+step.config.bars+' bars',[button(done?'Repeat':'Load exercise',()=>choose(step.config,{title:step.name,description:step.description,exerciseId:'daily-'+step.id,dailyStep:step.id,dailyDay:daily.day},step.id==='focus'?'baseline':step.id==='transfer'?'transfer':'drill',step.drillId))]);
   if(done)r.classList.add('rd-done');list.append(r)
  }
  const a=api.history().find(s=>s.musician?.assessment&&!s.partial);
  text('rdAssessmentStatus',a?(a.alignment?'Last scored assessment: '+new Date(a.date).toLocaleDateString()+'; plan uses actual recorded timing.':'Last assessment unscored; use a calibrated route or tap mode.'):'No complete assessment yet.');
 }
 function renderDrills(){
  const list=$('rdDrillList');list.replaceChildren();for(const d of musicianDrills.filter(x=>val('rdDrillInstrument')==='All'||x.instrument===val('rdDrillInstrument'))){
   list.append(row(d.instrument+' · '+d.name,d.description+' '+d.config.bpm+' BPM; '+d.config.bars+' bars.',[button('Load',()=>choose(d.config,{title:d.name,description:d.description,exerciseId:d.id},'drill',d.id)),button('Add to set',safe(()=>addSet(d.name,d.config,d.id)))]))
  }
 }
 function renderExercises(){
  const list=$('rdExerciseList');list.replaceChildren();const q=val('rdExerciseFilter').toLowerCase();
  const rows=exercises.filter(x=>(x.name+' '+x.group).toLowerCase().includes(q));
  if(!rows.length)list.append(el('p','No matching saved exercises.','muted'));
  for(const e of rows)list.append(row(e.name,e.group+' · '+e.config.bpm+' BPM · '+e.config.bars+' bars',[button('Load',()=>{ $('rdExerciseName').value=e.name;$('rdExerciseGroup').value=e.group;choose(e.config,{title:e.name,description:e.group,exerciseId:e.id})}),button('Add to set',safe(()=>addSet(e.name,e.config,e.id))),button('Delete',safe(async()=>{if(confirm('Delete saved exercise "'+e.name+'"? Existing timing history stays.')){await studioRemove(e.id);exercises=exercises.filter(x=>x.id!==e.id);renderExercises()}}),'danger')]));
 }
 async function addSet(name,config,exerciseId=''){
  setlist.name=safeValue(val('rdSetName'))||setlist.name;setlist.items.push({id:uuid(),name,config,exerciseId});await studioPut(setlist);renderSet();
 }
 function renderSet(){
  $('rdSetName').value=setlist.name;$('rdSetMode').value=setlist.mode;
  const list=$('rdSetList');list.replaceChildren();text('rdSetStatus',setlist.items.length?setlist.items.length+' sections · '+setlist.mode:'No setlist exercises yet.');
  setlist.items.forEach((e,i)=>list.append(row((i+1)+'. '+e.name,e.config.bpm+' BPM · '+e.config.bars+' bars',[button('↑',safe(async()=>{if(i>0){[setlist.items[i-1],setlist.items[i]]=[setlist.items[i],setlist.items[i-1]];await studioPut(setlist);renderSet()}})),button('↓',safe(async()=>{if(i<setlist.items.length-1){[setlist.items[i+1],setlist.items[i]]=[setlist.items[i],setlist.items[i+1]];await studioPut(setlist);renderSet()}})),button('Remove',safe(async()=>{setlist.items.splice(i,1);await studioPut(setlist);renderSet()}),'danger')])));
 }
 function loadSet(index){const e=setlist.items[index];if(!e){text('rdSetStatus','Setlist finished. Review reports in Session journal.');return}setIndex=index;$('rdPerformance').value=setlist.mode;choose(e.config,{title:e.name,description:setlist.name+' · section '+(index+1)+' of '+setlist.items.length,exerciseId:e.exerciseId||e.id,setlistIndex:index,setlistItemId:e.id,setlistName:setlist.name},'drill')}
 on('rdSaveProfile','click',async()=>{prefs.instrument=val('rdInstrument');prefs.level=val('rdLevel');prefs.goal=val('rdGoal');await persistPrefs();$('rdDrillInstrument').value=prefs.instrument;renderDrills();await buildPlan(true);text('rdProfileStatus','Profile saved locally. Plan updated.');});
 on('rdGoCoach','click',()=>api.goto('coach'));
 on('rdAssessment','click',()=>{ $('rdPerformance').value='practice';choose(assessmentConfig(),{title:'60-second assessment',description:'48 BPM, 12 four-beat bars; one minute after the count-in.',assessment:true,exerciseId:'assessment'},'baseline')});
 on('rdReplan','click',()=>buildPlan(true));
 on('rdDrillInstrument','change',renderDrills);
 on('rdSaveExercise','click',async()=>{const name=safeValue(val('rdExerciseName')),group=safeValue(val('rdExerciseGroup'))||'Custom';if(!name)throw Error('Enter an exercise title');const item={id:'exercise-'+uuid(),name,group,config:api.config(),date:new Date().toISOString()};await studioPut(item);exercises.push(item);$('rdExerciseName').value='';renderExercises()});
 on('rdUpdateExercise','click',async()=>{const e=exercises.find(x=>x.id===loaded?.exerciseId);if(!e)throw Error('Load a saved exercise first, change its settings, then return here');e.name=safeValue(val('rdExerciseName'))||e.name;e.group=safeValue(val('rdExerciseGroup'))||e.group;e.config=api.config();await studioPut(e);renderExercises()});
 on('rdExerciseFilter','input',renderExercises);
 on('rdSetAdd','click',async()=>{const title=safeValue(val('rdSetTitle'))||loaded?.title||'Practice section';await addSet(title,api.config(),loaded?.exerciseId||'');$('rdSetTitle').value=''});
 on('rdSetName','change',async()=>{setlist.name=safeValue(val('rdSetName'))||'My rehearsal';await studioPut(setlist)});
 on('rdSetMode','change',async()=>{setlist.mode=val('rdSetMode');await studioPut(setlist);renderSet()});
 on('rdSetStart','click',()=>{if(!setlist.items.length)throw Error('Add at least one exercise to the setlist');loadSet(0)});
 on('rdNextSet','click',()=>loadSet(setIndex+1));
 on('rdSaveSetup','click',async()=>{prefs.theme=val('rdTheme');prefs.cue=val('rdCue');prefs.detail=val('rdDetail');prefs.haptics=$('rdHaptics').checked&&!$('rdHaptics').disabled;await persistPrefs();text('rdPrivacyStatus','Preferences saved on this browser.');});
 on('rdWizardGo','click',()=>{const mode=val('rdWizardMode');if(mode!=='tap'&&!$('rdWizardConsent').checked){text('rdWizardStatus','Review the privacy statement before opening hardware setup.');return}canLoad();api.setMode(mode);api.goto('practice');api.notice(mode==='tap'?'Tap setup ready.':'Input selected. Use the explicit Enable button to request browser permission. Calibrate mic before scoring.');});
 on('rdToggleAnalytics','click',async()=>{prefs.detail=prefs.detail==='advanced'?'beginner':'advanced';await persistPrefs()});
 on('rdGlance','click',()=>{const yes=document.documentElement.classList.toggle('rd-glance');text('rdGlance',yes?'Exit glance mode':'Glance mode')});
 window.addEventListener('keydown',e=>{if(e.repeat||['INPUT','SELECT','TEXTAREA','BUTTON'].includes(e.target?.tagName)||$('practice').classList.contains('hidden'))return;if(e.code==='Enter'&&!api.active()){e.preventDefault();api.start()}if(e.code==='Escape'&&api.active()){e.preventDefault();api.finish()}if(e.key.toLowerCase()==='g')$('rdGlance').click()});


 // Audio stays in memory or local IndexedDB; no upload.
 const player=$('rdAudioPlayer');
 function audioStatus(message){text('rdAudioStatus',message)}
 function openAudio(item){if(!item?.blob)throw Error('No local audio bytes');player.pause();if(objectURL)URL.revokeObjectURL(objectURL);objectURL=URL.createObjectURL(item.blob);player.src=objectURL;selection={...item,annotations:[...(item.annotations||[])]};lastOnsets=item.detection||null;lastAudioReport=item.report||null;lastComparison=null;lastEnsemble=null;stopLoop();$('rdAudioName').value=item.name||'My attempt';$('rdAudioSave').disabled=false;$('rdAnalyze').disabled=false;$('rdStudioReportExport').disabled=!item.report;renderAnnotations();audioStatus('Opened locally: '+(item.name||'attempt')+' ('+Math.round(item.blob.size/1024)+' KB). Nothing uploaded.');if(lastAudioReport)renderAudioReport(lastAudioReport,lastOnsets);else{$('rdAudioReport').replaceChildren(el('p','Run analysis with a reference or estimate the pulse.'));$('rdTempoChart').replaceChildren();$('rdAudioMistakes').replaceChildren()}}
 async function refreshAudio(){
  audioItems=await studioList('audio-');audioItems.sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  for(const id of ['rdSavedAudio','rdCompareA','rdCompareB','rdEnsembleReference']){
   const n=$(id),old=n.value;n.replaceChildren(new Option('Choose saved attempt',''));for(const e of audioItems)n.append(new Option(e.name,e.id));if(audioItems.some(x=>x.id===old))n.value=old;
  }
  const tracks=$('rdEnsembleList');tracks.replaceChildren();
  for(const e of audioItems){const n=el('div',null,'rd-track'),c=el('input'),l=el('label',e.name),offset=el('input');c.type='checkbox';c.dataset.track=e.id;offset.type='number';offset.min='-5000';offset.max='5000';offset.value='0';offset.title='Offset ms (subtract positive delay)';offset.dataset.offset=e.id;n.append(c,l,offset);tracks.append(n)}
 }
 async function saveSelection(){
  if(!selection)throw Error('Open audio first');
  selection.id=selection.id||'audio-'+uuid();selection.name=safeValue(val('rdAudioName'))||'My attempt';selection.date=selection.date||new Date().toISOString();selection.report=lastAudioReport;selection.detection=lastOnsets;await studioPut(selection);await refreshAudio();$('rdSavedAudio').value=selection.id;audioStatus('Saved privately: '+selection.name);
 }
 async function persistAnnotations(){if(selection?.id){await studioPut(selection);await refreshAudio()}}
 function renderAnnotations(){const list=$('rdAnnotations');list.replaceChildren();if(!selection)return;for(const [i,a] of selection.annotations.entries())list.append(row(fmt(a.time,2)+' s',a.label,[button('Jump',()=>{player.currentTime=a.time}),button('Remove',safe(async()=>{selection.annotations.splice(i,1);renderAnnotations();await persistAnnotations()}),'danger')]))}
 on('rdAudioFile','change',()=>{const f=$('rdAudioFile').files[0];if(!f)return;if(f.size>50*1024*1024)throw Error('Choose an audio file under 50 MB');openAudio({name:f.name,blob:f,date:new Date().toISOString(),annotations:[]});$('rdAudioFile').value=''});
 on('rdAudioSave','click',saveSelection);
 on('rdAudioLoad','click',()=>{const e=audioItems.find(x=>x.id===val('rdSavedAudio'));if(!e)throw Error('Choose a saved attempt');openAudio(e)});
 on('rdAudioExport','click',()=>{const e=audioItems.find(x=>x.id===val('rdSavedAudio'))||selection;if(!e?.blob)throw Error('Choose an audio attempt');let ext=e.blob.type.includes('webm')?'.webm':e.blob.type.includes('wav')?'.wav':e.blob.type.includes('mpeg')?'.mp3':e.blob.type.includes('ogg')?'.ogg':'.audio';dl(e.blob,e.name.replace(/[<>:"/\\|?*]/g,'_')+(e.name.toLowerCase().endsWith(ext)?'':ext))});
 on('rdAudioDelete','click',async()=>{const e=audioItems.find(x=>x.id===val('rdSavedAudio'));if(!e)throw Error('Choose a saved attempt');if(!confirm('Delete locally stored "'+e.name+'", its audio and annotations?'))return;await studioRemove(e.id);if(selection?.id===e.id)clearPlayer();await refreshAudio();audioStatus('Saved attempt deleted. Exported copies, if any, remain.')});
 function clearPlayer(){player.pause();player.removeAttribute('src');player.load();if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null;selection=null;lastOnsets=null;lastAudioReport=null;stopLoop();$('rdAudioSave').disabled=true;$('rdAnalyze').disabled=true;$('rdStudioReportExport').disabled=true;$('rdAnnotations').replaceChildren();$('rdAudioReport').replaceChildren();$('rdAudioMistakes').replaceChildren();$('rdTempoChart').replaceChildren()}
 function stopLoop(){loop=false;clearInterval(loopTimer);loopTimer=null;text('rdLoop','Start loop')}
 function checkLoop(){if(loop&&player.currentTime>=+val('rdLoopEnd')&&!player.seeking)player.currentTime=+val('rdLoopStart')}
 on('rdLoop','click',async()=>{if(!selection)throw Error('Open an audio attempt');if(loop){stopLoop();player.pause();return}const a=num('rdLoopStart',0,10000),b=num('rdLoopEnd',0,10000);if(!(a<b)||!Number.isFinite(player.duration)||b>player.duration+.02)throw Error('Set a valid loop inside the recording');loop=true;player.currentTime=a;loopTimer=setInterval(checkLoop,30);try{await player.play();text('rdLoop','Stop loop')}catch(e){stopLoop();throw e}});
 player.addEventListener('timeupdate',checkLoop);
 player.addEventListener('ended',()=>{if(loop){player.currentTime=+val('rdLoopStart');player.play().catch(()=>stopLoop())}});
 on('rdAddAnnotation','click',async()=>{if(!selection)throw Error('Open audio first');const label=safeValue(val('rdAnnotation'),200);if(!label)throw Error('Enter an annotation');selection.annotations.push({time:player.currentTime||0,label});selection.annotations.sort((a,b)=>a.time-b.time);$('rdAnnotation').value='';renderAnnotations();await persistAnnotations()});
 async function recordStart(forSession=false){
  if(rec||recStream)throw Error('A recording is already active');
  if(!forSession&&!$('rdRecordConsent').checked)throw Error('Check the recording consent box first');
  if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)throw Error('Local recording is unavailable in this browser');
  recStream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
  try{rec=new MediaRecorder(recStream);const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec._chunks=chunks;rec.start();recordingForSession=forSession;recTimer=setTimeout(()=>recordStop().then(blob=>finishRecorded(blob,forSession)).catch(e=>audioStatus(e.message)),180000);$('rdRecord').disabled=true;$('rdRecordStop').disabled=false;audioStatus('Recording locally (up to 3 minutes).');text('rdRecordingStatus','Local recording active.');}
  catch(e){recStream.getTracks().forEach(t=>t.stop());recStream=null;rec=null;throw e}
 }
 async function recordStop(){
  if(!rec)return null;const r=rec,stream=recStream;clearTimeout(recTimer);rec=null;recStream=null;
  try{return await new Promise((resolve,reject)=>{r.onstop=()=>resolve(new Blob(r._chunks,{type:r.mimeType||'audio/webm'}));r.onerror=e=>reject(e.error||Error('Recording failed'));if(r.state==='inactive')resolve(new Blob(r._chunks,{type:r.mimeType||'audio/webm'}));else r.stop()})}
  finally{stream?.getTracks().forEach(t=>t.stop());$('rdRecord').disabled=false;$('rdRecordStop').disabled=true;text('rdRecordingStatus','Recording stopped.')}
 }
 async function finishRecorded(blob,save=false,session=null){
  if(!blob?.size)return;const name=session?.musician?.title||('Recording '+new Date().toLocaleString());
  openAudio({name,blob,date:new Date().toISOString(),annotations:[],sessionId:session?.id||null});
  if(save){await saveSelection();text('rdRecordingStatus','Recording saved in Studio.')}
  else audioStatus('Recording ready to review. Save explicitly if desired.');
 }
 on('rdRecord','click',()=>recordStart(false));on('rdRecordStop','click',async()=>{const was=recordingForSession;await finishRecorded(await recordStop(),was)});
 window.addEventListener('pagehide',()=>{stopLoop();clearTimeout(recTimer);if(rec&&rec.state!=='inactive')try{rec.stop()}catch{}recStream?.getTracks().forEach(t=>t.stop());if(objectURL)URL.revokeObjectURL(objectURL)});
 async function decoded(item){
  if(item.detection)return item.detection;
  if(!item.blob||item.blob.size>50*1024*1024)throw Error('Audio is missing or above 50 MB');
  const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)throw Error('Audio decode unavailable');
  const probe=new Audio(),probeURL=URL.createObjectURL(item.blob);
  try{const duration=await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Cannot read local audio duration')),8000);probe.onloadedmetadata=()=>{clearTimeout(t);resolve(probe.duration)};probe.onerror=()=>{clearTimeout(t);reject(Error('Unsupported audio file'))};probe.preload='metadata';probe.src=probeURL});
    // MediaRecorder WebM may report an infinite duration until decoded; dynamic recording is capped at 180 seconds.
    if(Number.isFinite(duration)&&duration>180)throw Error('Choose a recording shorter than 180 seconds');
    if(!Number.isFinite(duration)&&!item.blob.type.includes('webm'))throw Error('Cannot verify audio duration');
  }finally{probe.removeAttribute('src');URL.revokeObjectURL(probeURL)}
  const c=new C({sampleRate:22050});let b;
  try{b=await c.decodeAudioData(await item.blob.arrayBuffer())}finally{await c.close()}
  if(!b||b.duration<=0||b.duration>180)throw Error('Choose a recording between zero and 180 seconds');
  const rate=b.sampleRate,pcm=new Float32Array(b.length);
  for(let ch=0;ch<b.numberOfChannels;ch++){const samples=b.getChannelData(ch);for(let i=0;i<samples.length;i++)pcm[i]+=samples[i]/b.numberOfChannels}
  await new Promise(r=>setTimeout(r,0));return detectOnsets(pcm,rate);
 }
 function options(){
  const raw=val('rdBeatTimes').trim();let beatTimes;
  if(raw){beatTimes=raw.split(',').map(v=>Number(v.trim()));if(beatTimes.some(n=>!Number.isFinite(n)||n<0)||beatTimes.some((n,i)=>i&&n<=beatTimes[i-1]))throw Error('Enter strictly increasing nonnegative reference target times separated by commas')}
  const target=num('rdTargetBpm',0,220),confirmed=$('rdReferenceConfirmed').checked;
  const o={targetBpm:target>0?target:undefined,subdivisions:num('rdAudioSub',1,4,1),offsetMs:num('rdAudioOffset',-500,500),feel:val('rdAudioFeel'),feelOffsetMs:num('rdAudioFeelMs',0,100),sectionMarkers:selection?.annotations||[]};
  if($('rdAnalyzeSelection').checked){const a=num('rdLoopStart',0,180),b=num('rdLoopEnd',0,180);if(!(a<b))throw Error('Set a valid analysis loop range');o.startSec=a;o.endSec=b;}
  if(beatTimes?.length)o.beatTimes=beatTimes;
  else if(confirmed&&target>=35)o.phaseOriginSec=num('rdPhase',0,180);
  return o;
 }
 function reportLine(node,label,value){const n=el('div',null,'rd-result-line');n.append(el('strong',label+': '),document.createTextNode(String(value)));node.append(n)}
 function warnings(node,list){for(const m of list||[])node.append(el('p',m,'rd-warning'))}
 function tempoChart(curve){
  const n=$('rdTempoChart');n.replaceChildren();const c=(curve||[]).filter(x=>Number.isFinite(x.bpm));if(c.length<2)return;
  const w=580,h=150,lo=Math.min(...c.map(x=>x.bpm))-2,hi=Math.max(...c.map(x=>x.bpm))+2,xMax=Math.max(...c.map(x=>x.time??x.center??x.start??0),1),ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.setAttribute('role','img');svg.setAttribute('aria-label','Local estimated tempo curve');
  const z=document.createElementNS(ns,'polyline');z.setAttribute('fill','none');z.setAttribute('stroke','#8070d9');z.setAttribute('stroke-width','3');z.setAttribute('points',c.map(x=>(35+(w-55)*(x.time??x.center??x.start??0)/xMax)+','+(12+(h-35)*(hi-x.bpm)/(hi-lo))).join(' '));svg.append(z);
  for(const [y,t] of [[14,hi],[h-20,lo]]){const l=document.createElementNS(ns,'text');l.setAttribute('x','1');l.setAttribute('y',y);l.setAttribute('font-size','10');l.setAttribute('fill','currentColor');l.textContent=fmt(t,0);svg.append(l)}
  n.append(svg);
 }
 function renderAudioReport(r,d){
  const n=$('rdAudioReport');n.replaceChildren();reportLine(n,'Detected attacks',(d?.onsets?.length??r.eventCount)+'; detector confidence '+fmt((d?.confidence||0)*100,0)+'%');
  reportLine(n,'Estimated BPM',fmt(r.tempo?.bpm,1)+' · confidence '+fmt((r.tempo?.confidence||0)*100,0)+'%');reportLine(n,'Tempo trend',r.drift?.label+'; change '+fmt(r.drift?.deltaBpm)+' BPM');
  reportLine(n,'Chosen feel',r.groove?.requestedFeel+'; target offset '+fmt(r.groove?.targetOffsetMs)+' ms');
  reportLine(n,'Groove evidence',r.groove?.referenceProvided?(fmt(r.groove?.medianOffsetMs)+' ms median offset; '+fmt(r.groove?.jitterMs)+' ms jitter; confidence '+fmt((r.groove?.confidence||0)*100,0)+'%'):'No confirmed phase/reference: absolute ahead/behind withheld');
  n.append(el('p','Confidence is a heuristic support indicator, not a calibrated probability.','fieldhelp'));warnings(n,d?.warnings);warnings(n,r.warnings);tempoChart(r.curve);
  const list=$('rdAudioMistakes');list.replaceChildren();
  for(const section of (r.sections||[]).slice(0,10))list.append(row(section.label||'Section',fmt(section.start,2)+'–'+fmt(section.end,2)+' s · '+fmt(section.bpm)+' BPM · confidence '+fmt(section.confidence*100,0)+'%',[button('Replay',()=>{player.currentTime=section.start;$('rdLoopStart').value=section.start;$('rdLoopEnd').value=Math.min(section.end,player.duration||section.end);player.play().catch(e=>audioStatus(e.message))})]));
  for(const t of (r.transitions||[]).slice(0,5))list.append(row('Tempo transition',fmt(t.time,2)+' s · '+fmt(t.deltaBpm)+' BPM',[button('Jump',()=>{player.currentTime=t.time})]));
  for(const x of (r.events||[]).filter(x=>x.matched&&r.reference?.provided&&Math.abs(x.feelErrorMs)>30).sort((a,b)=>Math.abs(b.feelErrorMs)-Math.abs(a.feelErrorMs)).slice(0,8))list.append(row('Timing deviation',fmt(x.time,2)+' s · '+fmt(x.feelErrorMs)+' ms relative to chosen feel',[button('Jump',()=>{player.currentTime=x.time})]));
  if(!list.children.length)list.append(el('p','No reliable section-level deviations available.','muted'));$('rdStudioReportExport').disabled=false;
 }


 async function busy(fn){if(runBusy)throw Error('Wait for the current analysis');runBusy=true;for(const id of ['rdAnalyze','rdCompare','rdEnsemble'])$(id).disabled=true;try{return await fn()}finally{runBusy=false;$('rdAnalyze').disabled=!selection;$('rdCompare').disabled=false;$('rdEnsemble').disabled=false}}
 on('rdAnalyze','click',()=>busy(async()=>{
  if(!selection)throw Error('Open an audio attempt');audioStatus('Analyzing local data…');lastOnsets=await decoded(selection);const opts=options();
  lastAudioReport=analyzePerformance(lastOnsets.onsets,opts);selection.detection=lastOnsets;selection.report=lastAudioReport;selection.options=opts;if(selection.id)await studioPut(selection);renderAudioReport(lastAudioReport,lastOnsets);audioStatus('Analysis complete. Review uncertainty and explicit reference.');
 }));
 on('rdStudioReportExport','click',()=>{if(!lastAudioReport)throw Error('Analyze an attempt first');jsonDL({name:selection?.name,options:selection?.options,detection:lastOnsets,report:lastAudioReport,annotations:selection?.annotations,comparison:lastComparison,ensemble:lastEnsemble},'RhythmDNA-studio-analysis.json')});
 on('rdCompare','click',()=>busy(async()=>{
  const aa=audioItems.find(x=>x.id===val('rdCompareA')),bb=audioItems.find(x=>x.id===val('rdCompareB'));if(!aa||!bb||aa.id===bb.id)throw Error('Choose two different saved attempts');
  text('rdCompareResult','Comparing locally…');const a=await decoded(aa),b=await decoded(bb),o=options();lastComparison=compareAttempts(a.onsets,b.onsets,o);
  const n=$('rdCompareResult');n.replaceChildren();reportLine(n,'Earlier / later',aa.name+' / '+bb.name);reportLine(n,'Tempo',fmt(lastComparison.before?.tempo?.bpm)+' → '+fmt(lastComparison.after?.tempo?.bpm)+' BPM');
  const c=lastComparison.change||{};for(const [k,label] of [['jitterImprovementMs','Jitter reduction (ms)'],['driftImprovementBpm','Drift reduction (BPM)'],['targetTempoImprovementBpm','Target tempo error reduction (BPM)'],['feelImprovementMs','Chosen feel error reduction (ms)'],['coverageChange','Coverage change']])reportLine(n,label,fmt(c[k]));
  reportLine(n,'Comparable evidence',c.comparable?'Supported by available metrics; descriptive only':'Insufficient or incompatible evidence');warnings(n,lastComparison.warnings);n.append(button('Export comparison',()=>jsonDL(lastComparison,'RhythmDNA-attempt-comparison.json')));
 }));
 on('rdEnsemble','click',()=>busy(async()=>{
  const picks=[...$('rdEnsembleList').querySelectorAll('[data-track]:checked')];if(picks.length<2)throw Error('Select at least two separately recorded tracks');if(picks.length>8)throw Error('Choose up to 8 tracks');
  text('rdEnsembleResult','Analyzing separate tracks locally…');const tracks=[];for(const p of picks){const e=audioItems.find(x=>x.id===p.dataset.track),d=await decoded(e),offset=+Array.from($('rdEnsembleList').querySelectorAll('[data-offset]')).find(x=>x.dataset.offset===e.id).value||0;tracks.push({id:e.id,label:e.name,onsets:d.onsets,offsetMs:Math.max(-5000,Math.min(5000,offset))})}
  const reference=val('rdEnsembleReference');if(reference){const i=tracks.findIndex(t=>t.id===reference);if(i<0)throw Error('Select the chosen reference track among the tracks to compare');tracks.unshift(tracks.splice(i,1)[0])}
  lastEnsemble=compareTracks(tracks,{targetBpm:options().targetBpm});const n=$('rdEnsembleResult');n.replaceChildren();reportLine(n,'Reference',lastEnsemble.reference?.label||'None');
  for(const t of lastEnsemble.tracks||[])reportLine(n,t.label,'BPM '+fmt(t.bpm)+' · lag '+fmt(t.medianLagMs)+' ms · jitter '+fmt(t.jitterMs)+' ms · '+fmt(t.confidence*100,0)+'% confidence');warnings(n,lastEnsemble.warnings);n.append(button('Export ensemble report',()=>jsonDL(lastEnsemble,'RhythmDNA-ensemble-report.json')));
 }));
 on('rdExportStudio','click',async()=>{const items=await studioList();jsonDL({schemaVersion:2,items:items.map(({blob,...meta})=>({...meta,hasLocalAudio:!!blob,audioBytes:blob?.size||0}))},'RhythmDNA-studio-metadata.json');text('rdPrivacyStatus','Exported metadata only; export audio individually in Studio.')});
 on('rdDeleteStudio','click',async()=>{if(api.active()||rec||runBusy)throw Error('Finish capture, recording or analysis before deletion');if(!confirm('Delete all studio recordings, annotations, preferences, exercises and setlist? Timing journal is separate.'))return;await studioClear();clearPlayer();prefs={...DEFAULT};exercises=[];setlist={id:'setlist',name:'My rehearsal',items:[],mode:'rehearsal'};daily=null;loaded=null;setIndex=-1;applyPrefs();renderSet();renderExercises();renderDrills();$('rdPlanList').replaceChildren();text('rdPlanReason','No local plan. Save your profile or refresh plan.');await refreshAudio();text('rdPrivacyStatus','All studio data deleted. Timing journal remains separate.')});
 // Capture lifecycle bridge. Original event alignment remains the source of truth.
 async function beforeStart(){
  if($('rdRecordSession').checked){try{await recordStart(true)}catch(e){text('rdRecordingStatus','Recording not started: '+e.message);$('rdRecordSession').checked=false}}
 }
 function meta(){return {...(loaded||{}),instrument:prefs.instrument,level:prefs.level,performance:val('rdPerformance'),countInBars:num('rdCountIn',1,4,1),feel:val('rdFeel'),feelOffsetMs:normalizeFeel(val('rdFeel'),num('rdFeelOffset',0,100))}}
 function start(s){
  lastPulse=-1;liveResult=null;for(const id of ['rdPerformance','rdCountIn','rdFeel','rdFeelOffset','rdRecordSession'])$(id).disabled=true;
  document.documentElement.classList.toggle('rd-mock',s.musician.performance==='mock');text('rdLiveTempo','Live tempo: waiting for enough events.');
 }
 function capture(s){
  if(s.musician.performance==='mock'){text('liveFeedback','After session');return}
  if(s.events.length<4||s.events.length%3!==0)return;
  const g=s.grid.config;if(g.bpm*g.subdivision>270||g.variant!=='all'||g.silence.length||(g.subdivision===2&&g.swing!==50)){text('rdLiveTempo','Live tempo withheld on irregular/rest grids.');return}
  const times=s.events.map(x=>x.time/1000).filter(x=>x>=0);
  liveResult=liveTempo(times,{targetBpm:g.bpm*g.subdivision,thresholdBpm:3*g.subdivision,windowSec:12,nowSec:times.at(-1)});
  text('rdLiveTempo',Number.isFinite(liveResult.bpm)?'Live estimate '+fmt(liveResult.bpm/g.subdivision)+' BPM · '+fmt(liveResult.confidence*100,0)+'% support'+(liveResult.warning?' · '+liveResult.warning:''):'Live tempo: insufficient or uncertain evidence.');
 }
 function frame(s,{pulse,cue,elapsed}){
  if(s.musician.performance!=='mock'&&liveResult&&elapsed/1000-(s.events.at(-1)?.time||0)/1000>3){text('rdLiveTempo','Live tempo: no recent onset evidence.');liveResult=null}
  if(prefs.haptics&&pulse&&cue!==lastPulse&&typeof navigator.vibrate==='function'){lastPulse=cue;try{navigator.vibrate(18)}catch{}}
 }
 async function finish(session){
  document.documentElement.classList.remove('rd-mock');for(const id of ['rdPerformance','rdCountIn','rdFeel','rdFeelOffset','rdRecordSession'])$(id).disabled=false;
  if(recordingForSession&&rec){try{await finishRecorded(await recordStop(),true,session)}catch(e){text('rdRecordingStatus','Recording save failed: '+e.message)}}
  if(session?.musician?.assessment&&!session.partial&&session.alignment){await buildPlan(true)}
  const m=session?.musician;
  if(m?.dailyStep&&daily&&m.dailyDay===daily.day&&!session.partial&&session.alignment&&session.observations.length>=4){daily.done[m.dailyStep]=session.id;await studioPut(daily);renderPlan()}
 }
 function report(session,history){
  const n=$('rdPlainReport');n.replaceChildren();const m=session.musician||{},fp=session.fingerprint;
  if(!session.alignment){n.append(el('p','Timing precision withheld. Check input/calibration, page visibility, and sufficient onset evidence.'));$('rdMistakes').replaceChildren();text('rdGrooveReport','No absolute feel score from an unscored session.')}
  else{
   const a=session.alignment;reportLine(n,'What you did',a.matched.length+' of '+session.expected.length+' targets matched; '+a.missed.length+' missed and '+a.extras.length+' extra.');
   reportLine(n,'What to focus on',session.recommendation?.reason||'Repeat at a comfortable tempo.');
   const mistakes=$('rdMistakes');mistakes.replaceChildren();const sections=mistakeGroups(session).slice(0,4);for(const b of sections)mistakes.append(row('Bar '+b.bar, b.missed+' missed, '+b.extra+' extra, median absolute deviation '+fmt(b.medianAbs)+' ms.'));
   const target=m.feelOffsetMs||0,vals=a.matched.map(x=>Math.abs(x.error-target)).sort((x,y)=>x-y);const mid=vals.length?vals[Math.floor(vals.length/2)]:null;
   text('rdGrooveReport','Chosen intent: '+(m.feel||'on')+' reference ('+target+' ms); median absolute error relative to declared intent '+fmt(mid)+' ms. The original chart measures the visual reference; intention is user-declared, not inferred.');
  }
  const trend=sameExerciseTrend(history,session),first=trend[0],last=trend.at(-1);text('rdTrend',trend.length>=2?'Same-exercise comparison ('+trend.length+' compatible complete sessions): '+fmt(first.error)+' → '+fmt(last.error)+' ms median absolute error. '+new Date(first.date).toLocaleDateString()+' to '+new Date(last.date).toLocaleDateString()+'. Descriptive only.':'Same-exercise comparison needs at least two complete, scored sessions with identical settings, input category and reference; hardware latency is not verified.');
  const index=setlist.items.findIndex(x=>x.id===m.setlistItemId);setIndex=index;$('rdNextSet').classList.toggle('hidden',index<0||index>=setlist.items.length-1);
 }
 function view(v){if(v==='coach'){renderPlan();renderExercises();renderDrills()}if(v==='rehearsal')renderSet()}
 function resetExercise(){loaded=null;text('rdPracticeLabel','Your timing workspace');text('rdPracticeHint','Choose a personalized drill, a saved exercise, or build your own session.')}
 async function init(){
  const p=await studioGet('prefs');if(p)prefs={...DEFAULT,...p};applyPrefs();$('rdDrillInstrument').value=prefs.instrument;
  exercises=await studioList('exercise-');const st=await studioGet('setlist');if(st)setlist=st;daily=await studioGet('daily');if(!daily||daily.day!==today())await buildPlan(true);
  renderPlan();renderDrills();renderSet();renderExercises();await refreshAudio();
 }
 init().catch(e=>{text('rdPrivacyStatus','Local studio storage unavailable: '+e.message);applyPrefs();renderDrills()});
 return {meta,beforeStart,start,capture,frame,finish,report,view,resetExercise};
}

