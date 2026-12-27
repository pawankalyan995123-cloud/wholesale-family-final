// Prefer supported matching voices advertised as enhanced/premium/natural by the OS.
// Quality labels are heuristic; availability and actual sound depend on the device.
export function preferredVoiceIndex(voices,language){
 const target=String(language).toLowerCase().replace(/_/g,'-'),base=target.split('-')[0];
 const ranked=voices.map((voice,index)=>{const lang=String(voice.lang||'').toLowerCase().replace(/_/g,'-');if(lang.split('-')[0]!==base)return{index,score:-1};const name=String(voice.name||'');return{index,score:(lang===target?100:0)+(/premium/i.test(name)?30:/enhanced|natural|neural/i.test(name)?20:0)+(voice.default?5:0)+(voice.localService?2:0)};}).filter(v=>v.score>=0).sort((a,b)=>b.score-a.score||a.index-b.index);
 return ranked[0]?.index??-1;
}
