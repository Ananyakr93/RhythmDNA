// Pure practice planning; no audio assets or automatically inferred musical intent.
export const instruments=['Voice','Piano','Drums','Guitar','Other'];
const base=(bpm=80,subdivision=1,bars=4,variant='all',silence=[],swing=50)=>({bpm,meter:4,bars,subdivision,variant,silence,swing});
const entries=[
 ['Voice','Phrase entry','accuracy','Choose your own note or speak a neutral syllable at each first beat, with relaxed breathing.',base(72,1,8,'reentry')],
 ['Voice','Breath and re-entry','recovery','Rest silently in the indicated bars; resume your chosen syllable on the next cue.',base(68,1,8,'all',[2,4,6])],
 ['Voice','Vowel articulation','subdivision','Use one comfortable self-chosen syllable per target; no pitch is judged.',base(76,2,6)],
 ['Voice','Sustained phrase pulse','drift','Keep a comfortable pitch and mark phrase starts rather than forcing intensity.',base(64,1,12,'reentry')],
 ['Piano','Alternating fingers','accuracy','Play one freely chosen key or alternate two adjacent keys on cues.',base(76,1,8)],
 ['Piano','Even double counts','subdivision','Use relaxed alternating fingers on self-chosen notes; keep both offsets even.',base(68,2,8)],
 ['Piano','Left-hand spacing','variability','Play one chosen note per cue with your left hand; compare only onset timing.',base(72,1,8,'alternate')],
 ['Piano','Hands after rests','recovery','Rest in silent bars; begin the next bar with either hand.',base(80,1,8,'reentry',[2,4,6])],
 ['Drums','Single-stroke pulse','accuracy','Alternate comfortable taps on your own pad, practice surface or drum.',base(84,1,8)],
 ['Drums','Even alternating strokes','subdivision','Alternate hands at each subdivision without evaluating stick technique.',base(80,2,8)],
 ['Drums','Pocket without cues','recovery','Keep time internally through silent bars and re-enter on the first target.',base(86,1,12,'all',[3,6,9])],
 ['Drums','Long tempo pocket','drift','Keep the same comfortable stroke and listen to your own steadiness.',base(92,1,12)],
 ['Guitar','Clean onset','accuracy','Choose a comfortable muted string or your own chord and strike at each target.',base(76,1,8)],
 ['Guitar','Down-up control','subdivision','Alternate picking on a muted or self-chosen string at each subdivision.',base(72,2,8)],
 ['Guitar','Chord change entry','recovery','Use chord shapes of your choice, changing in silence and entering on the next cue.',base(68,1,8,'reentry',[2,4,6])],
 ['Guitar','Steady strum pocket','variability','Choose a muted strum or your own chord; aim for consistent onset spacing.',base(80,1,12)],
 ['Other','Steady pulse','steady','Choose a single onset appropriate to your instrument or tap mode.',base(80,1,8)],
 ['Other','Subdivision precision','subdivision','Follow each target with a comfortable onset.',base(70,2,8)],
 ['Other','Recovery after rest','recovery','Keep your time through the silent bars and resume on the next pulse.',base(72,1,8,'all',[2,4,6])],
 ['Other','Tempo steadiness','drift','Use a consistent onset and maintain the chosen tempo.',base(84,1,12)]
];
export const musicianDrills=entries.map((d,i)=>({id:'M'+(i+1),instrument:d[0],name:d[1],skill:d[2],description:d[3],config:d[4]}));
export function assessmentConfig(){return base(48,1,12)}
export function makePlan(profile,history=[],drills=musicianDrills){
 const clean=history.filter(s=>!s.partial&&s.alignment&&s.fingerprint&&s.observations?.length>=4);
 const own=clean.filter(s=>!s.musician?.instrument||s.musician.instrument===profile.instrument);
 const recent=own[0];const skill=recent?.recommendation?.skill||profile.goal||'steady';
 const pool=drills.filter(d=>d.instrument===profile.instrument);
 const focus=pool.find(d=>d.skill===skill)||pool.find(d=>d.skill===profile.goal)||pool[0]||drills.at(-4);
 const conf={...focus.config};if(profile.level==='Beginner')conf.bpm=Math.max(48,conf.bpm-10);if(profile.level==='Advanced')conf.bpm=Math.min(120,conf.bpm+12);
 const warm={...conf,bars:4,subdivision:1,silence:[],variant:'all',swing:50};
 return {skill,reason:recent?'Based on the most recent complete scored timing session, not genre or pitch.':'Initial plan based on your chosen goal; complete the assessment to personalize it.',basis:recent?.id||null,steps:[
 {id:'warm',name:'Warm-up / steady pulse',description:'Make a comfortable onset at every beat.',config:warm},
 {id:'focus',name:focus.name,description:focus.description,config:conf,drillId:focus.id},
 {id:'transfer',name:'Transfer / new pattern',description:'Same tempo, subdivisions and rests; a different omitted-beat pattern. Target count may differ; compare descriptively.',config:{...conf,variant:conf.variant==='skip-first'?'skip-last':'skip-first'}}
 ]};
}
export function exerciseKey(session){
 if(!session?.config)return '';
 const c=session.config;
 return JSON.stringify([session.musician?.exerciseId||'',session.musician?.instrument||'',session.mode,session.confidence,!!session.clickProvided,c.bpm,c.meter,c.bars,c.subdivision,c.swing,c.variant,[...(c.silence||[])].sort((a,b)=>a-b),session.musician?.feel||'on',session.musician?.feelOffsetMs||0]);
}
export function sameExerciseTrend(history,current){
 if(!current?.alignment||current.partial)return [];
 const key=exerciseKey(current);
 return history.filter(x=>!x.partial&&x.alignment&&exerciseKey(x)===key).sort((a,b)=>a.date.localeCompare(b.date)).map(x=>({id:x.id,date:x.date,error:x.fingerprint?.medianAbsoluteMs??null,jitter:x.fingerprint?.jitterMs??null,matched:x.alignment.matched.length,expected:x.expected?.length??0}));
}
export function normalizeFeel(feel,offset){
 const n=Math.min(100,Math.max(0,Math.abs(Number(offset)||0)));
 return feel==='ahead'?-n:feel==='behind'?n:0;
}
export function mistakeGroups(session){
 if(!session?.alignment)return [];
 const by=new Map();
 function add(bar,type,time,error){const k=bar+1;let v=by.get(k);if(!v){v={bar:k,missed:0,extra:0,errors:[],timeSec:time/1000};by.set(k,v)}if(type==='miss')v.missed++;if(type==='extra')v.extra++;if(type==='match')v.errors.push(error)}
 for(const m of session.alignment.matched)add(m.target.bar,'match',m.target.time,m.error);
 for(const m of session.alignment.missed)add(m.bar,'miss',m.time,0);
 for(const e of session.alignment.extras){const t=Number(e.time??e.observation?.time);if(Number.isFinite(t))add(Math.floor(t/(60000/session.config.bpm*session.config.meter)),'extra',t,0)}
 return [...by.values()].map(x=>({...x,medianAbs:x.errors.length?[...x.errors].map(Math.abs).sort((a,b)=>a-b)[Math.floor(x.errors.length/2)]:null})).sort((a,b)=>(b.missed+b.extra)-(a.missed+a.extra)||(b.medianAbs||0)-(a.medianAbs||0));
}

