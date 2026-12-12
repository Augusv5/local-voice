let current;
const rate=16000;
function teardown(s){
  clearTimeout(s.limit);clearInterval(s.pulse);clearTimeout(s.timeout);
  s.stream?.getTracks().forEach(t=>t.stop());
  s.node?.disconnect();s.src?.disconnect();
  if(s.ac&&s.ac.state!=='closed')s.ac.close().catch(()=>{});
  s.stream=null;s.node=null;s.src=null;s.ac=null;
}
function abort(s){
  if(!s)return;
  if(current===s)current=null;
  teardown(s);
}
async function emit(s,event,extra={}){
  if(current!==s)return false;
  try{
    const ok=await chrome.runtime.sendMessage({to:'worker',id:s.id,event,...extra});
    if(!ok)abort(s);
    return ok;
  }catch{abort(s);return false}
}
function fail(s,note,denied=false){
  if(current!==s)return;
  teardown(s);emit(s,'fail',{note,denied});current=null;
}
function segment(){
  return {pcm:new Int16Array(rate*30),n:0,voice:0,loud:0,prev:0,words:'',sealed:false};
}
function phrase(s){return s.parts.map(p=>p.words).filter(Boolean).join(' ')}
function display(s,final=false){
  const words=phrase(s);
  if(!words)return;
  if(!final&&words===s.last)return;
  s.last=words;
  // Never run two edits in the target field at once.
  s.updates=s.updates.then(()=>current===s&&(!s.stopping||final)?emit(s,final?'final':'draft',{text:words}):false);
  return s.updates;
}
async function recognize(s,p,final,end){
  const audio=Float32Array.from(p.pcm.subarray(0,end),x=>x/32768);
  const answer=await speech(s.prefs.mode,audio,()=>current===s&&(final||(!s.stopping&&!p.sealed)));
  return clean(answer.text,s.prefs,final);
}
async function decode(s,p,final){
  const end=Math.min(p.n,p.voice+5600);
  const words=final&&p.preview?.end===end?await p.preview.promise:await recognize(s,p,final,end);
  if(current!==s||(!final&&(s.stopping||p.sealed)))return;
  if(!words)return;
  // Ignore a short-lived retreat while a last syllable is still unfinished.
  if(!final&&p.words.length>words.length+10&&p.words.startsWith(words))return;
  p.words=words;
  if(!s.stopping)await display(s);
}
function seal(s,p){
  if(p.sealed)return;
  p.sealed=true;
  if(p.loud<2||p.n<4200){p.pcm=null;return}
  // Queue one definitive transcript for each completed segment.
  s.finals=s.finals.then(async()=>{
    if(current!==s)return;
    try{await decode(s,p,true)}
    catch(e){s.warning=e.message; if(!p.words)fail(s,'Check the local engine in extension options')}
    finally{p.pcm=null}
  });
}
function block(s,data){
  if(s!==current||!data)return;
  const p=s.parts.at(-1);
  if(p.n+data.length>p.pcm.length)return;
  p.pcm.set(data,p.n);p.n+=data.length;s.total+=data.length;
  let power=0;
  for(const sample of data)power+=sample*sample;
  const rms=Math.sqrt(power/data.length);
  s.level=Math.max(rms,s.level);
  if(rms>85){p.voice=p.n;p.loud++}
  if(s.stopping)return;
  if(s.total>=120*rate||p.n>=29.9*rate){stop(s);return}
  // Split on pauses, never deliberately cut a word to start another window.
  const gap=p.n-p.voice;
  if((!p.loud&&p.n>=6*rate)||(p.n>=16*rate&&gap>=(p.n>24*rate?0.45:1.0)*rate)){
    seal(s,p);s.parts.push(segment());return;
  }
  // A pause is a chance to start the full pass, not an instruction to cut the sentence.
  // Cache only the exact audio range. Speech after the pause invalidates it.
  if(p.loud>=4&&gap>=0.65*rate&&p.n>=1.5*rate&&!s.polishing&&p.preview?.end!==p.voice+5600){
    const end=p.voice+5600;
    s.polishing=true;
    const promise=recognize(s,p,true,end).finally(()=>{s.polishing=false});
    p.preview={end,promise};
    promise.catch(()=>{if(p.preview?.promise===promise)p.preview=null});
  }
  if(!s.busy&&!s.polishing&&gap<0.6*rate&&p.loud>=3&&p.n>=10400&&p.n-p.prev>=6400&&p.voice>p.prev){
    p.prev=p.n;s.busy=true;
    decode(s,p,false).catch(()=>{
      if(!s.stopping&&!p.sealed)fail(s,'Local Voice disconnected • check extension options');
    }).finally(()=>{s.busy=false});
  }
}
async function start(s){

  if(current!==s)return;
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
    if(current!==s){stream.getTracks().forEach(t=>t.stop());return}
    s.stream=stream;
    stream.getAudioTracks()[0].onended=()=>{if(!s.stopping)fail(s,'Microphone disconnected')};
    const ac=s.ac=new AudioContext({sampleRate:16000});
    await ac.audioWorklet.addModule('mic.js');
    if(current!==s)return;
    if(ac.state!=='running')await ac.resume();
    if(current!==s)return;
    if(ac.state!=='running'||ac.sampleRate!==16000)throw Error();
    s.src=ac.createMediaStreamSource(stream);
    s.node=new AudioWorkletNode(ac,'local-mic',{numberOfOutputs:1,outputChannelCount:[1]});
    s.node.port.onmessage=e=>block(s,e.data);
    s.node.onprocessorerror=()=>fail(s,'Microphone processing failed');
    s.src.connect(s.node);s.node.connect(ac.destination);
    clearTimeout(s.timeout);
    s.limit=setTimeout(()=>stop(s),120000);
    s.pulse=setInterval(()=>{
      emit(s,'tick',{seconds:Math.floor(s.total/16000),level:Math.min(1,s.level/1600)});
      s.level=0;
    },400);
    await emit(s,'tick',{seconds:0,level:0});
  }catch(e){fail(s,e.name==='NotAllowedError'?'Allow the microphone in Local Voice options':'Check your microphone in Local Voice options',e.name==='NotAllowedError')}
}
async function stop(s){
  if(!s||s.stopping||current!==s)return;
  s.stopping=true;
  if(!s.node)return fail(s,'Stopped');
  clearTimeout(s.limit);clearInterval(s.pulse);
  await new Promise(resolve=>{
    s.node.port.onmessage=e=>{if(e.data===null)resolve();else block(s,e.data)};
    s.node.port.postMessage('stop');setTimeout(resolve,130);
  });
  if(current!==s)return;
  s.node.port.onmessage=null;teardown(s);
  if(!await emit(s,'finishing'))return;
  // Keep the extension service worker aware of slow decodes.
  s.pulse=setInterval(()=>emit(s,'finishing'),10000);
  seal(s,s.parts.at(-1));
  await s.finals;
  if(current!==s)return;
  if(!phrase(s))return fail(s,'No clear speech detected');
  if(s.warning){
    await emit(s,'draft',{text:phrase(s)});
    return fail(s,'Final pass unavailable • draft kept');
  }
  await display(s,true);
  abort(s);
}
chrome.runtime.onMessage.addListener((m,from,respond)=>{
  if(m?.to!=='audio'||from.tab||from.id!==chrome.runtime.id)return;
  if(m.command==='test'){
    if(current){respond({error:'Finish dictation first.'});return}
    speech(options(m.prefs).mode).then(respond).catch(()=>respond({error:'Could not start speech recognition. Try Fast mode below.'}));
    return true;
  }
  if(m.command==='start'){
    abort(current);
    const s=current={id:m.id,total:0,level:0,prefs:options(m.prefs),parts:[segment()],updates:Promise.resolve(),finals:Promise.resolve()};
    s.timeout=setTimeout(()=>fail(s,'Check microphone access in extension options'),9000);
    speech(s.prefs.mode,null,()=>current===s).catch(()=>fail(s,'Speech engine unavailable • try Fast mode in options'));
    start(s);
  }else if(current?.id===m.id){
    if(m.command==='abort')abort(current);
    if(m.command==='stop')stop(current);
  }
  respond(true);
});
