import {SpectralFlux} from './dsp.mjs';
class RhythmOnsets extends AudioWorkletProcessor {
 constructor(){super();this.detector=new SpectralFlux(sampleRate);this.events=[];this.level=0;this.blocks=0;}
 process(inputs,outputs){
  const input=inputs[0]?.[0];if(input){
   this.events.length=0;this.detector.push(input,currentFrame,this.events);
   if(this.events.length)this.port.postMessage({type:'events',events:this.events.map(x=>({...x,time:x.sample/sampleRate,deliveredAt:x.detectedAt/sampleRate}))});
   for(let i=0;i<input.length;i++)this.level=Math.max(this.level,Math.abs(input[i]));
   if(++this.blocks%30===0){this.port.postMessage({type:'level',level:this.level});this.level=0;}
  }
  for(const channel of outputs[0]||[])channel.fill(0); // analysis only, no mic monitoring/audio generation
  return true;
 }
}
registerProcessor('rhythm-onsets',RhythmOnsets);
