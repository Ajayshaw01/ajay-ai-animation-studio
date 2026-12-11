const coreURL='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js';
const wasmURL=coreURL.replace(/\.js$/,'.wasm');
self.onmessage=async ({data:{file,options}})=>{
  try{
    importScripts(coreURL);
    const core=await createFFmpegCore({mainScriptUrlOrBlob:coreURL+'#'+btoa(JSON.stringify({wasmURL}))});
    core.setProgress(({progress})=>self.postMessage({progress}));
    core.FS.writeFile('input-video',new Uint8Array(await file.arrayBuffer()));
    const args=['-hide_banner','-i','input-video','-map','0:v:0','-map','0:a:0?'];
    if(options.start)args.push('-ss',String(options.start));
    if(options.duration)args.push('-t',String(options.duration));
    const filters=[];
    if(options.crop){
      const fraction=(1-options.crop/100).toFixed(4);
      filters.push('crop=trunc(iw*'+fraction+'/2)*2:trunc(ih*'+fraction+'/2)*2');
    }
    if(options.rotate===90)filters.push('transpose=clock');
    if(options.rotate===180)filters.push('hflip','vflip');
    if(options.rotate===270)filters.push('transpose=cclock');
    if(options.width)filters.push('scale='+options.width+':-2','setsar=1');
    if(options.filter==='mono')filters.push('hue=s=0');
    if(filters.length)args.push('-vf',filters.join(','));
    if(options.volume!==1)args.push('-af','volume='+options.volume);
    const exit=core.exec(...args,'-c:v','libx264','-preset','ultrafast','-crf','22','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','output.mp4');
    if(exit!==0)throw Error('This video or its selected settings could not be encoded.');
    const bytes=core.FS.readFile('output.mp4');
    if(!bytes.length)throw Error('The selected time range produced no video.');
    self.postMessage({bytes},[bytes.buffer]);
  }catch(error){self.postMessage({error:error.message||'Video conversion failed.'});}
};
