import {http,identity} from '../_shared/http.ts';
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,'0')).join('');
Deno.serve(async(req:Request)=>{
 const {ok,headers,reply}=http(req);if(!ok)return reply(403,{error:'Origin not allowed'});if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply(405,{error:'POST required'});
 try{
  const body=await req.json(),url=Deno.env.get('SUPABASE_URL')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!;
  const sh={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
  async function api(path:string,options:RequestInit={}){const r=await fetch(url+path,{...options,headers:{...sh,...options.headers},signal:AbortSignal.timeout(15000)});const text=await r.text();const j=text?JSON.parse(text):null;if(!r.ok){
    // Static operation labels and bounded machine codes only: no credentials,
    // request bodies, generated invitations or raw upstream messages in logs/UI.
    const operation=path.startsWith('/auth/v1/admin/users/')?'read member account':path==='/auth/v1/admin/users'?'create member account':path==='/auth/v1/admin/generate_link'?'prepare member sign-in':path.startsWith('/rest/v1/shop_state?')?'read shared shop':path.startsWith('/rest/v1/shop_members?')?'find member link':path==='/rest/v1/shop_members'?'save member link':path==='/rest/v1/device_invites'?'save connection invitation':path==='/rest/v1/rpc/claim_device_invite'?'redeem connection invitation':'backend request';
    const candidate=j?.code||j?.error_code;
    const code=typeof candidate==='string'&&/^[A-Za-z0-9_]{1,64}$/.test(candidate)?candidate:'';
    const detail='Device setup failed at '+operation+' (HTTP '+r.status+(code?', code '+code:'')+').';
    console.error(detail);throw Error(detail+(code==='42501'?' Admin: run migration 005 in this function’s Supabase project, then retry. Do not change app keys or disable RLS.':''));
   }return j;}
  if(body.action==='invite'){
   const {member}=await identity(req,true);const owner=String(body.owner||'');if(!/^[a-zA-Z0-9_-]{1,80}$/.test(owner))throw Error('Invalid profile');
   const state=await api('/rest/v1/shop_state?select=data&shop_id=eq.'+member.shop_id);const profile=state[0]?.data?.owners?.find((o:any)=>o.id===owner&&!o.archived);
   if(!profile||profile.role!=='owner')throw Error('Choose an active ordinary member. Admin sessions cannot be shared through pairing.');
   let members=await api('/rest/v1/shop_members?select=user_id&shop_id=eq.'+member.shop_id+'&owner_id=eq.'+owner);
   if(!members.length){
    const user=await api('/auth/v1/admin/users',{method:'POST',body:JSON.stringify({email:crypto.randomUUID()+'@profiles.invalid',password:crypto.randomUUID()+crypto.randomUUID(),email_confirm:true})});
    try{await api('/rest/v1/shop_members',{method:'POST',body:JSON.stringify({user_id:user.id,shop_id:member.shop_id,owner_id:owner,role:'owner'})});members=[{user_id:user.id}];}
    catch(e){await fetch(url+'/auth/v1/admin/users/'+user.id,{method:'DELETE',headers:sh});throw e;}
   }
   const token=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
   await api('/rest/v1/device_invites',{method:'POST',body:JSON.stringify({token_hash:await hash(token),shop_id:member.shop_id,user_id:members[0].user_id})});
   return reply(200,{token,expiresIn:900});
  }
  if(body.action==='redeem'){
   if(!/^[0-9a-f]{64}$/.test(body.token||''))throw Error('Invalid connection link');
   const invite=await api('/rest/v1/rpc/claim_device_invite',{method:'POST',body:JSON.stringify({p_hash:await hash(body.token)})});
   const users=await api('/auth/v1/admin/users/'+invite.user_id);const user=users.user||users;
   const members=await api('/rest/v1/shop_members?select=owner_id,role&user_id=eq.'+invite.user_id+'&shop_id=eq.'+invite.shop_id);
   if(members.length!==1||members[0].role!=='owner')throw Error('Member authorization unavailable');
   const state=await api('/rest/v1/shop_state?select=data&shop_id=eq.'+invite.shop_id);
   if(!state[0]?.data?.owners?.some((o:any)=>o.id===members[0].owner_id&&!o.archived))throw Error('Profile is archived');
   const link=await api('/auth/v1/admin/generate_link',{method:'POST',body:JSON.stringify({type:'magiclink',email:user.email})});
   const token_hash=link.properties?.hashed_token||link.hashed_token;if(!token_hash)throw Error('Could not prepare member session');
   const r=await fetch(url+'/auth/v1/verify',{method:'POST',headers:{apikey:anon,'Content-Type':'application/json'},body:JSON.stringify({type:'magiclink',token_hash}),signal:AbortSignal.timeout(15000)});
   if(!r.ok)throw Error('Could not verify device connection');const session=await r.json();return reply(200,{session});
  }
  return reply(400,{error:'Unknown device action'});
 }catch(e:unknown){return reply(400,{error:e instanceof Error?e.message:'Device setup failed'});}
});
