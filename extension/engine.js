import {env,pipeline} from './vendor/transformers.js';

// All weights, tokenizers, worker code and WebAssembly ship inside this extension.
env.allowRemoteModels=false;
env.allowLocalModels=true;
env.localModelPath=new URL('./models/',import.meta.url).href;
env.useFS=env.useFSCache=env.useBrowserCache=false;
const wasm=env.backends.onnx.wasm;
wasm.proxy=false;
wasm.wasmPaths=new URL('./vendor/',import.meta.url).href;
let transcriber,device,model;
self.onmessage=async({data:{kind,audio,choice,singleThread}})=>{
  try{
    if(kind==='load'){
      wasm.wasmBinary=await (await fetch(wasm.wasmPaths+'ort-wasm-simd-threaded.jsep.wasm')).arrayBuffer();
      wasm.numThreads=!singleThread&&self.crossOriginIsolated ? Math.max(1,Math.min(4,Math.floor((navigator.hardwareConcurrency||2)/2))) : 1;
      let gpu=false;
      if(choice==='auto'&&navigator.gpu){
        try{
          const adapter=await navigator.gpu.requestAdapter();
          gpu=!!adapter&&!adapter.isFallbackAdapter;
        }catch{}
      }
      device=gpu?'webgpu':'wasm';
      model=gpu||choice==='quality'?'base':'tiny';
      transcriber=await pipeline('automatic-speech-recognition','onnx-community/whisper-'+model+'.en',{
        // The GPU handles the expensive audio encoder. A single quantized
        // decoder runs on the CPU for both Base paths.
        device:gpu?{encoder_model:'webgpu',decoder_model_merged:'wasm'}:'wasm',
        dtype:gpu?{encoder_model:'fp32',decoder_model_merged:'q8'}:'q8',
        local_files_only:true
      });
      // Exercise the actual decoder and compile shaders before indicating readiness.
      await transcriber(new Float32Array(16000),{max_new_tokens:2});
      self.postMessage({device,model});
    }else{
      const result=await transcriber(audio,{max_new_tokens:Math.min(224,Math.ceil(audio.length/16000*7)+12),num_beams:1,do_sample:false});
      self.postMessage({text:result.text,device,model});
    }
  }catch(error){
    console.warn('Local speech engine failed',error?.message);
    self.postMessage({error:'Speech engine unavailable'});
  }
};
