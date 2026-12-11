const empty={start:0,duration:0,crop:0,rotate:0,width:0,filter:'normal',volume:1};
export function encodeMP4(file,{options={},signal,onProgress=()=>{}}={}){
  if(file.size>120*1024*1024)return Promise.reject(Error('Choose a video smaller than 120 MB.'));
  return new Promise((resolve,reject)=>{
    const worker=new Worker('./media-worker.js');
    const finish=(value,error)=>{
      worker.terminate();
      signal?.removeEventListener('abort',stop);
      if(error)reject(error);
      else resolve(value);
    };
    const stop=()=>finish(null,new DOMException('Stopped','AbortError'));
    if(signal?.aborted){stop();return;}
    signal?.addEventListener('abort',stop,{once:true});
    worker.onmessage=({data})=>{
      if(data.error)finish(null,Error(data.error));
      else if(data.bytes)finish(new Blob([data.bytes],{type:'video/mp4'}));
      else if(Number.isFinite(data.progress))onProgress(Math.max(0,Math.min(1,data.progress)));
    };
    worker.onerror=()=>finish(null,Error('The browser video encoder could not start.'));
    worker.postMessage({file,options:{...empty,...options}});
  });
}
