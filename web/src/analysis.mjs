// Bounded one-to-one edit alignment and interpretable timing estimates.
// Time is milliseconds. No musical or audio synthesis.
export const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
export const median=xs=>{if(!xs.length)return null;const a=[...xs].sort((a,b)=>a-b);const k=Math.floor(a.length/2);return a.length%2?a[k]:(a[k-1]+a[k])/2;};
export const mad=xs=>{if(!xs.length)return null;const m=median(xs);return 1.4826*median(xs.map(x=>Math.abs(x-m)));};
export function quantile(xs,q){if(!xs.length)return null;const a=[...xs].sort((a,b)=>a-b),p=(a.length-1)*q,k=Math.floor(p);return a[k]+(a[Math.min(k+1,a.length-1)]-a[k])*(p-k);}
export function align(expected, observations, opts={}){
  if(expected.length>512||observations.length>512)throw Error("Session alignment is capped at 512 targets and observations.");
  const windowMs=opts.windowMs??100;
  if(!Number.isFinite(windowMs)||windowMs<=0)throw Error("Invalid match window");
  const e=expected.map((x,i)=>typeof x==='number'?{time:x,index:i}:{...x,index:i});
  const o=observations.map((x,i)=>typeof x==='number'?{time:x,index:i}:{...x,index:i});
  for(const list of [e,o])for(let i=0;i<list.length;i++)if(!Number.isFinite(list[i].time)||(i&&list[i].time<list[i-1].time))throw Error("Expected and observed timestamps must be finite and ordered.");
  const n=e.length,m=o.length,w=m+1,score=new Float64Array((n+1)*w),path=new Uint8Array((n+1)*w);
  const miss=opts.missCost??1,extra=opts.extraCost??1;
  for(let i=1;i<=n;i++){score[i*w]=i*miss;path[i*w]=2;}
  for(let j=1;j<=m;j++){score[j]=j*extra;path[j]=3;}
  for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){
    const k=i*w+j,error=o[j-1].time-e[i-1].time;
    let best=score[k-w]+miss,op=2;
    const insertion=score[k-1]+extra;if(insertion<best-1e-12){best=insertion;op=3;}
    if(Math.abs(error)<=windowMs){
      const match=score[k-w-1]+Math.abs(error)/windowMs;
      if(match<=best+1e-12){best=match;op=1;}
    }
    score[k]=best;path[k]=op;
  }
  const matched=[],missed=[],extras=[];
  for(let i=n,j=m;i||j;){const p=path[i*w+j];if(p===1){
    const target=e[--i],observed=o[--j];matched.push({target,observed,error:observed.time-target.time});
  }else if(p===2){missed.push(e[--i]);}else if(p===3){extras.push(o[--j]);}else throw Error("Invalid alignment path");}
  return {matched:matched.reverse(),missed:missed.reverse(),extras:extras.reverse(),cost:score[n*w+m],windowMs,expected:n,observed:m};
}
function linear(X,y,weights,ridge=1e-8){
 const p=X[0].length,A=Array.from({length:p},()=>new Float64Array(p+1));
 for(let k=0;k<X.length;k++){const x=X[k],wt=weights[k];for(let i=0;i<p;i++){for(let j=0;j<p;j++)A[i][j]+=wt*x[i]*x[j];A[i][p]+=wt*x[i]*y[k];}}
 for(let i=1;i<p;i++)A[i][i]+=ridge;
 for(let k=0;k<p;k++){let pivot=k;for(let j=k+1;j<p;j++)if(Math.abs(A[j][k])>Math.abs(A[pivot][k]))pivot=j;
  if(Math.abs(A[pivot][k])<1e-12)return null;
  [A[k],A[pivot]]=[A[pivot],A[k]];const norm=A[k][k];for(let j=k;j<=p;j++)A[k][j]/=norm;
  for(let i=0;i<p;i++){if(i===k)continue;const f=A[i][k];for(let j=k;j<=p;j++)A[i][j]-=f*A[k][j];}}
 return A.map(a=>a[p]);
}
function huberFit(rows, terms){
 const x0=rows[0].target.time/1000;
 const X=rows.map(r=>[1,...terms.map(t=>t==='drift'?(r.target.time/1000-x0):t==='recovery'?(r.target.postSilence?1:0):Number(r.target.sub===+t.slice(4)))]);
 const y=rows.map(r=>r.error),p=X[0].length;if(rows.length<Math.max(6,p*2))return null;
 let coef=linear(X,y,new Float64Array(y.length).fill(1));if(!coef)return null;
 for(let iter=0;iter<25;iter++){
  const res=y.map((v,i)=>v-X[i].reduce((s,x,j)=>s+x*coef[j],0)),scale=Math.max(1,mad(res)??1),limit=1.345*scale;
  const next=linear(X,y,res.map(r=>Math.min(1,limit/Math.max(Math.abs(r),1e-9))));if(!next)return null;
  const delta=Math.max(...next.map((v,i)=>Math.abs(v-coef[i])));coef=next;if(delta<1e-5)break;
 }
 const residuals=y.map((v,i)=>v-X[i].reduce((s,x,j)=>s+x*coef[j],0));
 return {coef:Object.fromEntries(['intercept',...terms].map((t,i)=>[t,coef[i]])),residuals};
}
function rng(seed){let s=seed>>>0;return()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296;};}
export function fingerprint(aligned, confidence='event', bootstraps=120){
 const rows=aligned.matched;
 const mae=rows.length?median(rows.map(r=>Math.abs(r.error))):null;
 const rawSpread=rows.length?mad(rows.map(r=>r.error)):null;
 const summary={matched:rows.length,missed:aligned.missed.length,extra:aligned.extras.length,medianAbsoluteMs:mae,medianSignedMs:rows.length?median(rows.map(r=>r.error)):null,rawSpreadMs:rawSpread,sourceConfidence:confidence,estimates:{},jitterMs:null,bars:0,advice:'Collect more events to estimate a stable fingerprint.'};
 if(confidence==='unscored'){summary.advice='Timing precision withheld: verify the input route, sufficient signal confidence, and foreground page.';summary.medianAbsoluteMs=null;summary.medianSignedMs=null;summary.rawSpreadMs=null;summary.matched=null;summary.missed=null;summary.extra=null;return summary;}
 if(rows.length<12)return summary;
 const bars=[...new Set(rows.map(r=>r.target.bar??0))];summary.bars=bars.length;
 const groups=new Map();for(const r of rows){let sub=r.target.sub??0;if(!groups.has(sub))groups.set(sub,[]);groups.get(sub).push(r.error);}
 const first=groups.get(0)?.length??0;let terms=[];
 if(rows.at(-1).target.time-rows[0].target.time>=2000)terms.push('drift');
 if(first>=4)for(const [sub,values] of [...groups.entries()].sort((a,b)=>a[0]-b[0]))if(sub!==0&&values.length>=4)terms.push('sub:'+sub);
 const recovering=rows.filter(r=>r.target.postSilence).length;if(recovering>=3&&rows.length-recovering>=6)terms.push('recovery');
 const fit=huberFit(rows,terms);if(!fit)return summary;
 summary.jitterMs=mad(fit.residuals);
 for(const key in fit.coef)summary.estimates[key]={value:fit.coef[key],ci:null,stable:false};
 if(bars.length>=4&&bootstraps>0){
  const blocks=bars.map(bar=>rows.filter(r=>(r.target.bar??0)===bar));const random=rng(19451);const samples={};
  for(let b=0;b<bootstraps;b++){
    const draw=Array.from({length:blocks.length},()=>blocks[Math.floor(random()*blocks.length)]).flat().sort((a,b)=>a.target.time-b.target.time);
    if(draw.at(-1).target.time-draw[0].target.time<1500)continue;
    if(terms.some(t=>t==='recovery'?(draw.filter(r=>r.target.postSilence).length<2):t.startsWith('sub:')&&draw.filter(r=>r.target.sub===+t.slice(4)).length<3))continue;
    const f=huberFit(draw,terms);if(!f)continue;for(const k in f.coef)(samples[k]??=[]).push(f.coef[k]);
  }
  for(const key in summary.estimates){
   const a=samples[key]??[];if(a.length>=Math.max(30,bootstraps/3)){
    const ci=[quantile(a,.025),quantile(a,.975)];summary.estimates[key].ci=ci;summary.estimates[key].stable=(ci[0]>0 || ci[1]<0);
   }
  }
 }
 summary.advice='Timing estimates are descriptive, not a musical ability score. Four or more bars are needed for block-bootstrap intervals; small samples remain provisional.';
 return summary;
}
export function recommendation(fp){
 if(fp.sourceConfidence==='unscored')return {skill:'calibration',reason:'Input quality or timing reference is unverified. Resolve that before trusting timing residuals.',score:0};
 const opportunities=[];
 const add=(skill,reason,score)=>opportunities.push({skill,reason,score});
 const total=fp.matched+fp.missed;
 if(total&&(fp.missed+fp.extra)/total>=.16)add('accuracy','Missed or extra taps suggest a simpler grid and clear count-in.',Math.min(100,100*(fp.missed+fp.extra)/total));
 for(const [key,x] of Object.entries(fp.estimates??{})){
  if(!x.stable)continue;
  const v=x.value;
  if(key==='drift'&&Math.abs(v)>=2)add('drift',v>0?'Taps become later over time. Practice keeping a steady pulse.':'Taps become earlier over time. Practice resisting acceleration.',Math.abs(v)*6);
  if(key.startsWith('sub:')&&Math.abs(v)>=15)add('subdivision','Subdivision '+(+key.slice(4)+1)+' tends to be '+(v<0?'early':'late')+' relative to the first subdivision.',Math.abs(v));
  if(key==='recovery'&&Math.abs(v)>=20)add('recovery','Timing shifts after a silent bar. Practice re-entering without a cue.',Math.abs(v));
 }
 if(fp.jitterMs!=null&&fp.jitterMs>=18)add('variability','The remaining timing spread is high after allowing for stable biases.',fp.jitterMs);
 return opportunities.sort((a,b)=>b.score-a.score)[0]??{skill:'steady',reason:'No reliable dominant error yet. Repeat a steady baseline to gather more evidence.',score:0};
}
