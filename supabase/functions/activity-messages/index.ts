import {http,identity}from '../_shared/http.ts';
import {service,activeIntegration}from '../_shared/integrations.ts';
import {requireReviewedMessage}from '../_shared/message-policy.ts';
import {loadReviewedTemplate,reviewedParameter}from '../_shared/whatsapp-policy.ts';
Deno.serve(async req=>{const{ok,headers,reply}=http(req);if(!ok)return reply(403,{error:'Origin not allowed'});if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply(405,{error:'POST required'});
 try{const{member,userId}=await identity(req);const raw=await req.text();if(raw.length>5000)throw Error('Too large');const b=JSON.parse(raw),shop=member.shop_id;
 const states=await service('/rest/v1/shop_message_settings?shop_id=eq.'+shop+'&select=data');const settings=states[0]?.data||{language:'te',automatic:false,channels:['sms'],events:[],templates:{}};
 if(b.id&&!/^[0-9a-f-]{36}$/i.test(b.id))throw Error('Invalid message ID');
 if(b.action==='cancel'){
 if(!b.id)throw Error('Message required');await service('/rest/v1/message_outbox?shop_id=eq.'+shop+'&id=eq.'+b.id+'&status=eq.draft',{method:'PATCH',body:JSON.stringify({status:'cancelled',detail:'Cancelled or handled manually by authorized member; no provider delivery claimed'})});return reply(200,{ok:true});}
 if(b.action==='preview'){
 if(!b.id||typeof b.body!=='string'||!b.body.trim()||b.body.length>1500)throw Error('One draft and preview text required');
 const event=(await service('/rest/v1/message_outbox?shop_id=eq.'+shop+'&id=eq.'+b.id+'&status=eq.draft'))[0];if(!event||event.channel!=='whatsapp')throw Error('WhatsApp draft required');
 const provider=await activeIntegration(shop,'whatsapp');if(!provider)throw Error('Admin must configure and activate WhatsApp');
 const template=await loadReviewedTemplate(provider,event.language==='en'?'en':'te');const body=template.prefix+b.body+template.suffix;if(body.length>1500)throw Error('Full template message exceeds1500 characters');
 return reply(200,{body,template,note:'Verified approved template text; no message sent'});
 }
 const reviewed=requireReviewedMessage(b);
 const rows=await service('/rest/v1/message_outbox?shop_id=eq.'+shop+'&status=eq.draft&order=created_at.asc&limit=10'+(b.id?'&id=eq.'+b.id:''));
 const snapshot=(await service('/rest/v1/shop_state?shop_id=eq.'+shop+'&select=data'))[0]?.data;if(!snapshot)throw Error('Shop not initialized');
 let accepted=0,skipped=0;
 for(const event of rows){
 const links=await service('/rest/v1/party_contact_links?shop_id=eq.'+shop+'&party_type=eq.'+event.party_type+'&party_id=eq.'+encodeURIComponent(event.party_id)+'&select=*');const link=links[0];
 if(!link?.phone||!link['consent_'+event.channel]){if(b.action==='send')throw Error('A confirmed contact and recipient channel consent recorded by Admin are required');skipped++;continue;}
 if(link.phone!==reviewed.recipient)throw Error('Recipient changed since review. Reopen the message and confirm the new contact.');
 if(b.action==='send'&&(!b.id||b.confirmed!==true))throw Error('Explicit confirmation required');
 const provider=await activeIntegration(shop,event.channel);if(!provider){if(b.action==='send')throw Error('Admin must configure and activate this messaging provider');skipped++;continue;}
 const party=snapshot[event.party_type==='vendor'?'vendors':'customers'].find((p:any)=>p.id===event.party_id);if(!party){skipped++;continue;}
 const language=event.language==='en'?'en':'te';
 const text=reviewed.body;if(!text)throw Error('Message body required');
 const templateText=event.channel==='whatsapp'?await loadReviewedTemplate(provider,language):null;
 const parameter=templateText?reviewedParameter(text,templateText):text;
 const claimed=await service('/rest/v1/rpc/claim_reviewed_outbox',{method:'POST',body:JSON.stringify({p_shop:shop,p_id:event.id,p_phone:link.phone,p_body:text,p_reviewer:userId})});if(!claimed){skipped++;continue;}
 let status='unknown',detail='Ambiguous dispatch result. Do not retry without checking provider records.',providerId='';
 try{
 let response:Response;
 if(event.channel==='sms'){
 const form=new URLSearchParams({To:link.phone,From:provider.config.from,Body:text});
 response=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+provider.config.accountSid+'/Messages.json',{method:'POST',redirect:'error',headers:{Authorization:'Basic '+btoa(provider.config.accountSid+':'+provider.key),'Content-Type':'application/x-www-form-urlencoded'},body:form,signal:AbortSignal.timeout(25000)});
 }else{
 // Business-initiated WhatsApp always uses an approved template, never an unrestricted free-form send.
 const template=provider.config.templates[language];
 response=await fetch('https://graph.facebook.com/'+provider.config.apiVersion+'/'+provider.config.phoneId+'/messages',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+provider.key,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:link.phone.replace(/^\+/,''),type:'template',template:{name:template.name,language:{code:template.code},components:[{type:'body',parameters:[{type:'text',text:parameter}]}]}}),signal:AbortSignal.timeout(25000)});
 }
 if(response.ok){const result=await response.json();providerId=result.sid||result.messages?.[0]?.id||'';status='sent';detail='Accepted by provider; not proof of delivery or reading';accepted++;}
 else{status=response.status>=500?'unknown':'failed';detail='Provider HTTP '+response.status+'. No automatic retry; review provider dashboard.';}
 }catch{ /* Leave unknown after timeout/network ambiguity; never automatically resend. */ }
 await service('/rest/v1/message_outbox?shop_id=eq.'+shop+'&id=eq.'+event.id,{method:'PATCH',body:JSON.stringify({status,detail,provider_id:providerId})});
 }
 return reply(200,{accepted,skipped,note:'Provider acceptance is not delivery. Unknown/sending results are never automatically retried.'});
 }catch(e:any){return reply(400,{error:e.message||'Message operation failed'});}
});
