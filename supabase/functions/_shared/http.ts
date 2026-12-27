export function http(req:Request){
 const configured=(Deno.env.get('APP_ORIGINS')||Deno.env.get('APP_ORIGIN')||'').split(',').map(s=>s.trim()).filter(Boolean);
 const allowed=new Set([...configured,'capacitor://localhost','https://localhost','http://localhost','http://127.0.0.1:17482']);
 const origin=req.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':allowed.has(origin)?origin:'null','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Vary':'Origin','Content-Type':'application/json'};
 return {ok:allowed.has(origin),headers,reply:(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers})};
}
export async function identity(req:Request,admin=false){
 const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,auth=req.headers.get('authorization')||'';
 const headers={apikey:anon,Authorization:auth,'Content-Type':'application/json'};
 const user=await fetch(url+'/auth/v1/user',{headers});if(!user.ok)throw Error('AUTH: sign in required');
 const r=await fetch(url+'/rest/v1/shop_members?select=shop_id,owner_id,role',{headers});if(!r.ok)throw Error('AUTH: membership rejected');const members=await r.json();if(members.length!==1||(admin&&members[0].role!=='admin'))throw Error('AUTH: required shop role missing');
 const guard=await fetch(url+'/rest/v1/rpc/device_allowed',{method:'POST',headers,body:'{}'});if(!guard.ok||await guard.json()!==true)throw Error('AUTH: device access revoked or migration 004 missing');
 const signedIn=await user.json();return {url,headers,member:members[0],userId:signedIn.id};
}
export async function inference(system:string,content:unknown){
 const base=(Deno.env.get('CLAUDE_BASE_URL')||'').replace(/\/$/,''),key=Deno.env.get('CLAUDE_KEY'),model=Deno.env.get('CLAUDE_MODEL');if(!base.startsWith('https://')||!key||!model)throw Error('Gateway secrets missing');
 const openai=Deno.env.get('CLAUDE_FORMAT')==='openai';const r=await fetch(base+(openai?'/v1/chat/completions':'/v1/messages'),{method:'POST',headers:openai?{Authorization:'Bearer '+key,'Content-Type':'application/json'}:{'x-api-key':key!,'anthropic-version':'2023-06-01','Content-Type':'application/json'},body:JSON.stringify(openai?{model,max_tokens:1500,messages:[{role:'system',content:system},{role:'user',content}]}:{model,max_tokens:1500,system,messages:[{role:'user',content}]}),signal:AbortSignal.timeout(50000)});
 if(!r.ok)throw Error('Gateway HTTP '+r.status);const j=await r.json();return openai?(j.choices?.[0]?.message?.content||''):(j.content||[]).filter((b:any)=>b.type==='text').map((b:any)=>b.text).join('\n');
}
