import test from 'node:test';
import assert from 'node:assert/strict';
import {manualWebSpeech,manualNativeSpeech} from '../js/manual-speech.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function fakeRecognizer(){const instances=[];class SR{constructor(){instances.push(this);}start(){}stop(){this.onend?.();}abort(){}result(t){this.onresult({results:[Object.assign([{transcript:t}],{isFinal:true})]});}}return {SR,instances};}
test('web pauses restart listening; final speech does NOT submit until manual Stop',async()=>{
 const {SR,instances}=fakeRecognizer(),events=[],status=[];let ended=0;
 const c=manualWebSpeech(SR,'te-IN',(t,final)=>events.push({t,final}),assert.fail,()=>ended++,s=>status.push(s));
 instances[0].result('konugolu Vijayawada');instances[0].onend();await wait(350);
 assert.equal(instances.length,2);instances[1].result('Ramulu 50 boxlu');assert.equal(events.filter(x=>x.final).length,0);
 c.stop();assert.equal(events.at(-1).t,'konugolu Vijayawada Ramulu 50 boxlu');assert.equal(events.at(-1).final,true);assert.equal(ended,1);assert.ok(status.some(s=>s.includes('Resuming')));
});
test('cancel never emits a final command or restarts; permission error is explicit',async()=>{
 const {SR,instances}=fakeRecognizer(),events=[];const c=manualWebSpeech(SR,'te-IN',(t,f)=>events.push(f),assert.fail,()=>{});instances[0].result('private unfinished words');c.cancel();instances[0].onend();await wait(350);assert.equal(instances.length,1);assert.ok(!events.includes(true));
 const errors=[];manualWebSpeech(SR,'te-IN',()=>{},e=>errors.push(e),()=>{});instances[1].onerror({error:'not-allowed'});assert.match(errors[0],/permission denied/);
});
test('native listens without OS popup, joins silence segments, only stops on user request',async()=>{
 const listeners={},events=[],starts=[],removed=[];let stops=0;
 const plugin={available:async()=>({available:true}),requestPermissions:async()=>({speechRecognition:'granted'}),addListener:async(n,f)=>{listeners[n]=f;return {remove:async()=>removed.push(n)};},start:async o=>{starts.push(o);return {};},stop:async()=>{stops++;}};
 const c=manualNativeSpeech(plugin,'te-IN',(t,f)=>events.push({t,f}),assert.fail,()=>{});await wait(20);
 assert.equal(starts[0].popup,false);assert.equal(starts[0].partialResults,true);
 listeners.partialResults({matches:['konugolu']});listeners.listeningState({status:'stopped'});await wait(550);
 listeners.partialResults({matches:['Ramulu 50 boxlu']});assert.equal(events.filter(x=>x.f).length,0);
 await c.stop();assert.equal(events.at(-1).t,'konugolu Ramulu 50 boxlu');assert.equal(events.at(-1).f,true);assert.equal(stops,1);assert.equal(removed.length,2);assert.equal(starts.length,2);
});
test('native permission denial never starts recognition',async()=>{
 let starts=0;const errors=[];
 manualNativeSpeech({available:async()=>({available:true}),requestPermissions:async()=>({speechRecognition:'denied'}),start:async()=>starts++},'te-IN',()=>{},e=>errors.push(e),()=>{});await wait(15);assert.equal(starts,0);assert.match(errors[0],/permission denied/);
});
test('native Stop retains a late final partial before completing the command',async()=>{
 const listeners={},events=[];
 const plugin={available:async()=>({available:true}),requestPermissions:async()=>({speechRecognition:'granted'}),addListener:async(n,f)=>{listeners[n]=f;return {remove:async()=>{}};},start:async()=>({}),stop:async()=>{setTimeout(()=>listeners.partialResults({matches:['konugolu Ramulu 50 boxes 250kg rate 75']}),250);}};
 const c=manualNativeSpeech(plugin,'te-IN',(t,f)=>events.push({t,f}),assert.fail,()=>{});await wait(15);listeners.partialResults({matches:['konugolu Ramulu']});await c.stop();assert.equal(events.at(-1).t,'konugolu Ramulu 50 boxes 250kg rate 75');assert.equal(events.at(-1).f,true);
});
