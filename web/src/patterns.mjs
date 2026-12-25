// Basic visual count drills: timestamps only, no audio/score/notation generation.
export function validateConfig(config){
 const c={...config};
 c.bpm=Number(c.bpm);c.meter=Number(c.meter);c.bars=Number(c.bars);c.subdivision=Number(c.subdivision);c.swing=Number(c.swing);
 if(!Number.isFinite(c.bpm)||c.bpm<40||c.bpm>180||![3,4].includes(c.meter)||![2,4,6,8,12].includes(c.bars)||![1,2,3,4].includes(c.subdivision)||!Number.isFinite(c.swing)||c.swing<50||c.swing>75)throw Error('Invalid tempo, meter or grid settings.');
 c.silence=Array.from(new Set((c.silence??[]).map(Number)));if(c.silence.some(x=>!Number.isInteger(x)||x<1||x>c.bars)||c.silence.length>=c.bars)throw Error('Silent bars must be in range, with at least one active bar.');
 c.variant=['all','alternate','offbeat','skip-first','skip-last','reentry'].includes(c.variant)?c.variant:'all';
 return c;
}
export function grid(config){
 const c=validateConfig(config),beatMs=60000/c.bpm,barMs=beatMs*c.meter,expected=[],cues=[];
 const isSilent=bar=>c.silence.includes(bar+1);
 for(let bar=0;bar<c.bars;bar++){
  const silent=isSilent(bar);
  for(let beat=0;beat<c.meter;beat++){
    const down=bar*barMs+beat*beatMs;cues.push({time:down,bar,beat,silent,accent:beat===0});
    for(let sub=0;sub<c.subdivision;sub++){
      if(silent)continue;
      if(c.variant==='alternate'&&beat%2===1)continue;
      if(c.variant==='offbeat'&&c.subdivision>1&&sub===0)continue;
      if(c.variant==='skip-first'&&beat===0)continue;
      if(c.variant==='skip-last'&&beat===c.meter-1)continue;
      if(c.variant==='reentry'&&beat!==0)continue;
      const fraction=c.subdivision===2&&sub===1?c.swing/100:sub/c.subdivision;
      expected.push({time:down+fraction*beatMs,bar,beat,sub,postSilence:bar>0&&isSilent(bar-1)&&!silent&&beat===0});
    }
  }
 }
 if(expected.length>512)throw Error('Reduce bars or subdivision to keep measurement bounded.');
 return {config:c,expected,cues,duration:c.bars*barMs,beatMs,barMs,windowMs:Math.min(185,(c.subdivision===2?Math.min(c.swing/100,1-c.swing/100):1/c.subdivision)*beatMs*.46)};
}
const items=[
 ['Reference steady','steady',1,4,50,'all',[]],['Four-count reset','steady',1,8,50,'all',[]],['Simple triple count','steady',1,6,50,'all',[]],['Short pulse ladder','steady',1,2,50,'all',[]],
 ['Count only the beat','accuracy',1,4,50,'all',[]],['Alternating beat counts','accuracy',1,6,50,'alternate',[]],['First beat entry','accuracy',1,8,50,'reentry',[]],['Leave final beat open','accuracy',1,6,50,'skip-last',[]],
 ['Long steady count','drift',1,12,50,'all',[]],['Steady two-part count','drift',2,8,50,'all',[]],['Half-length reset','drift',1,8,50,'alternate',[]],['Pulse check after rest','drift',1,8,50,'all',[3,6]],
 ['Straight halves','subdivision',2,8,50,'all',[]],['Offbeat-only count','subdivision',2,6,50,'offbeat',[]],['Unequal subdivision target','subdivision',2,8,66,'all',[]],['Three equal subdivisions','subdivision',3,4,50,'all',[]],
 ['Re-enter after one rest bar','recovery',1,8,50,'all',[2,4,6]],['Repeated silent bars','recovery',1,12,50,'all',[2,4,6,8,10]],['Short silent recovery','recovery',2,8,50,'all',[2,4,6]],['First-beat recovery','recovery',1,8,50,'reentry',[2,4,6]],
 ['Slow even halves','variability',2,6,50,'all',[]],['Even long pulse','variability',1,8,50,'all',[]],['Pause and steady count','variability',1,6,50,'all',[3]],['Repeat the same count','variability',3,4,50,'all',[]],
];
export const drills=items.map((d,i)=>({id:'D'+String(i+1).padStart(2,'0'),name:d[0],skill:d[1],subdivision:d[2],bars:d[3],swing:d[4],variant:d[5],silence:d[6],level:d[2]+(d[3]>6?1:0)+(d[6].length?1:0)}));
export function selectDrill(skill, recent=[], currentSubdivision=1){
 const pool=drills.filter(d=>d.skill===skill);const chosen=(pool.length?pool:drills.filter(d=>d.skill==='steady')).map(d=>{
  const repeats=recent.slice(0,5).filter(x=>x===d.id).length;
  return {d,score:Math.abs(d.subdivision-currentSubdivision)*2+repeats*4+d.level*.15};
 }).sort((a,b)=>a.score-b.score||a.d.id.localeCompare(b.d.id))[0];
 return chosen.d;
}
export function transferConfig(config){const c=validateConfig(config);return {...c,variant:c.variant==='skip-first'?'skip-last':'skip-first',silence:[...c.silence]};}
