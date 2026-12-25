// Numeric benchmark fixtures only. No rendered audio, MIDI, musical recording,
// synthesized clicks, or delivered sound assets. Ground truth consists of array positions.
import {performance} from 'node:perf_hooks';import fs from 'node:fs';
import {SpectralFlux} from '../web/src/dsp.mjs';import {align,fingerprint,median,quantile} from '../web/src/analysis.mjs';import {grid} from '../web/src/patterns.mjs';
const seeded=s=>()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296;};
function evaluate(trueIdx,obsIdx,rate){
 const a=align(trueIdx.map(x=>x/rate*1000),obsIdx.map(x=>x/rate*1000),{windowMs:25});
 const tp=a.matched.length,fp=a.extras.length,fn=a.missed.length;
 const precision=tp/(tp+fp||1),recall=tp/(tp+fn||1);
 return {tp,fp,fn,precision,recall,f1:2*precision*recall/(precision+recall||1),maeMs:median(a.matched.map(x=>Math.abs(x.error)))};
}
function amplitudeBaseline(x,rate){const out=[];let peak=0,last=-1e9;
 for(let i=0;i<x.length;i++){peak=Math.max(Math.abs(x[i]),peak*.994);if(Math.abs(x[i])>.16&&Math.abs(x[i])>=peak&&i-last>rate*.065){out.push(i);last=i;}}
 return out;
}
const numeric=[];
for(const noise of [0,.008,.04,.10])for(let rep=0;rep<8;rep++){
 const rate=48000,random=seeded(20261224+rep*19+Math.round(noise*1e5)),x=new Float32Array(rate*3),truth=[];
 for(let i=0;i<x.length;i++)x[i]=(random()*2-1)*noise;let idx=9000;
 while(idx<rate*2.8){truth.push(idx);const amp=noise===.10?.08+random()*.17:.32+random()*.6;x[idx]+=amp;idx+=Math.floor(rate*(.13+random()*.29));}
 const d=new SpectralFlux(rate),obs=[],start=performance.now();
 for(let i=0;i<x.length;i+=128)d.push(x.subarray(i,i+128),i,obs);
 const elapsed=performance.now()-start;
 numeric.push({noise,rep,n:truth.length,spectral:evaluate(truth,obs.map(o=>o.sample),rate),amplitude:evaluate(truth,amplitudeBaseline(x,rate),rate),computeMs:elapsed,algorithmTimestampDelayMs:obs.map(o=>(o.detectedAt-o.sample)*1000/rate)});
}
function aggregate(rows,key){let tp=0,fp=0,fn=0;for(const row of rows){tp+=row[key].tp;fp+=row[key].fp;fn+=row[key].fn;}const precision=tp/(tp+fp||1),recall=tp/(tp+fn||1);return {tp,fp,fn,precision,recall,f1:2*precision*recall/(precision+recall||1),medianCaseMaeMs:median(rows.map(r=>r[key].maeMs).filter(Number.isFinite))};}
const groups=[0,.008,.04,.10].map(noise=>{const rows=numeric.filter(r=>r.noise===noise);return {noise,cases:rows.length,spectral:aggregate(rows,'spectral'),amplitude:aggregate(rows,'amplitude'),computeMsTotal:rows.reduce((s,r)=>s+r.computeMs,0),algorithmTimestampDelayP95Ms:quantile(rows.flatMap(x=>x.algorithmTimestampDelayMs),.95)};});
const injected=[];
for(let seed=0;seed<40;seed++){
 const random=seeded(8412+seed),g=grid({bpm:90,meter:4,bars:12,subdivision:2,swing:seed%2?66:50,silence:[2,4,6,8,10],variant:'all'});
 const drift=1.3+random()*1.2,bias=-12-random()*19,recovery=20+random()*15;
 const obs=g.expected.map(e=>e.time+5+drift*e.time/1000+(e.sub===1?bias:0)+(e.postSilence?recovery:0)+(random()-.5)*9);
 const al=align(g.expected,obs,{windowMs:160}),f=fingerprint(al,'event',0);
 injected.push({seed,drift,bias,recovery,estimatedDrift:f.estimates.drift?.value??null,estimatedBias:f.estimates['sub:1']?.value??null,estimatedRecovery:f.estimates.recovery?.value??null,matched:f.matched});
}
const recovery={cases:injected.length,medianDriftErrorMsPerS:median(injected.map(r=>Math.abs(r.drift-r.estimatedDrift))),medianBiasErrorMs:median(injected.map(r=>Math.abs(r.bias-r.estimatedBias))),medianRecoveryErrorMs:median(injected.map(r=>Math.abs(r.recovery-r.estimatedRecovery)))};
const comparisons=[];
for(let seed=0;seed<100;seed++){
 const random=seeded(5512+seed),expected=Array.from({length:60},(_,i)=>({time:i*110,index:i})),obs=[];
 for(const e of expected){if(random()>.12)obs.push({time:e.time+(random()-.5)*85,truth:e.index});if(random()<.15)obs.push({time:e.time+random()*100-50,truth:null});}
 obs.sort((a,b)=>a.time-b.time);
 const windowMs=49,dp=align(expected,obs,{windowMs});
 // Greedy baseline assigns earliest observation to closest still-unused target.
 const remaining=new Set(expected.map(e=>e.index)),matches=[],extras=[];
 for(const o of obs){let best=null,min=Infinity;for(const i of remaining){const delta=Math.abs(expected[i].time-o.time);if(delta<min){min=delta;best=i;}}
  if(best!==null&&min<=windowMs){remaining.delete(best);matches.push({target:expected[best],observed:o,error:o.time-expected[best].time});}else extras.push(o);}
 const greedyCost=matches.reduce((s,m)=>s+Math.abs(m.error)/windowMs,remaining.size+extras.length);
 const falseMatches=m=>m.filter(x=>x.observed.truth!==x.target.index).length;
 comparisons.push({seed,dpCost:dp.cost,greedyCost,dpFalseMatches:falseMatches(dp.matched),greedyFalseMatches:falseMatches(matches),trueMisses:expected.length-obs.filter(x=>x.truth!==null).length,dpMisses:dp.missed.length,greedyMisses:remaining.size});
}
const dpMetrics={cases:comparisons.length,lowerCostCases:comparisons.filter(x=>x.dpCost<x.greedyCost-1e-6).length,greaterCostCases:comparisons.filter(x=>x.dpCost>x.greedyCost+1e-6).length,dpFalseMatches:comparisons.reduce((s,x)=>s+x.dpFalseMatches,0),greedyFalseMatches:comparisons.reduce((s,x)=>s+x.greedyFalseMatches,0)};
const result={kind:'Numeric impulse/feature fixtures; no audio rendered or retained. Not measured musician performances.',node:process.version,sampleRate:48000,window:1024,hop:256,toleranceMs:25,groups,fingerprint:recovery,alignment:dpMetrics,alignmentRuns:comparisons,runs:numeric,injected,limits:'Clean isolated impulses are not instrument attacks. Detector benchmark is numeric compute time, not physical end-to-end feedback latency.'};
fs.mkdirSync('benchmarks',{recursive:true});fs.writeFileSync('benchmarks/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify({groups,fingerprint:recovery,alignment:dpMetrics},null,2));
