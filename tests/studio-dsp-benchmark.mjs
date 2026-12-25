import {detectOnsets,analyzePerformance,liveTempo} from "../web/src/studio-dsp.mjs";
function rng(seed){let s=seed|0;return ()=>{s=(Math.imul(s,1664525)+1013904223)|0;return (s>>>0)/4294967296;};}
const r=rng(20261225),errs=[],baselineErrs=[],grooveErr=[],time=[];
for(let k=0;k<100;k++){
 const bpm=45+135*r(),sub=1+(k%3===0?1:0),beatPeriod=60/bpm/sub,lag= -0.035+0.070*r(),n=24+Math.floor(r()*26),expected=Array.from({length:n},(_,i)=>0.4+i*beatPeriod);
 const x=expected.map(t=>t+lag+(r()-.5)*.012);
 const start=performance.now(),a=analyzePerformance(x,{targetBpm:bpm,beatTimes:expected,subdivisions:sub});time.push(performance.now()-start);
 errs.push(Math.abs(a.tempo.bpm-bpm));grooveErr.push(Math.abs(a.groove.medianOffsetMs-lag*1000));
 const ioi=x.slice(1).map((t,i)=>t-x[i]).sort((a,b)=>a-b);
 baselineErrs.push(Math.abs(60/ioi[Math.floor(ioi.length/2)]-bpm));
}
const q=(a,p)=>a.slice().sort((a,b)=>a-b)[Math.floor((a.length-1)*p)];
console.log("100 fixed-tempo jittered cases",JSON.stringify({meanErr:errs.reduce((a,b)=>a+b)/100,medianErr:q(errs,.5),p95Err:q(errs,.95),maxErr:Math.max(...errs),within1:errs.filter(x=>x<=1).length,naiveMedianErr:q(baselineErrs,.5),naiveWithin1:baselineErrs.filter(x=>x<=1).length,grooveMedianAbsErrorMs:q(grooveErr,.5),grooveP95ErrorMs:q(grooveErr,.95),analysisMedianMs:q(time,.5),analysisP95Ms:q(time,.95)}));
function fixture({seed,sr=16000,seconds=10,amplitude=.2,noise=.04}){const rand=rng(seed),pcm=new Float32Array(sr*seconds),events=[];for(let i=0;i<pcm.length;i++)pcm[i]=(rand()-.5)*noise;for(let t=.317;t<seconds-.3;t+=.6){const j=Math.round(t*sr);events.push(j/sr);for(let i=0;i<Math.round(sr*.0022);i++)pcm[j+i]+=(i%2?1:-1)*amplitude*Math.exp(-i/(sr*.0015));}return {pcm,events,sr};}
for(const amp of [.12,.035,.020,.012]) {let tp=0,fp=0,expected=0,ae=[],conf=[];for(let seed=1;seed<=12;seed++){const f=fixture({seed,amplitude:amp});const d=detectOnsets(f.pcm,f.sr);conf.push(d.confidence);const used=new Set();for(const t of f.events){let best=-1,dist=.012;d.onsets.forEach((x,i)=>{if(!used.has(i)&&Math.abs(x-t)<dist){best=i;dist=Math.abs(x-t);}});if(best>=0){used.add(best);ae.push(dist*1e3);}}tp+=used.size;fp+=d.onsets.length-used.size;expected+=f.events.length;}console.log("detector",JSON.stringify({amp,noisePeakToPeak:.04,tp,fp,expected,recall:tp/expected,precision:tp/(tp+fp||1),medErrMs:q(ae,.5),maxErrMs:Math.max(...ae),medConfidence:q(conf,.5)}));}
let falseWarnings=0,results={};
for(let seed=1;seed<=100;seed++){const r=rng(seed);let t=0;const xs=Array.from({length:72},()=>t+=.08+r()*1.2);const v=liveTempo(xs,{targetBpm:80+seed%61});if(v.warning)falseWarnings++;results[v.status]=(results[v.status]||0)+1;}
console.log("100 irregular live cases",JSON.stringify({falseWarnings,results}));
const ts=Array.from({length:3000},(_,i)=>i*0.3);const begin=performance.now(),a=analyzePerformance(ts,{targetBpm:100,subdivisions:2});console.log("15-min timestamp analysis",JSON.stringify({events:a.eventCount,curvePoints:a.curve.length,ms:Math.round(performance.now()-begin),bpm:a.tempo.bpm}));
