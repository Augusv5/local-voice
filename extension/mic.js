class LocalMic extends AudioWorkletProcessor{
  constructor(){
    super();this.buf=new Int16Array(800);this.n=0;
    this.port.onmessage=()=>{
      if(this.n)this.port.postMessage(this.buf.slice(0,this.n));
      this.port.postMessage(null);
    };
  }
  process(inputs){
    const channel=inputs[0]?.[0];
    if(channel)for(const sample of channel){
      this.buf[this.n++]=Math.round(32767*Math.max(-1,Math.min(1,sample)));
      if(this.n===this.buf.length){this.port.postMessage(this.buf);this.n=0}
    }
    return true;
  }
}
registerProcessor('local-mic',LocalMic);
