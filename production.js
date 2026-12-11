import {makeEngine,cast} from './engine.js';
import {timeline} from './audio.js';

const photos=new Map();
function sceneImage(url){
  if(!photos.has(url)){
    if(photos.size>=70)photos.delete(photos.keys().next().value);
    const image=new Image();
    image.src=url;
    photos.set(url,image);
  }
  return photos.get(url);
}
async function loadPhotos(scenes){
  await Promise.all(scenes.filter(scene=>scene.photo).map(scene=>sceneImage(scene.photo).decode()));
}
export function composer(canvas){
  const world=document.createElement('canvas');
  world.width=Math.min(canvas.width,960);
  world.height=Math.round(world.width*canvas.height/canvas.width);
  const render=makeEngine(world);
  const ctx=canvas.getContext('2d');
  return function frame(shots,time,cues,settings,title,onPhotoLoad){
    const shot=shots.find(s=>time<s.end)||shots.at(-1);
    const local=Math.max(0,time-shot.start);
    const cue=cues.find(line=>time>=line.start&&time<line.end);
    const fallback=!cues.length?shot.lines.findLast(line=>local>=line[0]&&local<line[0]+4):null;
    const mouth=cue?.envelope[Math.floor((time-cue.start)*50)]||0;
    render(shot,local,{speaking:cue?.id||fallback?.[1],mouth,camera:shot.camera||'auto',zoom:shot.zoom||1,rotation:shot.rotation||0});
    const w=canvas.width,h=canvas.height,s=Math.min(w,h);
    ctx.save();
    ctx.filter=settings.filter==='warm'?'sepia(.26) saturate(1.19)':settings.filter==='mono'?'grayscale(1)':'none';
    ctx.drawImage(world,0,0,w,h);
    if(shot.photo){
      const photo=sceneImage(shot.photo);
      if(!photo.complete&&onPhotoLoad)photo.onload=onPhotoLoad;
      if(photo.complete&&photo.naturalWidth){
        if(shot.photoMode==='full'){
          const zoom=(1+local/shot.seconds*.20)*Math.max(w/photo.width,h/photo.height);
          const dw=zoom*photo.width,dh=zoom*photo.height;
          ctx.drawImage(photo,(w-dw)*.48,(h-dh)*.44,dw,dh);
        }else{
          const zoom=Math.min(w*.32/photo.width,h*.43/photo.height);
          const dw=zoom*photo.width,dh=zoom*photo.height;
          ctx.drawImage(photo,w*.955-dw,h*.082,dw,dh);
        }
      }
    }
    ctx.filter='none';
    if(settings.transitions){
      const fade=1-Math.min(1,local*2.2,(shot.end-time)*2.2);
      ctx.fillStyle='rgba(24,19,42,'+Math.max(0,fade)*.95+')';
      ctx.fillRect(0,0,w,h);
    }
    const graphic=(top,sub)=>{
      ctx.fillStyle='rgba(32,21,40,.76)';
      ctx.fillRect(0,h*.14,w,h*.27);
      ctx.textAlign='center';
      ctx.fillStyle='#f7c88b';
      ctx.font='700 '+Math.round(s*.034)+'px system-ui';
      ctx.fillText(top,w*.50,h*.23,w*.88);
      ctx.fillStyle='#fff0d7';
      ctx.font='700 '+Math.round(s*.071)+'px "Noto Sans Devanagari", system-ui';
      ctx.fillText(sub,w*.50,h*.345,w*.90);
    };
    if(settings.titles&&time<5)graphic(settings.series||'Bachpan Ki Yaadein',title);
    if(settings.titles&&time>shots.at(-1).end-5)graphic(settings.series||'Bachpan Ki Yaadein','फिर मिलेंगे!');
    if(shot.caption){
      ctx.font='700 '+Math.round(s*.042)+'px "Noto Sans Devanagari", system-ui';
      ctx.textAlign='left';ctx.fillStyle='rgba(32,21,40,.76)';
      ctx.fillRect(w*.045,h*.055,w*.72,s*.078);
      ctx.fillStyle='#fff0d7';ctx.fillText(shot.caption,w*.062,h*.055+s*.053,w*.68);
    }
    const subtitle=cue?.text||fallback?.[2];
    if(settings.subtitles&&subtitle){
      const label=cast[cue?.id||fallback?.[1]]?.name;
      ctx.textAlign='center';
      ctx.font='600 '+Math.round(s*.046)+'px "Noto Sans Devanagari", system-ui';
      const words=(label?label+' — '+subtitle:subtitle).split(/\s+/);
      const lines=[''];
      for(const word of words){
        const i=lines.length-1;
        const line=[lines[i],word].filter(Boolean).join(' ');
        if(lines[i]&&ctx.measureText(line).width>w*.84)lines.push(word);
        else lines[i]=line;
      }
      const row=s*.065;
      const size=lines.length*row+s*.028;
      const top=h*.947-size;
      ctx.fillStyle='rgba(28,22,36,.84)';
      ctx.fillRect(w*.055,top,w*.89,size);
      ctx.fillStyle='#fff7e5';
      lines.forEach((line,i)=>ctx.fillText(line,w*.5,top+s*.054+i*row,w*.86));
    }
    ctx.restore();
  };
}
export const defaults={music:.42,dialogue:.92,effects:.48,subtitles:true,transitions:true,titles:true,filter:'normal'};
export const formats={youtube:[1920,1080],instagram:[1080,1920],facebook:[1080,1080]};
export function recordingType(){
  if(!window.MediaRecorder)return null;
  return ['video/mp4;codecs=avc1.420034,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus'].find(type=>MediaRecorder.isTypeSupported(type));
}

export async function playProduction(canvas,scenes,audio,settings,title,{record=false,context,signal,onFrame=()=>{},from=0}={}){
  const shots=timeline(scenes);
  const draw=composer(canvas);
  const audioContext=context||new AudioContext();
  let stream,recorder,sound,request;
  try{
    await audioContext.resume();
    await loadPhotos(scenes);
    const source=audioContext.createBufferSource();
    sound=source;
    source.buffer=audio.output;
    let result;
    if(record){
      const mimeType=recordingType();
      if(!mimeType) throw Error('This browser has no supported video recorder.');
      if(!canvas.captureStream)throw Error('This browser cannot capture a canvas stream.');
      const destination=audioContext.createMediaStreamDestination();
      source.connect(destination);
      stream=canvas.captureStream(24);
      for(const track of destination.stream.getAudioTracks())stream.addTrack(track);
      recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:4200000,audioBitsPerSecond:96000});
      const chunks=[];
      result=new Promise((resolve,reject)=>{
        recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        recorder.onerror=e=>reject(e.error||Error('Video recording failed.'));
        recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType}));
      });
      result.catch(()=>{});
      draw(shots,0,audio.cues,settings,title);
      recorder.start(1000);
    }else source.connect(audioContext.destination);
    const start=audioContext.currentTime+.08;
    source.start(start,from);
    await new Promise((resolve,reject)=>{
      const step=()=>{
        if(signal?.aborted)return reject(new DOMException('Stopped','AbortError'));
        if(recorder?.state==='inactive')return reject(Error('Video recording stopped unexpectedly.'));
        const t=Math.min(audio.seconds,from+Math.max(0,audioContext.currentTime-start));
        draw(shots,t,audio.cues,settings,title);
        onFrame(t,audio.seconds);
        if(t>=audio.seconds)return resolve();
        request=requestAnimationFrame(step);
      };
      request=requestAnimationFrame(step);
    });
    if(recorder){recorder.stop();return await result;}
    return null;
  }finally{
    if(request)cancelAnimationFrame(request);
    if(recorder&&recorder.state!=='inactive')recorder.stop();
    try{sound?.stop();}catch{}
    stream?.getTracks().forEach(track=>track.stop());
    await audioContext.close();
  }
}
