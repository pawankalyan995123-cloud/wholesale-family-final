import {taxBreakdown} from './business.js';
// Business rules shared by typed forms, AI confirmations and CSV import.
import {uid,todayStr,calcPurchase,calcOrder,getStock,addMovement} from './store.js';
const round=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
export function positive(n,label='Amount'){ n=Number(n); if(!Number.isFinite(n)||n<=0) throw Error(label+' must be greater than zero'); return n; }
export function nonnegative(n,label='Paid'){ n=Number(n||0); if(!Number.isFinite(n)||n<0) throw Error(label+' cannot be negative'); return n; }
export function validDate(s){ if(!/^\d{4}-\d{2}-\d{2}$/.test(s||'') || new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s) throw Error('Valid date required'); return s; }
function ref(list,id,label){const x=list.find(x=>x.id===id);if(!x)throw Error(label+' not found');return x;}
function deviceStamp(){try{const st=JSON.parse(localStorage.getItem('wholesale_settings_v1')||'{}');const platform=globalThis.WholesaleNative?.platform||globalThis.WholesaleDesktop?.platform||'web';return {createdDeviceId:st.deviceId||'',createdDeviceName:st.deviceLabel||'',createdPlatform:platform};}catch{return {};}}
export function auditStamp(owner,db){const o=db?.owners?.find(x=>x.id===owner);const at=new Date().toISOString();const dm=deviceStamp();return {createdBy:owner,...(o?{createdByName:o.name}:{}),createdAt:at,...dm,modifiedAt:at,updatedAt:at,modifiedBy:owner,...(o?{modifiedByName:o.name}:{}),modifiedDeviceId:dm.createdDeviceId||'',modifiedDeviceName:dm.createdDeviceName||'',modifiedPlatform:dm.createdPlatform||'web'};}
function stamp(owner,db){return {id:uid(),...auditStamp(owner,db)};}
export function touchAudit(db,owner,module,action,details){audit(db,owner,module,action,{id:details});}
export function touchRecord(rec,owner,db){if(!rec)return rec;const a=auditStamp(owner,db);rec.modifiedAt=a.modifiedAt;rec.updatedAt=a.updatedAt;rec.modifiedBy=owner;if(a.modifiedByName)rec.modifiedByName=a.modifiedByName;rec.modifiedDeviceId=a.modifiedDeviceId||rec.modifiedDeviceId||'';rec.modifiedDeviceName=a.modifiedDeviceName||rec.modifiedDeviceName||'';rec.modifiedPlatform=a.modifiedPlatform||rec.modifiedPlatform||'web';return rec;}
export function audit(db,owner,module,action,next){db.activity.unshift({...stamp(owner,db),ownerId:owner,module,action,details:next.id||'',next:structuredClone(next),at:new Date().toISOString(),reversible:false});}
export function recordPayment(db,d,owner){
  if(!['vendor','customer'].includes(d.partyType))throw Error('Party type required');
  ref(d.partyType==='vendor'?db.vendors:db.customers,d.partyId,'Party');
  const p={...d,...stamp(owner,db),amount:round(positive(d.amount)),date:validDate(d.date||todayStr()),method:d.method||'Cash'};
  db.payments.unshift(p);audit(db,owner,'payments','Recorded payment',p);return p;
}
export function createPurchase(db,d,owner,{historical=false}={}){
  ref(db.vendors,d.vendorId,'Vendor');const product=ref(db.products,d.productId,'Product');
  const boxes=positive(d.boxes,'Boxes'),weightPerBox=positive(d.weightPerBox,'Weight'),ratePerKg=positive(d.ratePerKg,'Rate');
  const raw=calcPurchase({boxes,weightPerBox,ratePerKg});const c={...raw,...taxBreakdown(raw.totalAmount,db.business.gstEnabled?(d.gstPercent||0):0,!!d.interstate)};
  const paidAmount=nonnegative(d.paidAmount);if(paidAmount>c.totalAmount)throw Error('Paid exceeds bill. Record excess separately as advance.');
  const p={...d,...stamp(owner,db),boxes,weightPerBox,ratePerKg,...c,paidAmount,date:validDate(d.date||todayStr()),imported:historical};
  db.purchases.unshift(p);
  if(!historical)addMovement(db,p.productId,'purchase_in',p.totalWeight,p.id,'Purchase');
  product.purchaseRates=product.purchaseRates||[];product.purchaseRates.push({rate:ratePerKg,date:p.date});
  if(paidAmount)recordPayment(db,{partyType:'vendor',partyId:p.vendorId,amount:paidAmount,date:p.date,refId:p.id,method:d.method||'Cash'},owner);
  audit(db,owner,'purchases',historical?'Imported purchase (no opening stock)':'Created purchase',p);return p;
}
export function createOrder(db,d,owner){
  ref(db.customers,d.customerId,'Customer');ref(db.products,d.productId,'Product');
  if(d.unit && d.unit!=='kg')throw Error('Use kg; convert packaging to actual kg before ordering.');
  const quantity=positive(d.quantity,'Quantity'),rate=positive(d.rate,'Rate');
  if(getStock(db,d.productId).available<quantity)throw Error('Insufficient available stock. Add purchase/opening stock first.');
  const c=taxBreakdown(calcOrder({quantity,rate}).totalAmount,db.business.gstEnabled?(d.gstPercent||0):0,!!d.interstate),paidAmount=nonnegative(d.paidAmount);if(paidAmount>c.totalAmount)throw Error('Paid exceeds order. Use separate advance.');
  const o={...d,...stamp(owner,db),quantity,rate,...c,paidAmount,unit:'kg',date:validDate(d.date||todayStr()),deliveryDate:validDate(d.deliveryDate||todayStr()),status:'new'};
  db.orders.unshift(o);addMovement(db,o.productId,'order_reserve',quantity,o.id,'Order reserve');
  db.deliveries.unshift({...stamp(owner,db),orderId:o.id,customerName:db.customers.find(c=>c.id===o.customerId).name,date:o.deliveryDate,status:'scheduled'});
  if(paidAmount)recordPayment(db,{partyType:'customer',partyId:o.customerId,amount:paidAmount,date:o.date,refId:o.id,method:d.method||'Cash'},owner);
  audit(db,owner,'orders','Created order',o);return o;
}
export function changeOrderStatus(db,id,status,owner){
  const o=ref(db.orders,id,'Order');
  if(!['new','confirmed','preparing','ready','dispatched','delivered','cancelled'].includes(status))throw Error('Invalid status');
  if(o.status===status)return o;
  if(['delivered','cancelled'].includes(o.status))throw Error('Completed/cancelled order is locked. Use a documented return/correction.');
  if(status==='delivered'){const done=(db.partialDeliveries||[]).filter(x=>x.orderId===id).reduce((a,x)=>a+Number(x.quantity||0),0);const remaining=Math.max(0,Number(o.quantity)-done);if(remaining>0)addMovement(db,o.productId,'delivery_out',remaining,o.id,'Delivered');}
  if(status==='cancelled')addMovement(db,o.productId,'cancel_release',o.quantity,o.id,'Cancelled');
  o.status=status;db.deliveries.filter(d=>d.orderId===id).forEach(d=>d.status=status==='delivered'?'delivered':status==='cancelled'?'cancelled':'scheduled');
  audit(db,owner,'orders','Order '+status,o);return o;
}
export function deliveredQty(db,orderId){return (db.partialDeliveries||[]).filter(x=>x.orderId===orderId).reduce((a,x)=>a+Number(x.quantity||0),0);}
export function recordPartialDelivery(db,orderId,qty,owner,note=''){
 const o=ref(db.orders,orderId,'Order');
 if(['delivered','cancelled'].includes(o.status))throw Error('Completed/cancelled order is locked');
 const q=positive(qty,'Delivered kg'),already=deliveredQty(db,orderId),remaining=Number(o.quantity)-already;
 if(q>remaining+0.00001)throw Error('Partial quantity exceeds remaining '+remaining+' kg');
 const rec={...stamp(owner,db),orderId,customerId:o.customerId,productId:o.productId,quantity:q ,at:new Date().toISOString(),note:String(note||'')};
 rec.remaining=remaining-q;
 (db.partialDeliveries=db.partialDeliveries||[]).unshift(rec);
 addMovement(db,o.productId,'delivery_out',q,o.id+':partial:'+rec.id,'Partial delivery');
 db.deliveries.filter(d=>d.orderId===orderId).forEach(d=>{d.status=rec.remaining>0?'partial':'delivered';});
 audit(db,owner,'orders','Partial delivery '+q+' kg',rec);
 if(rec.remaining<=0)changeOrderStatus(db,orderId,'delivered',owner);
 return rec;
}
export function addExpense(db,d,owner){if(!String(d.title||'').trim())throw Error('Expense title required');const e={...d,...stamp(owner,db),amount:round(positive(d.amount)),date:validDate(d.date||todayStr())};db.expenses.unshift(e);audit(db,owner,'accounts','Added expense',e);return e;}
export function validateBackup(db){
 if(!db||!db.business||typeof db.business.name!=='string')throw Error('Invalid backup: business missing');
 for(const k of ['commandDrafts','learnedAliases','partialDeliveries','returns','refunds'])if(db[k]!==undefined&&!Array.isArray(db[k]))throw Error('Invalid backup: '+k);
 for(const k of ['owners','villages','products','vendors','customers','purchases','orders','payments','expenses','deliveries','reminders','documents','activity','notifications','monthlySummaries','inventoryMovements'])if(!Array.isArray(db[k]))throw Error('Invalid backup: '+k);
 if(db.owners.length<1||db.owners.length>50||!db.owners.some(o=>o.role==='admin'&&!o.archived))throw Error('Backup must contain an active admin (maximum 50 profiles)');
 for(const k of ['owners','products','vendors','customers','purchases','orders','payments','expenses','deliveries','reminders','documents','inventoryMovements']){const ids=new Set();for(const x of db[k]){if(!/^[a-zA-Z0-9_-]+$/.test(x.id||'')||ids.has(x.id))throw Error('Invalid/duplicate id in '+k);ids.add(x.id);}}
 for(const o of db.owners)if(!['owner','admin'].includes(o.role)||typeof o.name!=='string')throw Error('Invalid owner');
 const numericKeys=['boxes','weightPerBox','ratePerKg','totalWeight','totalAmount','paidAmount','quantity','rate','amount','qtyKg','size'];
 for(const k of ['purchases','orders','payments','expenses','inventoryMovements','documents'])for(const x of db[k]){
  for(const key of numericKeys)if(x[key]!==undefined&&x[key]!==null){if(!Number.isFinite(Number(x[key]))||!/^[-+]?\d*(?:\.\d+)?$/.test(String(x[key])))throw Error('Invalid '+key);x[key]=Number(x[key]);}
  if(x.date)validDate(x.date);
 }
 return db;
}
export function parseCSV(text){
 const rows=[];let row=[],field='',quoted=false;
 text=String(text).replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else if(quoted||!field)quoted=!quoted;else throw Error('Invalid quote');}else if(c===','&&!quoted){row.push(field);field='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(Boolean))rows.push(row);row=[];field='';}else field+=c;}
 if(quoted)throw Error('Unclosed CSV quote');row.push(field);if(row.some(Boolean))rows.push(row);
 const headers=rows.shift()||[];if(new Set(headers).size!==headers.length)throw Error('Duplicate column');
 return rows.map((r,i)=>{if(r.length!==headers.length)throw Error('CSV row '+(i+2)+' column count mismatch');return Object.fromEntries(headers.map((h,j)=>[h.trim(),r[j].trim()]));});
}
export function importPurchases(db,rows,owner){
 const next=structuredClone(db),batch=JSON.stringify(rows);if((next.importBatches||[]).includes(batch))throw Error('This exact CSV was already imported');
 for(const r of rows){validDate(r.date);if(!r.vendor||!r.product)throw Error('Vendor/product required');
 let v=next.vendors.find(v=>v.name===r.vendor);if(!v){v={...stamp(owner,next),name:r.vendor,village:'',phone:''};next.vendors.push(v);}
 let p=next.products.find(p=>p.name===r.product);if(!p){p={...stamp(owner,next),name:r.product,unit:'kg',packaging:[],purchaseRates:[],sellingRates:[],active:true};next.products.push(p);}
 const c=calcPurchase({boxes:r.boxes,weightPerBox:r.weight_per_box,ratePerKg:r.rate_per_kg});if(r.total_amount&&Math.abs(Number(r.total_amount)-c.totalAmount)>.01)throw Error('CSV total mismatch: '+r.vendor+' '+r.date);
 createPurchase(next,{vendorId:v.id,productId:p.id,boxes:r.boxes,weightPerBox:r.weight_per_box,ratePerKg:r.rate_per_kg,paidAmount:r.paid_amount,date:r.date,notes:(r.notes||'')+' [Imported Old Data]'},owner,{historical:true});}
 next.importBatches=[...(next.importBatches||[]),batch];return next;
}
