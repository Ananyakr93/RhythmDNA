import test from 'node:test';import assert from 'node:assert/strict';
import {align,fingerprint,recommendation,median} from '../web/src/analysis.mjs';
import {grid,selectDrill,drills,transferConfig} from '../web/src/patterns.mjs';
import {FFT,SpectralFlux,calibrate} from '../web/src/dsp.mjs';
const config={bpm:100,meter:4,bars:12,subdivision:2,swing:50,silence:[],variant:'all'};
test('grid honors swing, first subdivisions, and explicit rest bars',()=>{
 let g=grid({...config,bars:4,swing:66,silence:[2]});
 assert.equal(g.expected.length,24);assert.equal(g.expected[1].time,396);assert.equal(g.expected[2].time,600);
 assert.equal(g.expected.filter(x=>x.bar===1).length,0);assert.equal(g.expected.filter(x=>x.postSilence).length,2);
});
test('one-to-one matching: misses, extras, duplicate attempts',()=>{
 const a=align([0,100,200,300],[4,103,110,303],{windowMs:30});
 assert.equal(a.matched.length,3);assert.deepEqual(a.missed.map(x=>x.time),[200]);assert.deepEqual(a.extras.map(x=>x.time),[110]);assert.equal(a.matched[1].observed.time,103);
});
test('global DP can leave an ambiguous hit extra to reduce cost',()=>{
 const a=align([0,100],[49,60],{windowMs:60});assert.equal(a.matched.length,2);assert.equal(a.matched[0].observed.time,49);assert.equal(a.matched[1].observed.time,60);
});
test('bounded input and validation',()=>{
 assert.throws(()=>align(Array(513).fill(0),[]));assert.throws(()=>align([1,0],[]));assert.throws(()=>grid({...config,bpm:200}));
});
test('Huber fingerprint estimates known drift, subdivision bias, recovery with contamination',()=>{
 const g=grid({...config,silence:[2,4,6,8,10],bpm:100});
 const xs=g.expected.map(e=>({time:e.time+4+2.2*e.time/1000-(e.sub===1?27:0)+(e.postSilence?37:0)+(e.beat%2?1:-1)}));
 xs[13].time+=75;
 const f=fingerprint(align(g.expected,xs,{windowMs:160}),'event',120);
 assert.ok(Math.abs(f.estimates.drift.value-2.2)<.2,JSON.stringify(f));
 assert.ok(Math.abs(f.estimates['sub:1'].value+27)<2,JSON.stringify(f));
 assert.ok(Math.abs(f.estimates.recovery.value-37)<2,JSON.stringify(f));
 assert.ok(f.estimates['sub:1'].ci&&f.estimates['sub:1'].stable);
 assert.ok(f.jitterMs<3);
});
test('unscored confidence withholds residual estimates and coaching',()=>{
 const f=fingerprint(align([0,100],[10,110]),'unscored');
 assert.equal(f.medianAbsoluteMs,null);assert.deepEqual(f.estimates,{});assert.equal(recommendation(f).skill,'calibration');
});
test('insufficient samples do not invent regression results',()=>{
 const f=fingerprint(align([0,100],[10,110]));assert.deepEqual(f.estimates,{});assert.equal(f.jitterMs,null);
});
test('adaptive drill selection avoids immediately repeating same drill',()=>{
 const d=selectDrill('subdivision',[],2),d2=selectDrill('subdivision',[d.id],2);assert.notEqual(d.id,d2.id);assert.equal(drills.length,24);
 assert.equal(transferConfig({...config,variant:'skip-first'}).variant,'skip-last');
});
test('FFT transform of numeric Kronecker impulse is unit magnitude',()=>{
 const input=new Float64Array(16);input[0]=1;const f=new FFT(16).transform(input);
 for(let i=0;i<16;i++){assert.ok(Math.abs(f.re[i]-1)<1e-9);assert.ok(Math.abs(f.im[i])<1e-9);}
});
test('spectral flux detects isolated numeric impulses without rendering sound',()=>{
 const detector=new SpectralFlux(48000),x=new Float32Array(96000),out=[];
 for(const i of [12000,23000,35000,47000,60000,74000])x[i]=1;
 for(let i=0;i<x.length;i+=128)detector.push(x.subarray(i,i+128),i,out);
 assert.equal(out.length,6);for(let i=0;i<out.length;i++){assert.ok(Math.abs(out[i].sample-[12000,23000,35000,47000,60000,74000][i])<1200);assert.ok(out[i].detectedAt>=out[i].sample);}
});
test('calibration accepts consistent route and rejects uncertain/noisy detections',()=>{
 const exp=Array.from({length:8},(_,i)=>i*700);
 let a=calibrate(exp,exp.map((t,i)=>t+84+(i%3)));assert.equal(a.valid,true);assert.ok(Math.abs(a.offsetMs-85)<3);
 assert.equal(calibrate(exp,[40]).valid,false);assert.equal(calibrate(exp,exp.map((t,i)=>t+50+40*(i%3))).valid,false);
});
