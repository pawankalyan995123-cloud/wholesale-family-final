// Cloud Telugu speech: record locally with MediaRecorder, transcribe on Stop
// through the Supabase Edge Function `telugu-stt` (server holds the API key;
// engine 'google' default or 'azure' for the A/B test, chosen in Settings).
// Audio leaves the device only after the user presses Stop. No audio is stored
// by this module, and the 60-second cap bounds cost and upload size.
export const CLOUD_MIME_CANDIDATES=['audio/mp4','audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus','audio/aac','audio/mpeg'];
export const CLOUD_MAX_MS=60000;

export function pickSupportedMimeType(isSupported){
  const fn=typeof isSupported==='function'?isSupported:(typeof MediaRecorder!=='undefined'&&typeof MediaRecorder.isTypeSupported==='function'?t=>MediaRecorder.isTypeSupported(t):null);
  if(!fn)return '';
  return CLOUD_MIME_CANDIDATES.find(t=>{try{return !!fn(t);}catch{return false;}})||'';
}
export function cloudSpeechSupported(){
  return typeof navigator!=='undefined'&&!!navigator.mediaDevices?.getUserMedia&&typeof MediaRecorder!=='undefined';
}
export function bytesToBase64(bytes){
  let binary='';const CHUNK=0x8000;
  for(let i=0;i<bytes.length;i+=CHUNK)binary+=String.fromCharCode(...bytes.subarray(i,i+CHUNK));
  return btoa(binary);
}
export async function blobToBase64(blob){return bytesToBase64(new Uint8Array(await blob.arrayBuffer()));}
export function buildTranscribePayload({audio,mimeType,durationMs,engine}){
  const payload={audio,mimeType:mimeType||'audio/mp4',languageCode:'te-IN',durationMs:Math.max(0,Math.round(durationMs||0))};
  if(engine==='azure')payload.engine='azure';
  return payload;
}

// Contract matches manualWebSpeech/manualNativeSpeech:
// start is implicit; stop() returns a Promise for the final transcript; cancel() discards.
export function manualCloudSpeech(request,onResult,onError,onEnd,onStatus=()=>{},options={}){
  let finished=false,finishing=false,transcribing=false,recorder=null,stream=null,chunks=[],startedAt=0,maxTimer=null,settleTimer=null,stopRequested=false;
  let doneResolve;const done=new Promise(resolve=>doneResolve=resolve);
  const cleanupTracks=()=>{try{stream?.getTracks?.().forEach(t=>t.stop());}catch{}stream=null;};
  function finish(text){
    if(finished)return;finished=true;finishing=true;
    clearTimeout(maxTimer);clearTimeout(settleTimer);cleanupTracks();
    onResult?.(text||'',true);doneResolve(text||'');onEnd?.();
  }
  function fail(message){
    if(finished)return;
    onError?.(message);finish('');
  }
  async function transcribe(){
    const mimeType=recorder?.mimeType||'';
    const blob=new Blob(chunks,{type:mimeType||'audio/mp4'});
    chunks=[];
    if(blob.size<800){fail('No speech captured. Please speak closer to the mic and try again. / మాటలు గుర్తించలేదు. మళ్లీ ప్రయత్నించండి.');return;}
    onStatus('Converting Telugu speech to text… / తెలుగు మాటలు రాతగా మారుస్తున్నాను…');
    try{
      const audio=await blobToBase64(blob);
      const result=await request(buildTranscribePayload({audio,mimeType:blob.type,durationMs:Date.now()-startedAt,engine:options.engine}));
      const text=String(result?.text||'').trim();
      if(!text){fail('No Telugu speech understood. Please try again. / తెలుగు మాటలు అర్థం కాలేదు. మళ్లీ ప్రయత్నించండి.');return;}
      finish(text);
    }catch(err){
      const message=String(err?.message||err);
      if(/azure/i.test(message))fail('Azure Telugu cloud speech is not set up yet. Admin: add the AZURE_SPEECH_KEY and AZURE_SPEECH_REGION secrets in Supabase, or switch the engine back to Google in Settings > Preferences. You can type the command meanwhile.');
      else if(/not configured|GOOGLE_STT_API_KEY/i.test(message))fail('Telugu cloud speech is not set up yet. Admin: add the GOOGLE_STT_API_KEY secret and deploy the telugu-stt function. You can type the command meanwhile.');
      else if(/404|FUNCTION_NOT_FOUND|not found/i.test(message))fail('Telugu cloud speech service is not deployed yet. Admin: deploy the telugu-stt Edge Function. You can type the command meanwhile.');
      else fail('Telugu cloud speech failed (internet needed). Please try again or type the command. / తెలుగు క్లౌడ్ మాటలు విఫలమయ్యాయి. ఇంటర్నెట్ అవసరం.');
    }
  }
  void (async()=>{
    try{
      if(typeof request!=='function')throw Error('cloud unavailable');
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if(finished){cleanupTracks();return;}
      const mimeType=pickSupportedMimeType();
      recorder=new MediaRecorder(stream,mimeType?{mimeType}:undefined);
      recorder.ondataavailable=ev=>{if(ev?.data?.size)chunks.push(ev.data);};
      recorder.onerror=()=>fail('Microphone recording interrupted. Please try again. / మైక్ రికార్డింగ్ ఆగిపోయింది.');
      recorder.onstop=()=>{if(!transcribing){transcribing=true;finishing=true;void transcribe();}};
      startedAt=Date.now();
      maxTimer=setTimeout(()=>{if(!finished){onStatus('Maximum recording reached — converting… / గరిష్ఠ సమయం చేరింది…');try{recorder?.stop();}catch{}}},CLOUD_MAX_MS);
      onStatus('Listening — speak Telugu now, then press Stop / తెలుగులో మాట్లాడండి, అయ్యాక Stop నొక్కండి');
      recorder.start();
      if(stopRequested){try{recorder.stop();}catch{}}
    }catch(err){
      const name=err?.name||'';
      if(name==='NotAllowedError'||name==='SecurityError')fail('Microphone permission denied. Enable microphone for this app, or type the command. / మైక్ అనుమతి నిరాకరించబడింది.');
      else if(name==='NotFoundError'||name==='OverconstrainedError')fail('No microphone found on this device. Type the command instead. / మైక్ కనిపించలేదు.');
      else fail('Microphone could not start. Please try again or type the command. / మైక్ ప్రారంభం కాలేదు.');
    }
  })();
  return {
    stop(){
      if(finished)return done;
      if(!finishing){finishing=true;settleTimer=setTimeout(()=>{if(!finished)fail('Microphone did not start in time. Please try again.');},4000);}
      if(!recorder){stopRequested=true;return done;}
      try{recorder?.stop();}catch{}
      return done;
    },
    cancel(){
      if(finished)return;finishing=true;clearTimeout(maxTimer);clearTimeout(settleTimer);
      try{recorder?.stop();}catch{}cleanupTracks();chunks=[];finish('');
    }
  };
}
