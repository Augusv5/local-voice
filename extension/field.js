(()=>{
  if(globalThis.localVoiceLive===chrome.runtime.id)return;
  globalThis.localVoiceLive=chrome.runtime.id;
  let live=null,chip,readout,dot,expiration;
  function show(msg,level=0,delay=0){
    clearTimeout(expiration);
    if(!chip){
      chip=document.createElement('div');
      chip.style.cssText='all:initial!important;pointer-events:none!important;position:fixed!important;z-index:2147483647!important;bottom:15px!important;right:18px!important;display:block!important;';
      const root=chip.attachShadow({mode:'closed'}),box=document.createElement('div');
      box.style.cssText='display:flex;align-items:center;gap:8px;color:white;background:#142340;padding:8px 13px;border-radius:20px;font:500 13px/1.35 system-ui;box-shadow:0 4px 14px #0002;max-width:80vw';
      dot=document.createElement('span');dot.style.cssText='background:#65ecc4;border-radius:50%;width:7px;height:7px;transition:box-shadow .16s;';
      readout=document.createElement('span');box.append(dot,readout);root.append(box);document.documentElement.append(chip);
    }
    readout.textContent=msg;dot.style.boxShadow='0 0 0 '+Math.round(level*4)+'px #65ecc44f';
    if(delay)expiration=setTimeout(hide,delay);
  }
  function hide(){clearTimeout(expiration);chip?.remove();chip=null}
  const norm=t=>t.replace(/\u00a0/g,' ');
  function read(el,plain){
    if(plain)return el.value;
    return norm(el.textContent);
  }
  function position(el,plain){
    if(plain)return el.selectionStart===el.selectionEnd?el.selectionStart:null;
    const sel=getSelection();
    if(!sel||!sel.isCollapsed||!sel.rangeCount||!el.contains(sel.anchorNode))return null;
    const r=document.createRange();r.selectNodeContents(el);r.setEnd(sel.anchorNode,sel.anchorOffset);
    return r.toString().length;
  }
  function safe(el){
    return !!el&&el.isConnected&&document.activeElement===el&&!el.readOnly&&!el.disabled&&!el.closest('[inert]')&&
      (el.tagName==='TEXTAREA'||(el.tagName==='INPUT'&&['text','search','url','tel'].includes(el.type))||el.isContentEditable);
  }
  function valid(s){
    return safe(s.el)&&location.href===s.url&&document.visibilityState!=='hidden'&&
      read(s.el,s.plain)===s.before+s.words+s.after&&position(s.el,s.plain)===s.before.length+s.words.length;
  }
  function close(note){
    if(live){clearTimeout(live.guard);live.abort.abort();live=null}
    if(note)show(note,0,3200);else hide();
  }
  function cancel(note='Stopped • draft kept'){
    if(!live)return;
    const id=live.id;close(note);
    chrome.runtime.sendMessage({to:'worker',event:'cancel',id,note}).catch(()=>{});
  }
  function begin(id){
    if(live)close();
    const el=document.activeElement;
    if(!safe(el)||!['https:','http:'].includes(location.protocol)){
      show('Click a text field first',0,2300);return false;
    }
    const plain=!el.isContentEditable,at=position(el,plain);
    if(at==null){show('Place the cursor without selecting text',0,2500);return false}
    const all=read(el,plain);
    const s=live={el,plain,url:location.href,id,before:all.slice(0,at),after:all.slice(at),words:'',abort:new AbortController()};
    const opt={capture:true,signal:s.abort.signal};
    window.addEventListener('keydown',e=>{
      if(!e.isTrusted||s.busy)return;
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel()}
      else if(e.key==='Enter'&&!e.isComposing){
        e.preventDefault();e.stopImmediatePropagation();
        chrome.runtime.sendMessage({to:'worker',event:'stop',id}).catch(()=>cancel());
      }
    },opt);
    el.addEventListener('beforeinput',()=>{if(!s.busy)cancel('Stopped • you started editing')},opt);
    el.addEventListener('blur',()=>{if(!s.busy)cancel('Stopped • field changed')},opt);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()},opt);
    window.addEventListener('pagehide',()=>cancel(),opt);
    s.guard=setTimeout(()=>cancel('Dictation timed out'),175000);
    show('Starting microphone…');return true;
  }
  function selectDraft(s,keep){
    const from=s.before.length+keep,to=s.before.length+s.words.length;
    const old=s.words.slice(keep);
    if(!old)return true;
    if(s.plain){s.el.setSelectionRange(from,to);return s.el.value.slice(s.el.selectionStart,s.el.selectionEnd)===old}
    const walk=document.createTreeWalker(s.el,NodeFilter.SHOW_TEXT);
    const r=document.createRange();let n,offset=0,begun=false;
    while(n=walk.nextNode()){
      const end=offset+n.length;
      if(!begun&&from>=offset&&from<end){r.setStart(n,from-offset);begun=true}
      if(begun&&to<=end){
        r.setEnd(n,to-offset);
        if(norm(r.toString())!==old||r.cloneContents().querySelector('br,img,hr,[contenteditable="false"]'))return false;
        const sel=getSelection();sel.removeAllRanges();sel.addRange(r);
        return norm(sel.toString())===old;
      }
      offset=end;
    }
    return false;
  }
  function write(s,words){
    if(!words)return false;
    const entry=(s.before&&/[^\s([{]$/u.test(s.before)&&!/^[,.!?;:]/.test(words)?' ':'')+words;
    if(entry===s.words)return true;
    if(s.plain&&s.el.maxLength>=0&&s.before.length+entry.length+s.after.length>s.el.maxLength)return false;
    s.busy=true;
    try{
      // Append when possible. Otherwise replace only the changed word and what follows.
      let keep=0;
      while(keep<s.words.length&&s.words[keep]===entry[keep])keep++;
      if(keep<s.words.length&&keep>0)keep=entry.lastIndexOf(' ',keep-1)+1;
      if(keep>=entry.length)keep=0;
      const tail=entry.slice(keep);
      if(!selectDraft(s,keep))return false;
      const done=document.execCommand('insertText',false,tail);
      if(!done&&read(s.el,s.plain)===s.before+s.words+s.after){
        if(!s.plain){getSelection().collapseToEnd();return false}
        const start=s.before.length;
        s.el.setRangeText(tail,start+keep,start+s.words.length,'end');
        s.el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:tail}));
      }
      s.words=entry;
      return valid(s);
    }finally{s.busy=false}
  }
  chrome.runtime.onMessage.addListener((m,from,respond)=>{
    if(m?.to!=='field'||from.id!==chrome.runtime.id)return;
    if(m.event==='begin'){respond(begin(m.id));return}
    const s=live;
    if(!s||s.id!==m.id){respond(false);return}
    if(m.event==='end'){close(m.note);respond(true);return}
    if(!valid(s)){cancel('Stopped • cursor or field changed');respond(false);return}
    if(m.event==='tick')show('Listening  ·  '+Math.floor(m.seconds/60)+':'+String(m.seconds%60).padStart(2,'0')+'  ·  Enter to finish',m.level);
    if(m.event==='finishing')show('Finishing…');
    if(m.event==='draft'||m.event==='final'){
      try{
        if(!write(s,m.text)){cancel('Stopped • this editor changed the draft');respond(false);return}
      }catch{cancel('Stopped • editor unavailable');respond(false);return}
    }
    respond(true);
  });
})();
