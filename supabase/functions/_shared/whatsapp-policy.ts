// Fail closed unless the full approved text can be displayed for human review.
export function reviewedTemplate(template:any,expected:any){
 if(template?.status!=='APPROVED'||template.name!==expected.name||template.language!==expected.code)throw Error('WhatsApp approved template identity/language changed; check Admin setup');
 const parts=template.components;if(!Array.isArray(parts)||parts.length!==1||parts[0].type!=='BODY'||typeof parts[0].text!=='string')throw Error('WhatsApp requires one text BODY only: headers, footers and buttons cannot bypass full-message review');
 const text=parts[0].text;if(text.split('{{1}}').length!==2||/\{\{[^}]+\}\}/.test(text.replace('{{1}}','')))throw Error('WhatsApp requires exactly one body parameter');
 const [prefix,suffix]=text.split('{{1}}');return {prefix,suffix};
}
export function reviewedParameter(body:string,template:{prefix:string,suffix:string}){
 if(!body.startsWith(template.prefix)||!body.endsWith(template.suffix)||body.length<=template.prefix.length+template.suffix.length)throw Error('Approved WhatsApp wording changed. Reopen review; keep the fixed template wording unchanged.');
 return body.slice(template.prefix.length,template.suffix.length?-template.suffix.length:undefined);
}
export async function loadReviewedTemplate(provider:any,language:string){
 const expected=provider.config.templates[language];if(!/^\d{5,40}$/.test(expected?.id||''))throw Error('Admin must add the approved WhatsApp template ID for full-wording review');
 const response=await fetch('https://graph.facebook.com/'+provider.config.apiVersion+'/'+expected.id+'?fields=name,language,status,components',{headers:{Authorization:'Bearer '+provider.key},redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Cannot verify approved WhatsApp template: HTTP '+response.status);
 return reviewedTemplate(await response.json(),expected);
}
