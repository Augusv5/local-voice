// One running model. Switching engines drops the entire runtime, including
// failed WebGPU initialization state. Never queue more than one live draft.
let engine,loaded,mode,idle,queue=Promise.resolve();
function dispose(){
  engine?.terminate();
  engine=loaded=mode=null;
}
function request(message){
  const w=engine;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>end(),message.kind==='load'?35000:30000);
    function end(data){
      clearTimeout(timer);
      w.onmessage=w.onerror=w.onmessageerror=null;
      if(data&&!data.error)resolve(data);
      else reject(Error('Local speech engine failed'));
    }
    w.onmessage=e=>end(e.data);
    w.onerror=w.onmessageerror=()=>end();
    w.postMessage(message);
  });
}
function speech(preference,audio=null,relevant=()=>true){
  const result=queue.then(async()=>{
    clearTimeout(idle);
    try{
      for(const [attempt,choice] of [preference,'fast'].entries()){
        if(!relevant())return {text:''};
        try{
          if(!engine||mode!==preference){
            dispose();
            engine=new Worker('engine.js',{type:'module'});
            loaded=await request({kind:'load',choice,singleThread:attempt>0});
            mode=preference;
          }
          if(!audio)return loaded;
          if(!relevant())return {text:''};
          return await request({kind:'asr',audio});
        }catch(e){
          dispose();
          if(attempt>0)throw e;
        }
      }
    }finally{
      idle=setTimeout(dispose,180000);
    }
  });
  queue=result.catch(()=>{});
  return result;
}
