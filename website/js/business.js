import {uid,todayStr,addMovement,getStock} from './store.js';
import {positive,validDate,audit} from './core.js';
const cents=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
export function taxBreakdown(base,percent=0,interstate=false){
 base=Number(base);percent=Number(percent);if(!Number.isFinite(base)||base<0||![0,0.1,0.25,1,1.5,3,5,6,7.5,9,12,14,18,28,40].includes(percent))throw Error('Select a configured GST rate');
 const tax=cents(base*percent/100),cgst=interstate?0:cents(tax/2),sgst=interstate?0:cents(tax-cgst);
 return {taxableAmount:cents(base),gstPercent:percent,interstate:!!interstate,cgst,sgst,igst:interstate?tax:0,taxAmount:tax,totalAmount:cents(base+tax)};
}
export function completeReminder(db,id,owner){
 const r=db.reminders.find(r=>r.id===id);if(!r)throw Error('Reminder not found');if(r.status==='completed')return;r.status='completed';
 if(['daily','weekly','monthly'].includes(r.recurrence)){
  const date=new Date(validDate(r.dueDate)+'T12:00:00Z');
  if(r.recurrence==='monthly'){const day=date.getUTCDate();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+1);const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();date.setUTCDate(Math.min(day,last));}
  else date.setUTCDate(date.getUTCDate()+(r.recurrence==='weekly'?7:1));
  const next={...r,id:uid(),status:'pending',dueDate:date.toISOString().slice(0,10),previousId:r.id,createdBy:owner,createdAt:new Date().toISOString()};if(!db.reminders.some(x=>x.previousId===r.id))db.reminders.unshift(next);
 }
 audit(db,owner,'reminders','Completed reminder',r);
}
export function returnGoods(db,d,owner){
 const quantity=positive(d.quantity,'Return kg'),amount=positive(d.amount,'Credit amount');if(!String(d.reason||'').trim())throw Error('Return reason required');if(!['purchase','order'].includes(d.kind))throw Error('Return kind required');
 const source=(d.kind==='purchase'?db.purchases:db.orders).find(x=>x.id===d.sourceId);if(!source)throw Error('Original transaction not found');if(d.kind==='order'&&source.status!=='delivered')throw Error('Only delivered orders can have returns');
 const previous=(db.returns||[]).filter(x=>x.kind===d.kind&&x.sourceId===d.sourceId);const maxQty=Number(d.kind==='purchase'?source.totalWeight:source.quantity);if(previous.reduce((s,x)=>s+x.quantity,0)+quantity>maxQty+.00001)throw Error('Return exceeds original quantity');if(previous.reduce((s,x)=>s+x.amount,0)+amount>source.totalAmount+.01)throw Error('Credit exceeds original bill');
 if(d.kind==='purchase'&&getStock(db,source.productId).available<quantity)throw Error('Cannot return reserved/unavailable stock');
 const r={id:uid(),kind:d.kind,sourceId:source.id,productId:source.productId,partyId:d.kind==='purchase'?source.vendorId:source.customerId,quantity,amount:cents(amount),reason:d.reason,date:validDate(d.date||todayStr()),createdBy:owner,createdAt:new Date().toISOString()};
 (db.returns||= []).unshift(r);addMovement(db,r.productId,d.kind==='purchase'?'damage_out':'return_in',quantity,r.id,'Goods return: '+r.reason);audit(db,owner,'accounts','Goods return/credit',r);return r;
}
export function refund(db,d,owner){
 const amount=positive(d.amount);if(!['vendor','customer'].includes(d.partyType))throw Error('Party type required');const party=(d.partyType==='vendor'?db.vendors:db.customers).find(p=>p.id===d.partyId);if(!party)throw Error('Party missing');if(!String(d.reason||'').trim())throw Error('Refund reason required');
 const r={...d,id:uid(),amount:cents(amount),date:validDate(d.date||todayStr()),createdBy:owner,createdAt:new Date().toISOString()};(db.refunds||=[]).unshift(r);audit(db,owner,'accounts','Recorded cash refund',r);return r;
}
