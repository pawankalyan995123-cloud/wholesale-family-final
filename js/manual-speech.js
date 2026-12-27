// Manual-stop speech sessions. OS silence may end a segment, never the user's command.
// No audio is recorded/stored by this module; the OS speech service may require network.
export function manualWebSpeech(SR,language,onResult,onError,onEnd,onStatus=()=>{}){
 let active=true,recognizer=null,completed=[],segment='',timer=null,finishing=false,finished=false;let doneResolve;const done=new Promise(resolve=>doneResolve=resolve);
 const text=()=>[...completed,segment].filter(Boolean).join(' ').trim();
 const emit=()=>onResult?.(text(),false);
 function finish(){if(finished)return;finished=true;clearTimeout(timer);onResult?.(text(),true);doneResolve(text());onEnd?.();}
 function commit(){if(segment)completed.push(segment);segment='';}
 function start(){
  if(!active)return;const rec=recognizer=new SR();rec.lang=language;rec.interimResults=true;rec.continuous=true;rec.maxAlternatives=1;
  rec.onresult=ev=>{if(finished||rec!==recognizer)return;let words=[];for(let i=0;i<ev.results.length;i++)words.push(ev.results[i][0].transcript);segment=words.join(' ');emit();};
  rec.onerror=ev=>{if(finished||rec!==recognizer)return;if(['no-speech','aborted'].includes(ev.error))return;active=false;finishing=true;onError?.(ev.error==='not-allowed'||ev.error==='service-not-allowed'?'Microphone permission denied. Enable microphone/speech access, or type the command.':'Speech recognition interrupted: '+ev.error+'. Your transcript is kept; review it or type the rest.');finish();};
  rec.onend=()=>{if(finished||rec!==recognizer)return;if(finishing)return finish();commit();onStatus('Resuming microphone after a pause… / మళ్లీ వింటున్నాను');timer=setTimeout(start,300);};
  try{onStatus('Listening — pause freely, then press Stop / ఆపు');rec.start();}catch(err){active=false;onError?.(String(err));finish();}
 }
 start();
 return {stop(){if(finished||finishing)return done;active=false;finishing=true;clearTimeout(timer);timer=setTimeout(finish,2000);try{recognizer?.stop();}catch{}return done;},cancel(){if(finished)return;active=false;finished=true;clearTimeout(timer);try{recognizer?.abort();}catch{}doneResolve('');onEnd?.();}};
}

export function manualNativeSpeech(plugin,language,onResult,onError,onEnd,onStatus=()=>{}){
 let active=true,finished=false,finishing=false,segment='',completed=[],handles=[],restart=null,settle=null,starting=false,finishRequested=false;let doneResolve;const done=new Promise(resolve=>doneResolve=resolve);
 const text=()=>[...completed,segment].filter(Boolean).join(' ').trim();
 async function cleanup(){clearTimeout(restart);clearTimeout(settle);for(const h of handles.splice(0))await h.remove().catch(()=>{});}
 async function finish(){if(finished)return;finished=true;active=false;await cleanup();onResult?.(text(),true);doneResolve(text());onEnd?.();}
 function fail(err){if(finished)return;active=false;onError?.('Microphone/speech: '+(err?.message||err)+'. Transcript kept; you may type the rest.');void finish();}
 async function begin(){
  if(!active||starting)return;starting=true;
  try{onStatus('Listening — pause freely, then press Stop / ఆపు');const r=await plugin.start({language,maxResults:1,popup:false,partialResults:true});if(r?.matches?.[0]){segment=r.matches[0];onResult?.(text(),false);}}
  catch(err){if(active)fail(err);}
  finally{starting=false;if(!active){try{await plugin.stop();}catch{}}}
 }
 void (async()=>{
  try{
   const a=await plugin.available();if(!a.available)throw Error('Speech recognition is unavailable on this device');
   const p=await plugin.requestPermissions();if(p.speechRecognition!=='granted')throw Error('Microphone permission denied');
   if(!active)return;
   const partial=await plugin.addListener('partialResults',r=>{if(finished)return;if(r.matches?.[0]){segment=r.matches[0];onResult?.(text(),false);}});handles.push(partial);
   if(!active){await cleanup();return;}
   const state=await plugin.addListener('listeningState',s=>{
    if(finished||s.status!=='stopped')return;
    if(finishing){return;}
    // Let final partialResults arrive before freezing this segment and restarting.
    onStatus('Resuming microphone after a pause… / మళ్లీ వింటున్నాను');
    clearTimeout(restart);restart=setTimeout(()=>{if(!active)return;if(segment)completed.push(segment);segment='';void begin();},500);
   });handles.push(state);
   if(!active){await cleanup();return;}
   await begin();
  }catch(err){if(active)fail(err);}
 })();
 return {stop(){if(finished||finishing)return done;active=false;finishing=true;finishRequested=starting;clearTimeout(restart);Promise.resolve(plugin.stop()).catch(()=>{});settle=setTimeout(finish,2000);return done;},cancel(){if(finished)return;active=false;finished=true;clearTimeout(restart);void cleanup();Promise.resolve(plugin.stop()).catch(()=>{});doneResolve('');onEnd?.();}};
}
