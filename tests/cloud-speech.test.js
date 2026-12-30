import {test} from 'node:test';import assert from 'node:assert/strict';
import {pickSupportedMimeType,cloudSpeechSupported,bytesToBase64,blobToBase64,buildTranscribePayload,manualCloudSpeech} from '../js/cloud-speech.js';

test('mime picker prefers mp4 and falls back in order',()=>{
 assert.equal(pickSupportedMimeType(t=>t==='audio/mp4'),'audio/mp4');
 assert.equal(pickSupportedMimeType(t=>t==='audio/webm;codecs=opus'),'audio/webm;codecs=opus');
 assert.equal(pickSupportedMimeType(()=>false),'');
 assert.equal(pickSupportedMimeType(()=>{throw Error('nope');}),'');
});
test('base64 encoding matches Buffer incl. chunk boundaries',async()=>{
 const bytes=Uint8Array.from({length:100000},(_,i)=>i%251);
 assert.equal(bytesToBase64(bytes),Buffer.from(bytes).toString('base64'));
 assert.equal(await blobToBase64(new Blob([bytes])),Buffer.from(bytes).toString('base64'));
});
test('transcribe payload is te-IN with bounded shape',()=>{
 assert.deepEqual(buildTranscribePayload({audio:'AAAA',mimeType:'audio/webm',durationMs:1234.6}),{audio:'AAAA',mimeType:'audio/webm',languageCode:'te-IN',durationMs:1235});
 assert.equal(buildTranscribePayload({audio:'A'}).mimeType,'audio/mp4');
});
function stubRecorder(bytes){
 const instances=[];
 globalThis.MediaRecorder=class{
  constructor(stream,opts){this.mimeType=opts?.mimeType||'audio/mp4';instances.push(this);}
  start(){this.ondataavailable?.({data:new Blob([bytes],{type:this.mimeType})});}
  stop(){this.onstop?.();}
  static isTypeSupported(){return true;}
 };
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[({stop(){}})]})}}});
 return instances;
}
test('manual cloud speech: records, transcribes on stop, emits final text only',async()=>{
 stubRecorder(new Uint8Array(1200).fill(7));
 assert.equal(cloudSpeechSupported(),true);
 const results=[],errors=[];let ended=false,captured=null;
 const ctl=manualCloudSpeech(async body=>{captured=body;return {text:'రాములు కొనుగోలు 50'};},(t,f)=>results.push([t,f]),e=>errors.push(e),()=>{ended=true;},()=>{});
 await new Promise(r=>setTimeout(r,20));
 const final=await ctl.stop();
 assert.equal(final,'రాములు కొనుగోలు 50');
 assert.deepEqual(errors,[]);assert.equal(ended,true);
 assert.deepEqual(results.at(-1),['రాములు కొనుగోలు 50',true]);
 assert.equal(captured.languageCode,'te-IN');assert.equal(captured.mimeType,'audio/mp4');
 assert.equal(Buffer.from(captured.audio,'base64').length,1200);
});
test('manual cloud speech: tiny recording reports no speech and resolves empty',async()=>{
 stubRecorder(new Uint8Array([1,2,3]));
 const errors=[];
 const ctl=manualCloudSpeech(async()=>({text:'x'}),()=>{},e=>errors.push(e),()=>{},()=>{});
 await new Promise(r=>setTimeout(r,20));
 assert.equal(await ctl.stop(),'');
 assert.match(errors.join(' '),/No speech captured/);
});
test('manual cloud speech: unconfigured backend gives admin-actionable message',async()=>{
 stubRecorder(new Uint8Array(1200).fill(3));
 const errors=[];
 const ctl=manualCloudSpeech(async()=>{throw Error('Telugu cloud speech is not configured yet. Admin: add the GOOGLE_STT_API_KEY secret');},()=>{},e=>errors.push(e),()=>{},()=>{});
 await new Promise(r=>setTimeout(r,20));
 assert.equal(await ctl.stop(),'');
 assert.match(errors.join(' '),/GOOGLE_STT_API_KEY/);
});
test('manual cloud speech: stop pressed before recorder ready still transcribes',async()=>{
 let release;const gate=new Promise(r=>release=r);
 globalThis.MediaRecorder=class{constructor(stream,opts){this.mimeType=opts?.mimeType||'audio/mp4';}start(){this.ondataavailable?.({data:new Blob([new Uint8Array(1200).fill(3)],{type:this.mimeType})});}stop(){this.onstop?.();}static isTypeSupported(){return true;}};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>{await gate;return {getTracks:()=>[({stop(){}})] };}}}});
 const errors=[];let captured=null;
 const ctl=manualCloudSpeech(async body=>{captured=body;return {text:'ఆపు తర్వాత'};},()=>{},e=>errors.push(e),()=>{},()=>{});
 const stopPromise=ctl.stop();
 release();
 assert.equal(await stopPromise,'ఆపు తర్వాత');
 assert.deepEqual(errors,[]);
 assert.equal(captured.languageCode,'te-IN');
});

test('transcribe payload carries azure engine only when requested (google stays the implicit default)',()=>{
 assert.equal(buildTranscribePayload({audio:'AAAA',engine:'azure'}).engine,'azure');
 assert.equal(buildTranscribePayload({audio:'AAAA',engine:'google'}).engine,undefined);
 assert.equal(buildTranscribePayload({audio:'AAAA'}).engine,undefined);
});
test('manual cloud speech: azure engine option reaches the transcribe request',async()=>{
 stubRecorder(new Uint8Array(1200).fill(11));
 let captured=null;const errors=[];
 const ctl=manualCloudSpeech(async body=>{captured=body;return {text:'అజుర్'};},()=>{},e=>errors.push(e),()=>{},()=>{},{engine:'azure'});
 await new Promise(r=>setTimeout(r,20));
 assert.equal(await ctl.stop(),'అజుర్');
 assert.deepEqual(errors,[]);
 assert.equal(captured.engine,'azure');assert.equal(captured.languageCode,'te-IN');
});
test('manual cloud speech: azure unconfigured backend gives azure-admin-actionable message',async()=>{
 stubRecorder(new Uint8Array(1200).fill(13));
 const errors=[];
 const ctl=manualCloudSpeech(async()=>{throw Error('Azure Telugu speech is not configured yet. Admin: add the AZURE_SPEECH_KEY and AZURE_SPEECH_REGION secrets');},()=>{},e=>errors.push(e),()=>{},()=>{},{engine:'azure'});
 await new Promise(r=>setTimeout(r,20));
 assert.equal(await ctl.stop(),'');
 assert.match(errors.join(' '),/AZURE_SPEECH_KEY/);
 assert.doesNotMatch(errors.join(' '),/GOOGLE_STT_API_KEY/);
});
