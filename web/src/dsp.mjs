// Numeric causal spectral-flux detector. Consumes microphone samples but does
// not generate any sound. Fixed ring buffer and in-place FFT.
export class FFT {
 constructor(n){
  if(n<8||(n&(n-1)))throw Error('FFT size must be a power of two');
  this.n=n;this.re=new Float64Array(n);this.im=new Float64Array(n);this.reverse=new Uint32Array(n);
  this.cos=new Float64Array(n/2);this.sin=new Float64Array(n/2);
  const bits=Math.log2(n);for(let k=0;k<n;k++){let x=k,v=0;for(let j=0;j<bits;j++){v=v*2+(x&1);x>>=1;}this.reverse[k]=v;}
  for(let k=0;k<n/2;k++){this.cos[k]=Math.cos(-2*Math.PI*k/n);this.sin[k]=Math.sin(-2*Math.PI*k/n);}
 }
 transform(input){
  const n=this.n,re=this.re,im=this.im;for(let i=0;i<n;i++){re[this.reverse[i]]=input[i];im[this.reverse[i]]=0;}
  for(let len=2;len<=n;len*=2){const half=len/2,step=n/len;for(let i=0;i<n;i+=len)for(let j=0;j<half;j++){
   const a=i+j,b=a+half,k=j*step,br=re[b]*this.cos[k]-im[b]*this.sin[k],bi=re[b]*this.sin[k]+im[b]*this.cos[k],ar=re[a],ai=im[a];
   re[a]=ar+br;im[a]=ai+bi;re[b]=ar-br;im[b]=ai-bi;
  }}return this;
 }
}
export class SpectralFlux {
 constructor(sampleRate,{window=1024,hop=256,sensitivity=1.0,refractoryMs=65}={}){
  this.rate=sampleRate;this.n=window;this.hop=hop;this.sensitivity=sensitivity;this.refractory=Math.round(sampleRate*refractoryMs/1000);
  this.ring=new Float32Array(window);this.frame=new Float64Array(window);this.hann=new Float64Array(window);
  this.fft=new FFT(window);this.previous=new Float64Array(window/2+1);this.history=new Float64Array(24);this.sorted=new Float64Array(24);this.deviations=new Float64Array(24);
  this.histCount=0;this.histIndex=0;this.cursor=0;this.total=0;this.lastEvent=-1e12;this.p1=null;this.p2=null;
  for(let j=0;j<window;j++)this.hann[j]=.5-.5*Math.cos(2*Math.PI*j/(window-1));
 }
 push(input,absoluteStart,out){
  for(let i=0;i<input.length;i++){
   this.ring[this.cursor]=input[i];this.cursor=(this.cursor+1)%this.n;this.total++;
   if(this.total>=this.n&&(this.total-this.n)%this.hop===0){const ev=this.analyze(absoluteStart+i+1);if(ev)out.push(ev);}
  }
 }
 analyze(end){
  let energy=0;for(let i=0;i<this.n;i++){const x=this.ring[(this.cursor+i)%this.n];energy+=x*x;this.frame[i]=x*this.hann[i];}
  const rms=Math.sqrt(energy/this.n);this.fft.transform(this.frame);let flux=0;
  for(let k=0;k<this.previous.length;k++){
   const mag=Math.log1p(Math.hypot(this.fft.re[k],this.fft.im[k])*2/this.n*100);
   flux+=Math.max(0,mag-this.previous[k]);this.previous[k]=mag;
  }
  flux/=this.previous.length;
  // Robust adaptive threshold using recent spectrum changes.
  const n=this.histCount;let center=0,spread=0;
  if(n>0){for(let i=0;i<n;i++)this.sorted[i]=this.history[i];
   // sort bounded arrays in-place without creating per-frame arrays
   for(let i=1;i<n;i++){let a=this.sorted[i],j=i-1;while(j>=0&&this.sorted[j]>a){this.sorted[j+1]=this.sorted[j];j--;}this.sorted[j+1]=a;}
   center=this.sorted[Math.floor(n/2)];
   for(let i=0;i<n;i++)this.deviations[i]=Math.abs(this.history[i]-center);
   for(let i=1;i<n;i++){let a=this.deviations[i],j=i-1;while(j>=0&&this.deviations[j]>a){this.deviations[j+1]=this.deviations[j];j--;}this.deviations[j+1]=a;}spread=this.deviations[Math.floor(n/2)];
  }
  const threshold=Math.max(.006,center+Math.max(.006,spread*4))*this.sensitivity;
  const current={flux,rms,threshold,centerSample:end-this.n/2,detectedAt:end};
  let event=null;
  if(this.p1&&this.p2&&this.p1.flux>=this.p2.flux&&this.p1.flux>flux&&this.p1.flux>this.p1.threshold&&this.p1.rms>.006){
   const estimate=this.p1.centerSample+this.n/4; // rising flux usually peaks before center; calibrate route
   if(estimate-this.lastEvent>=this.refractory){
    this.lastEvent=estimate;
    event={sample:estimate,detectedAt:end,confidence:Math.min(1,(this.p1.flux/this.p1.threshold-1)/2),flux:this.p1.flux,rms:this.p1.rms};
   }
  }
  this.p2=this.p1;this.p1=current;this.history[this.histIndex]=flux;this.histIndex=(this.histIndex+1)%this.history.length;this.histCount=Math.min(this.history.length,n+1);
  return event;
 }
}
export function calibrate(expectedMs, detectedMs){
 // Distinct one-to-one calibration probes (planned clear spacing >500ms).
 const offsets=[];let j=0;
 for(const t of expectedMs){
  while(j<detectedMs.length&&detectedMs[j]<t-40)j++;
  if(j<detectedMs.length&&detectedMs[j]<=t+400){offsets.push(detectedMs[j++]-t);}
 }
 if(offsets.length<Math.max(5,expectedMs.length-2))return {valid:false,reason:'Too few clear calibration detections.',offsets};
 const sorted=[...offsets].sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)],dev=sorted.map(v=>Math.abs(v-median)).sort((a,b)=>a-b),spread=1.4826*dev[Math.floor(dev.length/2)];
 const range=sorted.at(-1)-sorted[0];
 if(spread>12||range>45||detectedMs.length>expectedMs.length+3)return {valid:false,reason:'Route or room is too noisy/variable for reliable timing.',offsets,median,spread};
 return {valid:true,offsetMs:median,spreadMs:spread,observations:offsets.length,offsets};
}
