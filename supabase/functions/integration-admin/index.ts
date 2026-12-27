import {http,identity}from '../_shared/http.ts';
import {service,seal,unseal,safeEndpoint,runAI}from '../_shared/integrations.ts';
Deno.serve(async req=>{const{ok,headers,reply}=http(req);if(!ok)return reply(403,{error:'Origin not allowed'});if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply(405,{error:'POST required'});
 try{const{member}=await identity(req,true);const raw=await req.text();if(raw.length>20000)return reply(413,{error:'Too large'});const b=JSON.parse(raw),shop=member.shop_id;
 if(b.action==='list'){const rows=await service('/rest/v1/shop_integrations?shop_id=eq.'+shop+'&select=id,name,kind,config,active,updated_at');return reply(200,{providers:rows,masterConfigured:!!Deno.env.get('INTEGRATION_MASTER_KEY')});}
 if(!['save','remove','activate','test'].includes(b.action))return reply(400,{error:'Invalid action'});
 if(b.id&&!/^[0-9a-f-]{36}$/i.test(b.id))throw Error('Invalid provider ID');
 let old:any=null;if(b.id){const rows=await service('/rest/v1/shop_integrations?shop_id=eq.'+shop+'&id=eq.'+b.id+'&select=*');old=rows[0];if(!old)throw Error('Provider not found');}
 if(b.action!=='save'){
 if(!old)throw Error('Save provider first');
 if(b.action==='test'){if(old.kind!=='ai')throw Error('Messaging provider test sends no message here; use an explicitly approved outbox message');const secret=await unseal(old.sealed,shop+':'+old.id);await runAI({...old.config,...secret},'Connection test. Reply OK.','Reply OK.');return reply(200,{ok:true,note:'Provider responded; image/tool capabilities still need their own tests.'});}
 await service('/rest/v1/rpc/configure_shop_integration',{method:'POST',body:JSON.stringify({p_shop:shop,p_id:old.id,p_kind:old.kind,p_name:old.name,p_config:old.config,p_sealed:old.sealed,p_active:b.action==='activate',p_delete:b.action==='remove'})});return reply(200,{ok:true});
 }
 if(!['ai','sms','whatsapp'].includes(b.kind)||typeof b.name!=='string'||!b.name.trim()||b.name.length>80)throw Error('Provider name/kind required');
 const id=old?.id||crypto.randomUUID();if(old&&old.kind!==b.kind)throw Error('Provider kind cannot be changed');
 let key=typeof b.key==='string'?b.key.trim():'';if(!key&&old)key=(await unseal(old.sealed,shop+':'+id)).key;
 if(!key||key.length>8000)throw Error('API key required');let config:any;
 if(b.kind==='ai'){
 if(!['anthropic','openai'].includes(b.config?.format)||typeof b.config?.model!=='string'||!b.config.model.trim()||b.config.model.length>150)throw Error('Model/API format required');
 config={base:await safeEndpoint(b.config.base),format:b.config.format,model:b.config.model.trim(),provider:['anthropic','openai','custom'].includes(b.config.provider)?b.config.provider:'custom'};
 }else if(b.kind==='sms'){
 if(!/^AC[0-9a-f]{32}$/i.test(b.config?.accountSid)||!/^\+[1-9][0-9]{7,14}$/.test(b.config?.from))throw Error('Twilio Account SID and E.164 sender required');config={accountSid:b.config.accountSid,from:b.config.from,provider:'twilio'};
 }else{
 if(!/^\d{5,30}$/.test(b.config?.phoneId)||!/^v\d{1,2}\.0$/.test(b.config?.apiVersion)||!b.config?.templates?.te?.name||!b.config?.templates?.en?.name)throw Error('Meta phone ID, supported API version and approved Telugu/English template names required');
 for(const lang of ['te','en'])if(!/^\d{5,40}$/.test(b.config.templates[lang].id||'')||!/^[a-z0-9_]{1,100}$/.test(b.config.templates[lang].name)||!/^\w{2,10}$/.test(b.config.templates[lang].code))throw Error('Invalid approved template name/language');
 config={provider:'meta',phoneId:b.config.phoneId,apiVersion:b.config.apiVersion,templates:b.config.templates};
 }
 const sealed=await seal({key},shop+':'+id);
 await service('/rest/v1/rpc/configure_shop_integration',{method:'POST',body:JSON.stringify({p_shop:shop,p_id:id,p_kind:b.kind,p_name:b.name.trim(),p_config:config,p_sealed:sealed,p_active:old?.active||false})});
 return reply(200,{ok:true,id,note:'Saved securely; select active explicitly. API keys are never returned.'});
 }catch(e:any){return reply(String(e.message).startsWith('AUTH:')?403:400,{error:e.message||'Integration setup failed'});}
});
