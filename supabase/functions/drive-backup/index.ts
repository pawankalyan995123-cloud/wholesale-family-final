import {http,identity} from '../_shared/http.ts';
Deno.serve(async req=>{
 const {ok,headers,reply}=http(req);if(!ok)return reply(403,{error:'Origin not allowed'});if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply(405,{error:'POST required'});
 try{
  const {url,headers:h,member}=await identity(req,true);
  if(member.shop_id!==Deno.env.get('DRIVE_SHOP_ID'))return reply(403,{error:'Set DRIVE_SHOP_ID to this shop UUID in server secrets'});
  const body=await req.json();const offset=Number(body.offset||0);if(!Number.isInteger(offset)||offset<0)return reply(400,{error:'Invalid offset'});
  const folder=Deno.env.get('DRIVE_FOLDER_ID'),client=Deno.env.get('DRIVE_CLIENT_ID'),secret=Deno.env.get('DRIVE_CLIENT_SECRET'),refresh=Deno.env.get('DRIVE_REFRESH_TOKEN');if(!folder||!client||!secret||!refresh)throw Error('Drive server secrets missing');
  const tokenResponse=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:refresh,client_id:client,client_secret:secret})});if(!tokenResponse.ok)throw Error('Google authorization expired/revoked; reconnect with a refresh token');const {access_token}=await tokenResponse.json();
  const stateRes=await fetch(url+'/rest/v1/shop_state?select=revision,data',{headers:h});if(!stateRes.ok)throw Error('Shop state read failed');const [state]=await stateRes.json();if(!state?.data)throw Error('Initialize shop first');
  const revision=Number(body.revision||state.revision);if(revision!==state.revision)return reply(409,{error:'Shop changed during backup. Finish sync and start a new backup.'});
  const docs=state.data.documents.filter((d:any)=>d.storagePath);const selected=docs.slice(offset,offset+5);
  const uploaded=[];
  async function upload(name:string,blob:Blob){
   const query="'"+folder!.replace(/'/g,"\\'")+"' in parents and name = '"+name.replace(/'/g,"\\'")+"' and trashed = false";
   const exists=await fetch('https://www.googleapis.com/drive/v3/files?q='+encodeURIComponent(query)+'&fields=files(id,name)&pageSize=100',{headers:{Authorization:'Bearer '+access_token}});if(!exists.ok)throw Error('Drive folder read failed');const found=(await exists.json()).files||[];
   const bytes=new Uint8Array(await blob.arrayBuffer());const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');
   if(found.length){for(const f of found){const get=await fetch('https://www.googleapis.com/drive/v3/files/'+f.id+'?alt=media',{headers:{Authorization:'Bearer '+access_token}});if(!get.ok)continue;const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await get.arrayBuffer()))).map(n=>n.toString(16).padStart(2,'0')).join('');if(digest===sha)return {name,id:f.id,sha256:sha,verified:true,reused:true};}}
   const form=new FormData();form.append('metadata',new Blob([JSON.stringify({name,parents:[folder],appProperties:{sha256:sha,shop:member.shop_id}})],{type:'application/json'}));form.append('file',blob,name);
   const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',{method:'POST',headers:{Authorization:'Bearer '+access_token},body:form});if(!r.ok)throw Error('Drive upload failed HTTP '+r.status);const file=await r.json();
   const verify=await fetch('https://www.googleapis.com/drive/v3/files/'+file.id+'?alt=media',{headers:{Authorization:'Bearer '+access_token}});if(!verify.ok)throw Error('Drive verification failed');const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await verify.arrayBuffer()))).map(n=>n.toString(16).padStart(2,'0')).join('');if(actual!==sha)throw Error('Drive checksum mismatch');return {name,id:file.id,sha256:sha,verified:true};
  }
  if(offset===0)uploaded.push(await upload('shop-'+member.shop_id+'-revision-'+revision+'.json',new Blob([JSON.stringify({schemaVersion:2,revision,shopId:member.shop_id,exportedAt:new Date().toISOString(),data:state.data})],{type:'application/json'})));
  for(const doc of selected){if(!doc.storagePath.startsWith(member.shop_id+'/'))throw Error('Invalid bill path');const file=await fetch(url+'/storage/v1/object/authenticated/bills/'+doc.storagePath,{headers:h});if(!file.ok)throw Error('Cannot back up bill '+doc.id);uploaded.push(await upload('bill-'+doc.id+'-'+doc.name.replace(/[^a-zA-Z0-9._-]/g,'_'),await file.blob()));}
  const next=offset+selected.length,done=next>=docs.length;
  if(done)uploaded.push(await upload('manifest-'+member.shop_id+'-revision-'+revision+'.json',new Blob([JSON.stringify({shopId:member.shop_id,revision,documentCount:docs.length,bills:docs.map((d:any)=>({id:d.id,path:d.storagePath,name:'bill-'+d.id+'-'+d.name.replace(/[^a-zA-Z0-9._-]/g,'_')})),completedAt:new Date().toISOString(),note:'Snapshot and listed immutable bills are separate files in this folder. No source data deleted.'})],{type:'application/json'})));
  return reply(200,{revision,nextOffset:next,totalFiles:docs.length,done,uploaded});
 }catch(e: any){return reply(String(e.message).startsWith('AUTH:')?401:500,{error:e.message||'Backup failed'});}
});
