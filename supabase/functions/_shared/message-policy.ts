// No background/automatic dispatch. Call before reading any provider credentials.
export function requireReviewedMessage(input:any){
 if(input?.action!=='send'||input.confirmed!==true)throw Error('REVIEW_REQUIRED: open one draft, review the recipient/message and explicitly approve Send. Unattended dispatch is disabled.');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id||''))throw Error('One saved message ID required');
 if(!/^\+[1-9][0-9]{7,14}$/.test(input.recipient||''))throw Error('Reviewed recipient required. Reopen the review if the contact changed.');
 if(typeof input.body!=='string'||!input.body.trim()||input.body.length>1500)throw Error('Reviewed message must contain1–1500 characters');
 return {id:input.id,recipient:input.recipient,body:input.body.trim()};
}
