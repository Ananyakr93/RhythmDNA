import test from 'node:test';
import assert from 'node:assert/strict';
import {detectOnsets,estimateTempo,analyzePerformance,compareTracks,compareAttempts,liveTempo} from '../web/src/studio-dsp.mjs';
const pulse=(count,bpm,origin=0)=>Array.from({length:count},(_,i)=>origin+i*60/bpm);
const near=(x,y,tol)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=tol,String(x)+' not within '+tol+' of '+y);
function rng(seed){let s=seed|0;return ()=>{s=(Math.imul(s,1664525)+1013904223)|0;return (s>>>0)/4294967296;};}
function match(reference,detected,window=.015) {
  const used=new Set();let error=[];
  for(const t of reference){let best=-1,d=window;
    detected.forEach((x,i)=>{if(!used.has(i)&&Math.abs(t-x)<=d){best=i;d=Math.abs(t-x);}});
    if(best>=0){used.add(best);error.push(d);}
  }
  return {tp:error.length,fp:detected.length-error.length,fn:reference.length-error.length,error};
}
function fixture({seed=1,sr=16000,seconds=10,spacing=.6,amplitude=.2,noise=.04}={}) {
  const rand=rng(seed),samples=new Float32Array(Math.floor(sr*seconds)),events=[];
  for(let i=0;i<samples.length;i++)samples[i]=(rand()-.5)*noise;
  for(let t=.317;t<seconds-.3;t+=spacing){
    const j=Math.round(t*sr);events.push(j/sr);
    // Short numerical impulse with decaying envelope; no rendered audio or melody.
    for(let i=0;i<Math.round(sr*.0022);i++)samples[j+i]+=(i%2?1:-1)*amplitude*Math.exp(-i/(sr*.0015));
  }
  return {samples,events,sr};
}
test('clean exact pulse tempos: range 35–270 BPM',()=>{
  for(const bpm of [35,40,55,75,80,100,110,120,160,185,220,270]){
    const result=estimateTempo(pulse(32,bpm),{targetBpm:bpm});
    near(result.bpm,bpm,.05);assert.ok(result.confidence>.70,JSON.stringify(result));
  }
});
test('octave and subdivision ambiguity disclosed, target/subdivision resolves pulse meaning',()=>{
  const x=pulse(72,200);
  const result=estimateTempo(x,{targetBpm:100,subdivisions:2});
  near(result.bpm,100,.1);
  assert.ok(result.alternatives.some(a=>Math.abs(a.bpm-200)<2));
  assert.ok(result.warnings.some(s=>s.includes('half/double')));
});
test('insufficient input returns null rather than fabricated tempo',()=>{
  assert.equal(estimateTempo([]).bpm,null);assert.equal(estimateTempo([.1,.2,.5]).confidence,0);
  assert.equal(analyzePerformance([]).tempo.bpm,null);
});
test('no phase origin: absolute offset is not inferred',()=>{
  const v=analyzePerformance(pulse(30,100,.045),{targetBpm:100});
  assert.equal(v.groove.referenceProvided,false);assert.match(v.groove.warning,/Absolute phase/);
  assert.equal(v.drift.label,'steady');assert.equal(v.groove.label,'relative placement only');
});
test('fixed positive lag remains offset, not accelerating or slowing',()=>{
  const v=analyzePerformance(pulse(40,100,.037),{targetBpm:100,phaseOriginSec:0,feel:'behind',feelOffsetMs:37});
  near(v.groove.medianOffsetMs,37,.05);near(v.groove.jitterMs,0,.05);near(v.drift.deltaBpm,0,.05);
  assert.equal(v.groove.label,'consistent with selected feel');assert.equal(v.drift.label,'steady');
  assert.match(v.groove.warning,/No artistic intent is inferred/);
});
test('explicit slightly advanced feel and known delay correction use correct signs',()=>{
  const beat=pulse(32,100,.6),x=beat.map(t=>t+.011);
  const v=analyzePerformance(x,{targetBpm:100,beatTimes:beat,offsetMs:31,feel:'ahead',feelOffsetMs:20});
  near(v.groove.medianOffsetMs,-20,.02);near(v.groove.targetOffsetMs,-20,.02);
  assert.equal(v.groove.matchedCount,beat.length);assert.equal(v.missingReferenceCount,0);
});
test('reference with tempo changes is honored (not a rigid constant BPM grid)',()=>{
  const beat=[...pulse(9,90,.2),...pulse(9,120,6.2)],x=beat.map(t=>t+.024);
  const a=analyzePerformance(x,{beatTimes:beat,feel:'behind',feelOffsetMs:24});
  near(a.groove.medianOffsetMs,24,.03);near(a.groove.jitterMs,0,.03);
  assert.equal(a.matchedCount,beat.length);
});
test('missing/extra attacks and monotonic one-to-one matching',()=>{
  const beat=pulse(20,100,.4);
  const x=beat.filter((_,i)=>i!==5&&i!==9);
  x.push(beat[4]+.10,beat[4]+.18);
  const v=analyzePerformance(x,{beatTimes:beat,targetBpm:100});
  assert.equal(v.matchedCount,18);assert.equal(v.unmatchedCount,2);assert.equal(v.missingReferenceCount,2);
  const ordered=v.events.filter(x=>x.matched).map(x=>x.expected);
  assert.equal(new Set(ordered).size,ordered.length);
  assert.ok(ordered.every((t,i)=>i===0||t>ordered[i-1]));
});
test('accelerando, decelerando and explicit transition detection',()=>{
  for(const end of [112,88]){
    const beat=[...pulse(24,100),...pulse(24,end,24*.6)];
    const v=analyzePerformance(beat,{targetBpm:100,sectionMarkers:[{time:14.4,label:'Transition marker'}]});
    near(v.sections[0].bpm,100,.1);near(v.sections[1].bpm,end,.1);
    near(v.drift.deltaBpm,end-100,.2);
    assert.equal(v.drift.label,end>100?'accelerating':'slowing');
    assert.ok(v.transitions.some(t=>Math.abs(t.time-14.4)<2&&Math.sign(t.deltaBpm)===Math.sign(end-100)));
  }
});
test('gradual 90→110 BPM rise is identified in local curve',()=>{
  let t=0;const beat=Array.from({length:72},(_,i)=>{const now=t;t+=60/(90+20*i/71);return now;});
  const v=analyzePerformance(beat,{targetBpm:100});
  assert.equal(v.drift.label,'accelerating');assert.ok(v.drift.deltaBpm>11,JSON.stringify(v.drift));
  assert.ok(v.curve.length>8);assert.ok(v.drift.slopeBpmPerMin>10);
});
test('selected excerpt bounds preserved; user section marker accepted',()=>{
  const x=pulse(36,100);
  const v=analyzePerformance(x,{targetBpm:100,startSec:4,endSec:12,sectionMarkers:[{timeSec:6,label:'Fill'}]});
  assert.ok(v.events.every(z=>z.time>=4&&z.time<=12));assert.equal(v.sections[1].label,'Fill');
});
test('ensemble compares only shared events, reference order, known track delays',()=>{
  const ref=pulse(32,96,.4),other=ref.map(t=>t+.042);
  const v=compareTracks([{id:'drum',onsets:ref,label:'Drums'},{id:'bass',onsets:other,offsetMs:15}],{targetBpm:96});
  assert.equal(v.reference.id,'drum');near(v.tracks[1].medianLagMs,27,.05);assert.equal(v.tracks[1].matchedCount,32);
  const reverse=compareTracks([{id:'drum',onsets:ref},{id:'bass',onsets:other,offsetMs:15}],{targetBpm:96,referenceId:'bass'});
  near(reverse.tracks[0].medianLagMs,-27,.05);
  assert.ok(v.warnings.some(s=>s.includes('cannot establish')));
});
test('before/after identical reference improves jitter/feel metrics',()=>{
  const beat=pulse(42,100,.3),a=beat.map((t,i)=>t+(i%3-1)*.038+.012),b=beat.map((t,i)=>t+(i%3-1)*.004);
  const v=compareAttempts(a,b,{targetBpm:100,beatTimes:beat});
  assert.ok(v.change.comparable);assert.ok(v.change.jitterImprovementMs>35);assert.ok(v.change.feelImprovementMs>10);
});
test('attempts with no reference do not pretend absolute feel improvement',()=>{
  const v=compareAttempts(pulse(22,100,.03),pulse(22,100),{targetBpm:100});
  assert.equal(v.change.feelImprovementMs,null);
});
test('live sustained faster/slower/neutral, and no stale warnings',()=>{
  const fast=liveTempo(pulse(60,110),{targetBpm:100});
  const slow=liveTempo(pulse(60,90),{targetBpm:100});
  const same=liveTempo(pulse(60,100),{targetBpm:100});
  assert.equal(fast.status,'fast');assert.equal(slow.status,'slow');assert.equal(same.warning,null);
  assert.equal(liveTempo(pulse(30,110),{targetBpm:100,nowSec:99}).status,'insufficient');
  assert.equal(liveTempo(pulse(8,110),{targetBpm:100}).warning,null);
});
test('brief latest acceleration does not trigger persistent warning',()=>{
  const old=pulse(30,100),now=pulse(8,112,18),v=liveTempo([...old,...now],{targetBpm:100});
  assert.equal(v.warning,null);
});
test('irregular sequence emits uncertain/no warning in seeded examples',()=>{
  for(let seed=1;seed<=10;seed++){
    const r=rng(seed);let t=0;const events=Array.from({length:60},()=>t+=.08+r()*1.2);
    const v=liveTempo(events,{targetBpm:100});assert.equal(v.warning,null,JSON.stringify({seed,v}));
  }
});
test('isolated numerical transients under moderate noise: all 96 events matched',()=>{
  let total=0,fp=0;
  for(let seed=1;seed<=6;seed++){
    const f=fixture({seed,noise:.04,amplitude:.12}),v=detectOnsets(f.samples,f.sr),m=match(f.events,v.onsets);
    total+=m.tp;fp+=m.fp;assert.equal(m.fn,0,JSON.stringify({seed,m}));assert.ok(m.error.every(x=>x<=.008));
  }
  assert.equal(total,96);assert.equal(fp,0);
});
test('weak attacks under moderate noise: report recall and bound precision',()=>{
  let tp=0,fp=0,expected=0;
  for(let seed=8;seed<=13;seed++){
    const f=fixture({seed,noise:.04,amplitude:.035}),v=detectOnsets(f.samples,f.sr),m=match(f.events,v.onsets);
    tp+=m.tp;fp+=m.fp;expected+=f.events.length;
  }
  assert.ok(tp/expected>=.8,JSON.stringify({tp,expected}));assert.ok(fp<=2);
  console.log('weak numerical transients',JSON.stringify({tp,fp,expected,recall:tp/expected}));
});
test('silence and moderate continuous numerical noise are not interpreted as tempo',()=>{
  assert.equal(detectOnsets(new Float32Array(32000),16000).onsets.length,0);
  let all=0;
  for(let seed=1;seed<=4;seed++){
    const f=fixture({seed,noise:.04,amplitude:0}),v=detectOnsets(f.samples,f.sr);all+=v.onsets.length;
  }
  assert.ok(all<=1,'false positives: '+all);
});
test('short selected PCM and duration limit warn; invalid rate rejected',()=>{
  const f=fixture({seconds:5});
  const v=detectOnsets(f.samples,f.sr,{maxDurationSec:2});
  near(v.durationSec,2,.005);assert.ok(v.warnings.some(x=>x.includes('limited')));
  assert.throws(()=>detectOnsets(f.samples,4),TypeError);
  assert.throws(()=>estimateTempo(new Float64Array(200001)),RangeError);
});
test('finite values only and bounded timing event processing',()=>{
  const xs=pulse(30,100);xs.push(NaN,Infinity,0,.001);
  const a=analyzePerformance(xs,{targetBpm:100});
  assert.equal(a.eventCount,30);near(a.tempo.bpm,100,.05);
  assert.ok(JSON.stringify(a).length<30000);
});

