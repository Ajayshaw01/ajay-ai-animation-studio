import {cast} from './engine.js';

const speechURL='https://cdn.jsdelivr.net/npm/espeak-ng@1.0.2/dist/espeak-ng.js';
const cache=new Map();
let synthesizer;
async function getSpeech(){
  if(!synthesizer){
    synthesizer=import(speechURL).then(async ({default:factory})=>{
      const wasmURL=new URL('espeak-ng.wasm',speechURL);
      const response=await fetch(wasmURL);
      if(!response.ok) throw Error('Hindi voice engine could not be downloaded.');
      return {factory,wasmBinary:await response.arrayBuffer()};
    }).catch(error=>{synthesizer=null;throw error;});
  }
  return synthesizer;
}
const rate=22050;
function effect(kind, seconds){
  const clip=new Float32Array(Math.ceil(rate*seconds));
  let phase=0, seed=239225;
  for(let i=0;i<clip.length;i++){
    const t=i/rate;
    const x=t/seconds;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    const hz=kind==='cat'?590-310*x+32*Math.cos(17*t):kind==='bell'?840:kind==='bus'?135:kind==='laugh'?310:220;
    phase+=2*Math.PI*hz/rate;
    let env=Math.min(1,t*39)*(1-x)**2;
    if(kind==='cat') env*=.78+.22*Math.sin(t*15);
    if(kind==='laugh') env*=Math.max(0,Math.sin(t*36));
    clip[i]=env*(Math.sin(phase)*.43+Math.sin(phase*2)*.11+
      (kind==='step'?noise*.38:kind==='cat'?Math.sin(phase*3)*.11:noise*.035));
  }
  return clip;
}
async function voice(id,text){
  if(id==='cat')return effect('cat',.82);
  const key=id+'\n'+text;
  if(cache.has(key))return cache.get(key);
  const {factory,wasmBinary}=await getSpeech();
  const pitch=Math.round((cast[id]?.pitch||1)*50);
  const variant=({mother:'f3',teacher:'f2',chintu:'m3',golu:'m4',father:'m2'})[id];
  const engine=await factory({wasmBinary,print:()=>{},printErr:()=>{},arguments:[
    '-v',variant?'hi+'+variant:'hi','-s','155','-p',String(pitch),'-w','line.wav',text
  ]});
  const wav=engine.FS.readFile('line.wav');
  const decoder=new OfflineAudioContext(1,1,rate);
  const decoded=await decoder.decodeAudioData(wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength));
  const pcm=decoded.getChannelData(0).slice();
  if(cache.size>=120) cache.delete(cache.keys().next().value);
  cache.set(key,pcm);
  return pcm;
}
const chords=[[55,60,64,67],[53,57,60,65],[52,55,60,64],[55,59,62,67]];
const note=midi=>440*2**((midi-69)/12);
function music(t){
  const beat=.46;
  const ix=Math.floor(t/beat);
  const chord=chords[Math.floor(ix/8)%chords.length];
  const pattern=[0,2,1,3,2,1,3,1];
  const env=dt=>Math.min(1,dt*90)*Math.exp(-dt*6);
  let sum=0;
  for(let prev=0;prev<=2;prev++){
    const time=t-(ix-prev)*beat;
    const pitch=note(chord[pattern[(ix-prev+8)%8]]+(ix%4===3?12:0));
    sum+=env(time)*(Math.sin(time*6.283*pitch)+.21*Math.sin(time*12.566*pitch))*.14;
  }
  return sum+.06*Math.sin(6.283*note(chord[0]-12)*t)*Math.min(1,(t%beat)*16);
}
export function timeline(scenes){
  let cursor=0;
  return scenes.map(scene=>{
    const item={...scene,start:cursor,end:cursor+scene.seconds};
    cursor=item.end;
    return item;
  });
}
export async function soundtrack(scenes, settings, onProgress=()=>{}){
  const shots=timeline(scenes);
  const seconds=shots.at(-1).end;
  const ctx=new OfflineAudioContext(1,Math.ceil(rate*seconds),rate);
  const output=ctx.createBuffer(1,Math.ceil(rate*seconds),rate);
  const track=output.getChannelData(0);
  const cues=[];
  let done=0;
  const total=shots.reduce((n,s)=>n+s.lines.length,0);
  const synthMusic=Number(settings.music);
  if(synthMusic>0){
    for(let i=0;i<track.length;i++){
      const t=i/rate;
      const theme=t<14||t>seconds-14?1:.54;
      track[i]=music(t)*synthMusic*theme*Math.min(1,t*2,(seconds-t)*2);
    }
  }
  const place=(pcm,start,limit,volume)=>{
    const offset=Math.round(start*rate);
    const samples=Math.max(0,Math.min(pcm.length,track.length-offset,Math.floor(limit*rate)));
    for(let i=0;i<samples;i++)track[offset+i]+=pcm[i]*volume*Math.min(1,(samples-i)/220);
    return samples;
  };
  for(const shot of shots){
    const lines=[...shot.lines].sort((a,b)=>a[0]-b[0]);
    for(const [index,[offset,id,text]] of lines.entries()){
      const start=shot.start+offset;
      const max=(lines[index+1]?.[0]??shot.seconds)-offset-.10;
      const raw=await voice(id,text);
      let last=raw.length-1;
      while(last>0 && Math.abs(raw[last])<.002)last--;
      const pcm=raw.subarray(0,Math.min(raw.length,last+Math.round(rate*.09)));
      const room=Math.max(0,Math.floor(max*rate));
      if(!room)continue;
      const speed=Math.max(1,pcm.length/room);
      if(speed>1.8)throw Error('Dialogue at '+start.toFixed(1)+' s needs a longer gap before the next cue.');
      const timed=speed===1?pcm:Float32Array.from({length:room},(_,i)=>{
        const position=i*speed;
        const left=Math.floor(position);
        return pcm[left]+((pcm[left+1]??0)-pcm[left])*(position-left);
      });
      const samples=place(timed,start,max,Number(settings.dialogue)*.92);
      const envelope=[];
      for(let i=0;i<samples;i+=441){
        let square=0;
        for(let j=i;j<Math.min(samples,i+441);j++)square+=timed[j]*timed[j];
        envelope.push(Math.min(1,Math.sqrt(square/441)*5.8));
      }
      cues.push({start,end:start+samples/rate,id,text,envelope});
      onProgress(++done,total);
    }
    const event=({idle:'bell',rush:'step',hide:'step',bus:'bus',desk:'laugh',class:'bell'})[shot.action];
    if(event && Number(settings.effects)>0){
      const at=event==='laugh'?17:event==='bus'?12:event==='step'?3.65:.2;
      if(at<shot.seconds)place(effect(event,event==='laugh'?1.8:.8),shot.start+at,shot.seconds-at,Number(settings.effects)*.55);
    }
  }
  for(let i=0;i<track.length;i++)track[i]=Math.tanh(track[i]*1.16);
  return {output,cues,seconds};
}
