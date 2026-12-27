// All secret-bearing code runs only in Edge Functions. Client responses are allowlisted.
export async function service(path:string,options:RequestInit={}){
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!key)throw Error('Backend service configuration missing');
 const r=await fetch(Deno.env.get('SUPABASE_URL')+path,{...options,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Integration database unavailable; apply migrations008-009 in the matching project');
 const text=await r.text();return text?JSON.parse(text):null;
}
async function master(){const s=Deno.env.get('INTEGRATION_MASTER_KEY')||'';let b:Uint8Array;try{b=Uint8Array.from(atob(s),c=>c.charCodeAt(0));}catch{throw Error('Admin: configure backend INTEGRATION_MASTER_KEY (32 random bytes, base64) first');}if(b.length!==32)throw Error('Admin: configure backend INTEGRATION_MASTER_KEY (32 random bytes, base64) first');return crypto.subtle.importKey('raw',new Uint8Array(b).buffer,'AES-GCM',false,['encrypt','decrypt']);}
const enc=(b:Uint8Array)=>btoa(String.fromCharCode(...b));
export async function seal(value:unknown,scope:string){const iv=crypto.getRandomValues(new Uint8Array(12)),key=await master();const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(scope)},key,new TextEncoder().encode(JSON.stringify(value)));return enc(iv)+'.'+enc(new Uint8Array(bytes));}
export async function unseal(value:string,scope:string){const [a,b]=value.split('.'),decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(a),additionalData:new TextEncoder().encode(scope)},await master(),decode(b));return JSON.parse(new TextDecoder().decode(bytes));}
export async function activeIntegration(shop:string,kind:string){const rows=await service('/rest/v1/shop_integrations?shop_id=eq.'+shop+'&kind=eq.'+kind+'&active=eq.true&select=*');if(!rows.length)return null;const r=rows[0];return {...r,...await unseal(r.sealed,shop+':'+r.id)};}
export async function safeEndpoint(raw:string){
 let u:URL;try{u=new URL(raw);}catch{throw Error('Valid HTTPS API base URL required');}
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||(u.port&&u.port!=='443')||u.hostname.includes(':')||/^\d[\d.]*$/.test(u.hostname))throw Error('Public HTTPS hostname required; no credentials/query/custom port');
 let legacyHost='';try{legacyHost=new URL(Deno.env.get('CLAUDE_BASE_URL')||'').hostname;}catch{}
 const allowed=new Set([legacyHost,'api.openai.com','api.anthropic.com',...(Deno.env.get('AI_ALLOWED_HOSTS')||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)]);
 if(!allowed.has(u.hostname))throw Error('Admin: add this exact API hostname to backend AI_ALLOWED_HOSTS before use');
 const addresses=(await Promise.all(['A','AAAA'].map(type=>Deno.resolveDns(u.hostname,type as 'A'|'AAAA').catch(()=>[])))).flat();
 if(!addresses.length||addresses.some(ip=>/^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|224\.|::|fc|fd|fe80|ff)/i.test(ip)||ip.includes('::ffff:')))throw Error('API hostname must resolve to public addresses');
 return u.href.replace(/\/$/,'');
}
export async function aiConfig(shop:string){const configured=await activeIntegration(shop,'ai');if(configured)return {...configured.config,key:configured.key};
 const base=Deno.env.get('CLAUDE_BASE_URL'),key=Deno.env.get('CLAUDE_KEY'),model=Deno.env.get('CLAUDE_MODEL');
 if(base&&key&&model)return {base,key,model,format:Deno.env.get('CLAUDE_FORMAT')||'anthropic',legacy:true};
 throw Error('AI not configured: Admin → AI & Messaging → add a provider, test it, then select it as active. Backend master key/deployment is required first.');
}
export async function runAI(config:any,system:string,content:unknown,tools:any[]=[]){
 // Legacy deployment endpoints remain operator-controlled; new endpoints require the host allowlist.
 const base=await safeEndpoint(config.base);const prefix=base.endsWith('/v1')?base:base+'/v1';const openai=config.format==='openai';
 const body:any=openai?{model:config.model,max_tokens:1500,messages:[{role:'system',content:system},{role:'user',content}]}:{model:config.model,max_tokens:1500,system,messages:[{role:'user',content}]};
 if(tools.length)body.tools=openai?tools.map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.input_schema}})):tools;
 const r=await fetch(prefix+(openai?'/chat/completions':'/messages'),{method:'POST',redirect:'error',headers:openai?{Authorization:'Bearer '+config.key,'Content-Type':'application/json'}:{'x-api-key':config.key,'anthropic-version':'2023-06-01','Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(50000)});
 if(!r.ok)throw Error('AI provider HTTP '+r.status+'. Check selected model, API format, account balance and provider capabilities. No automatic provider fallback.');
 const j=await r.json();if(openai){const m=j.choices?.[0]?.message||{};return {text:typeof m.content==='string'?m.content:'',toolUses:(m.tool_calls||[]).map((t:any)=>({name:t.function.name,input:JSON.parse(t.function.arguments)}))};}
 return {text:(j.content||[]).filter((b:any)=>b.type==='text').map((b:any)=>b.text).join('\n'),toolUses:(j.content||[]).filter((b:any)=>b.type==='tool_use')};
}
