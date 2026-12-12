const el=id=>document.getElementById(id);
let tabId,sessionId,granted=false,working=false,engineOk=false;
function refresh(){
  const ready=granted&&engineOk;
  el('headline').textContent=ready?'You’re ready to dictate':granted?'Your microphone is enabled':'Type with your voice';
  el('intro').textContent=ready?'Try a sentence here or switch to a website and start typing with your voice.':
    'Allow microphone access to dictate in English. Speech recognition runs on this computer, even offline.';
  el('allow').hidden=granted;
  el('ready').hidden=!ready;
  el('state').hidden=ready;
  if(granted&&!engineOk)el('state').textContent=working?'Starting speech recognition…':'Open Preferences and try Fast mode.';
}
async function check(prefs){
  working=true;engineOk=false;el('engine').textContent='Starting engine…';refresh();
  try{
    const reply=await chrome.runtime.sendMessage({to:'test',prefs});
    if(!reply?.device)throw Error();
    el('engine').textContent=(reply.model==='tiny'?'Tiny.en':'Base.en')+' · '+(reply.device==='webgpu'?'GPU + CPU':'CPU');
    engineOk=true;
  }catch{el('engine').textContent='Engine unavailable'}
  finally{working=false;refresh()}
}
async function access(value){
  granted=value;
  await chrome.storage.local.set({enabled:value});
  refresh();
}
el('allow').onclick=async()=>{
  el('allow').disabled=true;
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    stream.getTracks().forEach(track=>track.stop());
    await access(true);
  }catch(e){
    el('state').textContent=e.name==='NotAllowedError'?'Allow the microphone in Chrome and your system privacy settings, then try again.':'Check that a microphone is connected and available, then try again.';
  }finally{el('allow').disabled=false}
};
async function init(){
  tabId=(await chrome.tabs.getCurrent()).id;
  const prefs=options(await chrome.storage.local.get(defaults));
  el('mode').value=prefs.mode;
  for(const id of ['punctuation','commands'])el(id).checked=prefs[id];
  el('names').value=prefs.names;
  check(prefs);
  chrome.commands.getAll().then(list=>{
    el('shortcut').textContent=list.find(x=>x.name==='dictate')?.shortcut||'a shortcut set at chrome://extensions/shortcuts';
  });
  const permission=await navigator.permissions.query({name:'microphone'});
  permission.onchange=()=>{
    if(permission.state!=='granted')el('state').textContent='Choose Allow when Chrome asks.';
    access(permission.state==='granted');
  };
  if(permission.state==='granted')await access(true);
}
el('save').onclick=async()=>{
  const prefs=options({mode:el('mode').value,commands:el('commands').checked,punctuation:el('punctuation').checked,names:el('names').value.trim()});
  if(entries(prefs).length!==prefs.names.split('\n').filter(l=>l.trim()).length){
    el('result').textContent='Check your arrows and the 25 line limit.';return;
  }
  if(sessionId||working){el('result').textContent='Wait until dictation and setup finish.';return}
  await chrome.storage.local.set(prefs);
  el('result').textContent='Saved on this device.';
  await check(prefs);
};
el('try').onclick=async()=>{
  try{
    if(!await chrome.runtime.sendMessage({to:'practice'}))throw Error();
  }catch{el('status').textContent='Finish any other dictation and try again.'}
};
chrome.runtime.onMessage.addListener((m,from,respond)=>{
  if(m?.to!=='preview'||from.id!==chrome.runtime.id||m.tab!==tabId)return;
  if(m.event==='begin'){
    if(el('ready').hidden||document.hidden){respond(false);return}
    sessionId=m.id;
    el('preview').textContent='';el('preview').classList.add('filled');
    el('status').textContent='Starting microphone…';el('try').textContent='Finish dictation';
    document.body.classList.add('recording');
  }
  if(m.id!==sessionId){respond(false);return}
  if(m.event==='tick')el('status').textContent='Listening · '+m.seconds+' s';
  if(m.event==='finishing'){el('status').textContent='Finishing…';el('try').disabled=true}
  if(m.event==='draft'||m.event==='final')el('preview').textContent=m.text;
  if(m.event==='end'){
    sessionId=null;el('status').textContent=m.note||'Microphone off · This practice stays here.';
    el('try').textContent='Try again';el('try').disabled=false;document.body.classList.remove('recording');
  }
  respond(true);
});
window.addEventListener('keydown',e=>{
  if(!sessionId||!['Escape','Enter'].includes(e.key))return;
  e.preventDefault();
  chrome.runtime.sendMessage({to:'worker',event:e.key==='Escape'?'cancel':'stop',id:sessionId}).catch(()=>{});
});
init();
