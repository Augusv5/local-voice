importScripts('words.js');
let session=null,opening=false;
const runtime=chrome.runtime;
const audioPage=runtime.getURL('audio.html');
runtime.onInstalled.addListener(({reason})=>{if(reason==='install')runtime.openOptionsPage()});
const mic=(command,id,prefs)=>runtime.sendMessage({to:'audio',command,id,prefs});
const field=(s,event,data={})=>s.practice?
  runtime.sendMessage({to:'preview',tab:s.tab,event,id:s.id,...data}):
  chrome.tabs.sendMessage(s.tab,{to:'field',event,id:s.id,...data},{documentId:s.doc});
function badge(label='',warning=false){
  chrome.action.setBadgeBackgroundColor({color:warning?'#b3362e':'#264BB3'}).catch(()=>{});
  chrome.action.setBadgeText({text:label}).catch(()=>{});
}
function finish(s,note='',abort=false){
  if(session!==s)return;
  session=null;
  if(abort)mic('abort',s.id).catch(()=>{});
  field(s,'end',{note}).catch(()=>{});
  badge();
}
let creating;
function openAudio(){
  return creating??=(async()=>{
    const running=await runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[audioPage]});
    if(!running.length)await chrome.offscreen.createDocument({url:'audio.html',reasons:['USER_MEDIA','WORKERS'],
      justification:'Record speech and run the local model in a worker while the text box keeps focus.'});
  })().finally(()=>{creating=null});
}
async function toggle(tab){
  if(session){
    const s=session;
    if(s.stopping)return;
    s.stopping=true;
    badge('…');
    try{await mic('stop',s.id)}catch{finish(s,'Recorder disconnected',true)}
    return;
  }
  if(opening)return;
  opening=true;
  let s;
  try{
    if(!tab?.id)[tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
    if(!(await chrome.storage.local.get({enabled:false})).enabled){await runtime.openOptionsPage();return}
    const [page]=await runtime.getContexts({contextTypes:['TAB'],tabIds:[tab.id],documentUrls:[runtime.getURL('setup.html')]});
    const [target]=page?[page]:await chrome.scripting.executeScript({target:{tabId:tab.id},files:['field.js']});
    s={tab:tab.id,doc:target.documentId,id:crypto.randomUUID(),practice:!!page};
    if(!await field(s,'begin'))return;
    const prefs=options(await chrome.storage.local.get(defaults));
    await openAudio();
    if(!await field(s,'check')){await field(s,'end');return}
    session=s;
    badge('MIC');
    if(!await mic('start',s.id,prefs))throw Error('Recorder unavailable');
  }catch{
    if(s&&session===s)finish(s,'Could not start the recorder. Check extension settings.',true);
    else{
      if(s)field(s,'end',{note:'Local Voice could not start.'}).catch(()=>{});
      badge('!',true);setTimeout(()=>{if(!session)badge()},2200);
    }
  }finally{opening=false}
}
chrome.action.onClicked.addListener(toggle);
chrome.commands.onCommand.addListener((name,tab)=>{if(name==='dictate')toggle(tab)});
chrome.tabs.onRemoved.addListener(id=>{if(session?.tab===id)finish(session,'',true)});
chrome.tabs.onActivated.addListener(info=>{if(session&&session.tab!==info.tabId)finish(session,'Stopped • tab changed',true)});
runtime.onMessage.addListener((m,from,respond)=>{
  if(m?.to==='practice'&&from.tab&&from.id===runtime.id&&from.url===runtime.getURL('setup.html')){
    if(session&&session.tab!==from.tab.id){respond(false);return}
    toggle(from.tab).then(()=>respond(true));return true;
  }
  if(m?.to==='test'&&from.id===runtime.id&&from.url===runtime.getURL('setup.html')){
    if(session||opening){respond({error:'Finish dictation before checking the engine.'});return}
    openAudio().then(()=>mic('test',null,options(m.prefs))).then(respond).catch(()=>respond({error:'Please reload the extension in Chrome.'}));
    return true;
  }
  const s=session;
  if(m?.to!=='worker'||!s||m.id!==s.id)return;
  if(from.tab&&from.url!==audioPage){
    if(from.documentId===s.doc&&from.tab.id===s.tab){
      if(m.event==='cancel')finish(s,m.note||'Stopped',true);
      if(m.event==='stop')toggle();
    }
    return;
  }
  if(from.url!==audioPage||from.id!==runtime.id)return;
  (async()=>{
    if(m.event==='fail'){
      finish(s,m.note,true);
      if(m.denied){await chrome.storage.local.set({enabled:false});await runtime.openOptionsPage()}
      return false;
    }
    if(m.event==='finishing'){s.stopping=true;badge('…')}
    if(!await field(s,m.event,{text:m.text,seconds:m.seconds,level:m.level})){
      finish(s,'Stopped • field changed',true);return false;
    }
    if(m.event==='final')finish(s,'');
    return true;
  })().then(respond).catch(()=>{finish(s,'',true);respond(false)});
  return true;
});
