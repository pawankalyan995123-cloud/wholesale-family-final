import {createClient} from './vendor/supabase.js';
// Dependency-free Supabase REST client. Atomic revision checks prevent lost updates.
export class ShopCloud {
 constructor(config,callbacks={}){this.config=config;this.cb=callbacks;this.revision=0;this.dirty=null;this.busy=false;this.conflict=false;this.session=null;this.membership=null;}
 get url(){return this.config.url.replace(/\/$/,'');}
 get pendingKey(){return 'wholesale_pending_'+this.config.url+'_'+this.membership?.shop_id;}
 async request(path,options={}){
  if(this.session?.expires_at<Date.now()/1000+60)await this.refresh();
  const r=await fetch(this.url+path,{...options,headers:{apikey:this.config.anonKey,'Content-Type':'application/json',...(this.session?{Authorization:'Bearer '+this.session.access_token}:{}),...options.headers},signal:AbortSignal.timeout(path.startsWith('/functions/')?140000:20000)});
  const text=await r.text();let j;try{j=JSON.parse(text);}catch{j=text;}
  if(!r.ok)throw Error(j.message||j.msg||j.error_description||j.error||('HTTP '+r.status));return j;
 }
 async refresh(){
  if(this.refreshing)return this.refreshing;
  const token=this.session.refresh_token;
  this.refreshing=(async()=>{const r=await fetch(this.url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:this.config.anonKey,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:token}),signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Session expired: sign out, export pending drafts, then sign in again');const j=await r.json();this.session={...j,expires_at:Date.now()/1000+j.expires_in};this.realtime?.realtime.setAuth(this.session.access_token);this.cb.session?.(this.session);})();
  try{await this.refreshing;}finally{this.refreshing=null;}
 }
 async login(email,password){
  const j=await this.request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})});this.session={...j,expires_at:Date.now()/1000+j.expires_in};
  return this.connectSession(this.session);
 }
 async connectSession(session){
  this.session={...session,expires_at:session.expires_at||Date.now()/1000+session.expires_in};
  const memberships=await this.request('/rest/v1/shop_members?select=shop_id,owner_id,role');
  if(memberships.length!==1)throw Error('This account must belong to exactly one shop. Ask admin to add membership.');this.membership=memberships[0];
  const rows=await this.request('/rest/v1/shop_state?select=revision,data');if(rows.length!==1)throw Error('Shop state not found');
  this.revision=rows[0].revision;this.isEmpty=!rows[0].data;
  const pending=localStorage.getItem(this.pendingKey);if(pending){this.dirty=JSON.parse(pending);this.conflict=true;this.cb.status?.('conflict: recover/export pending draft before loading cloud');}
  else if(rows[0].data){this.cb.data?.(rows[0].data,this.membership);this.cb.status?.('synced');}else this.cb.status?.('empty cloud: admin must initialize');
  this.timer=setInterval(()=>this.poll(),5000);this.connectRealtime();this.cb.session?.(this.session);return this.membership;
 }
 startOffline(cached){
  if(!cached?.membership||!Number.isInteger(cached.revision)||cached.isEmpty)throw Error('No verified initialized offline connection');
  this.offlineBoot=true;this.membership=cached.membership;this.revision=cached.revision;this.isEmpty=false;
  const pending=localStorage.getItem(this.pendingKey);if(pending){this.dirty=JSON.parse(pending);this.conflict=true;}
  this.timer=setInterval(()=>this.poll(),5000);this.cb.status?.(this.conflict?'conflict: unsent saved draft needs review':'Offline: saved on this device; pending changes will be checked before sharing.');
 }
 connectRealtime(){
  if(typeof window==='undefined')return;
  this.realtime=createClient(this.url,this.config.anonKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  this.realtime.realtime.setAuth(this.session.access_token);
  this.channel=this.realtime.channel('shop-state-'+this.membership.shop_id).on('postgres_changes',{event:'UPDATE',schema:'public',table:'shop_state',filter:'shop_id=eq.'+this.membership.shop_id},()=>this.poll()).on('postgres_changes',{event:'*',schema:'public',table:'member_preferences',filter:'shop_id=eq.'+this.membership.shop_id},()=>this.pollExtras().catch(e=>this.cb.status?.('Preferences retry: '+e.message))).on('postgres_changes',{event:'UPDATE',schema:'public',table:'connected_devices',filter:'shop_id=eq.'+this.membership.shop_id},()=>this.pollExtras().catch(()=>{})).on('postgres_changes',{event:'*',schema:'public',table:'shop_contacts',filter:'shop_id=eq.'+this.membership.shop_id},()=>this.cb.integrations?.()).on('postgres_changes',{event:'*',schema:'public',table:'party_contact_links',filter:'shop_id=eq.'+this.membership.shop_id},()=>this.cb.integrations?.()).on('postgres_changes',{event:'*',schema:'public',table:'shop_message_settings',filter:'shop_id=eq.'+this.membership.shop_id},()=>this.cb.integrations?.()).on('postgres_changes',{event:'*',schema:'public',table:'message_outbox',filter:'shop_id=eq.'+this.membership.shop_id},()=>this.cb.integrations?.()).on('postgres_changes',{event:'*',schema:'public',table:'shop_ideas',filter:'shop_id=eq.'+this.membership.shop_id},()=>this.cb.ideas?.()).subscribe();
 }
 async initialize(data){if(!this.isEmpty)throw Error('Cloud already initialized');if(this.membership?.role!=='admin')throw Error('Cloud admin only');if(!confirm('Upload this device data to an EMPTY cloud shop?'))return;
  await this.request('/rest/v1/rpc/save_shop_state',{method:'POST',body:JSON.stringify({p_expected:this.revision,p_data:data})});this.isEmpty=false;await this.poll();}
 queue(data){if(!this.session)return;if(this.revoked)throw Error('Device access revoked; export local data.');this.dirty=structuredClone(data);localStorage.setItem(this.pendingKey,JSON.stringify(this.dirty));this.cb.status?.(this.conflict?'conflict: local draft not shared':'pending: saved on this device, not yet shared');clearTimeout(this.debounce);this.debounce=setTimeout(()=>this.flush(),400);}
 async flush(){if(!this.session||this.revoked||this.busy||this.conflict||!this.dirty)return;this.busy=true;const candidate=this.dirty;
  try{const result=await this.request('/rest/v1/rpc/save_shop_state',{method:'POST',body:JSON.stringify({p_expected:this.revision,p_data:candidate})});this.revision=Number(result);this.cb.session?.(this.session);
   if(this.dirty===candidate){this.dirty=null;localStorage.removeItem(this.pendingKey);this.cb.status?.('synced');}
  }catch(e){if(/CONFLICT/.test(e.message)){this.conflict=true;this.cb.status?.('conflict: another owner changed data; export draft, reload cloud, re-enter change');}else this.cb.status?.('offline/error: draft only on this device — '+e.message);}
  finally{this.busy=false;}
 }
 async poll(){if(this.busy||this.conflict||this.revoked||!this.session)return;if(this.dirty){await this.flush();return;}
  try{const rows=await this.request('/rest/v1/shop_state?select=revision');this.offlineBoot=false;if(rows[0]&&rows[0].revision!==this.revision){const all=await this.request('/rest/v1/shop_state?select=revision,data');if(this.dirty)return;this.revision=all[0].revision;this.cb.data?.(all[0].data,this.membership);this.cb.session?.(this.session);}this.cb.status?.('synced');if(this.config.ecosystem)await this.pollExtras();}catch(e){this.cb.status?.('offline/error: '+e.message);}
 }
 async reload(){if(this.busy)throw Error('Wait for current save');const all=await this.request('/rest/v1/shop_state?select=revision,data');this.dirty=null;this.conflict=false;localStorage.removeItem(this.pendingKey);this.revision=all[0].revision;this.cb.data?.(all[0].data,this.membership);this.cb.session?.(this.session);this.cb.status?.('synced');}
 async uploadFile(blob,name){const path=this.membership.shop_id+'/'+crypto.randomUUID()+'-'+name.replace(/[^a-zA-Z0-9._-]/g,'_');await this.request('/storage/v1/object/bills/'+path,{method:'POST',headers:{'Content-Type':blob.type},body:blob});return path;}
 async fileURL(path){const r=await this.request('/storage/v1/object/sign/bills/'+path,{method:'POST',body:JSON.stringify({expiresIn:120})});return this.url+'/storage/v1'+r.signedURL;}
 async agent(text,context,tools,lang){return this.request('/functions/v1/claude-agent',{method:'POST',body:JSON.stringify({text,context,tools,lang})});}
 async pollExtras(){
  if(!this.session)return;if(this.metadataPromise)return this.metadataPromise;this.metadataBusy=true;
  this.metadataPromise=(async()=>{try{
   const allowed=await this.request('/rest/v1/rpc/device_allowed',{method:'POST',body:'{}'});if(allowed!==true){if(!this.revoked)this.cb.revoked?.();this.revoked=true;throw Error('This device has been disconnected by Admin. Local drafts remain exportable.');}
   const prefs=await this.request('/rest/v1/member_preferences?select=*');const devices=await this.request('/rest/v1/connected_devices?select=*');this.cb.preferences?.(prefs,devices);this.cb.integrations?.();
   if(this.device&&Date.now()-(this.lastHeartbeat||0)>30000){await this.request('/rest/v1/rpc/register_device',{method:'POST',body:JSON.stringify({p_id:this.device.id,p_name:this.device.name,p_platform:this.device.platform,p_model:this.device.model||null,p_status:this.conflict?'conflict':this.dirty?'pending':'synced'})});this.lastHeartbeat=Date.now();}
  }finally{this.metadataBusy=false;}})().finally(()=>{this.metadataPromise=null;});return this.metadataPromise;
 }
 async savePreferences(owner,revision,patch){return this.request('/rest/v1/rpc/save_member_preferences',{method:'POST',body:JSON.stringify({p_owner:owner,p_expected:revision,p_patch:patch})});}
 async manageDevice(id,overrides={},revoke=false){await this.request('/rest/v1/rpc/manage_device',{method:'POST',body:JSON.stringify({p_id:id,p_revoke:revoke,p_overrides:overrides})});await this.metadataPromise;await this.pollExtras();}
 async invite(owner){return this.request('/functions/v1/device-link',{method:'POST',body:JSON.stringify({action:'invite',owner})});}
 logout(){this.realtime?.removeAllChannels();this.realtime?.realtime.disconnect();clearInterval(this.timer);clearTimeout(this.debounce);this.session=null;}
}
