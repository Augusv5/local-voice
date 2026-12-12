const defaults={mode:'auto',punctuation:true,names:'',commands:false};
function options(data={}){
  return {
    mode:['fast','auto','quality'].includes(data.mode)?data.mode:'auto',
    punctuation:data.punctuation!==false,
    commands:!!data.commands,
    names:typeof data.names==='string'?data.names.slice(0,600):''
  };
}
function entries(settings){
  return settings.names.split(/\n/).map(line=>line.split('=>').map(x=>x.trim()))
    .filter(x=>x.length<=2&&x.every(t=>t&&t.length<=70)).slice(0,25);
}
function clean(raw,settings,final){
  let t=raw.replace(/\s+/gu,' ').trim();
  if(!t||/^[\[(](silence|music|blank_audio|noise|inaudible|applause|laughter|background noise)[\])][.!]?$/i.test(t))return '';
  const vocab=entries(settings).sort((a,b)=>b[0].length-a[0].length);
  for(const [heard,correct=heard] of vocab){
    const literal=heard.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    t=t.replace(new RegExp('(?<![\\p{L}\\p{N}_])'+literal+'(?![\\p{L}\\p{N}_])','giu'),()=>correct);
  }
  if(settings.commands){
    const marks={'comma':',','period':'.','full stop':'.','question mark':'?','exclamation mark':'!','colon':':','semicolon':';'};
    t=t.replace(/[,.:;!?]?\s*\binsert (comma|period|full stop|question mark|exclamation mark|colon|semicolon)\b[.,:;!?]?/gi,(_,name)=>marks[name.toLowerCase()]).trim();
  }
  if(!final){
    // Avoid a flickering sentence ending that changes after each additional word.
    return t.replace(/([a-z0-9])(?:\.{1,3}|[,!?])$/u,'$1');
  }
  if(settings.punctuation){
    t=t.replace(/\s+([,;:?!])/g,'$1').replace(/\bi(?=\s|[’'](?:m|ll|d|ve)\b|$)/g,'I');
    if(!/^[a-z]+[A-Z]|^https?:|^www\.|^[^ ]+@/.test(t))t=t.replace(/^[a-z]/,c=>c.toUpperCase());
    t=t.replace(/([!?]\s+)([a-z])/g,(_,a,b)=>a+b.toUpperCase());
    const question=/^(?:how (?:do|does|did|can|could|would|is|are|should)|(?:when|what|where|why|who|which) (?:do|does|did|is|are|was|were|can|would|should|will)|(?:can|could|would|will|did|do|are|should) (?:you|i|we|they))\b/i.test(t);
    if(question&&!/[.!?]\s/.test(t)&&/[\p{L}\d]\.?$/u.test(t))t=t.replace(/\.?$/,'?');
    else if(t.split(' ').length>=3&&/[\p{L}\d]$/u.test(t)&&!/(?:https?:\/\/|www\.|@)\S+$/i.test(t))t+='.';
  }
  return t;
}
