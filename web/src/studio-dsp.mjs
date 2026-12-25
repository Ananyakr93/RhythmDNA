/**
 * RhythmDNA Studio DSP. Pure deterministic, local-only analysis of timestamp
 * data or user-authorized decoded PCM. Seconds everywhere except *Ms fields.
 * No samples, composition, network, or external model dependency.
 */
const SD_LIMIT = 200000;
const SD_MIN_EVENT_GAP = 0.025;
const SD_RATIOS = [
  [1,1], [.5,.86], [2,.80], [1.5,.75], [3,.68], [1/3,.72], [2/3,.73],
  [.25,.64], [.75,.67], [4,.58], [2.5,.60], [3.5,.57]
];
const sdClamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
const sdFinite = x => typeof x === 'number' && Number.isFinite(x);
const sdRound = (x,d=3) => sdFinite(x) ? Math.round(x*10**d)/10**d : null;
function sdMedian(xs) {
  if (!xs.length) return null;
  const a=Array.from(xs).sort((x,y)=>x-y), m=a.length>>1;
  return a.length%2?a[m]:(a[m-1]+a[m])/2;
}
function sdMAD(xs,center=sdMedian(xs)) {
  return center===null?null:sdMedian(xs.map(x=>Math.abs(x-center)));
}
function sdMean(xs) {return xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : null;}
function sdBounded(xs,n) {
  if(xs.length<=n)return xs;
  const out=[];for(let i=0;i<n;i++)out.push(xs[Math.round(i*(xs.length-1)/(n-1))]);return out;
}
function sdValidBPM(x) {return sdFinite(x)&&x>=30&&x<=300 ? x : null;}
function sdClean(xs, offsetMs=0, minGap=SD_MIN_EVENT_GAP) {
  if(!xs || typeof xs.length!=='number') return [];
  if(xs.length>SD_LIMIT) throw new RangeError('Too many timing events; select a shorter section.');
  const arr=Array.from(xs).filter(sdFinite).map(x=>x-offsetMs/1000).sort((a,b)=>a-b);
  const out=[]; for(const x of arr)if(!out.length||x-out[out.length-1]>=minGap-1e-10)out.push(x);
  return out;
}
function sdLowerBound(xs,t) {
  let l=0,r=xs.length;while(l<r){const m=(l+r)>>1;if(xs[m]<t)l=m+1;else r=m;}return l;
}
function sdSlice(xs,start,end) {return xs.slice(sdLowerBound(xs,start),sdLowerBound(xs,end+1e-9));}
function sdQuantile(xs,q){const a=Array.from(xs).sort((x,y)=>x-y);return a.length?a[Math.floor(sdClamp(q,0,1)*(a.length-1))]:null;}
function sdIntervalRatios(x) {
  let quality=-1,factor=1,residual=0;
  for(const [f,w] of SD_RATIOS){
    const err=(x-f)/(.045+.035*f),fit=w*Math.exp(-0.5*err*err);
    if(fit>quality){quality=fit;factor=f;residual=x-f;}
  }
  return {quality,factor,residual};
}
function sdTempoScore(intervals,bpm,target,subdivisions=0) {
  const period=60/bpm;
  let sum=0,strong=0,valid=0;
  for(const dt of intervals){
    const r=sdIntervalRatios(dt/period);
    let q=r.quality;
    if(subdivisions>1 && Math.abs(r.factor-1/subdivisions)<.01) q=Math.min(1,q+.10);
    sum+=q; strong+=Math.abs(r.residual)<.09+.03*r.factor?1:0;valid++;
  }
  const fit=valid?sum/valid:0,coverage=valid?strong/valid:0;
  // Target tempo is a weak octave-selection prior, never the measured value.
  const prior=target?0.06*Math.exp(-2.5*Math.abs(Math.log2(bpm/target))):0;
  return {score:fit+prior,fit,coverage};
}
/**
 * Estimate pulse rate from onset IOIs. A tempo/octave interpretation is not a
 * beat tracker for arbitrary music; half/double and subdivisions are inherently
 * ambiguous. confidence is a heuristic support score, not a probability.
 */
export function estimateTempo(onsets, options={}) {
  const timestamps=sdClean(onsets),target=sdValidBPM(options.targetBpm);
  const adjacent=[];
  for(let i=1;i<timestamps.length;i++){
    const dt=timestamps[i]-timestamps[i-1];
    if(dt>=.065&&dt<=4.0)adjacent.push(dt);
  }
  if(adjacent.length<3) return {bpm:null, confidence:0, alternatives:[], intervalCount:adjacent.length, warnings:['At least four reasonably spaced onsets are needed.']};
  const intervals=sdBounded(adjacent,384);
  const candidates=[];
  for(let bpm=30;bpm<=300;bpm+=.5){
    const fit=sdTempoScore(intervals,bpm,target,options.subdivisions);
    candidates.push({bpm,...fit});
  }
  candidates.sort((a,b)=>b.score-a.score || (target?Math.abs(a.bpm-target)-Math.abs(b.bpm-target):a.bpm-b.bpm));
  const best=candidates[0],period=60/best.bpm,refined=[];
  for(const dt of intervals){
    const r=sdIntervalRatios(dt/period);
    if(Math.abs(r.residual)<.07+.03*r.factor)refined.push(dt/r.factor);
  }
  let bpm=best.bpm;
  if(refined.length>=3) {
    const v=60/sdMedian(refined); if(Math.abs(v-bpm)<Math.max(2.5,.025*bpm)) bpm=v;
  }
  // Suppress near-identical adjacent candidates in output.
  const others=[];
  for(const c of candidates){
    if(Math.abs(c.bpm-bpm)<Math.max(4,.08*bpm)||others.some(o=>Math.abs(o.bpm-c.bpm)<Math.max(4,.08*c.bpm)))continue;
    if(c.fit<best.fit-.18||others.length>=4)continue;
    others.push({bpm:sdRound(c.bpm,1),score:sdRound(c.fit,3)});
  }
  // Always show plausible octave candidates when the fit supports them.
  for(const x of [bpm/2,bpm*2]) {
    if(x<30||x>300||others.some(o=>Math.abs(o.bpm-x)<3))continue;
    const f=sdTempoScore(intervals,x,target,options.subdivisions);
    if(f.fit>=best.fit-.25)others.push({bpm:sdRound(x,1),score:sdRound(f.fit,3)});
  }
  const ambiguity=others.some(o=>Math.abs(Math.log2(o.bpm/bpm))>.20 && Math.abs(o.score-best.fit)<.12);
  const duration=timestamps[timestamps.length-1]-timestamps[0];
  let confidence=sdClamp(best.fit*.70+best.coverage*.30,0,1)*sdClamp(adjacent.length/7,.45,1)*sdClamp(duration/2,.55,1)*sdClamp((best.coverage-.35)/.42,.25,1);
  if(ambiguity)confidence*=.83;
  const warnings=[];
  if(ambiguity||others.some(o=>Math.min(Math.abs(o.bpm-bpm*2),Math.abs(o.bpm-bpm/2))<3))warnings.push('Pulse may be interpreted at half/double tempo; verify the intended beat or provide target BPM.');
  if(best.coverage<.65||confidence<.58)warnings.push('The pulse is uncertain: irregular events, missing notes or mixed subdivisions can affect the result.');
  if(adjacent.length<timestamps.length*.6)warnings.push('Long gaps or closely spaced events were excluded from estimation.');
  return {bpm:sdRound(bpm,2),confidence:sdRound(confidence),alternatives:others.slice(0,5),intervalCount:adjacent.length,fit:sdRound(best.fit),coverage:sdRound(best.coverage),warnings};
}
/**
 * Broadband energy and high-frequency difference attack detection. Robust
 * median/MAD baseline in a rolling ~180 ms window. Works best with pronounced
 * isolated attacks. It cannot identify instruments, notes or vocal phonemes.
 * No PCM is retained or emitted. Caller should downmix user-supplied PCM.
 */
export function detectOnsets(pcm,sampleRate,options={}) {
  if(!pcm || typeof pcm.length!=='number' || !sdFinite(sampleRate)||sampleRate<4000||sampleRate>192000)throw new TypeError('Expected decoded mono samples and sample rate (4–192 kHz).');
  const maxSec=sdClamp(sdFinite(options.maxDurationSec)?options.maxDurationSec:900,1,900);
  const n=Math.min(pcm.length,Math.floor(maxSec*sampleRate)),durationSec=n/sampleRate;
  const hop=Math.max(16,Math.round(sampleRate*.004));
  const frames=Math.ceil(n/hop),resolutionMs=1000*hop/sampleRate;
  const rms=new Float32Array(frames),high=new Float32Array(frames),novelty=new Float32Array(frames),energy=new Float32Array(frames);
  let prev=0,peak=0,clipped=0;
  for(let k=0;k<frames;k++){
    const start=k*hop,end=Math.min(n,start+hop);let sum=0,dsum=0;
    for(let i=start;i<end;i++){
      let x=pcm[i];if(!sdFinite(x))x=0;
      if(Math.abs(x)>.995)clipped++;
      peak=Math.max(peak,Math.abs(x));
      const diff=x-prev;prev=x;sum+=x*x;dsum+=diff*diff;
    }
    const m=Math.max(1,end-start);
    rms[k]=Math.sqrt(sum/m);high[k]=Math.sqrt(dsum/m)*.7071;
    energy[k]=Math.max(rms[k],high[k]);
    const rprev=k?Math.max(rms[k-1],k>1?rms[k-2]:0):0;
    const hprev=k?Math.max(high[k-1],k>1?high[k-2]:0):0;
    novelty[k]=Math.max(0,rms[k]-rprev)+.55*Math.max(0,high[k]-hprev);
  }
  const warnings=[];
  if(n<pcm.length)warnings.push('Analysis limited to first '+maxSec+' seconds; select a shorter excerpt to inspect the rest.');
  if(clipped>n*.005)warnings.push('Input may be clipping; attack locations can be inaccurate.');
  if(peak<.003 || frames<3)return {onsets:[],confidence:0,durationSec:sdRound(durationSec),resolutionMs:sdRound(resolutionMs),warnings:[...warnings,'No clear transient attacks detected.']};
  const sensitivity=sdClamp(sdFinite(options.sensitivity)?options.sensitivity:1,0.6,1.6);
  const minGap=Math.max(1,Math.ceil(sampleRate*(sdFinite(options.minGapMs)?sdClamp(options.minGapMs,25,250):55)/1000/hop));
  const baselineFrames=Math.max(16,Math.round(180/resolutionMs)),samplesPerBaseline=12;
  const onsets=[],strengths=[];
  let previous=-minGap;
  for(let k=1;k<frames-1;k++){
    // Reject non-peaks before calculating local statistics to bound CPU.
    if(novelty[k]<novelty[k-1]||novelty[k]<novelty[k+1]||novelty[k]<.0008/sensitivity||k-previous<minGap)continue;
    const begin=Math.max(0,k-baselineFrames),end=k-2;
    if(end<begin)continue;
    const dev=[],bg=[];
    const stride=Math.max(1,Math.floor((end-begin+1)/samplesPerBaseline));
    for(let j=begin;j<=end;j+=stride){dev.push(novelty[j]);bg.push(energy[j]);}
    const center=sdMedian(dev)||0,mad=sdMAD(dev,center)||0,noise=sdMedian(bg)||0;
    const threshold=Math.max(.0012,center+6*mad,noise*.19,peak*.0035)/sensitivity;
    const baseline=Math.max(.0015,noise);
    if(novelty[k]<threshold||energy[k]<baseline*(1.30+(.2/sensitivity))||energy[k]<.003)continue;
    // Peak block is the onset estimate, not a sample-exact timing claim.
    // Backtrack one block if the energy was already rising into this peak.
    let at=k;
    if(k>1 && energy[k-1]>Math.max(.003,noise*1.40) && novelty[k-1]>threshold*.60)at=k-1;
    onsets.push(sdRound((at*hop)/sampleRate,6));
    strengths.push(sdClamp((novelty[k]/Math.max(threshold,.0005)-1)/5,0,1));
    previous=k;
  }
  if(frames>=1 && energy[0]>.015 && novelty[0]>Math.max(.015,peak*.015) && energy[0]>(sdMedian(Array.from(energy.slice(1,Math.min(25,frames))))||0)*2 && (!onsets.length||onsets[0]>.055)){
    onsets.unshift(0);strengths.unshift(.4);
  }
  const confidence=onsets.length>=4?sdClamp(.42+.45*(sdMedian(strengths)||0)+.13*Math.min(1,onsets.length/12),0,1):0;
  if(!onsets.length)warnings.push('No clear transient attacks detected.');
  if(confidence<.65)warnings.push('Weak or uncertain attack evidence; consider a clearer source or manually annotated beats.');
  warnings.push('Transient-based analysis: sustained singing, legato passages, background noise and mixed/polyphonic audio can lead to missing or extra onsets. Timing resolution is not an accuracy guarantee.');
  return {onsets,confidence:sdRound(confidence),durationSec:sdRound(durationSec),resolutionMs:sdRound(resolutionMs),warnings};
}
function sdCurve(ts,options={},existing=null) {
  if(ts.length<4)return [];
  const total=ts[ts.length-1]-ts[0];
  const anchor=sdValidBPM(options.targetBpm)||existing?.bpm||estimateTempo(ts).bpm||100;
  const beats=sdClamp(sdFinite(options.windowBeats)?options.windowBeats:8,4,32);
  const w=beats*60/anchor,step=Math.max(w/2,total/239);
  const curve=[];
  if(total<=w){
    const v=existing||estimateTempo(ts,{targetBpm:anchor,subdivisions:options.subdivisions});
    if(v.bpm!==null)curve.push({time:sdRound((ts[0]+ts[ts.length-1])/2),bpm:v.bpm,confidence:v.confidence,start:sdRound(ts[0]),end:sdRound(ts[ts.length-1]),count:ts.length});
    return curve;
  }
  for(let start=ts[0];start<ts[ts.length-1]-.5*w;start+=step){
    const end=Math.min(ts[ts.length-1],start+w);
    const local=sdSlice(ts,start,end);
    const v=estimateTempo(local,{targetBpm:anchor,subdivisions:options.subdivisions});
    if(v.bpm!==null)curve.push({time:sdRound((start+end)/2),bpm:v.bpm,confidence:v.confidence,start:sdRound(start),end:sdRound(end),count:local.length});
  }
  const last=curve[curve.length-1],end=ts[ts.length-1];
  if(!last||last.end<end-w*.15){
    const start=end-w,local=sdSlice(ts,start,end),v=estimateTempo(local,{targetBpm:anchor,subdivisions:options.subdivisions});
    if(v.bpm!==null)curve.push({time:sdRound((start+end)/2),bpm:v.bpm,confidence:v.confidence,start:sdRound(start),end:sdRound(end),count:local.length});
  }
  curve.sort((a,b)=>a.time-b.time);
  return curve;
}
function sdDrift(curve) {
  const good=curve.filter(p=>p.confidence>=.5);
  if(good.length<2)return {label:'insufficient',deltaBpm:null,startBpm:null,endBpm:null,slopeBpmPerMin:null,confidence:0};
  const size=good.length>=6?Math.max(1,Math.floor(good.length*.25)):1;
  const start=sdMedian(good.slice(0,size).map(x=>x.bpm)),end=sdMedian(good.slice(-size).map(x=>x.bpm)),delta=end-start;
  const vals=good.map(x=>x.bpm),center=sdMedian(vals);
  const xs=sdBounded(good,60),slopes=[];
  for(let i=0;i<xs.length;i++)for(let j=i+1;j<xs.length;j++)if(xs[j].time-xs[i].time>.2)slopes.push(60*(xs[j].bpm-xs[i].bpm)/(xs[j].time-xs[i].time));
  const slope=sdMedian(slopes)||0,threshold=Math.max(2,center*.025);
  const range=sdQuantile(vals,.9)-sdQuantile(vals,.1);
  let label='steady';
  if(delta>threshold)label='accelerating';
  else if(delta<-threshold)label='slowing';
  else if(range>threshold*2)label='variable';
  return {label,startBpm:sdRound(start,2),endBpm:sdRound(end,2),deltaBpm:sdRound(delta,2),slopeBpmPerMin:sdRound(slope,2),confidence:sdRound(sdMedian(good.map(p=>p.confidence))),rangeBpm:sdRound(range,2)};
}
function sdExpected(ts,options,tempo) {
  const explicit=sdClean(options.beatTimes,0,.001);
  if(explicit.length) return {expected:explicit,explicit:true,phaseOrigin:explicit[0],gridSource:'user reference',warnings:[]};
  const bpm=sdValidBPM(options.targetBpm)||tempo.bpm;
  if(!ts.length||!bpm)return {expected:[],explicit:false,phaseOrigin:null,gridSource:'none',warnings:['No reference grid available.']};
  const div=sdClamp(Math.round(options.subdivisions||1),1,12),period=60/bpm/div;
  const haveOrigin=sdFinite(options.phaseOriginSec),origin=haveOrigin?options.phaseOriginSec:ts[0];
  const lo=haveOrigin&&sdFinite(options.startSec)?options.startSec:ts[0]-period*.35;
  const hi=haveOrigin&&sdFinite(options.endSec)?options.endSec:ts[ts.length-1]+period*.35;
  const a=Math.floor((lo-origin)/period),b=Math.ceil((hi-origin)/period);
  if(b-a>SD_LIMIT)throw new RangeError('Reference grid is too long; narrow the analysis.');
  const expected=[];for(let i=a;i<=b;i++)if(origin+i*period>=lo-1e-9 && origin+i*period<=hi+1e-9)expected.push(origin+i*period);
  const warning=haveOrigin?'A steady pulse grid is not an exact transcription; intentional rests or subdivisions must be accounted for.':'The grid starts at the first detected event. Absolute early/late placement cannot be established without an explicit reference or beat origin.';
  return {expected,explicit:haveOrigin,phaseOrigin:origin,gridSource:haveOrigin?'user beat origin':'first onset (relative only)',warnings:[warning]};
}
function sdAlign(ts,expected,options={}) {
  const dt=[];
  for(let i=1;i<expected.length;i++)if(expected[i]>expected[i-1])dt.push(expected[i]-expected[i-1]);
  const gap=sdMedian(dt),maxTol=sdFinite(options.matchToleranceMs)?options.matchToleranceMs/1000:.18;
  const tolerance=options.allowTolerance?maxTol:Math.max(.014,Math.min(maxTol,gap?gap*.34:.12));
  const events=[],used=new Set();
  let j=0;
  for(const t of ts){
    while(j<expected.length&&expected[j]<t-tolerance)j++;
    let best=-1,err=Infinity;
    for(let k=j;k<expected.length;k++){
      if(expected[k]>t+tolerance)break;
      if(expected[k]<t-tolerance||used.has(k))continue;
      const d=Math.abs(t-expected[k]);if(d<err){best=k;err=d;}
    }
    if(best<0){events.push({time:sdRound(t,6),expected:null,residualMs:null,matched:false});continue;}
    used.add(best);j=best+1;events.push({time:sdRound(t,6),expected:sdRound(expected[best],6),residualMs:sdRound((t-expected[best])*1e3,3),matched:true});
  }
  return {events,matched:used.size,unmatched:ts.length-used.size,missing:expected.length-used.size,toleranceMs:tolerance*1e3};
}
function sdGroove(events,options,referenceProvided,matchToleranceMs) {
  const vals=events.filter(x=>x.matched).map(x=>x.residualMs);
  const feel=['ahead','behind','on','reference'].includes(options.feel)?options.feel:'on';
  const magnitude=sdClamp(Math.abs(sdFinite(options.feelOffsetMs)?options.feelOffsetMs:20),0,120);
  const targetOffsetMs=feel==='ahead'?-magnitude:feel==='behind'?magnitude:0;
  for(const x of events)x.feelErrorMs=x.matched?sdRound(x.residualMs-targetOffsetMs):null;
  const median=sdMedian(vals),jitter=vals.length?1.4826*(sdMAD(vals,median)||0):null,coverage=events.length?vals.length/events.length:0;
  const threshold=Math.max(12,sdFinite(options.timingToleranceMs)?options.timingToleranceMs:18);
  let label='insufficient',warning='No artistic intent is inferred: feel is a user-selected interpretation or reference.';
  const confidence=sdClamp(coverage*Math.min(1,vals.length/12)*(jitter===null?0:Math.max(.15,1-jitter/Math.max(40,matchToleranceMs))),0,1);
  if(vals.length>=4&&coverage>=.5){
    if(jitter>threshold*1.5)label='inconsistent placement';
    else if(!referenceProvided)label='relative placement only';
    else if(Math.abs(median-targetOffsetMs)<=threshold)label='consistent with selected feel';
    else if(median<-threshold)label='stable ahead of reference';
    else if(median>threshold)label='stable behind reference';
    else label='stable near reference, outside selected feel';
  }
  if(!referenceProvided)warning+=' Absolute phase is unknown without explicit reference.';
  if(coverage<.7)warning+=' Low grid coverage; many events may not represent expected beats.';
  return {label,requestedFeel:feel,targetOffsetMs,medianOffsetMs:sdRound(median),jitterMs:sdRound(jitter),medianAbsoluteFeelErrorMs:sdRound(sdMedian(vals.map(x=>Math.abs(x-targetOffsetMs)))),matchedCount:vals.length,referenceProvided,confidence:sdRound(confidence),warning,coverage:sdRound(coverage)};
}
function sdMarkerSections(ts,events,options,tempo) {
  if(!ts.length)return [];
  const start=sdFinite(options.startSec)?options.startSec:ts[0];
  const end=sdFinite(options.endSec)?options.endSec:ts[ts.length-1]+1e-6;
  const markers=(options.sectionMarkers||[]).map((v,i)=>typeof v==='number'?{time:v,label:'Marker '+(i+1)}:v?{...v,time:v.time??v.timeSec??v.startSec??v.start}:v)
    .filter(v=>v&&sdFinite(v.time)&&v.time>=start&&v.time<end).sort((a,b)=>a.time-b.time).slice(0,100);
  const unique=[];for(const m of markers)if(!unique.length||m.time-unique[unique.length-1].time>.001)unique.push(m);
  const sections=[];
  if(!unique.length){
    const base=sdValidBPM(options.targetBpm)||tempo.bpm||100;
    const span=Math.max(8*60/base,(end-start)/24);
    for(let t=start,i=0;t<end-1e-9&&i<24;t+=span,i++)sections.push({start:t,end:Math.min(t+span,end),label:'Section '+(i+1),userMarked:false});
  }else{
    if(unique[0].time>start+.001)sections.push({start,end:unique[0].time,label:'Opening',userMarked:false});
    for(let i=0;i<unique.length;i++)sections.push({start:unique[i].time,end:i+1<unique.length?unique[i+1].time:end,label:String(unique[i].label||('Section '+(i+1))).slice(0,120),userMarked:true});
  }
  return sections.map(s=>{
    const local=sdSlice(ts,s.start,s.end-1e-8),v=estimateTempo(local,{targetBpm:options.targetBpm||tempo.bpm,subdivisions:options.subdivisions});
    const vals=events.filter(x=>x.matched&&x.time>=s.start&&x.time<s.end).map(x=>x.residualMs);
    const med=sdMedian(vals);
    return {...s,start:sdRound(s.start,6),end:sdRound(s.end,6),bpm:v.bpm,confidence:v.confidence,count:local.length,medianOffsetMs:sdRound(med),jitterMs:sdRound(vals.length?1.4826*(sdMAD(vals,med)||0):null)};
  });
}
function sdTransitions(curve,sections) {
  const cand=[];
  function consider(a,b,time,label) {
    if(a.bpm===null||b.bpm===null||a.confidence<.52||b.confidence<.52)return;
    const d=b.bpm-a.bpm;
    if(Math.abs(d)<Math.max(3,.035*a.bpm))return;
    cand.push({time:sdRound(time,3),deltaBpm:sdRound(d,2),label,confidence:sdRound(Math.min(a.confidence,b.confidence))});
  }
  for(let i=1;i<curve.length;i++)consider(curve[i-1],curve[i],(curve[i-1].time+curve[i].time)/2,'Estimated local tempo change');
  for(let i=1;i<sections.length;i++)consider(sections[i-1],sections[i],sections[i].start,sections[i].userMarked?'Change near '+sections[i].label:'Change near section boundary');
  cand.sort((a,b)=>Math.abs(b.deltaBpm)-Math.abs(a.deltaBpm));
  const unique=[];for(const c of cand)if(!unique.some(x=>Math.abs(x.time-c.time)<1.2)&&unique.length<16)unique.push(c);
  return unique.sort((a,b)=>a.time-b.time);
}
/**
 * Analyse onset and timing data. offsetMs subtracts known device latency.
 * beatTimes is an explicit event reference, or phaseOriginSec anchors a regular
 * grid. Without either, a first-onset anchor is relative only.
 */
export function analyzePerformance(onsets,options={}) {
  const corrected=sdClean(onsets,sdFinite(options.offsetMs)?options.offsetMs:0);
  const start=sdFinite(options.startSec)?options.startSec:-Infinity,end=sdFinite(options.endSec)?options.endSec:Infinity;
  const ts=sdSlice(corrected,start,end),tempo=estimateTempo(ts,options),curve=sdCurve(ts,options,tempo),drift=sdDrift(curve);
  const reference=sdExpected(ts,options,tempo);
  // Keep only the reference excerpt for comparison; no extrapolation of intent.
  const exp=reference.expected.filter(t=>t>=start&&t<=end);
  const alignment=sdAlign(ts,exp,options);
  const groove=sdGroove(alignment.events,options,reference.explicit,alignment.toleranceMs);
  const sections=sdMarkerSections(ts,alignment.events,options,tempo),transitions=sdTransitions(curve,sections);
  const warnings=[...tempo.warnings,...reference.warnings,groove.warning,'A change near a marker is an association, not proof of its musical cause. Mixed rhythms may produce incorrect beat estimates. Events within 25 ms are treated as one onset.'];
  if(sdFinite(options.resolutionMs))warnings.push('Input timing resolution '+options.resolutionMs+' ms; absolute device latency and acoustic attack delay require separate calibration.');
  return {tempo,curve,sections,drift,groove,transitions,events:alignment.events,eventCount:ts.length,matchedCount:alignment.matched,unmatchedCount:alignment.unmatched,missingReferenceCount:reference.explicit?alignment.missing:null,reference:{provided:reference.explicit,source:reference.gridSource,originSec:sdRound(reference.phaseOrigin,6),matchToleranceMs:sdRound(alignment.toleranceMs)},durationSec:ts.length?sdRound(ts[ts.length-1]-ts[0],6):0,warnings};
}
/**
 * Compare aligned tracks. offsetMs subtracts a known timing/recording offset.
 * Reference is the first supplied track unless referenceId is selected.
 * A positive medianLagMs means track onset occurs after reference onset.
 */
export function compareTracks(tracks,options={}) {
  if(!Array.isArray(tracks)||tracks.length<2)return {reference:null,tracks:[],warnings:['Provide at least two user-aligned tracks.']};
  if(tracks.length>8)throw new RangeError('Compare at most eight tracks at a time.');
  const normalized=tracks.map((x,i)=>({id:String(x.id??i+1),label:String(x.label??('Track '+(i+1))).slice(0,120),onsets:sdClean(x.onsets,sdFinite(x.offsetMs)?x.offsetMs:0)}));
  const ref=normalized.find(x=>x.id===String(options.referenceId))||normalized[0];
  const baseTempo=estimateTempo(ref.onsets,options);
  const result=normalized.map(track=>{
    const tempo=estimateTempo(track.onsets,{targetBpm:options.targetBpm||baseTempo.bpm});
    const isReference=track===ref,a=sdAlign(track.onsets,ref.onsets,options);
    const vals=a.events.filter(e=>e.matched).map(e=>e.residualMs);
    const median=sdMedian(vals),jitter=vals.length?1.4826*(sdMAD(vals,median)||0):null;
    const coverage=track.onsets.length&&ref.onsets.length ? a.matched/Math.min(track.onsets.length,ref.onsets.length):0;
    const confidence=sdClamp(coverage*Math.min(1,vals.length/8)*(tempo.confidence||.3),0,1);
    return {id:track.id,label:track.label,isReference,bpm:tempo.bpm,tempo,medianLagMs:sdRound(median),jitterMs:sdRound(jitter),matchedCount:vals.length,coverage:sdRound(coverage),confidence:sdRound(confidence),curve:sdCurve(track.onsets,{...options,targetBpm:options.targetBpm||baseTempo.bpm},tempo),events:a.events};
  });
  const warnings=['Tracks must share a time origin and preferably the same expected note attacks. Use known alignment offsets; positive lag means later than the reference. Different instrument rhythms, microphone bleed, device delay and missing attacks can invalidate comparisons.','Relative timing cannot establish who caused a band tempo change or whether it is intentional.'];
  if(result.some(r=>!r.isReference&&r.coverage<.65))warnings.push('Low shared-event coverage: interpret lag with caution.');
  return {reference:{id:ref.id,label:ref.label,bpm:baseTempo.bpm},tracks:result,warnings};
}
/** Same passage before/after comparison; positive improvements = lower error. */
export function compareAttempts(before,after,options={}) {
  const a=analyzePerformance(before?.onsets||before,options);
  const b=analyzePerformance(after?.onsets||after,options);
  const target=sdValidBPM(options.targetBpm);
  const delta=(x,y)=>sdFinite(x)&&sdFinite(y)?sdRound(x-y):null;
  const comparable=a.eventCount>=4&&b.eventCount>=4;
  const change={
    jitterImprovementMs:delta(a.groove.jitterMs,b.groove.jitterMs),
    driftImprovementBpm:delta(sdFinite(a.drift.deltaBpm)?Math.abs(a.drift.deltaBpm):null,sdFinite(b.drift.deltaBpm)?Math.abs(b.drift.deltaBpm):null),
    targetTempoImprovementBpm:target&&sdFinite(a.tempo.bpm)&&sdFinite(b.tempo.bpm)?delta(Math.abs(a.tempo.bpm-target),Math.abs(b.tempo.bpm-target)):null,
    feelImprovementMs:a.groove.referenceProvided&&b.groove.referenceProvided?delta(a.groove.medianAbsoluteFeelErrorMs,b.groove.medianAbsoluteFeelErrorMs):null,
    coverageChange:sdRound(b.groove.coverage-a.groove.coverage),
    comparable
  };
  const warnings=['Compare the same passage, identical grid/feel, recording route and intended tempo. Improvement metrics are descriptive, not statistical proof.'];
  if(!comparable||Math.abs(a.durationSec-b.durationSec)>Math.max(1,a.durationSec*.25))warnings.push('Attempt lengths or event counts differ; a like-for-like comparison may not be valid.');
  return {before:a,after:b,change,warnings};
}
/**
 * Sustained drift monitor: warn only after three consecutive windows, enough
 * onsets, and confidence. Not a beat-synchronous click; visual feedback only.
 */
export function liveTempo(onsets,options={}) {
  const ts=sdClean(onsets),target=sdValidBPM(options.targetBpm);
  const t=sdFinite(options.nowSec)?options.nowSec:ts[ts.length-1];
  if(ts.length<4||!sdFinite(t))return {bpm:null,confidence:0,status:'insufficient',warning:null,curve:[]};
  const prior=target||estimateTempo(sdBounded(ts,128)).bpm||100;
  const requested=sdClamp(sdFinite(options.windowSec)?options.windowSec:12,6,60);
  const window=Math.max(requested/3,5*60/prior);
  const maxAge=Math.max(2,2.5*60/prior);
  if(t-ts[ts.length-1]>maxAge)return {bpm:null,confidence:0,status:'insufficient',warning:null,curve:[]};
  const curve=[];
  for(let i=2;i>=0;i--){
    const end=t-i*window,start=end-window;
    const local=sdSlice(ts,start,end);
    const v=estimateTempo(local,{targetBpm:prior,subdivisions:options.subdivisions});
    if(v.bpm!==null)curve.push({start:sdRound(start),end:sdRound(end),time:sdRound((start+end)/2),bpm:v.bpm,confidence:v.confidence,coverage:v.coverage??0});
  }
  const last=curve[curve.length-1];
  if(!last||last.end<t-.01||last.confidence<.58)return {bpm:last?.bpm??null,confidence:last?.confidence??0,status:'uncertain',warning:null,curve};
  if(!target)return {bpm:last.bpm,confidence:last.confidence,status:'stable',warning:null,curve};
  const threshold=sdClamp(sdFinite(options.thresholdBpm)?options.thresholdBpm:3,1,50);
  const values=curve.map(v=>v.bpm),spread=Math.max(...values)-Math.min(...values); const allStrong=curve.length===3&&curve.every(v=>v.confidence>=.62&&(v.coverage??0)>=.75)&&spread<=Math.max(threshold*2,target*.08);
  const fast=allStrong&&curve.every(v=>v.bpm-target>threshold);
  const slow=allStrong&&curve.every(v=>target-v.bpm>threshold);
  if(fast||slow)return {bpm:last.bpm,confidence:sdRound(Math.min(...curve.map(x=>x.confidence))),status:fast?'fast':'slow',warning:fast?'Sustained faster pulse than target.':'Sustained slower pulse than target.',curve};
  return {bpm:last.bpm,confidence:last.confidence,status:Math.abs(last.bpm-target)<=threshold?'stable':'uncertain',warning:null,curve};
}

