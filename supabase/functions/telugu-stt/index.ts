// Shared gate (inlined from _shared/http.ts so this function deploys standalone):
// origin allowlist + signed-in shop member + approved-device check.
function http(req:Request){
 const configured=(Deno.env.get('APP_ORIGINS')||Deno.env.get('APP_ORIGIN')||'').split(',').map(s=>s.trim()).filter(Boolean);
 const allowed=new Set([...configured,'capacitor://localhost','https://localhost','http://localhost','http://127.0.0.1:17482']);
 const origin=req.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':allowed.has(origin)?origin:'null','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Vary':'Origin','Content-Type':'application/json'};
 return {ok:allowed.has(origin),headers,reply:(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers})};
}
async function identity(req:Request){
 const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,auth=req.headers.get('authorization')||'';
 const headers={apikey:anon,Authorization:auth,'Content-Type':'application/json'};
 const user=await fetch(url+'/auth/v1/user',{headers});if(!user.ok)throw Error('AUTH: sign in required');
 const r=await fetch(url+'/rest/v1/shop_members?select=shop_id,owner_id,role',{headers});if(!r.ok)throw Error('AUTH: membership rejected');const members=await r.json();if(members.length!==1)throw Error('AUTH: required shop role missing');
 const guard=await fetch(url+'/rest/v1/rpc/device_allowed',{method:'POST',headers,body:'{}'});if(!guard.ok||await guard.json()!==true)throw Error('AUTH: device access revoked or migration 004 missing');
 const signedIn=await user.json();return {url,headers,member:members[0],userId:signedIn.id};
}
// Telugu cloud speech-to-text with two switchable engines (A/B testing):
//  - google (default): Google Cloud Speech-to-Text, te-IN primary with en-IN
//    alternative for code-mixed shop speech, latest_short command model.
//  - azure: Azure AI Speech Fast Transcription, te-IN/en-IN locales.
// The client picks per request via body.engine ('google'|'azure'); the
// TELUGU_STT_ENGINE secret can set the default. API keys live only in
// Supabase secrets (GOOGLE_STT_API_KEY / AZURE_SPEECH_KEY+AZURE_SPEECH_REGION).
// Audio is transcribed and discarded; this function stores nothing. Shop
// names/villages/products bias recognition on both engines so person and
// place names come back in the spelling the shop already uses.
async function shopPhrases(url:string,h:Record<string,string>,member:any):Promise<string[]>{
 try{
  const r=await fetch(url+'/rest/v1/shop_state?select=data&shop_id=eq.'+member.shop_id,{headers:h});
  if(!r.ok)return [];
  const rows=await r.json();const d=rows?.[0]?.data||{};
  const out=new Set<string>();
  const add=(v:any)=>{if(typeof v==='string'){const s=v.trim();if(s&&s.length<=60)out.add(s);}};
  for(const k of ['vendors','customers']){
   for(const p of (Array.isArray(d[k])?d[k]:[])){add(p?.name);add(p?.village);for(const a of (Array.isArray(p?.aliases)?p.aliases:[]))add(a);}
  }
  for(const p of (Array.isArray(d.products)?d.products:[]))add(p?.name);
  for(const v of (Array.isArray(d.villages)?d.villages:[]))add(typeof v==='string'?v:v?.name);
  return [...out].slice(0,300);
 }catch{return [];}
}
Deno.serve(async req=>{
 const{ok,headers,reply}=http(req);
 if(!ok)return reply(403,{error:'Origin not allowed'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{error:'POST required'});
 try{
  const{url,headers:h,member}=await identity(req);
  const raw=await req.text();
  if(raw.length>3000000)return reply(413,{error:'Recording too long or too large'});
  const b=JSON.parse(raw);
  const audio=typeof b.audio==='string'?b.audio:'';
  const mimeType=typeof b.mimeType==='string'?b.mimeType.slice(0,80):'audio/mp4';
  if(!audio||audio.length<400||audio.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(audio))throw Error('Invalid audio');
  const engine=String(b.engine||Deno.env.get('TELUGU_STT_ENGINE')||'google').toLowerCase()==='azure'?'azure':'google';
  const phrases=await shopPhrases(url,h,member);
  if(engine==='azure'){
   const azKey=Deno.env.get('AZURE_SPEECH_KEY'),azRegion=(Deno.env.get('AZURE_SPEECH_REGION')||'').trim().toLowerCase(),azEndpoint=(Deno.env.get('AZURE_SPEECH_ENDPOINT')||'').replace(/\/+$/,'');
   if(!azKey||(!azRegion&&!azEndpoint))return reply(503,{error:'Azure Telugu speech is not configured yet. Admin: add the AZURE_SPEECH_KEY and AZURE_SPEECH_REGION secrets in Supabase Project Settings > Edge Functions > Secrets.'});
   const bytes=Uint8Array.from(atob(audio),c=>c.charCodeAt(0));
   const ext=mimeType.includes('webm')?'webm':mimeType.includes('ogg')?'ogg':mimeType.includes('mpeg')?'mp3':mimeType.includes('aac')?'aac':'m4a';
   const form=new FormData();
   form.append('audio',new Blob([bytes],{type:mimeType}),'command.'+ext);
   const definition:any={locales:['te-IN','en-IN'],profanityFilterMode:'None'};
   if(phrases.length)definition.phraseList={phrases:phrases.slice(0,1000)};
   form.append('definition',JSON.stringify(definition));
   const azHost=azEndpoint||('https://'+azRegion+'.api.cognitive.microsoft.com');
   const ar=await fetch(azHost+'/speechtotext/transcriptions:transcribe?api-version=2025-10-15',{method:'POST',headers:{'Ocp-Apim-Subscription-Key':azKey,Accept:'application/json'},body:form,signal:AbortSignal.timeout(55000)});
   const aj:any=await ar.json().catch(()=>({}));
   if(!ar.ok)throw Error('Azure speech service error ('+ar.status+'): '+String(aj?.message||aj?.error?.message||aj?.error||'request failed').slice(0,200));
   const confs=(Array.isArray(aj?.phrases)?aj.phrases.map((p:any)=>p?.confidence).filter((n:any)=>typeof n==='number'):[]);
   return reply(200,{text:String(aj?.combinedPhrases?.[0]?.text||'').trim(),confidence:confs.length?confs.reduce((a:number,c:number)=>a+c,0)/confs.length:null,languageCode:'te-IN',engine:'azure'});
  }
  const key=Deno.env.get('GOOGLE_STT_API_KEY');
  if(!key)return reply(503,{error:'Telugu cloud speech is not configured yet. Admin: add the GOOGLE_STT_API_KEY secret and deploy the telugu-stt function.'});
  const config:any={languageCode:'te-IN',alternativeLanguageCodes:['en-IN'],maxAlternatives:1,enableAutomaticPunctuation:false,model:'latest_short'};
  if(mimeType.includes('webm'))config.encoding='WEBM_OPUS';
  else if(mimeType.includes('ogg'))config.encoding='OGG_OPUS';
  else if(mimeType.includes('mpeg'))config.encoding='MP3';
  // audio/mp4 (iOS) and audio/aac: omit encoding so Google detects the container; sampleRateHertz stays unset for compressed formats.
  if(phrases.length)config.speechContexts=[{phrases,boost:10}];
  const gr=await fetch('https://speech.googleapis.com/v1/speech:recognize?key='+encodeURIComponent(key),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({config,audio:{content:audio}}),signal:AbortSignal.timeout(55000)});
  const gj:any=await gr.json().catch(()=>({}));
  if(!gr.ok)throw Error('Telugu speech service error ('+gr.status+'): '+String(gj?.error?.message||'request failed').slice(0,200));
  const alt=gj?.results?.[0]?.alternatives?.[0];
  return reply(200,{text:String(alt?.transcript||'').trim(),confidence:typeof alt?.confidence==='number'?alt.confidence:null,languageCode:'te-IN',engine:'google'});
 }catch(e:any){return reply(400,{error:e.message||'Telugu speech failed; no command saved'});}
});
