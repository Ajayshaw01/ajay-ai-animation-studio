import {cast} from './engine.js';
import {episode,sets,actions} from './episode.js';
import {soundtrack,timeline} from './audio.js';
import {composer,defaults,formats,playProduction,recordingType} from './production.js';
import {encodeMP4} from './media.js';

const $=id=>document.getElementById(id);
const key='ajay-studio-projects-v2';
const maxDuration=600;
const clone=structuredClone;
const uuid=()=>crypto.randomUUID();
const limit=(v,lo,hi,fallback=lo)=>Number.isFinite(Number(v))&&v!==''?Math.min(hi,Math.max(lo,Number(v))):fallback;
const string=(v,max=120)=>typeof v==='string'?v.slice(0,max):'';
const mmss=time=>[Math.floor(time/60),Math.floor(time%60)].map(v=>String(v).padStart(2,'0')).join(':');
const current=()=>project.scenes[selected];
const status=text=>{$('status').textContent=text;};
let projects={},project,selected=0,time=0,controller,draw,shots=[],audioCache,videoURL,lastMovie;
try{
  projects=JSON.parse(localStorage.getItem(key)||'{}');
  if(!projects||Array.isArray(projects)||typeof projects!=='object')projects={};
}catch{status('Saved projects could not be read.');}
const initial={...clone(episode),id:'bachpan-s01e02',settings:{...defaults}};
try{
  const old=JSON.parse(localStorage.getItem('ajay-studio-v1')||'null');
  if(old){
    initial.series=string(old.series,100)||initial.series;
    initial.episode=limit(old.ep,1,999,2);
    initial.concept=string(old.concept,2500)||initial.concept;
    initial.continuity=[old.notes,old.script].filter(Boolean).join('\n\n').slice(0,4000)||initial.continuity;
  }
  const last=localStorage.getItem(key+'-current');
  project=last&&Object.hasOwn(projects,last)?validate(projects[last]):initial;
}catch{project=initial;}
function options(select,values){
  for(const [value,label] of Object.entries(values))select.add(new Option(label,value));
}
options($('location'),sets);
options($('action'),actions);
for(const [id,item] of Object.entries(cast)){
  const row=document.createElement('li');
  row.textContent=item.name+' · '+id;
  $('library').append(row);
  if(id==='narrator')continue;
  const label=document.createElement('label');
  const input=document.createElement('input');
  input.type='checkbox';input.value=id;
  label.append(input,document.createTextNode(item.name));
  $('castList').append(label);
}
$('setLibrary').textContent=Object.values(sets).join(' · ');
const settingsKeys=Object.keys(defaults);
const setProjectId=()=>{project.id=uuid();};
function validate(p){
  if(!p||!Array.isArray(p.scenes)||!p.scenes.length||p.scenes.length>70)throw Error('This JSON does not contain a supported studio project.');
  const clean={
    id:/^[a-z0-9-]{1,80}$/i.test(p.id||'')?p.id:uuid(),series:string(p.series,100)||'Untitled series',
    title:string(p.title,100)||'Untitled episode',season:Math.round(limit(p.season,1,999)),episode:Math.round(limit(p.episode,1,999)),
    concept:string(p.concept,2500),continuity:string(p.continuity,4000),
    scenes:p.scenes.map(scene=>{
      const seconds=limit(scene.seconds,1,120,15);
      return {
        id:uuid(),title:string(scene.title,80)||'Untitled scene',seconds,
        set:Object.hasOwn(sets,scene.set)?scene.set:'home',
        action:Object.hasOwn(actions,scene.action)?scene.action:'idle',
        camera:['wide','medium','close'].includes(scene.camera)?scene.camera:'auto',
        zoom:limit(scene.zoom,.6,2,1),rotation:limit(scene.rotation,-30,30,0),
        caption:string(scene.caption),photo:typeof scene.photo==='string'&&scene.photo.length<280000&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(scene.photo)?scene.photo:'',
        photoMode:['full','key'].includes(scene.photoMode)?scene.photoMode:'overlay',cast:[...new Set((Array.isArray(scene.cast)?scene.cast:[]).filter(id=>id!=='narrator'&&Object.hasOwn(cast,id)))],
        lines:(Array.isArray(scene.lines)?scene.lines:[]).slice(0,22).filter(row=>
          Array.isArray(row)&&typeof row[0]==='number'&&row[0]>=0&&row[0]<seconds&&Object.hasOwn(cast,row[1])&&string(row[2],500).trim()
        ).map(([start,id,text])=>[start,id,string(text,500)])
      };
    }),settings:{...defaults}
  };
  for(const name of ['dialogue','music','effects'])clean.settings[name]=limit(p.settings?.[name],0,1,defaults[name]);
  for(const name of ['subtitles','titles','transitions'])if(typeof p.settings?.[name]==='boolean')clean.settings[name]=p.settings[name];
  if(['normal','warm','mono'].includes(p.settings?.filter))clean.settings.filter=p.settings.filter;
  if(clean.scenes.reduce((sum,scene)=>sum+scene.seconds,0)>maxDuration)throw Error('The timeline exceeds 10 minutes.');
  return clean;
}
function syncMetadata(){
  Object.assign(project,{
    title:$('title').value.trim()||'Untitled episode',series:$('series').value.trim()||'Untitled series',
    season:Math.round(limit($('season').value,1,999)),episode:Math.round(limit($('episodeNo').value,1,999)),
    concept:$('concept').value.trim(),continuity:$('continuity').value.trim()
  });
  $('heading').textContent=project.title;
  $('seriesLabel').textContent=project.series+' · S'+String(project.season).padStart(2,'0')+' E'+String(project.episode).padStart(2,'0');
}
function inspector(){
  const s=current();
  $('sceneTitle').value=s.title;$('location').value=s.set;$('action').value=s.action;
  $('seconds').value=s.seconds;$('camera').value=s.camera||'auto';$('zoom').value=s.zoom||1;
  $('rotation').value=s.rotation||0;$('caption').value=s.caption||'';
  $('photoMode').value=s.photoMode||'overlay';
  $('lines').value=s.lines.map(line=>line.join(' | ')).join('\n');
  for(const input of $('castList').querySelectorAll('input'))input.checked=s.cast.includes(input.value);
}
function load(){
  const values={title:project.title,series:project.series,season:project.season,episodeNo:project.episode,concept:project.concept,continuity:project.continuity};
  for(const [name,value] of Object.entries(values))$(name).value=value;
  for(const name of settingsKeys){
    if($(name).type==='checkbox')$(name).checked=project.settings[name];
    else $(name).value=project.settings[name];
  }
  selected=0;time=0;syncMetadata();refresh(true);
}
function savedList(){
  $('saved').replaceChildren(new Option('Choose an episode',''));
  for(const entry of Object.values(projects)){
    if(entry?.id&&entry?.title)$('saved').add(new Option(entry.series+' / '+entry.season+' / '+entry.episode+' / '+entry.title,entry.id));
  }
}
function refresh(fields=false){
  audioCache=null;
  shots=timeline(project.scenes);
  time=Math.min(time,shots.at(-1).end-.025);
  $('seek').max=shots.at(-1).end;
  const rows=['Scene','Dialogue','Music & FX','Titles'].map(label=>{
    const track=document.createElement('div');
    track.className='track';
    const tag=document.createElement('strong');
    tag.textContent=label;track.append(tag);
    return track;
  });
  for(const [i,s] of shots.entries()){
    const width=Math.max(90,Math.min(188,s.seconds*3.45))+'px';
    const b=document.createElement('button');
    b.type='button';b.className='shot';b.style.width=width;
    b.setAttribute('aria-current',String(i===selected));
    const duration=document.createElement('span');
    duration.textContent=mmss(s.start)+' · '+Math.round(s.seconds)+'s';
    b.append(document.createTextNode(s.title),duration);
    b.onclick=()=>{if(controller)return; selected=i;time=s.start+.55;refresh(true);};
    rows[0].append(b);
    const labels=[s.lines.length?s.lines.length+' cues':'—',project.settings.music||project.settings.effects?'Audio bed':'—',s.caption?'Overlay':project.settings.subtitles&&s.lines.length?'Captions':'—'];
    labels.forEach((text,index)=>{
      const tile=document.createElement('span');
      tile.className='tile';tile.style.width=width;tile.textContent=text;rows[index+1].append(tile);
    });
  }
  $('tracks').replaceChildren(...rows);
  if(fields)inspector();
  paint();
}
function renderSettings(){return {...project.settings,series:project.series};}
function paint(){
  try{
    draw??=composer($('screen'));
    draw(shots,time,audioCache?.cues||[],renderSettings(),project.title,paint);
    displayTime(time);
  }catch(error){status(error.message);}
}
function displayTime(t){
  const total=shots.at(-1).end;
  $('seek').value=t;
  $('clock').textContent=mmss(t)+' / '+mmss(total);
  $('shotLabel').textContent=(shots.find(s=>t<s.end)||shots.at(-1)).title;
}
function save(){
  syncMetadata();
  const updated={...projects,[project.id]:clone(project)};
  localStorage.setItem(key,JSON.stringify(updated));
  localStorage.setItem(key+'-current',project.id);
  projects=updated;savedList();
  status('Project saved on this device. Download JSON to keep a portable backup.');
}
function download(blob,name){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function filename(){return 'bachpan-s'+project.season+'-e'+project.episode;}
function blank(){
  return {id:uuid(),title:'New scene',set:'home',action:'idle',seconds:15,cast:['chintu'],lines:[]};
}
function afterEdit(){
  time=timeline(project.scenes)[selected].start+.55;refresh(true);
}
function apply(){
  let last=-1;
  const seconds=limit($('seconds').value,1,120,15);
  const lines=$('lines').value.split('\n').filter(line=>line.trim()).map(line=>{
    const [start,id,...rest]=line.split('|').map(v=>v.trim());
    if(!start||!Number.isFinite(+start)||+start<0||+start>=seconds||+start<=last||!Object.hasOwn(cast,id)||!rest.join('').trim())
      throw Error('Cue times must increase and stay inside the scene. Enter seconds | valid character ID | dialogue.');
    last=+start;return [last,id,rest.join(' | ').slice(0,500)];
  });
  if(lines.length>22)throw Error('Use up to 22 dialogue cues per scene.');
  if(shots.at(-1).end-current().seconds+seconds>maxDuration)throw Error('Maximum timeline length is 10 minutes.');
  Object.assign(current(),{
    title:$('sceneTitle').value.trim()||'Untitled scene',set:$('location').value,action:$('action').value,seconds,
    camera:$('camera').value,zoom:limit($('zoom').value,.6,2,1),rotation:limit($('rotation').value,-30,30),
    caption:$('caption').value.trim(),photoMode:$('photoMode').value,lines,cast:[...$('castList').querySelectorAll(':checked')].map(el=>el.value)
  });
  afterEdit();status('Scene updated.');
}
function split(){
  const s=current();
  const point=Math.round((time-shots[selected].start)*10)/10;
  if(point<1||point>s.seconds-1)throw Error('Seek inside the selected scene, at least one second away from either edge.');
  const second={...s,id:uuid(),title:(s.title+' · continued').slice(0,80),seconds:Math.round((s.seconds-point)*10)/10,
    lines:s.lines.filter(l=>l[0]>=point).map(([start,id,text])=>[Math.round((start-point)*10)/10,id,text])};
  project.scenes.splice(selected,1,{...s,seconds:point,lines:s.lines.filter(l=>l[0]<point)},second);
  selected++;afterEdit();
}
function join(){
  const a=current(),b=project.scenes[selected+1];
  if(!b)throw Error('Select a scene with another scene after it.');
  if(a.set!==b.set||a.action!==b.action)throw Error('Join applies to adjacent scenes with the same location and action.');
  if(a.seconds+b.seconds>120||a.lines.length+b.lines.length>22)throw Error('The combined scene exceeds 120 seconds or 22 cues.');
  project.scenes.splice(selected,2,{...a,seconds:a.seconds+b.seconds,cast:[...new Set([...a.cast,...b.cast])],
    lines:[...a.lines,...b.lines.map(([start,id,text])=>[a.seconds+start,id,text])]});
  afterEdit();
}
function move(delta){
  const next=selected+delta;
  if(next<0||next>=project.scenes.length)return;
  [project.scenes[selected],project.scenes[next]]=[project.scenes[next],project.scenes[selected]];
  selected=next;afterEdit();
}
function generate(){
  syncMetadata();
  if(!project.concept)throw Error('Enter a story concept first.');
  const sections=project.concept.match(/[^।.!?\n]+[।.!?]?/g)?.map(x=>x.trim()).filter(Boolean)||[];
  if(!sections.length)throw Error('Enter at least one sentence describing the story.');
  const total=Number($('target').value);
  const count=Math.min(30,Math.max(total/40|0,sections.length));
  const per=Math.floor(total/count);
  const cat=/बिल्ली|मिन्नी|cat/i.test(project.concept);
  const interludes=[
    ['ठहराव','चिंटू ने एक पल रुककर चारों ओर देखा।'],
    ['प्रतिक्रिया','कुछ देर तक वह सोचता रहा कि आगे क्या करे।'],
    ['आसपास','उसने आसपास की आवाज़ें सुनीं और धीरे से आगे बढ़ा।'],
    ['अगला पल','जिस बात पर पहले किसी ने ध्यान नहीं दिया था, वह अब सबके सामने थी।'],
    ['याद','उसने सोचा कि यह दिन उसे बहुत दिनों तक याद रहेगा।']
  ];
  project.scenes=Array.from({length:count},(_,i)=>{
    const source=Math.min(sections.length-1,Math.floor(i*sections.length/count));
    const line=sections[source].slice(0,500);
    const isStoryBeat=i===0||Math.floor((i-1)*sections.length/count)!==source;
    const [beat,bridge]=interludes[(i-source-1+interludes.length)%interludes.length]||interludes[0];
    const narration=isStoryBeat?line:bridge;
    const school=/स्कूल|कक्षा|टीचर|school|class/i.test(line);
    const kitchen=/रसोई|नाश्ता|टिफिन|breakfast/i.test(line);
    const street=/गली|सड़क|दौड़|street/i.test(line);
    const set=school?'school':kitchen?'kitchen':street?'street':'home';
    const action=cat&&/बैग|bag/i.test(line)?(school?'reveal':'hide'):street?'walk':school?'class':'idle';
    return {id:uuid(),title:isStoryBeat?line.slice(0,38):beat,set,action,
      seconds:per+(i===count-1?total-per*count:0),cast:['chintu',...(cat?['cat']:[]),...(school?['teacher']:['mother'])],
      lines:[[1,'narrator',narration]]};
  });
  setProjectId();selected=0;afterEdit();
  status('Storyboard created from the supplied sentences. Add or edit dialogue in Scene.');
}
const action={
  apply,save,split,join,generate,
  add:()=>{
    if(project.scenes.length>=70||shots.at(-1).end+15>maxDuration)throw Error('The timeline is full.');
    project.scenes.splice(++selected,0,blank());afterEdit();
  },
  earlier:()=>move(-1),later:()=>move(1),
  clearPhoto:()=>{delete current().photo;afterEdit();status('Scene photo removed.');},
  remove:()=>{
    if(project.scenes.length<2)throw Error('Keep at least one scene in a project.');
    project.scenes.splice(selected,1);selected=Math.min(selected,project.scenes.length-1);afterEdit();
  },
  backup:()=>{
    syncMetadata();download(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),filename()+'.json');
  },
  thumb:()=>$('screen').toBlob(blob=>{if(blob)download(blob,filename()+'.png');})
};
for(const [id,handler] of Object.entries(action))$(id).onclick=()=>{
  if(controller)return;
  try{handler();}catch(error){status(error.message);}
};
$('saved').onchange=()=>{
  if(controller||!Object.hasOwn(projects,$('saved').value))return;
  try{project=validate(projects[$('saved').value]);load();status('Saved episode loaded.');}catch(error){status(error.message);}
};
$('photo').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';
  if(!file||controller)return;
  const scene=current();
  const mode=$('photoMode').value;
  try{
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8000000)
      throw Error('Choose a JPEG, PNG or WebP photo up to 8 MB.');
    const image=await createImageBitmap(file);
    const canvas=document.createElement('canvas');
    const ratio=Math.min(1,(mode==='key'?480:960)/Math.max(image.width,image.height));
    canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    image.close();
    if(mode==='key'){
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      for(let i=0;i<pixels.data.length;i+=4){
        const [r,g,b]=pixels.data.subarray(i,i+3);
        if(g>70&&g>r*1.23&&g>b*1.19)pixels.data[i+3]=0;
      }
      ctx.putImageData(pixels,0,0);
    }
    const data=mode==='key'?canvas.toDataURL('image/png'):canvas.toDataURL('image/jpeg',.76);
    const otherBytes=project.scenes.filter(item=>item!==scene).reduce((sum,item)=>sum+(item.photo?.length||0),0);
    if(data.length>=280000||otherBytes+data.length>1800000)throw Error('Photo exceeds this project’s embedded image allowance. Use a smaller photo.');
    if(controller||!project.scenes.includes(scene))return;
    scene.photoMode=mode;scene.photo=data;
    const decode=new Image();decode.src=data;await decode.decode();
    refresh(true);status('Photo added to the scene.');
  }catch(error){status(error.message);}
};
$('import').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';
  if(!file||controller)return;
  try{
    if(file.size>3000000)throw Error('Project JSON is too large.');
    project=validate(JSON.parse(await file.text()));
    setProjectId();load();status('Project imported as a new copy.');
  }catch(error){status(error.message);}
};
for(const button of document.querySelectorAll('[data-panel]'))button.onclick=()=>{
  for(const item of document.querySelectorAll('[data-panel]')){
    const active=item===button;
    item.setAttribute('aria-pressed',String(active));$(item.dataset.panel).hidden=!active;
  }
};
for(const name of settingsKeys)$(name).onchange=()=>{
  if(controller)return;
  project.settings[name]=$(name).type==='checkbox'?$(name).checked:$(name).type==='range'?Number($(name).value):$(name).value;
  refresh();
};
for(const id of ['title','series','season','episodeNo','concept','continuity'])$(id).onchange=()=>{if(!controller){syncMetadata();paint();}};
$('seek').oninput=()=>{
  if(controller)return;
  time=Number($('seek').value);paint();
};
function busy(active){
  for(const control of document.querySelectorAll('main button,main input,main textarea,main select'))control.disabled=active;
  $('stop').disabled=!active;
  $('stopMedia').disabled=!active;
}
function presentVideo(blob,name){
  lastMovie=blob;
  if(videoURL)URL.revokeObjectURL(videoURL);
  videoURL=URL.createObjectURL(blob);
  $('movie').src=videoURL;
  const ext=blob.type.startsWith('video/mp4')?'mp4':'webm';
  $('download').href=videoURL;$('download').download=name+'.'+ext;
  $('download').textContent='Download '+ext.toUpperCase();
  $('convert').hidden=ext==='mp4';
  $('output').hidden=false;
  return ext;
}
async function mediaJob(file,options,target,name){
  if(controller)return;
  const job=new AbortController();
  controller=job;busy(true);
  const tell=message=>{target.textContent=message;};
  try{
    tell('Loading the MP4 encoder…');
    const blob=await encodeMP4(file,{options,signal:job.signal,onProgress:fraction=>tell('Encoding MP4 · '+Math.round(fraction*100)+'%')});
    presentVideo(blob,name);
    tell('MP4 ready in Rendered video.');
    $('output').scrollIntoView({block:'nearest'});
  }catch(error){tell(error.name==='AbortError'?'Stopped.':'MP4 export failed. '+error.message);}
  finally{controller=null;busy(false);}
}
$('mediaForm').onsubmit=event=>{
  event.preventDefault();
  const file=$('mediaFile').files[0];
  if(!file)return;
  const options={
    start:Number($('mediaStart').value),duration:Number($('mediaDuration').value),crop:Number($('mediaCrop').value),
    rotate:Number($('mediaRotate').value),width:Number($('mediaWidth').value),filter:$('mediaFilter').value,
    volume:Number($('mediaVolume').value)/100
  };
  mediaJob(file,options,$('mediaStatus'),'edited-video');
};
$('convert').onclick=()=>{if(lastMovie)mediaJob(lastMovie,{},$('status'),filename());};
$('stopMedia').onclick=()=>controller?.abort();
async function produce(record){
  if(controller)return;
  if(record&&!recordingType()){status('Video recording is unavailable in this browser.');return;}
  const job=new AbortController();
  let context;
  controller=job;busy(true);
  let from=time;
  try{
    context=new AudioContext();
    await context.resume();
    syncMetadata();
    status('Preparing Hindi voices and soundtrack…');
    audioCache??=await soundtrack(project.scenes,renderSettings(),(done,total)=>{
      if(job.signal.aborted)throw new DOMException('Stopped','AbortError');
      status('Preparing dialogue '+done+' of '+total+'…');
    });
    if(job.signal.aborted)throw new DOMException('Stopped','AbortError');
    let canvas=$('screen');
    if(record){
      canvas=document.createElement('canvas');
      [canvas.width,canvas.height]=formats[$('format').value];
      from=0;
    }else if(from>=audioCache.seconds-.1)from=0;
    const preview=$('screen').getContext('2d');
    const result=await playProduction(canvas,project.scenes,audioCache,renderSettings(),project.title,{
      record,context,signal:job.signal,from,onFrame:(t,total)=>{
        time=t;displayTime(t);
        if(record){
          preview.fillStyle='#171522';preview.fillRect(0,0,$('screen').width,$('screen').height);
          const width=Math.min($('screen').width,$('screen').height*canvas.width/canvas.height);
          const height=width*canvas.height/canvas.width;
          preview.drawImage(canvas,($('screen').width-width)/2,($('screen').height-height)/2,width,height);
        }
        const message=(record?'Rendering ':'Playing ')+mmss(t)+' / '+mmss(total);
        if(message!==$('status').textContent)status(message);
      }
    });
    if(result){
      const ext=presentVideo(result,filename());
      status('Export ready · '+ext.toUpperCase()+' · '+canvas.width+' × '+canvas.height);
    }else status('Playback complete.');
  }catch(error){
    status(error.name==='AbortError'?'Stopped.':('Production failed. '+error.message));
  }finally{
    if(context && context.state!=='closed') await context.close();
    controller=null;busy(false);paint();
  }
}
function srtTime(seconds){
  const ms=Math.round(seconds*1000);
  return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60]
    .map(value=>String(value).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0');
}
$('srt').onclick=async()=>{
  if(controller)return;
  const job=new AbortController();
  controller=job;busy(true);
  try{
    audioCache??=await soundtrack(project.scenes,renderSettings(),(done,total)=>{
      if(job.signal.aborted)throw new DOMException('Stopped','AbortError');
      status('Preparing subtitle timing '+done+' of '+total+'…');
    });
    const srt=audioCache.cues.filter(c=>c.end>c.start).map((cue,i)=>
      [i+1,srtTime(cue.start)+' --> '+srtTime(cue.end),cue.text].join('\n')).join('\n\n');
    if(!srt)throw Error('There are no dialogue cues to export.');
    download(new Blob(['\ufeff',srt+'\n'],{type:'text/plain;charset=utf-8'}),filename()+'.srt');
    status('Subtitles exported.');
  }catch(error){status(error.name==='AbortError'?'Stopped.':error.message);}
  finally{controller=null;busy(false);paint();}
};
$('play').onclick=()=>produce(false);
$('export').onclick=()=>produce(true);
$('stop').onclick=()=>controller?.abort();
savedList();
load();
