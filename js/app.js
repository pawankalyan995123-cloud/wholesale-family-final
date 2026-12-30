import {word,icon,GROUPS,dock,commandCTA,sectionFor} from './workspace.js';
import {parseShortCommand,prepareCommand,gatewayAdvice,findDuplicate,learnFromConfirmedDraft} from './command-draft.js';
import {installCommandDrafts} from './command-ui.js';
import {connectionStatus} from './connection-status.js';
import {installIntegrations} from './integrations-ui.js';
import {installEntryTools} from './entry-tools.js';
import {installIdeas} from './ideas.js';
import {renderMobileNavigation} from './dashboard.js';
import {installRedesign} from './redesign.js';
import {translateUI} from './ui-language.js';
import {DEFAULT_PINS,profilePreferences,calendarWork,matchPeople,villageGroups,localReply} from './ux.js';
import {taxBreakdown,completeReminder,returnGoods,refund} from './business.js';
import {fullBackup,restoreFull} from './backup.js';
import {downloadXLSX} from './export.js';
import {createPurchase,createOrder,changeOrderStatus,recordPartialDelivery,deliveredQty,recordPayment,addExpense,validateBackup,parseCSV,importPurchases,positive,validDate,auditStamp,touchRecord} from './core.js';
import {validateNavLayout,DEFAULT_NAV_LAYOUT,NAV_SIDEBAR_ITEMS,NAV_BOTTOM_ITEMS,NAV_MORE_ROUTES} from './preferences.js';
import {ShopCloud} from './cloud.js';
import { loadDB, saveDB, loadSettings, saveSettings, logActivity, getStock, addMovement, vendorBalance, customerBalance, calcPurchase, calcOrder, exportJSON, downloadFile, toCSV, autoArchive, storageEstimate, supabaseTest, uid, todayStr, fmtINR, fmtDate, normalizeDB } from "./store.js";
import { t } from "./i18n.js";
import { startListening, speak, stopSpeak, AGENT_TOOLS, localParse, voiceEnabled as voiceFeatureEnabled, setVoiceEnabled as setVoiceFeatureGate, setCloudSpeechRequest } from "./ai.js";
import { createVoiceOrb, ORB_LABELS } from "./voice-orb.js";

let db = loadDB();
let settings = loadSettings();
let route = "dashboard";
let currentOwner = null;
let chatHistory = [];
let pendingConfirm = null;
let rec = null;
let cloud=null;
let lastSaved=JSON.stringify(db);
let searchText="";
let editingConfirm=null;
let deviceLocked=false;
let redesign=null;
let ideas=null;
let integrations=null;let entryTools=null;let commandDrafts=null;let commandBusy=false;
let customerVillage=null;
let calendarDate=todayStr();
let editingPerson=null;
let modalReturnFocus=null;

const $ = (s)=>document.querySelector(s);
const $$ = (s)=>[...document.querySelectorAll(s)];
const esc = (s)=>String(s??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ownerName = (id)=> db.owners.find(o=>o.id===id)?.name || id;
const prodName = (id)=> db.products.find(p=>p.id===id)?.name || id;
const vendorName = (id)=> [integrations?.contactName?.('vendor',id),db.vendors.find(v=>v.id===id)?.name].filter(Boolean).join(' · ') || id;
const custName = (id)=> [integrations?.contactName?.('customer',id),db.customers.find(c=>c.id===id)?.name].filter(Boolean).join(' · ') || id;
const partyHTML=(kind,p)=>{const linked=integrations?.contactName?.(kind,p.id);return linked?`<span data-user-content>${esc(linked)}</span><small class="muted" style="display:block" data-user-content>${esc(p.name)} · ${esc(p.village||'')}</small>`:esc(p.name);};
const contactButton=(kind,id)=>`<button class="btn small secondary" onclick="window.__linkParty('${kind}','${id}')">Link / review phone contact</button>`;

let profileState={kind:null,id:null,filter:'all',returnRoute:'dashboard'};
let historyState={q:'',type:'all',creator:'all',status:'all',person:'all',from:'',to:'',limit:50};
let resultState={kind:'todayTransactions',title:'',subtitle:'',personKind:null,personId:null,q:'',type:'all',status:'all',limit:80,returnRoute:'dashboard'};
let contactsState={q:'',filter:'all',limit:50};
let navEditState={mode:'personal',layout:structuredClone(DEFAULT_NAV_LAYOUT)};
function localeTag(){return settings.lang==='en'?'en-IN':'te-IN';}
function fmtDateTime(v){if(!v)return '';const d=new Date(v);if(Number.isNaN(d.getTime()))return String(v);return d.toLocaleString(localeTag(),{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true});}
function fmtDayLabel(v){if(!v)return 'No date';const d=new Date(String(v).length<=10?String(v)+'T12:00:00':v);if(Number.isNaN(d.getTime()))return String(v);return d.toLocaleDateString(localeTag(),{weekday:'short',day:'2-digit',month:'short',year:'numeric'});}
function creatorNameOf(rec){const id=rec?.createdBy||rec?.creatorId||rec?.ownerId||'';return rec?.createdByName||rec?.creatorName||(id?db.owners.find(o=>o.id===id)?.name||'':'')||'';}
function creatorLabelOf(rec){const n=creatorNameOf(rec);if(n)return n;return (rec?.createdBy||rec?.creatorId||rec?.ownerId)?'Legacy creator unavailable':'Legacy record — creator not recorded';}
function modifierNameOf(rec){const id=rec?.modifiedBy||rec?.updatedBy||rec?.lastModifiedBy||rec?.editorId||rec?.resolvedBy||'';return rec?.modifiedByName||rec?.updatedByName||rec?.lastModifiedByName||rec?.editorName||(id?db.owners.find(o=>o.id===id)?.name||'':'')||'';}
function modifiedAtOf(rec){return rec?.modifiedAt||rec?.updatedAt||rec?.lastModifiedAt||rec?.editedAt||rec?.resolvedAt||'';}
function deviceTextOf(rec,prefix='created'){const id=rec?.[prefix+'DeviceId']||rec?.deviceId||'';const name=rec?.[prefix+'DeviceName']||rec?.deviceName||'';const plat=rec?.[prefix+'Platform']||rec?.platform||'';return [name,plat,id?'…'+String(id).slice(-6):''].filter(Boolean).join(' · ');}
function auditMetaHTML(rec,compact=false){const created=deviceTextOf(rec,'created');const modAt=modifiedAtOf(rec);const modName=modifierNameOf(rec);const modDev=deviceTextOf(rec,'modified');return `<small>${settings.lang==='en'?'Recorded by':'నమోదు చేసినవారు'} ${esc(creatorLabelOf(rec))}${rec?.createdAt?` · ${esc(fmtDateTime(rec.createdAt))}`:''}${created?` · ${esc(created)}`:''}${modAt&&modAt!==rec?.createdAt?` · ${settings.lang==='en'?'Last modified':'చివరి మార్పు'} ${esc(fmtDateTime(modAt))}${modName?` ${settings.lang==='en'?'by':'ద్వారా'} ${esc(modName)}`:''}${modDev?` · ${esc(modDev)}`:''}`:''}</small>`;}
function businessDateOf(kind,rec){if(!rec)return '';if(kind==='order')return rec.deliveryDate||rec.date||'';if(kind==='activity')return String(rec.at||'').slice(0,10);if(kind==='partialDelivery')return String(rec.at||rec.createdAt||'').slice(0,10);if(kind==='inventoryMovement')return String(rec.at||rec.createdAt||'').slice(0,10);return rec.date||rec.dueDate||String(rec.createdAt||rec.at||'').slice(0,10);}
function entryAtOf(rec){return rec?.createdAt||rec?.at||'';}
function partyLabel(kind,id){if(!id)return '';return kind==='vendor'?vendorName(id):kind==='customer'?custName(id):String(id);}
function timelineEvent(kind,title,subtitle,rec,extra={}){const businessDate=extra.businessDate||businessDateOf(kind,rec);return {key:kind+':'+(rec?.id||Math.random()),kind,id:rec?.id||'',title,subtitle,businessDate,entryAt:entryAtOf(rec),modifiedAt:modifiedAtOf(rec),amount:extra.amount??null,status:extra.status||rec?.status||'',creator:creatorLabelOf(rec),creatorId:rec?.createdBy||rec?.creatorId||rec?.ownerId||'',device:deviceTextOf(rec,'created'),search:[title,subtitle,extra.status||rec?.status||'',creatorLabelOf(rec),rec?.id||''].join(' ').toLowerCase(),rec,...extra};}
function sortEventsDesc(events){return [...events].sort((a,b)=>String(b.businessDate||'').localeCompare(String(a.businessDate||''))||String(b.entryAt||'').localeCompare(String(a.entryAt||''))||String(b.modifiedAt||'').localeCompare(String(a.modifiedAt||''))||String(b.id||'').localeCompare(String(a.id||'')));}
function moneyText(v){return v===null||v===undefined||v===''?'—':fmtINR(v);}
function timelineEventsForParty(kind,id){
 const events=[];
 if(kind==='vendor'){
  db.purchases.filter(p=>p.vendorId===id).forEach(p=>events.push(timelineEvent('purchase',`${prodName(p.productId)} purchase`,`${p.boxes||''} boxes · ${p.weightPerBox||''} kg/box · ${p.totalWeight||''} kg @ ${moneyText(p.ratePerKg)} · Paid ${moneyText(p.paidAmount||0)}`,p,{amount:p.totalAmount,status:(Number(p.paidAmount||0)>=Number(p.totalAmount||0)&&Number(p.totalAmount||0)>0)?'Paid':(Number(p.paidAmount||0)>0?'Partly paid':'Unpaid'),personKind:'vendor',personId:id,productId:p.productId})));
 }else{
  db.orders.filter(o=>o.customerId===id).forEach(o=>events.push(timelineEvent('order',`${prodName(o.productId)} order`,`${o.quantity} ${o.unit||'kg'} @ ${moneyText(o.rate)} · Delivery ${esc(o.deliveryDate||o.date||'')} · Paid ${moneyText(o.paidAmount||0)}`,o,{amount:o.totalAmount,status:o.status,personKind:'customer',personId:id,productId:o.productId})));
  const orderIds=new Set(db.orders.filter(o=>o.customerId===id).map(o=>o.id));
  db.deliveries.filter(d=>orderIds.has(d.orderId)||d.customerId===id).forEach(d=>{const o=db.orders.find(x=>x.id===d.orderId);events.push(timelineEvent('delivery',`Delivery${o?' · '+prodName(o.productId):''}`,`${d.customerName||custName(id)}${d.driver?` · ${d.driver}`:''}${d.vehicle?` · ${d.vehicle}`:''}`,d,{amount:null,status:d.status,personKind:'customer',personId:id,productId:o?.productId||'',orderId:d.orderId||''}));});
  (db.partialDeliveries||[]).filter(x=>x.customerId===id).forEach(x=>events.push(timelineEvent('partialDelivery',`Partial delivery · ${prodName(x.productId)}`,`${x.quantity} kg delivered · Remaining ${x.remaining} kg`,x,{amount:null,status:x.remaining>0?'partial':'delivered',personKind:'customer',personId:id,productId:x.productId,orderId:x.orderId})));
 }
 db.payments.filter(p=>p.partyType===kind&&p.partyId===id).forEach(p=>events.push(timelineEvent('payment',kind==='vendor'?'Payment to vendor':'Receipt from customer',`${p.method||'Cash'}${p.refId?` · Ref ${p.refId}`:''}`,p,{amount:p.amount,status:p.method||'Cash',personKind:kind,personId:id})));
 (db.returns||[]).filter(r=>r.partyId===id&&(kind==='vendor'?r.kind==='purchase':r.kind==='order')).forEach(r=>events.push(timelineEvent('return',kind==='vendor'?'Purchase return / credit':'Sales return / credit',`${prodName(r.productId)} · ${r.quantity} kg${r.reason?` · ${r.reason}`:''}`,r,{amount:r.amount,status:'Returned/Credit',personKind:kind,personId:id,productId:r.productId,sourceId:r.sourceId})));
 (db.refunds||[]).filter(r=>r.partyType===kind&&r.partyId===id).forEach(r=>events.push(timelineEvent('refund','Cash refund',`${r.reason||''}${r.method?` · ${r.method}`:''}`,r,{amount:r.amount,status:'Refunded',personKind:kind,personId:id})));
 db.expenses.filter(e=>e.partyId===id).forEach(e=>events.push(timelineEvent('expense',e.title||'Expense',`${e.category||''}`,e,{amount:e.amount,status:e.category||'',personKind:kind,personId:id})));
 return sortEventsDesc(events);
}
function recordDetailModal(title,rows,actions=''){openModal(`<div class="modal-head"><h2>${esc(title)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><div class="confirm-card">${rows.map(([k,v])=>`<div class="confirm-row"><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div>${actions}`);}
function openRecord(kind,id){
 try{
  if(kind==='purchase'){window.__viewPurchase(id);return;}
  if(kind==='order'){window.__openOrder(id);return;}
  if(kind==='vendor'){window.__viewVendor(id);return;}
  if(kind==='customer'){window.__viewCustomer(id);return;}
  if(kind==='product'){window.__editProduct(id);return;}
  const collections={payment:db.payments,expense:db.expenses,delivery:db.deliveries,partialDelivery:db.partialDeliveries||[],return:db.returns||[],refund:db.refunds||[],inventoryMovement:db.inventoryMovements,activity:db.activity,reminder:db.reminders};
  const rec=(collections[kind]||[]).find(x=>x.id===id);if(!rec)return toast('Record not found');
  if(kind==='payment')return recordDetailModal('Payment record',[[T('date'),esc(fmtDate(rec.date))],[T('business'),esc(friendlyKindLabel('payment'))],['Party',esc(partyLabel(rec.partyType,rec.partyId))],['Amount',esc(moneyText(rec.amount))],['Method',esc(rec.method||'Cash')],[T('recordedBy'),esc(creatorLabelOf(rec))],['Recorded at',esc(fmtDateTime(rec.createdAt))],['Last modified',esc(fmtDateTime(modifiedAtOf(rec))||'—')]],`<div class="flex" style="margin-top:12px"><button class="btn secondary" onclick="window.__correctionForm('payment','${esc(id)}')">${T('correction')}</button><button class="btn secondary" onclick="window.__printReport('Payment','payment','${esc(id)}')">${T('print')}</button></div>`);
  if(kind==='expense')return recordDetailModal('Expense record',[[T('date'),esc(fmtDate(rec.date))],['Title',esc(rec.title||'')],['Category',esc(rec.category||'')],['Amount',esc(moneyText(rec.amount))],[T('recordedBy'),esc(creatorLabelOf(rec))],['Recorded at',esc(fmtDateTime(rec.createdAt))],['Last modified',esc(fmtDateTime(modifiedAtOf(rec))||'—')]],`<div class="flex" style="margin-top:12px"><button class="btn secondary" onclick="window.__correctionForm('expense','${esc(id)}')">${T('correction')}</button></div>`);
  if(kind==='delivery'){const order=rec.orderId?db.orders.find(o=>o.id===rec.orderId):null;return recordDetailModal('Delivery record',[[T('date'),esc(fmtDate(rec.date))],['Customer',esc(rec.customerName||(order?custName(order.customerId):''))],['Order',order?`<button class="btn small secondary" onclick="window.__openRecord('order','${esc(order.id)}')">${esc(order.id)}</button>`:'—'],['Product',esc(order?prodName(order.productId):'')],['Status',statusBadge(rec.status||'')],['Driver',esc(rec.driver||'')],['Vehicle',esc(rec.vehicle||'')],[T('recordedBy'),esc(creatorLabelOf(rec))],['Recorded at',esc(fmtDateTime(rec.createdAt))]],`<div class="flex" style="margin-top:12px">${order?`<button class="btn secondary" onclick="window.__openRecord('order','${esc(order.id)}')">Open order</button>`:''}<button class="btn secondary" onclick="window.__closeModal();window.__nav('deliveries')">All deliveries</button></div>`);}
  if(kind==='partialDelivery'){const order=db.orders.find(o=>o.id===rec.orderId);return recordDetailModal('Partial delivery',[[T('date'),esc(fmtDate(rec.at||rec.createdAt))],['Customer',esc(custName(rec.customerId))],['Product',esc(prodName(rec.productId))],['Delivered now',esc(String(rec.quantity||'')+' kg')],['Remaining',esc(String(rec.remaining??'')+' kg')],['Order',order?`<button class="btn small secondary" onclick="window.__openRecord('order','${esc(order.id)}')">${esc(order.id)}</button>`:'—'],[T('recordedBy'),esc(creatorLabelOf(rec))],['Recorded at',esc(fmtDateTime(rec.createdAt||rec.at))]]);}
  if(kind==='return'){return recordDetailModal('Return / credit record',[[T('date'),esc(fmtDate(rec.date))],['Type',esc(rec.kind==='purchase'?'Purchase return':'Sales return')],['Party',esc(partyLabel(rec.kind==='purchase'?'vendor':'customer',rec.partyId))],['Product',esc(prodName(rec.productId))],['Quantity',esc(String(rec.quantity||'')+' kg')],['Credit amount',esc(moneyText(rec.amount))],['Reason',esc(rec.reason||'')],['Source',rec.sourceId?`<button class="btn small secondary" onclick="window.__openRecord('${rec.kind==='purchase'?'purchase':'order'}','${esc(rec.sourceId)}')">Open source</button>`:'—'],[T('recordedBy'),esc(creatorLabelOf(rec))],['Recorded at',esc(fmtDateTime(rec.createdAt))]]);}
  if(kind==='refund')return recordDetailModal('Cash refund record',[[T('date'),esc(fmtDate(rec.date))],['Party',esc(partyLabel(rec.partyType,rec.partyId))],['Amount',esc(moneyText(rec.amount))],['Reason',esc(rec.reason||'')],['Method',esc(rec.method||'')],[T('recordedBy'),esc(creatorLabelOf(rec))],['Recorded at',esc(fmtDateTime(rec.createdAt))]]);
  if(kind==='inventoryMovement')return recordDetailModal('Stock movement',[[T('date'),esc(fmtDateTime(rec.at||rec.createdAt))],['Product',esc(prodName(rec.productId))],['Type',esc(rec.type||'')],['Quantity',esc(String(rec.qtyKg??'')+' kg')],['Reason',esc(rec.reason||'')],['Reference',esc(rec.refId||'')],[T('recordedBy'),esc(creatorLabelOf(rec)||'Derived from source record')],['Recorded at',esc(fmtDateTime(rec.at||rec.createdAt))]]);
  if(kind==='reminder')return recordDetailModal('Reminder',[[T('date'),esc(fmtDate(rec.dueDate))],['Text',esc(rec.text||'')],['Status',statusBadge(rec.status||'')],['Priority',esc(rec.priority||'')],[T('recordedBy'),esc(creatorLabelOf(rec))],['Recorded at',esc(fmtDateTime(rec.createdAt))]]);
  if(kind==='activity'){const details=rec.details||'';return recordDetailModal('Activity event',[[T('date'),esc(fmtDateTime(rec.at||rec.createdAt))],['Module',esc(rec.module||'')],['Action',esc(rec.action||'')],['Details',esc(String(details))],[T('recordedBy'),esc(creatorLabelOf(rec))],['Recorded at',esc(fmtDateTime(rec.at||rec.createdAt))],['Before',rec.prev?`<pre style="white-space:pre-wrap;max-height:180px;overflow:auto">${esc(JSON.stringify(rec.prev,null,2))}</pre>`:'—'],['After',rec.next?`<pre style="white-space:pre-wrap;max-height:180px;overflow:auto">${esc(JSON.stringify(rec.next,null,2))}</pre>`:'—']],`<div class="flex" style="margin-top:12px"><button class="btn secondary" onclick="window.__closeModal();window.__nav('${esc({purchases:'purchases',orders:'orders',payments:'accounts',accounts:'accounts',expenses:'accounts',deliveries:'deliveries',reminders:'reminders',customers:'customers',vendors:'vendors',products:'products',inventory:'inventory',settings:'settings',profiles:'admin'}[rec.module]||'history')}')">Open related module</button></div>`);}
  return recordDetailModal(friendlyKindLabel(kind),Object.entries(rec).filter(([k])=>!['dataUrl','image','photo'].includes(k)&&typeof rec[k]!=='object').slice(0,24).map(([k,v])=>[k,esc(String(v??''))]));
 }catch(err){toast(err.message||String(err));}
}
window.__openRecord=openRecord;
function friendlyKindLabel(kind){return {purchase:'Purchase',order:'Order / sale',payment:'Payment',expense:'Expense',delivery:'Delivery',partialDelivery:'Partial delivery',return:'Return / credit',refund:'Cash refund',inventoryMovement:'Stock movement',stock:'Stock movement',activity:'Activity',vendor:'Vendor',customer:'Customer',product:'Product',reminder:'Reminder'}[kind]||kind;}
function eventTitleFor(kind,rec){if(kind==='purchase')return `${prodName(rec.productId)} purchase`;if(kind==='order')return `${prodName(rec.productId)} order`;if(kind==='payment')return rec.partyType==='vendor'?'Payment to vendor':'Receipt from customer';if(kind==='expense')return rec.title||'Expense';if(kind==='delivery')return 'Delivery';if(kind==='partialDelivery')return `Partial delivery · ${prodName(rec.productId)}`;if(kind==='return')return rec.kind==='purchase'?'Purchase return / credit':'Sales return / credit';if(kind==='refund')return 'Cash refund';if(kind==='inventoryMovement')return 'Stock movement · '+rec.type;return friendlyKindLabel(kind);}
function recordEvent(kind,rec){
 let subtitle='',amount=null,status=rec.status||'',personKind=null,personId='',productId=rec.productId||'';
 if(kind==='purchase'){subtitle=`${vendorName(rec.vendorId)} · ${rec.boxes||''} boxes · ${rec.totalWeight||''} kg @ ${moneyText(rec.ratePerKg)}`;amount=rec.totalAmount;status=Number(rec.paidAmount||0)>=Number(rec.totalAmount||0)&&Number(rec.totalAmount||0)>0?'Paid':Number(rec.paidAmount||0)>0?'Partly paid':'Unpaid';personKind='vendor';personId=rec.vendorId;}
 if(kind==='order'){subtitle=`${custName(rec.customerId)} · ${rec.quantity} ${rec.unit||'kg'} @ ${moneyText(rec.rate)} · Delivery ${rec.deliveryDate||rec.date||''}`;amount=rec.totalAmount;personKind='customer';personId=rec.customerId;}
 if(kind==='payment'){subtitle=`${partyLabel(rec.partyType,rec.partyId)} · ${rec.method||'Cash'}`;amount=rec.amount;status=rec.method||'Cash';personKind=rec.partyType;personId=rec.partyId;}
 if(kind==='expense'){subtitle=rec.category||'';amount=rec.amount;status=rec.category||'';personId=rec.partyId||'';personKind=rec.partyType||null;}
 if(kind==='delivery'){const o=rec.orderId?db.orders.find(x=>x.id===rec.orderId):null;subtitle=`${rec.customerName||(o?custName(o.customerId):'')} · ${o?prodName(o.productId)+' · Order '+o.id:''}${rec.driver?` · ${rec.driver}`:''}`;personKind='customer';personId=o?.customerId||rec.customerId||'';productId=o?.productId||'';}
 if(kind==='partialDelivery'){subtitle=`${custName(rec.customerId)} · ${rec.quantity} kg delivered · Remaining ${rec.remaining} kg`;status=rec.remaining>0?'partial':'delivered';personKind='customer';personId=rec.customerId;}
 if(kind==='return'){subtitle=`${partyLabel(rec.kind==='purchase'?'vendor':'customer',rec.partyId)} · ${prodName(rec.productId)} · ${rec.quantity} kg`;amount=rec.amount;status='Returned/Credit';personKind=rec.kind==='purchase'?'vendor':'customer';personId=rec.partyId;}
 if(kind==='refund'){subtitle=`${partyLabel(rec.partyType,rec.partyId)} · ${rec.reason||''}`;amount=rec.amount;status='Refunded';personKind=rec.partyType;personId=rec.partyId;}
 if(kind==='inventoryMovement'){subtitle=`${prodName(rec.productId)} · ${rec.qtyKg} kg · ${rec.reason||''}`;status=rec.type||'';}
 const ev=timelineEvent(kind,eventTitleFor(kind,rec),subtitle,rec,{amount,status,personKind,personId,productId,orderId:rec.orderId||'',sourceId:rec.sourceId||''});
 ev.search=[ev.title,subtitle,rec.id||'',rec.date||'',rec.deliveryDate||'',creatorLabelOf(rec),amount!==null?moneyText(amount):''].join(' ').toLowerCase();
 return ev;
}
function buildHistoryEvents(){
 const events=[];
 const pushRecords=(kind,list)=>list.forEach(r=>events.push(recordEvent(kind,r)));
 pushRecords('purchase',db.purchases);pushRecords('order',db.orders);pushRecords('payment',db.payments);pushRecords('expense',db.expenses);pushRecords('delivery',db.deliveries);pushRecords('partialDelivery',db.partialDeliveries||[]);pushRecords('return',db.returns||[]);pushRecords('refund',db.refunds||[]);pushRecords('inventoryMovement',db.inventoryMovements);
 const recordIds=new Set(events.map(e=>e.id).filter(Boolean));
 const seenActs=new Set();
 for(const a of db.activity||[]){
  const key=[a.at,a.module,a.action,a.details,a.ownerId].join('|');if(seenActs.has(key))continue;seenActs.add(key);
  const details=String(a.details||'');const nextId=a.next?.id||details;
  const isCreationAudit=!a.prev&&nextId&&recordIds.has(nextId)&&/created|added|recorded|imported|purchase|order|payment|expense|refund|return/i.test(String(a.action||''));if(isCreationAudit)continue;
  const ev=timelineEvent('activity',String(a.action||friendlyKindLabel('activity')),`${friendlyKindLabel(a.module||'activity')} · ${details}${details&&nextId!==details?` · ${nextId}`:''}`,a,{amount:null,status:a.module||'',businessDate:String(a.at||a.createdAt||'').slice(0,10),personKind:null,personId:'',productId:''});
  ev.entryAt=a.at||a.createdAt||'';ev.search=[ev.title,ev.subtitle,a.module||'',details,creatorLabelOf(a)].join(' ').toLowerCase();events.push(ev);
 }
 return sortEventsDesc(events);
}
function timelineEventHTML(ev,{showOpen=true}={}){
 const meta=[ev.businessDate?`${settings.lang==='en'?'Business date':'వ్యాపార తేదీ'}: ${esc(fmtDate(ev.businessDate))}`:'',ev.entryAt?`${settings.lang==='en'?'Recorded':'నమోదు'}: ${esc(fmtDateTime(ev.entryAt))}`:'',ev.modifiedAt&&ev.modifiedAt!==ev.entryAt?`${settings.lang==='en'?'Modified':'మార్పు'}: ${esc(fmtDateTime(ev.modifiedAt))}`:'',ev.status?esc(String(ev.status)):''].filter(Boolean).join(' · ');
 return `<article class="timeline-event" data-kind="${esc(ev.kind)}"><div class="timeline-dot" aria-hidden="true"></div><div class="timeline-main"><div class="spread"><strong>${esc(ev.title)}</strong><b>${moneyText(ev.amount)}</b></div><p>${esc(ev.subtitle||'')}</p><div class="timeline-meta">${meta}</div>${auditMetaHTML(ev.rec||ev,false)}</div>${showOpen&&ev.id?`<button class="btn small secondary" onclick="window.__openRecord('${esc(ev.kind)}','${esc(ev.id)}')">${T('view')}</button>`:''}</article>`;
}
function groupEventsByDate(events){const groups=new Map();for(const ev of events){const key=ev.businessDate||'No date';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(ev);}return [...groups.entries()].sort((a,b)=>String(b[0]).localeCompare(String(a[0]))).map(([date,list])=>({date,list}));}
const T = (k)=> t(k, settings.lang);
const draftLabel=k=>T(({vendorName:"vendor",customerName:"customer",productName:"product",partyName:"name",partyType:"type",ratePerKg:"rate",paidAmount:"paid",totalAmount:"total",deliveryDate:"deliveryDate",dueDate:"dueDate",method:"method",text:"text",title:"title"})[k]||k);
const localizeUI=root=>translateUI(root,settings.lang);
const isAdmin = ()=> cloud?.session ? cloud.membership?.role==="admin" : currentOwner?.role==="admin";

function toast(msg){ const el=document.createElement("div"); el.className="toast"; el.textContent=msg; $("#toastRoot").appendChild(el);localizeUI(el); setTimeout(()=>el.remove(),3200); }
function applyTheme(){
  document.documentElement.dataset.theme = settings.dark ? "dark" : (settings.theme==="original" ? "original" : "apple");
  document.documentElement.lang = settings.lang==="en" ? "en" : "te";
}
function saveAll(){ normalizeDB(db);
  entryTools?.checkSelectors();saveDB(db);saveSettings(settings);if(settings.nativeNotifications&&window.WholesaleNative)window.WholesaleNative.scheduleReminders(db.reminders).catch(e=>console.warn(e.message));
  const serialized=JSON.stringify(db);if(serialized!==lastSaved){lastSaved=serialized;cloud?.queue(db);integrations?.afterSave();}
}

// ---------- Owner Gate ----------
function renderOwnerGate(){
  if(typeof voiceActive!=='undefined'&&voiceActive)window.__cancelVoice();
  $("#ownerGate").classList.remove("hidden"); $("#appShell").classList.add("hidden");
  $("#ownerGate").innerHTML = `
    <h1>${esc(db.business.name)}</h1>
    <div class="sub">${settings.lang==="en"?"Select your profile to continue":"మీ ప్రొఫైల్‌ను ఎంచుకోండి"}<br><span style="font-size:13px;opacity:.8">Wholesale Ecosystem • Voice-First • Telugu + English</span></div>
    <div class="owner-cards">
      ${db.owners.map(o=>`
        <button class="owner-card" onclick="window.__selectOwner('${o.id}')">
          <div class="owner-avatar">${o.photo?`<img src="${esc(o.photo)}" alt="">`:esc(o.name.slice(0,1))}</div>
          <h3>${esc(o.name)}</h3>
          <div class="muted">${o.role==="admin"?"👑 Master Admin":"Owner"} • ${esc(o.lang||"te")}</div>
          <div style="margin-top:8px"><span class="badge blue">Tap to enter</span></div>
        </button>`).join("")}
    </div>
    <div style="margin-top:20px;color:#fff;opacity:.85;font-size:13px;text-align:center">Select a profile • Admin access is locked • Connect an approved device for sharing • ${T("walkinNote")}</div>
  `;
}
window.__selectOwner = (id)=>{
  const o = db.owners.find(x=>x.id===id); if(!o) return;
  if(cloud?.session&&id!==cloud.membership.owner_id)return toast("Sign out of cloud to change authenticated owner");
  if(o.role!=="admin"){currentOwner=o;settings.currentOwnerId=id;closeModal();return enterApp();}
  openModal(`<div class="modal-head"><h2>${esc(o.name)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
    <label>${T("pin")}</label><input id="pinInput" type="password" inputmode="numeric" placeholder="" autocomplete="off">
    <div style="height:12px"></div><button class="btn block" onclick="window.__checkPin('${id}')">Enter →</button>
    <p class="muted" style="text-align:center;margin-top:10px">Profile PIN unlocks local data. Cloud uses a separate authenticated account. Optional device biometric lock is in Settings.</p>`);
  setTimeout(()=>$("#pinInput")?.focus(),100);
};
window.__checkPin = async(id)=>{
  const o=db.owners.find(x=>x.id===id);
  const val=$("#pinInput").value.trim();
  if(val!==o.pin){ toast("Wrong PIN / తప్పు PIN"); return; }
  currentOwner=o; settings.currentOwnerId=id; settings.isAdmin = o.role==="admin"; saveAll();
  closeModal(); await enterApp();
};
async function enterApp(){
  if(currentOwner?.archived)throw Error("Profile is archived");
  Object.assign(settings,profilePreferences(settings,currentOwner));
  settings.gstEnabled=!!db.business.gstEnabled;saveSettings(settings);if(typeof settings.profiles?.[currentOwner.id]?.voiceEnabled==='boolean')setVoiceFeatureGate(settings.profiles[currentOwner.id].voiceEnabled);
  if(settings.biometricLock&&window.WholesaleNative)await window.WholesaleNative.unlock();
  $("#ownerGate").classList.add("hidden"); $("#appShell").classList.remove("hidden");
  applyTheme(); renderNav();cloudStatus(cloud?.session?(cloud.conflict?'conflict: pending draft needs review':cloud.dirty?'pending':cloud.lastStatus||'Checking cloud…'):'Local data only'); navigate(settings.profiles?.[currentOwner.id]?.homeScreen||route||"dashboard");
  if(currentOwner.role!=="admin"){settings.resumeProfile=currentOwner.id;saveSettings(settings);}
  speak(settings.lang==="en" ? `Welcome ${currentOwner.name}` : `స్వాగతం ${currentOwner.name}`, settings.lang==="en"?"en-IN":"te-IN");
}

// ---------- Navigation ----------
const NAV = [
  {id:"dashboard", icon:"🏠", en:"Dashboard", te:"డాష్‌బోర్డ్"},
  {id:"purchases", icon:"🛒", en:"Purchases", te:"కొనుగోలు"},
  {id:"orders", icon:"📦", en:"New Orders", te:"కొత్త ఆర్డర్లు"},
  {id:"inventory", icon:"🏭", en:"Inventory", te:"స్టాక్"},
  {id:"products", icon:"🥫", en:"Products", te:"ఉత్పత్తులు"},
  {id:"customers", icon:"👥", en:"Customers", te:"కస్టమర్లు"},
  {id:"vendors", icon:"🚚", en:"Vendors", te:"సరఫరాదారులు"},
  {id:"accounts", icon:"💰", en:"Accounts", te:"ఖాతాలు"},
  {id:"deliveries", icon:"🗓️", en:"Deliveries", te:"డెలివరీలు"},
  {id:"reminders", icon:"⏰", en:"Reminders", te:"గుర్తుచేయికలు"},
  {id:"reports", icon:"📊", en:"Reports", te:"రిపోర్టులు"},
  {id:"documents", icon:"📄", en:"Documents", te:"పత్రాలు"},
  {id:"contacts",icon:"☎",en:"Contacts",te:"పరిచయాలు"},
  {id:"history",icon:"🕘",en:"History",te:"చరిత్ర"},
  {id:"messages",icon:"✉",en:"Messages",te:"సందేశాలు"},
  {id:"ideas",icon:"💡",en:"Ideas",te:"ఆలోచనలు"},
  {id:"assistant", icon:"🤖", en:"AI Assistant", te:"AI అసిస్టెంట్"},
  {id:"calendar", icon:"▦", en:"Calendar", te:"క్యాలెండర్"},
  {id:"admin", icon:"👑", en:"Admin", te:"అడ్మిన్"},
  {id:"settings", icon:"⚙️", en:"Settings", te:"సెట్టింగ్స్"},
];
function pinned(id){return (settings.pins||DEFAULT_PINS).includes(id);}
function renderNav(){
 const lang=settings.lang,active=sectionFor(route);const layout=effectiveNavLayout();
 const sectionMap={dashboard:'home',home:'home',trade:'trade',accounts:'money',money:'money',organize:'organize',connect:'connect'};
 const sectionDefs={home:['home','dashboard'],trade:['trade','trade'],money:['money','accounts'],organize:['organize','organize'],connect:['connect','connect']};
 const railKeys=[];for(const id of layout.sidebar){const key=sectionMap[id];if(key&&sectionDefs[key]&&!railKeys.includes(key))railKeys.push(key);}
 const rail=railKeys.map(key=>{const [iconKey,dest]=sectionDefs[key];return `<button class="nav-item ${active===key||route===dest?'active':''}" ${active===key?'aria-current="page"':''} onclick="window.__nav('${dest}')">${icon(iconKey)}<span>${word(iconKey,lang)}</span></button>`;}).join('');
 const direct=layout.sidebar.filter(id=>['history','contacts','settings','admin'].includes(id)&&(id!=='admin'||isAdmin()));
 const directHTML=direct.map(id=>`<button class="nav-item ${route===id?'active':''}" ${route===id?'aria-current="page"':''} onclick="window.__nav('${id}')">${id==='history'?icon('history'):id==='contacts'?icon('contacts'):id==='settings'?'⚙':'♔'}<span>${navLabelFor(id)}</span></button>`).join('');
 $('#sidebar').innerHTML=`<button class="sidebar-toggle" aria-label="Collapse or expand sidebar" onclick="window.__collapseSidebar()">☰</button><div class="logo"><span class="brand-mark">W</span><div>${esc(db.business.name)}<small data-user-content>${esc(currentOwner?.name||'')}</small></div></div><div class="brand-divider" aria-hidden="true">◆</div><nav class="workspace-rail" aria-label="Main sections">${rail}</nav>${layout.sidebar.includes('assistant')?commandCTA(lang):''}<div class="rail-shortcuts"><small>${word('favorites',lang)}</small>${(settings.pins||DEFAULT_PINS).filter(id=>id!=='dashboard'&&id!=='admin').map(id=>NAV.find(n=>n.id===id)).filter(Boolean).slice(0,6).map(n=>`<button class="nav-item" onclick="window.__nav('${n.id}')"><span>${n.icon}</span><span>${T(n.id)}</span></button>`).join('')}</div><div class="rail-footer">${directHTML}<button class="nav-item" onclick="window.__switchOwner()">⇄ <span>${T('logout')}</span></button><small>Wholesale Family · 3.4</small></div>`;
 $('#bottomNav').innerHTML=dock(route,lang,false,layout.bottom,centerButtonMode());
 const command=$('#micFab');if(command){if(centerButtonMode()==='mic'){command.innerHTML=`<span class="dock-orb-blob" aria-hidden="true"></span><span>${word('voiceBtn',lang)}</span>`;command.setAttribute('aria-label',word('voiceBtn',lang));command.title=word('voiceBtn',lang);}else{command.innerHTML=`<span class="dock-command-icon">${icon('enter')}</span><span>${word('enter',lang)}</span>`;command.setAttribute('aria-label',word('enter',lang));command.title=word('enter',lang);}}
}
window.__collapseSidebar=()=>{settings.sidebarCollapsed=!settings.sidebarCollapsed;saveSettings(settings);document.documentElement.dataset.sidebar=settings.sidebarCollapsed?'collapsed':'expanded';};
window.__nav = (r)=>{redesign?.endEditing();navigate(r);};
window.__switchOwner = ()=>{redesign?.endEditing();redesign?.resetSettings?.();window.__cancelVoice?.();route='dashboard';$('#main').innerHTML='';settings.resumeProfile=null;saveSettings(settings); currentOwner=null;settings.isAdmin=false;pendingConfirm=null;stopSpeak();renderOwnerGate(); };
window.__closeModal = ()=> closeModal();

function navigate(r,{preserveScroll=false}={}){
  if(r==='activityCenter')r='history';
  const oldScroll=window.scrollY;const nested=[...document.querySelectorAll(".editor-workspace")].map(el=>el.scrollTop);
  if(typeof voiceActive!=="undefined"&&(voiceActive||rec)&&r!==route)window.__cancelVoice();
  if(r!=="admin"&&redesign)redesign.cancelPreview();
  if(r==="admin"&&!isAdmin())return toast(T("adminOnly"));
  if(r!==route){searchText="";pendingConfirm=null;} route=r; renderNav();
  const main=$("#main");
  const views={dashboard:viewDashboard,purchases:viewPurchases,orders:viewOrders,inventory:viewInventory,products:viewProducts,customers:viewCustomers,vendors:viewVendors,accounts:viewAccounts,deliveries:viewDeliveries,reminders:viewReminders,reports:viewReports,documents:viewDocuments,assistant:viewAssistant,settings:viewSettings,admin:viewAdmin,calendar:viewCalendar,trade:()=>viewWorkspaceGroup('trade'),organize:()=>viewWorkspaceGroup('organize'),connect:()=>viewWorkspaceGroup('connect'),contacts:viewContactsPage,messages:()=>integrations.renderMessages(),ideas:()=>ideas.render(),drafts:viewDrafts,schedule:viewScheduleCenter,history:viewHistory,activityCenter:viewHistory,vendorProfile:()=>viewPartyProfile('vendor',profileState.id),customerProfile:()=>viewPartyProfile('customer',profileState.id),results:viewFocusedResults,people:viewPeople};
  main.innerHTML = (views[r]||viewDashboard)();
  if(r==='settings'&&!main.querySelector('.settings-layout')){
   main.querySelectorAll('[data-admin-settings]').forEach(e=>{e.hidden=true;});

   main.querySelectorAll('.card').forEach(c=>{if(c.textContent.includes('Security & Admin')){c.querySelectorAll('label,button').forEach(e=>e.hidden=true);}});
  }
  localizeUI(main);
  window.scrollTo(0,preserveScroll?oldScroll:0);if(preserveScroll)document.querySelectorAll(".editor-workspace").forEach((el,i)=>el.scrollTop=nested[i]||0);redesign?.updatePhonePreview();if(r==='ideas')queueMicrotask(()=>ideas?.poll());queueMicrotask(()=>integrations?.poll());
  // bind search if present
  const sb=$("#globalSearch"); if(sb){sb.value=searchText;sb.addEventListener("input",()=>{searchText=sb.value;renderTableOnly(r);});}
  const ps=$("#peopleSearch"); if(ps)ps.addEventListener("input",()=>{const out=$("#peopleResults");if(out)out.innerHTML=peopleRows(ps.value);});
}

// ---------- Modal ----------
function openModal(html){ if(!$('#modalRoot').children.length)modalReturnFocus=document.activeElement;$("#modalRoot").innerHTML=`<div class="modal-overlay" onclick="if(event.target===this)window.__closeModal()"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;localizeUI($("#modalRoot"));
 const panel=$('#modalRoot .modal');if(panel){const heading=panel.querySelector('h2,h3');if(heading){if(!heading.id)heading.id='modalHeading';panel.setAttribute('aria-labelledby',heading.id);}else panel.setAttribute('aria-label',T('confirm'));}if(panel&&!panel.querySelector('.close-btn')&&!panel.textContent.includes(T('cancel'))){const cancel=document.createElement('button');cancel.className='btn block secondary modal-cancel';cancel.textContent=T('cancel');cancel.onclick=closeModal;panel.append(cancel);}
 (()=>{const first=[...panel?.querySelectorAll('input:not([type=file]):not([type=checkbox]):not([type=hidden]),textarea')||[]].find(el=>el.getClientRects().length&&!el.disabled);panel?.querySelectorAll('input[type=number]').forEach(el=>el.inputMode='decimal');if(first&&!first.readOnly)first.focus({preventScroll:true});})();
}
function closeModal(){ $("#modalRoot").innerHTML=""; pendingConfirm=null; if(modalReturnFocus?.isConnected)modalReturnFocus.focus?.({preventScroll:true});modalReturnFocus=null;integrations?.modalClosed(); }
window.__closeModal = closeModal;
document.addEventListener('keydown',event=>{const panel=$('#modalRoot .modal');if(!panel)return;if(event.key==='Escape'){event.preventDefault();closeModal();return;}if(event.key==='Tab'){const items=[...panel.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter(el=>el.getClientRects().length);if(!items.length)return;const first=items[0],last=items.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}});

// ---------- Helpers for tables ----------
function pageHead(title, subtitle, actions=""){
  return `<div class="page-head"><div><h1>${title}</h1><div class="muted">${subtitle||""}</div></div><div class="toolbar">${actions}${['purchases','orders','inventory','products','customers','vendors','deliveries','reminders','accounts'].includes(route)?`<button class="btn secondary" onclick="window.__uploadHub()">📤 ${T('uploadFile')}</button>`:''}</div></div>
  ${['assistant','trade','organize','connect','calendar','schedule','drafts','history','activityCenter','people','vendorProfile','customerProfile','results','contacts'].includes(route)?'':`<div class="search-bar"><input id="globalSearch" placeholder="${T("search")}"><button class="btn secondary" onclick="window.__nav('${route}')">↻</button></div>`}`;
}
function emptyState(){ return `<div class="card empty"><div class="icon">📭</div><p>${T("noData")}</p>${commandCTA(settings.lang)}</div>`; }
function statusBadge(s){
  const map={new:"blue",confirmed:"blue",preparing:"orange",ready:"orange",dispatched:"orange",delivered:"green",cancelled:"red",pending:"orange",completed:"green",overdue:"red",paid:"green",partial:"orange",unpaid:"red"};
  return `<span class="badge ${map[s]||"gray"}">${esc(s)}</span>`;
}

// ---------- Dashboard ----------
function purchaseChart(){const days=Array.from({length:7},(_,i)=>{const date=new Date(todayStr()+'T12:00:00Z');date.setUTCDate(date.getUTCDate()-(6-i));const key=date.toISOString().slice(0,10);return {date:key,value:db.purchases.filter(p=>p.date===key).reduce((a,p)=>a+Number(p.totalAmount),0)};});const max=Math.max(1,...days.map(d=>d.value));return `<div style="display:flex;gap:8px;align-items:flex-end;height:150px;margin-top:12px">${days.map(d=>`<div style="flex:1;min-width:0;text-align:center" title="${esc(d.date+' '+fmtINR(d.value))}"><div style="height:${Math.round(d.value/max*100)+2}px;background:var(--blue);border-radius:6px 6px 0 0"></div><div class="muted" style="font-size:10px">${d.date.slice(5)}</div><div class="muted" style="font-size:10px;overflow:hidden">${d.value>=1000?(d.value/1000).toFixed(1)+'k':d.value}</div></div>`).join('')}</div>`;}
function viewDashboard(){
  const today=todayStr();
  const todaysPurch = db.purchases.filter(p=>p.date===today);
  const todaysOrders = db.orders.filter(o=>o.date===today);
  const purchVal = todaysPurch.reduce((s,p)=>s+Number(p.totalAmount||0),0);
  const orderVal = todaysOrders.reduce((s,o)=>s+Number(o.totalAmount||0),0);
  const expVal = db.expenses.filter(e=>e.date===today).reduce((s,e)=>s+Number(e.amount||0),0);
  let pendV=0; db.vendors.forEach(v=> pendV+=Math.max(0,vendorBalance(db,v.id).balance));
  let pendC=0; db.customers.forEach(c=> pendC+=Math.max(0,customerBalance(db,c.id).balance));
  const lowStock = db.products.filter(p=>{ const s=getStock(db,p.id); return s.available<100; });
  const upcoming = db.deliveries.filter(d=>d.status!=="delivered").slice(0,5);
  const work=calendarWork(db,calendarDate);
  const tasks = work;
  const briefing = `${settings.lang==="en"?"Today":"ఈరోజు"}: ${T("todayPurchase")} ${fmtINR(purchVal)}, ${T("todayOrders")} ${fmtINR(orderVal)}, ${T("pendingVendor")} ${fmtINR(pendV)}, ${T("pendingCustomer")} ${fmtINR(pendC)}. ${lowStock.length} ${T("lowStock")}.`;
  return `
  ${pageHead(T("dashboard"), `${fmtDate(today)} • ${esc(currentOwner?.name||"")} • ${cloud?.session?"☁️ Cloud — see sync status":"💾 Local demo"}`,
    `<button class="btn" onclick="window.__nav('assistant')">🎤 ${T("assistant")}</button><button class="btn secondary" onclick="window.__speakBriefing()">${settings.lang==="en"?"🔊 Briefing":"🔊 బ్రీఫింగ్"}</button>`)}
  <div class="card" style="background:linear-gradient(135deg,#0071e3,#af52de);color:#fff;margin-bottom:16px">
    <h3>☀️ ${T("dailyBriefing")}</h3>${db.business.notice?`<p>${esc(db.business.notice)}</p>`:""}<p style="font-size:16px">${esc(fmtDate(calendarDate))} • ${work.length} ${T("scheduledWork")}</p>
    <label style="color:inherit">${T('calendar')} <input id="briefingDate" type="date" value="${calendarDate}" onchange="window.__calendarDate(this.value)" style="max-width:210px"></label>
    <h3>${T('scheduledWork')} (${work.length})</h3>${work.map(w=>`<div class="spread" style="padding:8px 0"><span>${w.date<calendarDate?T('overdue')+' • ':''}${esc(w.date)} ${esc(w.time)} • ${esc(w.text)}</span><button class="btn small secondary" onclick="window.__nav('${w.route}')">${T('view')}</button></div>`).join('')||`<p>${T('noScheduledWork')}</p>`}
    <div class="flex"><button class="btn small" style="background:#fff;color:#0071e3" onclick="window.__nav('reports')">📊 ${T("reports")}</button><button class="btn small secondary" onclick="window.__nav('reminders')">⏰ ${T("todayTasks")} (${tasks.length})</button></div>
  </div>
  <div class="grid grid4">
    <div class="card"><div class="kpi-label">${T("todayPurchase")}</div><div class="kpi-num">${fmtINR(purchVal)}</div><div class="muted">${todaysPurch.length} entries</div></div>
    <div class="card"><div class="kpi-label">${T("todayOrders")}</div><div class="kpi-num">${fmtINR(orderVal)}</div><div class="muted">${todaysOrders.length} orders</div></div>
    <div class="card"><div class="kpi-label">${T("pendingVendor")}</div><div class="kpi-num" style="color:var(--red)">${fmtINR(pendV)}</div><div class="muted">${db.vendors.length} vendors</div></div>
    <div class="card"><div class="kpi-label">${T("pendingCustomer")}</div><div class="kpi-num" style="color:var(--orange)">${fmtINR(pendC)}</div><div class="muted">${db.customers.length} customers</div></div>
  </div>
  <div class="grid grid2" style="margin-top:16px">
    <div class="card"><h3>⚠️ ${T("lowStock")} (${lowStock.length})</h3>${lowStock.length? lowStock.map(p=>{const s=getStock(db,p.id);return `<div class="spread" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(p.name)}</span><span class="badge orange">${s.available} kg available</span></div>`}).join("") : `<p class="muted">OK</p>`}</div>
    <div class="card"><h3>🚚 ${T("upcomingDeliveries")}</h3>${upcoming.length? upcoming.map(d=>`<div class="spread" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(d.customerName||"")} • ${fmtDate(d.date)}</span>${statusBadge(d.status)}</div>`).join("") : `<p class="muted">${T("noData")}</p>`}</div>
    <div class="card"><h3>⏰ ${T("todayTasks")}</h3>${tasks.length? tasks.map(r=>`<div class="spread" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(r.text)}</span><span class="badge ${r.priority==="high"?"red":"gray"}">${esc(r.date)}</span></div>`).join("") : `<p class="muted">No tasks</p>`}</div>
    <div class="card"><h3>🕘 ${T("recentActivity")}</h3>${db.activity.slice(0,5).map(a=>`<div style="padding:6px 0;border-bottom:1px solid var(--line)"><b>${esc(ownerName(a.ownerId))}</b> <span class="muted">${esc(a.action)}</span><div class="muted">${esc(a.details)} • ${new Date(a.at).toLocaleString("en-IN")}</div></div>`).join("")||`<p class="muted">No activity yet</p>`}</div>
  </div>
  <div class="card" style="margin-top:16px"><h3>📈 Last 7 days — actual purchase value</h3>${purchaseChart()}<p class="muted">${T("walkinNote")}</p></div>`;

}
window.__stopBriefing=()=>{stopSpeak();toast('వినిపించడం ఆపబడింది / Audio stopped');};
window.__calendarDate=date=>{calendarDate=validDate(date);navigate(route==='calendar'?'calendar':'dashboard');};
window.__speakBriefing = ()=>{
 const work=calendarWork(db,calendarDate);
 const purchased=db.purchases.filter(p=>p.date===calendarDate).reduce((a,p)=>a+Number(p.totalAmount||0),0);const ordered=db.orders.filter(p=>p.date===calendarDate).reduce((a,p)=>a+Number(p.totalAmount||0),0);
 const text='మీ వ్యాపార పనుల వివరాలు. '+calendarDate+'. కొనుగోళ్లు '+purchased+' రూపాయలు. ఆర్డర్లు '+ordered+' రూపాయలు. '+(work.length?work.map(w=>(w.date<calendarDate?'గడువు దాటింది. ':'')+w.date+' '+w.time+' '+w.text).join('. '):'ఈ తేదీకి పెండింగ్ పనులు లేవు.');
 stopSpeak();speak(text,'te-IN',0.9);
};

// ---------- Purchases ----------
function viewPurchases(){
  const q=searchText.toLowerCase();
  const rows=db.purchases.filter(p=>!q||(JSON.stringify(p)+vendorName(p.vendorId)+prodName(p.productId)).toLowerCase().includes(q));
  return `${pageHead(T("purchases"), T("purchaseCalc"), `<button class="btn" onclick="window.__purchaseForm()">+ ${T("addPurchase")}</button><button class="btn secondary" onclick="window.__exportCSV('purchases')">⬇ Excel</button>`)}
  ${rows.length? `<div class="table-wrap"><table><thead><tr><th>${T("date")}</th><th>${T("vendor")}</th><th>${T("product")}</th><th>${T("boxes")}</th><th>${T("totalWeight")}</th><th>${T("rate")}</th><th>${T("total")}</th><th>${T("paid")}/${T("balance")}</th><th></th></tr></thead><tbody id="tbody">
  ${rows.map(p=>`<tr><td>${fmtDate(p.date)}</td><td>${esc(vendorName(p.vendorId))}</td><td>${esc(prodName(p.productId))}<div class="muted">${esc(p.packaging||"")}</div></td><td>${p.boxes}</td><td>${p.totalWeight} kg</td><td>₹${p.ratePerKg}/kg</td><td><b>${fmtINR(p.totalAmount)}</b></td><td>${fmtINR(p.paidAmount||0)} / <span style="color:var(--red)">${fmtINR((p.totalAmount||0)-(p.paidAmount||0))}</span></td><td><button class="btn small secondary" onclick="window.__viewPurchase('${p.id}')">${T("view")}</button> <button class="btn small red" onclick="window.__deletePurchase('${p.id}')">${T("delete")}</button></td></tr>`).join("")}
  </tbody></table></div>` : emptyState()}`;
}
window.__purchaseForm = (prefill={})=>{
  openModal(`<div class="modal-head"><h2>${T("addPurchase")}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
  <label>${T("vendor")}</label><select id="f_vendor" data-user-content>${db.vendors.map(v=>`<option value="${v.id}" ${prefill.vendorName===v.name?"selected":""}>${esc(v.name)} (${esc(v.village)})</option>`).join("")}<option value="__new">+ New Vendor...</option></select>
  <div id="newVendorBox" class="hidden"><label>New Vendor Name</label><input id="f_newVendor"><label>${T("village")}</label><input id="f_newVillage"></div>
  <label>${T("product")}</label><select id="f_product" data-user-content>${db.products.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>
  <label>${T("boxes")}</label><input id="f_boxes" type="number" value="${prefill.boxes||50}">
  <label>${T("weightPerBox")}</label><input id="f_weight" type="number" step="0.1" value="${prefill.weightPerBox||25}">
  <label>${T("rate")} (₹/kg) - ${T("rateSuggestion")}</label><input id="f_rate" type="number" step="0.1" value="${prefill.ratePerKg??""}">
  <label>${T("date")}</label><input id="f_date" type="date" value="${prefill.date||todayStr()}">
  <label>${T("paid")} (₹)</label><input id="f_paid" type="number" value="${prefill.paidAmount||0}"><label>Payment method</label><select id="f_method"><option>Cash</option><option>UPI</option><option>Bank Transfer</option></select>
  ${taxFields()}
  <label>${T("notes")}</label><input id="f_notes">
  <div class="confirm-card"><div class="confirm-row"><span>${T("totalWeight")}</span><b id="calcW">-</b></div><div class="confirm-row"><span>${T("total")}</span><b id="calcT">-</b></div></div>
  <button class="btn block" onclick="window.__savePurchase()">${T("confirm")} → ${T("save")}</button>`);
  const upd=()=>{ const c=calcPurchase({boxes:$("#f_boxes").value, weightPerBox:$("#f_weight").value, ratePerKg:$("#f_rate").value}); $("#calcW").textContent=c.totalWeight+" kg"; $("#calcT").textContent=fmtINR(taxBreakdown(c.totalAmount,$("#f_gst")?.value||0,$("#f_inter")?.checked||false).totalAmount); };
  ["f_boxes","f_weight","f_rate","f_gst","f_inter"].forEach(id=> $("#"+id)?.addEventListener("input",upd)); upd();
  $("#f_vendor").addEventListener("change", e=> $("#newVendorBox").classList.toggle("hidden", e.target.value!=="__new"));
};
window.__savePurchase = ()=>{
 const next=structuredClone(db);let vendorId=$("#f_vendor").value;
 if(vendorId==='__new'){const name=$("#f_newVendor").value.trim();if(!name)throw Error('Vendor name required');const v={id:uid(),name,village:$("#f_newVillage").value,phone:'',products:[]};next.vendors.push(v);vendorId=v.id;}
 createPurchase(next,{vendorId,productId:$("#f_product").value,boxes:$("#f_boxes").value,weightPerBox:$("#f_weight").value,ratePerKg:$("#f_rate").value,date:$("#f_date").value,paidAmount:$("#f_paid").value,method:$("#f_method").value,gstPercent:$("#f_gst")?.value||0,interstate:$("#f_inter")?.checked||false,notes:$("#f_notes").value,packaging:'Box'},currentOwner.id);
 db=next;saveAll();closeModal();toast(T('saved'));navigate('purchases');
};
window.__viewPurchase=(id)=>{const p=db.purchases.find(x=>x.id===id);if(!p)return toast('Purchase not found');const tax=db.business.gstEnabled?(Number(p.taxAmount||0)>0):false;recordDetailModal(T('purchases'),[[T('date'),esc(fmtDate(p.date))],[T('vendor'),`<button class="btn small secondary" onclick="window.__viewVendor('${esc(p.vendorId)}')">${esc(vendorName(p.vendorId))}</button>`],[T('product'),esc(prodName(p.productId))],[T('recordedBy'),esc(creatorLabelOf(p))],['Recorded at',esc(fmtDateTime(p.createdAt))],['Last modified',esc(fmtDateTime(modifiedAtOf(p))||'—')],['Device',esc(deviceTextOf(p,'created')||'—')],[T('boxes'),esc(String(p.boxes??''))],[T('weightPerBox'),esc(String(p.weightPerBox??'')+' kg')],[T('totalWeight'),esc(String(p.totalWeight??'')+' kg')],[T('rate'),esc(moneyText(p.ratePerKg)+'/kg')],[T('packaging'),esc(p.packaging||'')],[T('total'),esc(moneyText(p.totalAmount))],...(db.business.gstEnabled?[[T('taxable'),esc(moneyText(p.taxableAmount??p.totalAmount))],[T('tax'),esc(moneyText(p.taxAmount||0))]]:[]),[T('paid'),esc(moneyText(p.paidAmount||0))],[T('balance'),esc(moneyText(Number(p.totalAmount||0)-Number(p.paidAmount||0)))],[T('method'),esc(p.method||'')],[T('notes'),esc(p.notes||'')],[T('status'),esc(p.imported?'Historical import':'Recorded')]],`<div class="flex" style="margin-top:12px;flex-wrap:wrap"><button class="btn" onclick="window.__printReport('Purchase','purchase','${esc(p.id)}')">${T('print')}</button><button class="btn secondary" onclick="window.__correctionForm('purchase','${esc(p.id)}')">${T('correction')}</button><button class="btn secondary" onclick="window.__exportCSV('purchases')">${T('exportExcel')}</button></div>`);};
window.__deletePurchase=()=>toast('Financial deletion disabled. Record a documented correction after reconciliation.');

// ---------- Orders ----------
function viewOrders(){
  const q=searchText.toLowerCase();
  const rows=db.orders.filter(o=>!q||(JSON.stringify(o)+custName(o.customerId)+prodName(o.productId)).toLowerCase().includes(q));
  return `${pageHead(T("orders"), T("walkinNote"), `<button class="btn" onclick="window.__orderForm()">+ ${T("addOrder")}</button><button class="btn secondary" onclick="window.__exportCSV('orders')">⬇ Excel</button>`)}
  ${rows.length? `<div class="table-wrap"><table><thead><tr><th>${T("date")}</th><th>${T("customer")}</th><th>${T("product")}</th><th>${T("quantity")}</th><th>${T("rate")}</th><th>${T("total")}</th><th>${T("status")}</th><th></th></tr></thead><tbody>
  ${rows.map(o=>`<tr><td>${fmtDate(o.date)}</td><td>${esc(custName(o.customerId))}</td><td>${esc(prodName(o.productId))}</td><td>${o.quantity} ${esc(o.unit||"kg")}</td><td>₹${o.rate}</td><td><b>${fmtINR(o.totalAmount)}</b></td><td>${statusBadge(o.status)}<div class="muted">Paid ${fmtINR(o.paidAmount||0)}</div></td><td><button class="btn small secondary" onclick="window.__openOrder('${o.id}')">View</button> <select onchange="window.__orderStatus('${o.id}',this.value)">${["new","confirmed","preparing","ready","dispatched","delivered","cancelled"].map(s=>`<option ${o.status===s?"selected":""}>${s}</option>`).join("")}</select> <button class="btn small secondary" onclick="window.__correctionForm('order','${o.id}')">${T("correction")}</button><button class="btn small red" onclick="window.__deleteOrder('${o.id}')">✕</button></td></tr>`).join("")}
  </tbody></table></div>` : emptyState()}`;
}
window.__orderForm = (prefill={})=>{
  openModal(`<div class="modal-head"><h2>${T("addOrder")}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
  <label>${T("customer")}</label><select id="f_customer" data-user-content>${db.customers.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select>
  <label>${T("product")}</label><select id="f_product" data-user-content>${db.products.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>
  <label>${T("quantity")}</label><input id="f_qty" type="number" value="${prefill.quantity||20}">
  <label>${T("unit")}</label><select id="f_unit"><option>kg</option></select>
  <label>${T("rate")}</label><input id="f_rate" type="number" value="${prefill.rate??""}">
  ${taxFields()}<label>Delivery Date</label><input id="f_ddate" type="date" value="${prefill.deliveryDate||todayStr()}">
  <label>${T("paid")} (₹)</label><input id="f_paid" type="number" value="${prefill.paidAmount||0}"><label>Payment method</label><select id="f_method"><option>Cash</option><option>UPI</option><option>Bank Transfer</option></select>
  <div class="confirm-card"><div class="confirm-row"><span>${T("total")}</span><b id="calcT">-</b></div></div>
  <button class="btn block" onclick="window.__saveOrder()">${T("confirm")} → ${T("save")}</button>`);
  const upd=()=>{ $("#calcT").textContent=fmtINR(taxBreakdown(calcOrder({quantity:$("#f_qty").value, rate:$("#f_rate").value}).totalAmount,$("#f_gst")?.value||0,$("#f_inter")?.checked||false).totalAmount); };
  ["f_qty","f_rate","f_gst","f_inter"].forEach(id=> $("#"+id)?.addEventListener("input",upd)); upd();
};
window.__saveOrder=()=>{
 createOrder(db,{customerId:$("#f_customer").value,productId:$("#f_product").value,quantity:$("#f_qty").value,unit:$("#f_unit").value,rate:$("#f_rate").value,deliveryDate:$("#f_ddate").value,paidAmount:$("#f_paid").value,method:$("#f_method").value,gstPercent:$("#f_gst")?.value||0,interstate:$("#f_inter")?.checked||false},currentOwner.id);
 saveAll();closeModal();toast(T('saved'));navigate('orders');
};
window.__orderStatus=(id,status)=>{changeOrderStatus(db,id,status,currentOwner.id);saveAll();toast(T('saved'));navigate(route);};
window.__deleteOrder=(id)=>{if(confirm('Cancel order and release reserved stock? Payments remain as customer credit; refund separately.'))window.__orderStatus(id,'cancelled');};

// ---------- Inventory ----------
function viewInventory(){
  return `${pageHead(T("inventory"), "Auto-updates from purchases/orders • Manual adjust needs reason",
    `<button class="btn secondary" onclick="window.__adjustStock()">Adjust Stock</button><button class="btn secondary" onclick="window.__exportCSV('inventory')">⬇ Excel</button>`)}
  <div class="grid grid3">${db.products.map(p=>{ const s=getStock(db,p.id); return `<div class="card"><h3>${esc(p.name)}</h3><div class="kpi-num">${s.available} <span style="font-size:14px">kg available</span></div><div class="muted">Total ${s.total} kg • Reserved ${s.reserved} kg</div><div class="progress" style="margin-top:10px"><div class="progress-bar" style="width:${Math.min(100,s.available/10)}%"></div></div><div class="flex" style="margin-top:10px"><button class="btn small secondary" onclick="window.__nav('purchases')">+ Purchase</button><button class="btn small secondary" onclick="window.__nav('orders')">+ Order</button></div></div>`; }).join("")}</div>
  <div class="card" style="margin-top:16px"><h3>Movement History</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Product</th><th>Type</th><th>Qty (kg)</th><th>Reason</th></tr></thead><tbody>${db.inventoryMovements.slice(-20).reverse().map(m=>`<tr><td>${new Date(m.at).toLocaleDateString("en-IN")}</td><td>${esc(prodName(m.productId))}</td><td>${esc(m.type)}</td><td>${m.qtyKg}</td><td>${esc(m.reason||"")}</td></tr>`).join("")||`<tr><td colspan="5">${T("noData")}</td></tr>`}</tbody></table></div></div>`;
}
window.__adjustStock = ()=>{
  openModal(`<div class="modal-head"><h2>Adjust Stock</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
  <label>${T("product")}</label><select id="f_product" data-user-content>${db.products.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>
  <label>Qty Change (kg) (+/-)</label><input id="f_qty" type="number" step="0.1" value="10">
  <label>Reason (required)</label><input id="f_reason" placeholder="Damage / Correction...">
  <button class="btn block" onclick="window.__saveAdjust()">${T("confirm")}</button>`);
};
window.__saveAdjust = ()=>{ const r=$("#f_reason").value.trim(); if(!r) return toast("Reason required"); const qty=Number($("#f_qty").value);if(!Number.isFinite(qty)||qty===0)throw Error("Non-zero quantity required");if(getStock(db,$("#f_product").value).available+qty<0)throw Error("Cannot remove reserved/unavailable stock");const mv=addMovement(db,$("#f_product").value,"adjust",qty,uid(),r);Object.assign(mv,auditStamp(currentOwner.id,db)); logActivity(db,currentOwner.id,"inventory","Stock adjust",r,null,null); saveAll(); closeModal(); toast(T("saved")); navigate("inventory"); };

// ---------- Products ----------
function viewProducts(){
  return `${pageHead(T("products"), "Unlimited products • No hardcoding", `<button class="btn" onclick="window.__productForm()">+ ${T("addProduct")}</button>`)}
  <div class="grid grid3">${db.products.map(p=>`<div class="card"><div class="flex"><div class="owner-avatar" style="width:56px;height:56px;font-size:22px;margin:0">${p.photo?`<img src="${esc(p.photo)}">`:esc(p.name.slice(0,1))}</div><div><h3 style="margin:0">${esc(p.name)}</h3><div class="muted">${esc(p.nameTe||"")} • ${esc(p.category||"")}</div></div></div><div class="divider"></div><div class="muted">Unit: ${esc(p.unit)} • Packaging: ${(p.packaging||[]).map(x=>esc(x.type)).join(", ")}</div><div class="muted">Buy ₹${p.purchaseRates?.[p.purchaseRates.length-1]?.rate||"-"} • Sell ₹${p.sellingRates?.[p.sellingRates.length-1]?.rate||"-"}</div><div class="flex" style="margin-top:10px"><button class="btn small secondary" onclick="window.__editProduct('${p.id}')">${T("edit")}</button><button class="btn small red" onclick="window.__deleteProduct('${p.id}')">${T("delete")}</button></div></div>`).join("")}</div>`;
}
window.__productForm = (p={})=>{
  openModal(`<div class="modal-head"><h2>${p.id?T("edit"):T("addProduct")}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
  <label>Product Name (English)</label><input id="f_name" value="${esc(p.name||"")}">
  <label>Product Name (Telugu)</label><input id="f_nameTe" value="${esc(p.nameTe||"")}">
  <label>Category</label><input id="f_cat" value="${esc(p.category||"")}">
  <label>Unit</label><select id="f_unit"><option>kg</option><option>piece</option><option>box</option><option>bag</option></select>
  <label>Packaging (comma separated, e.g. Box 25kg, Bag 50kg)</label><input id="f_pack" value="${esc((p.packaging||[]).map(x=>x.type).join(", "))}">
  <label>Purchase Rate ₹/unit</label><input id="f_buy" type="number" value="${p.purchaseRates?.[p.purchaseRates.length-1]?.rate||""}">
  <label>Selling Rate ₹/unit</label><input id="f_sell" type="number" value="${p.sellingRates?.[p.sellingRates.length-1]?.rate||""}">
  <label>Photo URL (optional)</label><input id="f_photo" value="${esc(p.photo||"")}">
  <button class="btn block" onclick="window.__saveProduct('${p.id||""}')">${T("save")}</button>`);
};
window.__saveProduct = (id)=>{
  const name=$("#f_name").value.trim(); if(!name) return toast("Name required");
  const packStr=$("#f_pack").value; const packaging=packStr.split(",").map(s=>{ const m=s.trim().match(/(\d+(\.\d+)?)/); return {type:s.trim(), weight:m?Number(m[1]):0}; }).filter(x=>x.type);
  const data={name, nameTe:$("#f_nameTe").value, category:$("#f_cat").value, unit:$("#f_unit").value, packaging, photo:$("#f_photo").value, active:true};
  if(id){ const p=db.products.find(x=>x.id===id); Object.assign(p,data);touchRecord(p,currentOwner.id,db); if($("#f_buy").value) p.purchaseRates.push({rate:Number($("#f_buy").value),date:new Date().toISOString()}); if($("#f_sell").value) p.sellingRates.push({rate:Number($("#f_sell").value),date:new Date().toISOString()}); }
  else { db.products.push({id:uid(),...data,...auditStamp(currentOwner.id,db),purchaseRates:$("#f_buy").value?[{rate:Number($("#f_buy").value),date:new Date().toISOString()}]:[],sellingRates:$("#f_sell").value?[{rate:Number($("#f_sell").value),date:new Date().toISOString()}]:[]}); }
  logActivity(db,currentOwner.id,"products",id?"Edited product":"Created product",name,null,data); saveAll(); closeModal(); toast(T("saved")); navigate("products");
};
window.__editProduct=(id)=> window.__productForm(db.products.find(p=>p.id===id));
window.__deleteProduct=(id)=>{if(db.purchases.some(p=>p.productId===id)||db.orders.some(o=>o.productId===id)||db.inventoryMovements.some(m=>m.productId===id))return toast('Product has history; keep it for audit.');if(confirm('Delete unused product?')){db.products=db.products.filter(p=>p.id!==id);logActivity(db,currentOwner.id,"products","Deleted unused product",id);saveAll();navigate('products');}};

// ---------- Vendors / Customers ----------
function viewVendors(){
  const byVillage={}; db.vendors.forEach(v=>{ (byVillage[v.village||"Other"]=byVillage[v.village||"Other"]||[]).push(v); });
  return `${pageHead(T("vendors"), "Organized by village", `<button class="btn" onclick="window.__vendorForm()">+ ${T("addVendor")}</button>`)}
  ${Object.entries(byVillage).map(([vil, list])=>`<h2 style="margin-top:20px">📍 ${esc(vil)}</h2><div class="grid grid3">${list.map(v=>{const b=vendorBalance(db,v.id); return `<div class="card"><h3 data-user-content>${partyHTML('vendor',v)}</h3>${contactButton('vendor',v.id)}<div class="muted">${esc(v.phone||"")} • ${esc(v.village)}</div><div class="divider"></div><div class="spread"><span>${T("total")}</span><b>${fmtINR(b.purchased)}</b></div><div class="spread"><span>${T("paid")}</span><b>${fmtINR(b.paid)}</b></div><div class="spread"><span>${T("balance")}</span><b style="color:var(--red)">${fmtINR(b.balance)}</b></div><div class="flex" style="margin-top:12px"><button class="btn small" onclick="window.__viewVendor('${v.id}')">${T("view")}</button><button class="btn small secondary" onclick="window.__downloadReport('vendor','${v.id}')">${T("download")}</button><button class="btn small green" onclick="window.__paymentForm('vendor','${v.id}')">${T("recordPayment")}</button></div></div>`;}).join("")}</div>`).join("")||emptyState()}`;
}
function viewCustomers(){
  if(customerVillage===null)return `${pageHead(T('customers'),T('chooseVillage'),`<button class="btn" onclick="window.__customerForm()">+ ${T('addCustomer')}</button><button class="btn secondary" onclick="window.__customerVillage('*')">${T('viewAllCustomers')}</button>`)}<div class="grid grid3">${villageGroups([...db.customers,...db.villages.map(village=>({village}))]).map((v,i)=>`<button class="card village-card" onclick="window.__customerVillageIndex(${i})"><h2>📍 ${esc(v)}</h2><p>${db.customers.filter(c=>(c.village?.trim()||'Other')===v).length} ${T('customers')}</p></button>`).join('')||emptyState()}</div>`;
  return `${pageHead(T("customers"), customerVillage==='*'?T('viewAllCustomers'):esc(customerVillage), `<button class="btn" onclick="window.__customerForm()">+ ${T("addCustomer")}</button>`)}
  <button class="btn secondary" onclick="window.__customerVillage(null)">← ${T("chooseVillage")}</button><div class="grid grid3">${db.customers.filter(c=>customerVillage==='*'||(c.village?.trim()||'Other')===customerVillage).map(c=>{const b=customerBalance(db,c.id); return `<div class="card"><h3 data-user-content>${partyHTML('customer',c)}</h3>${contactButton('customer',c.id)}<div class="muted">${esc(c.phone||"")} • ${esc(c.village||"")}</div><div class="divider"></div><div class="spread"><span>${T("total")}</span><b>${fmtINR(b.ordered)}</b></div><div class="spread"><span>${T("paid")}</span><b>${fmtINR(b.paid)}</b></div><div class="spread"><span>${T("balance")}</span><b style="color:var(--orange)">${fmtINR(b.balance)}</b></div><div class="flex" style="margin-top:12px"><button class="btn small" onclick="window.__viewCustomer('${c.id}')">${T("view")}</button><button class="btn small secondary" onclick="window.__downloadReport('customer','${c.id}')">${T("download")}</button><button class="btn small green" onclick="window.__paymentForm('customer','${c.id}')">${T("recordPayment")}</button></div></div>`;}).join("")}</div>`;
}
window.__customerVillage=v=>{customerVillage=v;navigate('customers');};
window.__customerVillageIndex=i=>window.__customerVillage(villageGroups([...db.customers,...db.villages.map(village=>({village}))])[i]);
function personForm(kind,id){
 const list=kind==='vendor'?db.vendors:db.customers;const p=list.find(x=>x.id===id)||{};editingPerson={kind,id:p.id||null};
 openModal(`<div class="modal-head"><h2>${p.id?T('edit'):T('add')} ${T(kind)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><label>${T('name')}</label><input id="f_name" value="${esc(p.name||'')}"><label>${T('village')}</label><input id="f_village" value="${esc(p.village||'')}" list="villages"><datalist id="villages">${db.villages.map(v=>`<option value="${esc(v)}">`).join('')}</datalist><label>${T('phone')}</label><input id="f_phone" value="${esc(p.phone||'')}"><label>${T('address')}</label><input id="f_address" value="${esc(p.address||'')}"><label>${T('spokenAliases')}</label><input id="f_aliases" value="${esc((p.aliases||[]).join(','))}"><label>${T('notes')}</label><input id="f_notes" value="${esc(p.notes||'')}"><button class="btn block" onclick="window.__save${kind==='vendor'?'Vendor':'Customer'}()">${T('save')}</button>`);
}
function savePerson(kind){
 if(editingPerson?.kind!==kind)throw Error('Open the person form first');
 const name=$('#f_name').value.trim();if(!name)throw Error('Name required');
 const list=kind==='vendor'?db.vendors:db.customers;let p=list.find(x=>x.id===editingPerson.id);const prev=p?structuredClone(p):null;
 if(!p){p={id:uid(),createdAt:new Date().toISOString(),...(kind==='vendor'?{products:[]}:{})};list.push(p);}
 Object.assign(p,{name,village:$('#f_village').value.trim(),phone:$('#f_phone').value.trim(),address:$('#f_address').value.trim(),aliases:$('#f_aliases').value.split(',').map(x=>x.trim()).filter(Boolean),notes:$('#f_notes').value});if(prev)touchRecord(p,currentOwner.id,db);else Object.assign(p,auditStamp(currentOwner.id,db));
 if(p.village&&!db.villages.includes(p.village))db.villages.push(p.village);
 logActivity(db,currentOwner.id,kind+'s',prev?'Edited person':'Created person',p.id,prev,structuredClone(p));saveAll();editingPerson=null;closeModal();navigate(kind==='vendor'?'vendors':'customers');toast(T('saved'));
}
window.__vendorForm=id=>personForm('vendor',id);
window.__customerForm=id=>personForm('customer',id);
window.__saveVendor=()=>savePerson('vendor');
window.__saveCustomer=()=>savePerson('customer');
function partyStatusText(kind,b){
 const bal=Number(b.balance||0);
 if(kind==='vendor')return bal>0.005?{label:'Payable outstanding',tone:'red'}:bal<-0.005?{label:'Advance / credit with vendor',tone:'green'}:{label:'Settled',tone:'green'};
 return bal>0.005?{label:'Receivable outstanding',tone:'orange'}:bal<-0.005?{label:'Customer advance',tone:'green'}:{label:'Settled',tone:'green'};
}
function viewPartyProfile(kind,id){
 const p=(kind==='vendor'?db.vendors:db.customers).find(x=>x.id===id);
 const backRoute=profileState.returnRoute&&profileState.returnRoute!==route?profileState.returnRoute:(kind==='vendor'?'vendors':'customers');
 if(!p)return `<div class="profile-page"><button class="btn secondary" onclick="window.__nav('${esc(backRoute)}')">← ${T(kind==='vendor'?'vendors':'customers')}</button><div class="card empty"><h2>Record not found</h2><p class="muted">This ${kind} may have been archived or removed from the loaded shop data.</p></div></div>`;
 const b=kind==='vendor'?vendorBalance(db,id):customerBalance(db,id);
 const status=partyStatusText(kind,b);
 const linked=integrations?.contactForParty?.(kind,id);
 const displayName=integrations?.contactName?.(kind,id)||p.name;
 const phone=linked?.link?.phone||linked?.contact?.phones?.[0]||p.phone||'';
 const eventsAll=timelineEventsForParty(kind,id);
 const filter=profileState.id===id?profileState.filter:'all';
 const filters=kind==='vendor'?[['all','All'],['purchase','Purchases'],['payment','Payments'],['return','Returns / credit'],['refund','Refunds']]:[['all','All'],['order','Orders'],['payment','Payments'],['delivery','Deliveries'],['return','Returns / credit'],['refund','Refunds']];
 const events=filter==='all'?eventsAll:eventsAll.filter(e=>e.kind===filter||(filter==='delivery'&&['delivery','partialDelivery'].includes(e.kind)));
 const groups=groupEventsByDate(events);
 const totalLabel=kind==='vendor'?'Total purchases':'Total sales';
 const totalValue=kind==='vendor'?b.purchased:b.ordered;
 const lastPayment=[...db.payments].filter(x=>x.partyType===kind&&x.partyId===id).sort((x,y)=>String(y.date||'').localeCompare(String(x.date||'')))[0];
 const avatar=p.photo?`<img src="${esc(p.photo)}" alt="">`:esc(displayName.slice(0,1).toUpperCase()||'W');
 return `<section class="profile-page" aria-label="${esc(kind)} profile">
 <div class="profile-topbar"><button class="btn secondary" onclick="window.__nav('${esc(backRoute)}')">← ${T(kind==='vendor'?'vendors':'customers')}</button><span class="badge ${status.tone}">${esc(status.label)}</span></div>
 <header class="profile-hero card">
  <div class="profile-avatar">${avatar}</div>
  <div class="profile-heading"><h1 data-user-content>${esc(displayName)}</h1>${displayName!==p.name?`<p class="muted" data-user-content>Business name: ${esc(p.name)}</p>`:''}<p class="muted">${esc(p.village||'No village recorded')}${p.address?` · ${esc(p.address)}`:''}</p><p class="muted">${kind==='vendor'?'🚚 Vendor':'👥 Customer'}${phone?` · ☎ ${esc(phone)}`:''}${linked?' · Phone contact linked':' · Not phone-linked'}</p></div>
  <div class="profile-actions">
    <button class="btn green" onclick="window.__paymentForm('${kind}','${esc(id)}')">${T('recordPayment')}</button>
    <button class="btn secondary" onclick="window.__${kind}Form('${esc(id)}')">${T('edit')}</button>
    <button class="btn secondary" onclick="window.__linkedTransaction('${kind}','${esc(id)}')">+ ${kind==='vendor'?T('addPurchase'):T('addOrder')}</button>
    <button class="btn secondary" onclick="window.__printReport('${kind==='vendor'?'Vendor ledger':'Customer ledger'}','${kind}','${esc(id)}')">${T('print')} / PDF</button>
    <button class="btn secondary" onclick="window.__downloadReport('${kind}','${esc(id)}')">${T('download')}</button>
    ${contactButton(kind,id)}
  </div>
 </header>
 <div class="profile-metrics">
  <div class="card metric-card"><span>${totalLabel}</span><strong>${fmtINR(totalValue||0)}</strong><small>${eventsAll.filter(e=>e.kind===(kind==='vendor'?'purchase':'order')).length} records</small></div>
  <div class="card metric-card"><span>${T('paid')}</span><strong>${fmtINR(b.paid||0)}</strong><small>${lastPayment?`Last ${fmtDate(lastPayment.date)} · ${esc(lastPayment.method||'Cash')}`:'No payments recorded'}</small></div>
  <div class="card metric-card"><span>${settings.lang==='en'?'Returns / credits':'వాపసీ / క్రెడిట్'}</span><strong>${fmtINR((b.credit||0)+(b.refunded||0))}</strong><small>Returns ${fmtINR(b.credit||0)} · Refunds ${fmtINR(b.refunded||0)}</small></div>
  <div class="card metric-card ${Number(b.balance||0)!==0?'attention':''}"><span>${T('balance')}</span><strong>${fmtINR(b.balance||0)}</strong><small>${esc(status.label)}</small></div>
 </div>
 ${p.notes?`<div class="card"><h3>${T('notes')}</h3><p data-user-content>${esc(p.notes)}</p></div>`:''}
 <div class="card profile-timeline-card">
  <div class="spread"><h2>${settings.lang==='en'?'Transaction timeline':'లావాదేవీల చరిత్ర'}</h2><span class="muted">${events.length} shown</span></div>
  <div class="profile-filters" role="tablist" aria-label="Timeline filters">${filters.map(([key,label])=>`<button class="btn small ${filter===key?'':'secondary'}" role="tab" aria-selected="${filter===key}" onclick="window.__profileFilter('${kind}','${esc(id)}','${key}')">${esc(label)}</button>`).join('')}</div>
  ${groups.length?groups.map(g=>`<section class="timeline-day"><h3>${esc(fmtDayLabel(g.date))}</h3><div class="timeline-list">${g.list.map(ev=>timelineEventHTML(ev)).join('')}</div></section>`).join(''):`<div class="empty subtle-empty"><div class="icon">📭</div><p>${settings.lang==='en'?'No transactions in this view yet.':'ఈ విభాగంలో ఇంకా లావాదేవీలు లేవు.'}</p></div>`}
 </div>
</section>`;
}
function openPartyProfile(kind,id){
 if(!id)return;
 if(!['vendorProfile','customerProfile'].includes(route))profileState.returnRoute=route&&route!=='assistant'?route:(kind==='vendor'?'vendors':'customers');
 profileState.kind=kind;profileState.id=id;profileState.filter='all';
 closeModal();
 navigate(kind==='vendor'?'vendorProfile':'customerProfile');
 window.scrollTo(0,0);
}
window.__profileFilter=(kind,id,filter)=>{profileState.kind=kind;profileState.id=id;profileState.filter=filter;navigate(kind==='vendor'?'vendorProfile':'customerProfile',{preserveScroll:true});};
window.__viewVendor=(id)=>openPartyProfile('vendor',id);
window.__viewCustomer=(id)=>openPartyProfile('customer',id);

// ---------- Accounts ----------
function viewAccounts(){
  const today=todayStr();
  const refundNet=(db.refunds||[]).reduce((a,r)=>a+(r.partyType==='vendor'?r.amount:-r.amount),0);
  const income = db.payments.filter(p=>p.partyType==="customer").reduce((s,p)=>s+Number(p.amount||0),0);
  const expense = db.expenses.reduce((s,e)=>s+Number(e.amount||0),0);
  const vendorPaid=db.payments.filter(p=>p.partyType==="vendor").reduce((s,p)=>s+Number(p.amount),0);
  const purch = db.purchases.reduce((s,p)=>s+Number(p.totalAmount||0),0);
  return `${pageHead(T("accounts"), "Cashbook • Cash movement is not accounting profit",
    `<button class="btn secondary" onclick="window.__returnForm()">Return / credit</button><button class="btn secondary" onclick="window.__refundForm()">Cash refund</button><button class="btn" onclick="window.__expenseForm()">+ ${T("addExpense")}</button><button class="btn secondary" onclick="window.__paymentForm('vendor','')">Payment</button>`)}
  <div class="grid grid4"><div class="card"><div class="kpi-label">Customer receipts</div><div class="kpi-num" style="color:var(--green)">${fmtINR(income)}</div></div><div class="card"><div class="kpi-label">Purchases</div><div class="kpi-num">${fmtINR(purch)}</div></div><div class="card"><div class="kpi-label">Expenses</div><div class="kpi-num" style="color:var(--red)">${fmtINR(expense)}</div></div><div class="card"><div class="kpi-label">Net cash movement</div><div class="kpi-num">${fmtINR(income-vendorPaid-expense+refundNet)}</div><div class="muted">Receipts − vendor payments − expenses. Not profit.</div></div></div>
  <div class="grid grid2" style="margin-top:16px">
    <div class="card"><h3>Expenses</h3>${db.expenses.map(e=>`<div class="spread" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>${fmtDate(e.date)} ${esc(e.title)} <span class="muted">${esc(e.category||"")}</span></span><b>${fmtINR(e.amount)}</b><button class="btn small secondary" onclick="window.__correctionForm('expense','${e.id}')">${T("correction")}</button></div>`).join("")||`<p class="muted">No expenses</p>`}</div>
    <div class="card"><h3>Payments Ledger</h3>${db.payments.map(p=>`<div class="spread" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>${fmtDate(p.date)} ${p.partyType==="vendor"?esc(vendorName(p.partyId)):esc(custName(p.partyId))} <span class="muted">${esc(p.method||"Cash")}</span></span><b>${fmtINR(p.amount)}</b><button class="btn small secondary" onclick="window.__correctionForm('payment','${p.id}')">${T("correction")}</button></div>`).join("")||`<p class="muted">No payments</p>`}</div>
  </div>
  ${settings.gstEnabled?`<div class="card" style="margin-top:16px"><h3>GST Summary (GST ON)</h3><p>Taxable amounts and CGST/SGST/IGST are saved per transaction. Reports export the tax columns. GST filing/e-invoicing remains outside this app; accountant review required.</p></div>`:`<div class="card" style="margin-top:16px"><p class="muted">${T("gstOff")} - Enable in Settings to show GST.</p></div>`}`;
}
window.__expenseForm=()=>{ openModal(`<div class="modal-head"><h2>${T("addExpense")}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><label>Title</label><input id="f_title"><label>${T("amount")}</label><input id="f_amount" type="number"><label>Category</label><select id="f_cat"><option>Rent</option><option>Transport</option><option>Salary</option><option>Utilities</option><option>Other</option></select><label>${T("date")}</label><input id="f_date" type="date" value="${todayStr()}"><button class="btn block" onclick="window.__saveExpense()">${T("save")}</button>`); };
window.__saveExpense=()=>{addExpense(db,{title:$("#f_title").value,amount:$("#f_amount").value,category:$("#f_cat").value,date:$("#f_date").value},currentOwner.id);saveAll();closeModal();toast(T('saved'));navigate('accounts');};
window.__paymentForm=(type,partyId)=>{
  const list = type==="vendor"?db.vendors:db.customers;
  openModal(`<div class="modal-head"><h2>${T("recordPayment")}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
  <label>${type==="vendor"?T("vendor"):T("customer")}</label><select id="f_party">${list.map(x=>`<option value="${x.id}" ${x.id===partyId?"selected":""}>${esc(x.name)}</option>`).join("")}</select>
  <label>${T("amount")}</label><input id="f_amount" type="number">
  <label>Method</label><select id="f_method"><option>Cash</option><option>UPI</option><option>Bank Transfer</option><option>Other</option></select>
  <label>${T("date")}</label><input id="f_date" type="date" value="${todayStr()}">
  <button class="btn block" onclick="window.__savePayment('${type}')">${T("confirm")} → ${T("save")}</button>`);
};
window.__savePayment=(type)=>{recordPayment(db,{partyId:$("#f_party").value,partyType:type,amount:$("#f_amount").value,method:$("#f_method").value,date:$("#f_date").value},currentOwner.id);saveAll();closeModal();toast(T('saved'));navigate(route);};

// ---------- Deliveries / Reminders / Documents ----------
function viewDeliveries(){
  return `${pageHead(T("deliveries"), "Scheduled deliveries linked to orders", `<button class="btn" onclick="window.__deliveryForm()">+ Delivery</button>`)}
  <div class="table-wrap"><table><thead><tr><th>Date</th><th>Customer</th><th>Order</th><th>Status</th><th>Driver/Vehicle</th><th></th></tr></thead><tbody>
  ${db.deliveries.map(d=>`<tr><td>${fmtDate(d.date)}</td><td>${esc(d.customerName||"")}</td><td>${esc(d.orderId||"")}</td><td>${statusBadge(d.status)}</td><td>${esc(d.driver||"")} ${esc(d.vehicle||"")}</td><td><button class="btn small secondary" onclick="window.__editSchedule('deliveries','${d.id}')">${T("edit")}</button><button class="btn small green" onclick="window.__deliveryDone('${d.id}')">Delivered</button></td></tr>`).join("")||`<tr><td colspan="6">${T("noData")}</td></tr>`}
  </tbody></table></div>`;
}
window.__deliveryForm=()=>{ openModal(`<div class="modal-head"><h2>New Delivery</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><label>Customer Name</label><input id="f_cust"><label>Date</label><input id="f_date" type="date" value="${todayStr()}"><label>Driver</label><input id="f_driver"><label>Vehicle</label><input id="f_vehicle"><button class="btn block" onclick="window.__saveDelivery()">${T("save")}</button>`); };
window.__saveDelivery=()=>{ db.deliveries.unshift({...auditStamp(currentOwner.id,db),customerName:$("#f_cust").value,date:$("#f_date").value,driver:$("#f_driver").value,vehicle:$("#f_vehicle").value,status:"scheduled"});logActivity(db,currentOwner.id,"deliveries","Created delivery",$("#f_cust").value); saveAll(); closeModal(); toast(T("saved")); navigate("deliveries"); };
window.__deliveryDone=(id)=>{const d=db.deliveries.find(x=>x.id===id);if(d.orderId)changeOrderStatus(db,d.orderId,"delivered",currentOwner.id);else d.status="delivered";touchRecord(d,currentOwner.id,db);logActivity(db,currentOwner.id,"deliveries","Delivered",id);saveAll();navigate("deliveries");};

function viewReminders(){
  return `${pageHead(T("reminders"), "Future payment = Reminder, NOT payment", `<button class="btn" onclick="window.__reminderForm()">+ ${T("addReminder")}</button>`)}
  <div class="grid grid2">${db.reminders.map(r=>`<div class="card"><div class="spread"><h3>${esc(r.text)}</h3>${statusBadge(r.status)}</div><div class="muted">Due: ${fmtDate(r.dueDate)} • Priority: ${esc(r.priority||"normal")}</div><div class="flex" style="margin-top:10px"><button class="btn small secondary" onclick="window.__editSchedule('reminders','${r.id}')">${T("edit")}</button><button class="btn small green" onclick="window.__reminderDone('${r.id}')">✓ Done</button><button class="btn small secondary" onclick="window.__reminderPostpone('${r.id}')">Postpone +1d</button><button class="btn small red" onclick="window.__deleteReminder('${r.id}')">✕</button></div></div>`).join("")||emptyState()}</div>`;
}
window.__reminderForm=()=>{ openModal(`<div class="modal-head"><h2>${T("addReminder")}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><label>Text</label><input id="f_text" placeholder="Ramulu gariki 5000 ivvali"><label>Due Date</label><input id="f_date" type="date" value="${todayStr()}"><label>Repeat</label><select id="f_repeat"><option value="none">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select><label>Time (device local)</label><input id="f_time" type="time" value="09:00"><label>Priority</label><select id="f_pri"><option>normal</option><option>high</option><option>low</option></select><button class="btn block" onclick="window.__saveReminder()">${T("save")}</button>`); };
window.__saveReminder=()=>{ db.reminders.unshift({id:uid(),text:$("#f_text").value,dueDate:$("#f_date").value,priority:$("#f_pri").value,recurrence:$("#f_repeat").value,dueTime:$("#f_time").value,status:"pending",createdBy:currentOwner.id,createdAt:new Date().toISOString()}); logActivity(db,currentOwner.id,"reminders","Created reminder",$("#f_text").value,null,null); saveAll(); closeModal(); toast(T("saved")); navigate("reminders"); };
window.__reminderDone=(id)=>{if(db.reminders.find(r=>r.id===id)?.correction)throw Error("Use Admin correction review");completeReminder(db,id,currentOwner.id);saveAll();navigate('reminders');};
window.__reminderPostpone=(id)=>{if(db.reminders.find(r=>r.id===id)?.correction)throw Error("Use Admin correction review"); const r=db.reminders.find(x=>x.id===id); const d=new Date(r.dueDate); d.setDate(d.getDate()+1); r.dueDate=d.toISOString().slice(0,10);logActivity(db,currentOwner.id,"reminders","Postponed reminder",id); saveAll(); navigate("reminders"); };
window.__deleteReminder=(id)=>{if(db.reminders.find(r=>r.id===id)?.correction)throw Error("Correction requests are audited; use Admin review"); db.reminders=db.reminders.filter(r=>r.id!==id);logActivity(db,currentOwner.id,"reminders","Deleted reminder",id); saveAll(); navigate("reminders"); };

function viewDocuments(){
  return `${pageHead(T("documents"), "Private bills • AI extraction requires review • uploads never create transactions",
    `<label class="btn" style="cursor:pointer">📤 Upload Bill<input type="file" accept="image/*,.pdf" class="hidden" onchange="window.__uploadDoc(this)"></label>`)}
  <div class="grid grid3">${db.documents.map(d=>`<div class="card">${d.dataUrl?`<img src="${esc(d.dataUrl)}" style="width:100%;height:160px;object-fit:cover;border-radius:12px">`:`<div style="height:160px;background:var(--card2);border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:40px">📄</div>`}<h3 style="margin-top:10px">${esc(d.name)}</h3><div class="muted">${fmtDate(d.createdAt)} • ${esc(d.vendorName||"")} ${esc(d.productName||"")}</div><div class="flex" style="margin-top:8px"><button class="btn small secondary" onclick="window.__editDocument('${d.id}')">${T("edit")}</button><button class="btn small secondary" onclick="window.__extractBill('${d.id}')">Extract / OCR</button><button class="btn small" onclick="window.__viewDoc('${d.id}')">${T("view")}</button><button class="btn small secondary" onclick="window.__downloadReport('doc','${d.id}')">${T("download")}</button></div></div>`).join("")||emptyState()}</div>
  <div class="card" style="margin-top:16px"><h3>WhatsApp Assist (free, manual)</h3><p class="muted">Call / Open WhatsApp / Share summary / Copy order text. Owner reviews before sending. No paid auto-WhatsApp.</p><div class="flex"><button class="btn secondary" onclick="window.__waShare()">💬 Share Today's Summary</button><button class="btn secondary" onclick="window.__copySummary()">📋 Copy Summary</button></div></div>`;
}
window.__uploadDoc=async(input)=>{
 const file=input.files[0];if(!file)return;
 if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type))throw Error('Use JPG, PNG, WebP or PDF');
 if(file.size>12*1024*1024)throw Error('Original file must be under 12MB');
 let blob=file;
 if(file.type.startsWith('image/')){const img=await createImageBitmap(file);const c=document.createElement('canvas');const scale=Math.min(1,1200/Math.max(img.width,img.height));c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.65));img.close();}
 if(blob.size>1024*1024)throw Error('Compressed file must be under 1MB; reduce PDF/image size');
 const doc={id:uid(),name:file.name,createdAt:new Date().toISOString(),size:blob.size,mime:blob.type,extracted:{note:'Not extracted yet. Request AI extraction or enter details manually.'}};
 if(cloud?.session)doc.storagePath=await cloud.uploadFile(blob,file.name);
 else{if(blob.size>300000||db.documents.length>=5)throw Error('Demo stores up to 5 files under 300KB. Use cloud Storage for daily bills.');doc.dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});}
 db.documents.unshift(doc);logActivity(db,currentOwner.id,'documents','Uploaded bill',file.name);saveAll();toast('Bill saved. No transaction created.');navigate('documents');
};
window.__viewDoc=async(id)=>{const d=db.documents.find(x=>x.id===id);const url=d.storagePath?await cloud.fileURL(d.storagePath):d.dataUrl;openModal(`<div class="modal-head"><h2>${esc(d.name)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>${d.mime==='application/pdf'?`<a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open PDF</a>`:`<img src="${esc(url)}" style="width:100%;border-radius:12px">`}<p>Click Extract/OCR in the document list to prepare a review draft. Never save unreadable or unverified values.</p>`);};
window.__downloadDoc=async(id)=>{const d=db.documents.find(x=>x.id===id);const url=d.storagePath?await cloud.fileURL(d.storagePath):d.dataUrl;const response=await fetch(url);if(!response.ok)throw Error('File download failed');downloadFile(d.name,await response.blob(),d.mime);};
window.__copySummary=async()=>{await navigator.clipboard.writeText('Today '+todayStr()+': Purchases '+fmtINR(db.purchases.filter(p=>p.date===todayStr()).reduce((s,p)=>s+p.totalAmount,0)));toast('Copied actual purchase summary');};
window.__waShare=()=>{ const today=todayStr(); const txt=`Today ${today}: Purchases ${fmtINR(db.purchases.filter(p=>p.date===today).reduce((s,p)=>s+p.totalAmount,0))}, Orders ${fmtINR(db.orders.filter(o=>o.date===today).reduce((s,o)=>s+o.totalAmount,0))}`; window.open("https://wa.me/?text="+encodeURIComponent(txt),"_blank"); };

// ---------- Reports ----------
function viewReports(){
  const today=todayStr();
  return `${pageHead(T("reports"), "Vendor / Customer / Owner reports • Excel workbooks • Print to PDF • Date range",
    `<button class="btn secondary" onclick="window.__printReport('Transaction Report')">${T("print")}</button><button class="btn secondary" onclick="window.__exportCSV('all')">⬇ Excel</button>`)}
  <div class="card flex" style="margin-bottom:16px"><label>From <input id="report_from" type="date"></label><label>To <input id="report_to" type="date"></label><p class="muted">Leave blank for all dates. Applies to report downloads/print from this screen.</p></div>
  <div class="grid grid3">
    <div class="card"><h3>👤 Owner Activity</h3>${db.owners.map(o=>{ const acts=db.activity.filter(a=>a.ownerId===o.id); return `<div class="spread" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(o.name)} (${acts.length} actions)</span><span><button class="btn small" onclick="window.__viewOwnerReport('${o.id}')">${T("view")}</button> <button class="btn small secondary" onclick="window.__downloadReport('owner','${o.id}')">${T("download")}</button></span></div>`;}).join("")}</div>
    <div class="card"><h3>🚚 Vendors</h3>${db.vendors.map(v=>`<div class="spread" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(v.name)}</span><span><button class="btn small" onclick="window.__viewVendor('${v.id}')">${T("view")}</button> <button class="btn small secondary" onclick="window.__downloadReport('vendor','${v.id}')">${T("download")}</button></span></div>`).join("")}</div>
    <div class="card"><h3>👥 Customers</h3>${db.customers.map(c=>`<div class="spread" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(c.name)}</span><span><button class="btn small" onclick="window.__viewCustomer('${c.id}')">${T("view")}</button> <button class="btn small secondary" onclick="window.__downloadReport('customer','${c.id}')">${T("download")}</button></span></div>`).join("")}</div>
  </div>
  <div class="card" style="margin-top:16px"><h3>${T("activityLog")}</h3><div class="table-wrap"><table><thead><tr><th>Time</th><th>Owner</th><th>Module</th><th>Action</th><th>Details</th><th></th></tr></thead><tbody>${db.activity.slice(0,30).map(a=>`<tr><td>${new Date(a.at).toLocaleString("en-IN")}</td><td>${esc(ownerName(a.ownerId))}</td><td>${esc(a.module)}</td><td>${esc(a.action)}</td><td>${esc(a.details)}</td><td>${a.reversible?`<button class="btn small secondary" onclick="window.__undoActivity('${a.id}')">${T("undo")}</button>`:""}</td></tr>`).join("")||`<tr><td colspan="6">No activity</td></tr>`}</tbody></table></div></div>
  <div class="card" style="margin-top:16px"><h3>Historical Summaries (if present in restored data)</h3>${db.monthlySummaries.map(s=>`<div class="spread" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${esc(s.month)}</span><span>Purchase ${fmtINR(s.purchase)} • Sales ${fmtINR(s.sales)} • Expense ${fmtINR(s.expense)}</span></div>`).join("")||"<p class='muted'>No destructive archiving. Keep all financial history and external backups.</p>"}</div>`;
}
window.__viewOwnerReport=(id)=>{ const acts=db.activity.filter(a=>a.ownerId===id); openModal(`<div class="modal-head"><h2>${esc(ownerName(id))} - Activity</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>${acts.map(a=>`<div style="padding:8px 0;border-bottom:1px solid var(--line)"><b>${esc(a.action)}</b> <span class="muted">${esc(a.module)}</span><div class="muted">${esc(a.details)} • ${new Date(a.at).toLocaleString("en-IN")}</div></div>`).join("")||"<p>No activity</p>"}<button class="btn secondary" onclick="window.__printReport('Owner activity','owner','${id}')">Print / PDF</button><button class="btn block" onclick="window.__downloadReport('owner','${id}')">${T("download")}</button>`); };
window.__undoActivity=(id)=>{ toast("Undo: Please use correction/reversal - financial history is not silently deleted. Create reversal entry in Accounts."); logActivity(db,currentOwner.id,"activity","Undo requested",id,null,null); saveAll(); };
// ---------- AI Assistant ----------
function commandInputKey(){return 'wholesale_command_text_v1:'+JSON.stringify([cloud?.url||'local',cloud?.membership?.shop_id||'local',currentOwner?.id||'locked']);}
function commandInputText(){try{return localStorage.getItem(commandInputKey())||'';}catch{return '';}}
function viewDrafts(){
 const rows=db.commandDrafts||[];
 return `${pageHead(T('incompleteDrafts'),'Saved on this device/shop and synced like other records. Drafts are NOT counted in sales, purchases, balances or reports.',`<button class="btn" onclick="window.__openCommand()">+ ${word('enter',settings.lang)}</button>`)}
 <div class="grid grid2">${rows.map(r=>`<div class="card draft-card"><span class="badge orange">Draft</span> <span class="badge red">${esc(r.missing?.length||0)} missing</span><h3>${esc(r.tool.replace('create_','').replace('_',' '))}</h3><p data-user-content class="muted">${esc(r.draft?.sourceTranscript||'')}</p><p class="muted">${esc(r.createdAt||'')}</p>${(r.missing||[]).length?`<p>Missing: ${r.missing.map(esc).join(', ')}</p>`:''}<div class="flex"><button class="btn small" onclick="window.__resumeDraftRecord('${r.id}')">Continue editing</button><button class="btn small secondary" onclick="window.__finalizeDraftRecord('${r.id}')">Review & finalize</button><button class="btn small red" onclick="window.__deleteDraftRecord('${r.id}')">Delete</button></div></div>`).join('')||`<div class="card empty"><div class="icon">📝</div><p>${T('noData')}</p>${commandCTA(settings.lang)}</div>`}</div>`;
}
window.__resumeDraftRecord=(id)=>{const r=(db.commandDrafts||[]).find(x=>x.id===id);if(!r)return toast('Draft not found');const d=structuredClone(r.draft);d.draftRecordId=id;commandDrafts.request(r.tool,d,true);};
window.__finalizeDraftRecord=(id)=>{const r=(db.commandDrafts||[]).find(x=>x.id===id);if(!r)return toast('Draft not found');const d=structuredClone(r.draft);d.draftRecordId=id;showConfirmation(r.tool,d,'Completing saved draft. Review again before saving.');};
window.__deleteDraftRecord=(id)=>{if(!confirm('Delete this incomplete draft? Completed transactions are not affected.'))return;db.commandDrafts=db.commandDrafts.filter(x=>x.id!==id);saveAll();toast(T('deleted'));navigate('drafts');};
function scheduleRows(){
 const ds=widgetDataSafe();return ds;
}
function widgetDataSafe(){return {today:db.orders.filter(o=>!['delivered','cancelled'].includes(o.status)&&(o.deliveryDate||o.date)<=todayStr()).sort((a,b)=>String(a.deliveryDate||a.date).localeCompare(String(b.deliveryDate||b.date))),upcoming:db.orders.filter(o=>!['delivered','cancelled'].includes(o.status)&&(o.deliveryDate||o.date)>todayStr()).sort((a,b)=>String(a.deliveryDate||a.date).localeCompare(String(b.deliveryDate||b.date)))};}
function viewScheduleCenter(){
 const {today,upcoming}=widgetDataSafe();
 const pays=[...db.vendors.map(v=>({name:v.name,bal:vendorBalance(db,v.id).balance,dir:'To pay'})),...db.customers.map(c=>({name:c.name,bal:customerBalance(db,c.id).balance,dir:'To collect'}))].filter(x=>x.bal>0.005).sort((a,b)=>b.bal-a.bal);
 const rems=db.reminders.filter(r=>!['completed','cancelled'].includes(r.status)).sort((a,b)=>String(a.dueDate).localeCompare(String(b.dueDate)));
 const row=(btn,label,sub='')=>`<div class="widget-row"><span>${label}<small>${sub}</small></span>${btn}</div>`;
 return `${pageHead(T('scheduleCenter'),'Today, overdue, upcoming deliveries and payment commitments in one place — each opens its original record.',commandCTA(settings.lang))}
 <div class="grid grid2">
  <div class="card"><h2>${T('todayDeliveries')}</h2>${today.map(o=>row(`<button class="btn small secondary" onclick="window.__openOrder('${o.id}')">View</button>`,`${esc(custName(o.customerId))} · ${esc(prodName(o.productId))} ${o.quantity}kg`,`${o.deliveryDate||o.date} · ${esc(o.status)}`)).join('')||`<p class="muted">${T('noData')}</p>`}</div>
  <div class="card"><h2>${T('upcomingOrders')}</h2>${upcoming.map(o=>row(`<button class="btn small secondary" onclick="window.__openOrder('${o.id}')">View</button>`,`${esc(custName(o.customerId))} · ${esc(prodName(o.productId))} ${o.quantity}kg`,`${o.deliveryDate||o.date} · ${esc(o.status)}`)).join('')||`<p class="muted">${T('noData')}</p>`}</div>
  <div class="card"><h2>${T('upcomingPayments')}</h2>${pays.map(x=>row(`<button class="btn small secondary" onclick="window.__nav('accounts')">${T('view')}</button>`,`${esc(x.name)} — ${esc(x.dir)}`,`${fmtINR(x.bal)}`)).join('')||`<p class="muted">${T('noData')}</p>`}</div>
  <div class="card"><h2>${T('reminders')}</h2>${rems.map(r=>row(`<button class="btn small secondary" onclick="window.__nav('reminders')">${T('view')}</button>`,esc(r.text),esc(r.dueDate||''))).join('')||`<p class="muted">${T('noData')}</p>`}</div>
 </div>`;
}
function viewHistory(){
 const all=buildHistoryEvents();
 const creators=[...new Map(all.map(e=>[e.creatorId||e.creator||'',e.creator]).filter(([k])=>k)).entries()];
 const people=new Map();for(const e of all){if(e.personId&&e.personKind)people.set(e.personKind+':'+e.personId,partyLabel(e.personKind,e.personId));}
 const types=[...new Set(all.map(e=>e.kind))].sort();
 const statuses=[...new Set(all.map(e=>e.status).filter(Boolean))].sort();
 const q=historyState.q.trim().toLowerCase(),from=historyState.from,to=historyState.to;
 const filtered=all.filter(e=>{
  const day=e.businessDate||String(e.entryAt||'').slice(0,10);
  return (!q||e.search.includes(q))&&(historyState.type==='all'||e.kind===historyState.type)&&(historyState.creator==='all'||e.creatorId===historyState.creator||e.creator===historyState.creator)&&(historyState.status==='all'||String(e.status||'')===historyState.status)&&(historyState.person==='all'||`${e.personKind}:${e.personId}`===historyState.person)&&(!from||day>=from)&&(!to||day<=to);
 });
 const visible=filtered.slice(0,historyState.limit);
 const groups=groupEventsByDate(visible);
 const opt=(v,label,cur)=>`<option value="${esc(v)}" ${String(cur)===String(v)?'selected':''}>${esc(label)}</option>`;
 return `${pageHead(settings.lang==='en'?'History':'చరిత్ర',settings.lang==='en'?'Purchases, orders, payments, expenses, deliveries, returns, stock and important changes — newest first. Open an entry to see the original record.':'కొనుగోళ్లు, ఆర్డర్లు, చెల్లింపులు, ఖర్చులు, డెలివరీలు, వాపసీలు, స్టాక్ మరియు ముఖ్య మార్పులు — కొత్తవి ముందు.',`<button class="btn secondary" onclick="window.__nav('history')">↻ ${T('refresh')||'Refresh'}</button><button class="btn secondary" onclick="window.__exportCSV('all')">⬇ Excel</button>`)}
 <div class="card history-filters">
  <label>${T('search')}<input id="historyQuery" type="search" value="${esc(historyState.q)}" placeholder="${settings.lang==='en'?'Search product, person, amount, record ID…':'ఉత్పత్తి, వ్యక్తి, మొత్తం, రికార్డు ID…'}" oninput="window.__historySearch(this.value)"></label>
  <label>${settings.lang==='en'?'Type':'రకం'}<select onchange="window.__historySet('type',this.value)">${opt('all','All types',historyState.type)}${types.map(t=>opt(t,friendlyKindLabel(t),historyState.type)).join('')}</select></label>
  <label>${settings.lang==='en'?'Person':'వ్యక్తి'}<select onchange="window.__historySet('person',this.value)">${opt('all','All people',historyState.person)}${[...people.entries()].map(([v,l])=>opt(v,l,historyState.person)).join('')}</select></label>
  <label>${settings.lang==='en'?'Recorded by':'నమోదు చేసినవారు'}<select onchange="window.__historySet('creator',this.value)">${opt('all','Everyone',historyState.creator)}${creators.map(([v,l])=>opt(v,l,historyState.creator)).join('')}</select></label>
  <label>${T('status')}<select onchange="window.__historySet('status',this.value)">${opt('all','All statuses',historyState.status)}${statuses.map(st=>opt(st,st,historyState.status)).join('')}</select></label>
  <label>${settings.lang==='en'?'From':'నుండి'}<input type="date" value="${esc(historyState.from)}" onchange="window.__historySet('from',this.value)"></label>
  <label>${settings.lang==='en'?'To':'వరకు'}<input type="date" value="${esc(historyState.to)}" onchange="window.__historySet('to',this.value)"></label>
  <button class="btn secondary" onclick="window.__historyClear()">${settings.lang==='en'?'Clear filters':'ఫిల్టర్లు తొలగించు'}</button>
 </div>
 <div class="history-meta muted">${visible.length} of ${filtered.length} entries shown · Business date is shown separately from the time the entry was recorded.</div>
 ${groups.length?groups.map(g=>`<section class="timeline-day history-day"><h2>${esc(fmtDayLabel(g.date))}</h2><div class="timeline-list">${g.list.map(ev=>timelineEventHTML(ev)).join('')}</div></section>`).join(''):`<div class="card empty"><div class="icon">📭</div><h3>${settings.lang==='en'?'No history entries match':'సరిపోయే చరిత్ర లేదు'}</h3><p class="muted">${settings.lang==='en'?'Try clearing filters or searching another date, person or record.':'ఫిల్టర్లు తొలగించి మరో తేదీ, వ్యక్తి లేదా రికార్డును వెతకండి.'}</p><button class="btn secondary" onclick="window.__historyClear()">${settings.lang==='en'?'Clear filters':'ఫిల్టర్లు తొలగించు'}</button></div>`}
 ${filtered.length>visible.length?`<div class="load-more-row"><button class="btn secondary" onclick="window.__historyMore()">${settings.lang==='en'?'Load more history':'మరింత చరిత్ర చూపించు'} (${visible.length}/${filtered.length})</button></div>`:''}`;
}
window.__historySet=(key,value)=>{historyState[key]=value;historyState.limit=50;navigate('history',{preserveScroll:true});};
window.__historySearch=q=>{historyState.q=q;historyState.limit=50;const pos=$('#historyQuery')?.selectionStart;navigate('history',{preserveScroll:true});const input=$('#historyQuery');if(input){input.focus();try{input.setSelectionRange(pos,pos);}catch{}}};
window.__historyMore=()=>{historyState.limit+=50;navigate('history',{preserveScroll:true});};
window.__historyClear=()=>{historyState={q:'',type:'all',creator:'all',status:'all',person:'all',from:'',to:'',limit:50};navigate('history');};
function viewActivityCenter(){return viewHistory();}
window.__openActivity=(module)=>{
 const map={purchases:'purchases',orders:'orders',payments:'accounts',expenses:'accounts',reminders:'reminders',deliveries:'deliveries',customers:'customers',vendors:'vendors',products:'products',accounts:'accounts',profiles:'admin',settings:'settings',inventory:'inventory',activityCenter:'history',activity:'history'};
 window.__closeModal();window.__nav(map[module]||'history');
};
function focusedPartyRows(kind){
 const parties=(kind==='vendor'?db.vendors:db.customers).map(p=>{const b=kind==='vendor'?vendorBalance(db,p.id):customerBalance(db,p.id);return {kind,party:p,balance:b};}).filter(x=>Math.abs(Number(x.balance.balance||0))>0.005).sort((a,b)=>Math.abs(b.balance.balance)-Math.abs(a.balance.balance));
 return parties;
}
function focusedData(){
 const today=todayStr();const all=buildHistoryEvents();const financial=all.filter(e=>!['activity','inventoryMovement'].includes(e.kind));
 const kind=resultState.kind;
 if(kind==='todayPayments')return {mode:'events',events:financial.filter(e=>['payment','refund'].includes(e.kind)&&e.businessDate===today)};
 if(kind==='todayOrders')return {mode:'events',events:financial.filter(e=>e.kind==='order'&&e.businessDate===today)};
 if(kind==='todayPurchases')return {mode:'events',events:financial.filter(e=>e.kind==='purchase'&&e.businessDate===today)};
 if(kind==='todayExpenses')return {mode:'events',events:financial.filter(e=>e.kind==='expense'&&e.businessDate===today)};
 if(kind==='upcomingDeliveries')return {mode:'events',events:financial.filter(e=>['delivery','partialDelivery'].includes(e.kind)&&e.businessDate>=today&&!['delivered','cancelled'].includes(String(e.status||'')))};
 if(kind==='personPayments')return {mode:'events',events:financial.filter(e=>['payment','refund'].includes(e.kind)&&e.personKind===resultState.personKind&&e.personId===resultState.personId)};
 if(kind==='personHistory')return {mode:'events',events:financial.filter(e=>e.personKind===resultState.personKind&&e.personId===resultState.personId)};
 if(kind==='outstanding')return {mode:'outstanding',vendors:focusedPartyRows('vendor'),customers:focusedPartyRows('customer')};
 if(kind==='lowStock'){const products=db.products.map(p=>({product:p,stock:getStock(db,p.id)})).filter(x=>x.stock.available<100).sort((a,b)=>a.stock.available-b.stock.available);return {mode:'lowStock',products};}
 return {mode:'events',events:financial.filter(e=>e.businessDate===today)};
}
function viewFocusedResults(){
 const data=focusedData();const back=resultState.returnRoute||'dashboard';
 const title=resultState.title||'Results';const subtitle=resultState.subtitle||'';
 const q=resultState.q.trim().toLowerCase();
 let body='';
 if(data.mode==='events'){
  const filtered=data.events.filter(e=>(!q||e.search.includes(q))&&(resultState.type==='all'||e.kind===resultState.type)&&(resultState.status==='all'||String(e.status||'')===resultState.status));
  const visible=filtered.slice(0,resultState.limit);const groups=groupEventsByDate(visible);
  const types=[...new Set(filtered.map(e=>e.kind))].sort();const statuses=[...new Set(filtered.map(e=>e.status).filter(Boolean))].sort();
  const opt=(v,l,cur)=>`<option value="${esc(v)}" ${String(cur)===String(v)?'selected':''}>${esc(l)}</option>`;
  body=`<div class="card result-filters"><label>${T('search')}<input id="focusedQuery" type="search" value="${esc(resultState.q)}" placeholder="${settings.lang==='en'?'Search these results':'ఈ ఫలితాల్లో వెతకండి'}" oninput="window.__focusedSearch(this.value)"></label><label>${settings.lang==='en'?'Type':'రకం'}<select onchange="window.__focusedSet('type',this.value)">${opt('all','All types',resultState.type)}${types.map(t=>opt(t,friendlyKindLabel(t),resultState.type)).join('')}</select></label><label>${T('status')}<select onchange="window.__focusedSet('status',this.value)">${opt('all','All statuses',resultState.status)}${statuses.map(st=>opt(st,st,resultState.status)).join('')}</select></label></div><div class="history-meta muted">${visible.length} of ${filtered.length} shown</div>${groups.length?groups.map(g=>`<section class="timeline-day"><h2>${esc(fmtDayLabel(g.date))}</h2><div class="timeline-list">${g.list.map(ev=>timelineEventHTML(ev)).join('')}</div></section>`).join(''):`<div class="card empty"><div class="icon">📭</div><h3>${settings.lang==='en'?'No matching records':'సరిపోయే రికార్డులు లేవు'}</h3><p class="muted">${settings.lang==='en'?'Nothing matches this focused request yet.':'ఈ అభ్యర్థనకు ఇంకా రికార్డులు లేవు.'}</p></div>`}${filtered.length>visible.length?`<div class="load-more-row"><button class="btn secondary" onclick="window.__focusedMore()">${settings.lang==='en'?'Load more':'మరింత చూపించు'} (${visible.length}/${filtered.length})</button></div>`:''}`;
 }else if(data.mode==='outstanding'){
  const rows=[...data.vendors.map(x=>({...x,direction:'Payable to vendor'})),...data.customers.map(x=>({...x,direction:'Receivable from customer'}))].filter(x=>!q||[x.party.name,x.party.village,x.party.phone].filter(Boolean).join(' ').toLowerCase().includes(q)).sort((a,b)=>Math.abs(b.balance.balance)-Math.abs(a.balance.balance));
  body=rows.length?`<div class="card">${rows.map(x=>`<div class="widget-row"><span><b data-user-content>${esc(x.party.name)}</b><small>${x.kind==='vendor'?'🚚 Vendor':'👥 Customer'} · ${esc(x.party.village||'')} · ${esc(x.direction)} · Total ${fmtINR(x.kind==='vendor'?x.balance.purchased:x.balance.ordered)} · Paid ${fmtINR(x.balance.paid||0)}</small></span><span class="flex"><b>${fmtINR(x.balance.balance)}</b><button class="btn small secondary" onclick="window.__view${x.kind==='vendor'?'Vendor':'Customer'}('${esc(x.party.id)}')">${T('view')}</button></span></div>`).join('')}</div>`:`<div class="card empty"><div class="icon">✅</div><h3>${settings.lang==='en'?'No outstanding balances':'బకాయిలు లేవు'}</h3><p class="muted">${settings.lang==='en'?'All vendor/customer balances are settled in the loaded records.':'లోడ్ అయిన రికార్డుల్లో అన్ని బ్యాలెన్స్‌లు పరిష్కారమయ్యాయి.'}</p></div>`;
 }else if(data.mode==='lowStock'){
  const rows=data.products.filter(x=>!q||[x.product.name,x.product.nameTe,x.product.category].filter(Boolean).join(' ').toLowerCase().includes(q));
  body=rows.length?`<div class="card">${rows.map(x=>`<div class="widget-row"><span><b data-user-content>${esc(x.product.name)}</b><small>${esc(x.product.category||'')} · Available ${x.stock.available} kg · Reserved ${x.stock.reserved} kg · Total ${x.stock.total} kg</small></span><span class="flex"><button class="btn small secondary" onclick="window.__editProduct('${esc(x.product.id)}')">${T('edit')}</button><button class="btn small secondary" onclick="window.__nav('inventory')">${T('inventory')}</button></span></div>`).join('')}</div>`:`<div class="card empty"><div class="icon">✅</div><h3>${settings.lang==='en'?'No low stock':'తక్కువ స్టాక్ లేదు'}</h3><p class="muted">${settings.lang==='en'?'All products have at least 100 kg available.':'అన్ని ఉత్పత్తులకు కనీసం 100 kg అందుబాటులో ఉంది.'}</p></div>`;
 }
 return `<section class="focused-results"><div class="result-topbar"><button class="btn secondary" onclick="window.__nav('${esc(back)}')">← ${settings.lang==='en'?'Back':'వెనుకకు'}</button><button class="btn secondary" onclick="window.__nav('dashboard')">${settings.lang==='en'?'Close':'మూసివేయి'}</button></div><div class="page-head"><div><h1>${esc(title)}</h1><div class="muted">${esc(subtitle)}</div></div></div>${body}</section>`;
}
window.__focusedSet=(key,value)=>{resultState[key]=value;resultState.limit=80;navigate('results',{preserveScroll:true});};
window.__focusedSearch=q=>{resultState.q=q;const pos=$('#focusedQuery')?.selectionStart;navigate('results',{preserveScroll:true});const input=$('#focusedQuery');if(input){input.focus();try{input.setSelectionRange(pos,pos);}catch{}}};
window.__focusedMore=()=>{resultState.limit+=80;navigate('results',{preserveScroll:true});};
window.__openFocused=(kind,title,subtitle,extra={})=>{if(route!=='results')resultState.returnRoute=route||'dashboard';Object.assign(resultState,{kind,title:title||'',subtitle:subtitle||'',q:'',type:'all',status:'all',limit:80,personKind:null,personId:null,...extra});if(!resultState.returnRoute)resultState.returnRoute='dashboard';navigate('results');window.scrollTo(0,0);};
function contactsDirectoryEntries(){
 const dir=integrations?.directory?.()||{contacts:[],links:[],status:null};
 const contacts=dir.contacts||[],links=dir.links||[];
 const linkByParty=new Map(links.map(l=>[l.party_type+':'+l.party_id,l]));
 const contactById=new Map(contacts.map(c=>[c.id,c]));
 const linkedContactIds=new Set(links.map(l=>l.contact_id));
 const entries=[];
 for(const kind of ['vendor','customer']){
  for(const p of (kind==='vendor'?db.vendors:db.customers)){
   const link=linkByParty.get(kind+':'+p.id);const contact=link?contactById.get(link.contact_id):null;
   const phones=[...new Set([link?.phone||'',p.phone||'',...(contact?.phones||[])].filter(Boolean))];
   entries.push({key:kind+':'+p.id,kind:'party',partyKind:kind,party:p,contact:contact||null,link:link||null,displayName:contact?.name||p.name,businessName:p.name,phones,location:p.village||'',linked:!!link,synced:!!contact,search:[contact?.name||'',p.name,p.village||'',p.phone||'',phones.join(' ')].join(' ').toLowerCase()});
  }
 }
 for(const c of contacts){
  if(linkedContactIds.has(c.id))continue;
  entries.push({key:'contact:'+c.id,kind:'synced',partyKind:null,party:null,contact:c,link:null,displayName:c.name,businessName:'',phones:c.phones||[],location:'',linked:false,synced:true,search:[c.name,(c.phones||[]).join(' ')].join(' ').toLowerCase()});
 }
 entries.sort((a,b)=>String(a.displayName||'').localeCompare(String(b.displayName||''),localeTag(),{sensitivity:'base'}));
 return {entries,status:dir.status||integrations?.syncStatus?.()||{status:'never'},contacts,links};
}
function phoneDigits(v){return String(v||'').replace(/\D/g,'');}
function phonesMatch(a,b){const x=phoneDigits(a),y=phoneDigits(b);if(x.length<10||y.length<10)return false;return x.endsWith(y.slice(-10))||y.endsWith(x.slice(-10));}
function viewContactsPage(){
 const {entries,status}=contactsDirectoryEntries();
 const q=contactsState.q.trim().toLowerCase();
 const filtered=entries.filter(e=>{
  const cat=contactsState.filter;
  const catOk=cat==='all'||(cat==='linked'&&e.linked)||(cat==='unlinked'&&!e.linked)||(cat==='synced'&&e.synced)||(cat==='app'&&e.kind==='party');
  return catOk&&(!q||e.search.includes(q));
 });
 const visible=filtered.slice(0,contactsState.limit);
 const statusLabel={never:'Not synced from this phone yet',syncing:'Syncing…',synced:'Synced',error:'Sync needs attention'}[status.status]||status.status||'Not synced';
 const lastSync=status.lastSyncAt?fmtDateTime(status.lastSyncAt):'—';
 const badges=e=>[e.synced?(settings.lang==='en'?'Synced phone contact':'సమకాలీకరించిన ఫోన్ పరిచయం'):'',e.kind==='party'?(settings.lang==='en'?'App contact':'యాప్ పరిచయం'):'',e.linked?(settings.lang==='en'?'Linked to business':'వ్యాపారంతో అనుసంధానం'):(settings.lang==='en'?'Unlinked':'అనుసంధానం లేదు')].filter(Boolean);
 return `${pageHead(T('contacts'),settings.lang==='en'?'Synced phone contacts, app contacts and business links in one alphabetical directory.':'సమకాలీకరించిన ఫోన్ పరిచయాలు, యాప్ పరిచయాలు మరియు వ్యాపార అనుసంధానాలు ఒకే జాబితాలో.',`<button class="btn" onclick="window.__syncContactsNow()">${settings.lang==='en'?'Sync contacts from this phone':'ఈ ఫోన్ నుండి పరిచయాలు సమకాలీకరించు'}</button><button class="btn secondary" onclick="window.__manualContact()">+ ${settings.lang==='en'?'Type contact':'పరిచయం టైప్ చేయండి'}</button><button class="btn secondary" onclick="window.__integrationReload()">${T('refresh')||'Refresh'}</button><button class="btn secondary" onclick="window.__contactsExport()">${settings.lang==='en'?'Excel table':'Excel పట్టిక'}</button>`)}
 <div class="card contacts-sync-card">
  <div class="spread"><h2>${settings.lang==='en'?'This phone’s contacts sync':'ఈ ఫోన్ పరిచయాల సమకాలీకరణ'}</h2><span class="badge ${status.status==='synced'?'green':status.status==='error'?'red':status.status==='syncing'?'orange':'gray'}">${esc(statusLabel)}</span></div>
  <p class="muted">${settings.lang==='en'?'Connecting a device does not upload its address book. Only when you tap “Sync contacts from this phone” and allow permission does this phone import permitted contacts with usable phone numbers for the authorized shop. Phone contacts are never edited.':'పరికరం అనుసంధానించడం వల్ల దాని అడ్రస్ బుక్ అప్‌లోడ్ కాదు. మీరు “ఈ ఫోన్ నుండి పరిచయాలు సమకాలీకరించు” నొక్కి అనుమతి ఇచ్చినప్పుడు మాత్రమే ఉపయోగపడే ఫోన్ నంబర్లు ఉన్న అనుమతించిన పరిచయాలు షాప్‌కు దిగుమతవుతాయి. ఫోన్ పరిచయాలు మార్చబడవు.'}</p>
  <div class="sync-status-grid"><span>${settings.lang==='en'?'Permission':'అనుమతి'}<b>${esc(status.permission||'unknown')}</b></span><span>${settings.lang==='en'?'Last sync':'చివరి సమకాలీకరణ'}<b>${esc(lastSync)}</b></span><span>${settings.lang==='en'?'Contacts in last import':'చివరి దిగుమతిలో పరిచయాలు'}<b>${esc(String(status.count||0))}</b></span><span>${settings.lang==='en'?'Source device':'మూల పరికరం'}<b>${esc(status.sourceDeviceName||status.sourceDeviceId||'—')}</b></span></div>
  ${status.error?`<p class="error">${esc(status.error)}</p>`:''}
  ${cloud?.session?'':'<p class="muted">Connect an authorized shop first; the sync button will ask for that before importing.</p>'}
 </div>
 <div class="card">
  <label>${T('search')}<input id="contact_query" type="search" value="${esc(contactsState.q)}" placeholder="${settings.lang==='en'?'Search name, phone or village':'పేరు, ఫోన్ లేదా గ్రామం వెతకండి'}" oninput="window.__contactsSearch(this.value)"></label>
  <label>${settings.lang==='en'?'Show':'చూపించు'}<select onchange="window.__contactsFilter(this.value)">${['all','linked','unlinked','synced','app'].map(v=>`<option value="${v}" ${contactsState.filter===v?'selected':''}>${{all:'All contacts',linked:'Linked to business',unlinked:'Unlinked',synced:'Synced phone contacts',app:'App contacts'}[v]}</option>`).join('')}</select></label>
  <div class="history-meta muted">${visible.length} of ${filtered.length} shown · ${entries.length} total directory entries</div>
  <div class="contacts-list">
  ${visible.length?visible.map(e=>`<div class="contact-directory-row"><div class="profile-avatar small">${esc(String(e.displayName||'W').slice(0,1).toUpperCase())}</div><div class="contact-main"><b data-user-content>${esc(e.displayName)}</b><small>${e.businessName&&e.businessName!==e.displayName?esc(e.businessName)+' · ':''}${e.phones.length?esc(e.phones.join(', ')):'No phone number'}${e.location?` · ${esc(e.location)}`:''}${e.partyKind?` · ${e.partyKind}`:''}</small><span class="badge-row">${badges(e).map(b=>`<span class="badge">${esc(b)}</span>`).join('')}</span></div><button class="btn small secondary" onclick="${e.kind==='party'?`window.__view${e.partyKind==='vendor'?'Vendor':'Customer'}('${esc(e.party.id)}')`:`window.__openSyncContact('${esc(e.contact.id)}')`}">${T('view')}</button></div>`).join(''):`<div class="empty subtle-empty"><div class="icon">📭</div><p>${settings.lang==='en'?'No contacts match. Sync this phone or type a contact to add one.':'సరిపోయే పరిచయాలు లేవు. ఈ ఫోన్‌ను సమకాలీకరించండి లేదా పరిచయాన్ని టైప్ చేయండి.'}</p></div>`}
  </div>
  ${filtered.length>visible.length?`<div class="load-more-row"><button class="btn secondary" onclick="window.__contactsMore()">${settings.lang==='en'?'Load more contacts':'మరిన్ని పరిచయాలు చూపించు'} (${visible.length}/${filtered.length})</button></div>`:''}
 </div>`;
}
window.__contactsSearch=q=>{contactsState.q=q;contactsState.limit=50;const pos=$('#contact_query')?.selectionStart;navigate('contacts',{preserveScroll:true});const input=$('#contact_query');if(input){input.focus();try{input.setSelectionRange(pos,pos);}catch{}}};
window.__contactsFilter=v=>{contactsState.filter=v;contactsState.limit=50;navigate('contacts',{preserveScroll:true});};
window.__contactsMore=()=>{contactsState.limit+=50;navigate('contacts',{preserveScroll:true});};
window.__openSyncContact=async(id)=>{
 const dir=integrations?.directory?.()||{contacts:[],links:[]};const contact=(dir.contacts||[]).find(c=>c.id===id);if(!contact)return toast('Contact not found — refresh contacts.');
 const links=(dir.links||[]).filter(l=>l.contact_id===id);
 if(links.length===1){const l=links[0];window[l.party_type==='vendor'?'__viewVendor':'__viewCustomer'](l.party_id);return;}
 if(links.length>1){openModal(`<h2>${esc(contact.name)}</h2><p class="muted">${settings.lang==='en'?'This synced contact is linked to more than one business record. Choose one — ledgers are never merged.':'ఈ పరిచయం ఒకటి కంటే ఎక్కువ వ్యాపార రికార్డులతో అనుసంధానించబడింది. ఒకదాన్ని ఎంచుకోండి — ఖాతాలు కలపబడవు.'}</p>${links.map(l=>{const p=(l.party_type==='vendor'?db.vendors:db.customers).find(x=>x.id===l.party_id);return `<button class="btn block secondary" onclick="window.__view${l.party_type==='vendor'?'Vendor':'Customer'}('${esc(l.party_id)}')">${esc(p?.name||l.party_id)} · ${esc(l.party_type)} · ${esc(l.phone||'')}</button>`;}).join('')}`);return;}
 const source=[contact.sourceDeviceName||contact.source_device_name||'',contact.sourcePlatform||contact.source_platform||'',contact.syncedAt||contact.synced_at||contact.updated_at||contact.created_at||''].filter(Boolean).join(' · ');
 const matches=[];
 for(const kind of ['vendor','customer'])for(const p of (kind==='vendor'?db.vendors:db.customers)){if((contact.phones||[]).some(ph=>phonesMatch(ph,p.phone)))matches.push({kind,party:p});}
 openModal(`<div class="modal-head"><h2 data-user-content>${esc(contact.name)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
 <p class="muted">${esc((contact.phones||[]).join(', ')||'No phone number')}${source?` · ${settings.lang==='en'?'Imported':'దిగుమతి'}: ${esc(source)}`:''}</p>
 <div class="card empty subtle-empty"><div class="icon">☎</div><h3>${settings.lang==='en'?'Not linked to a business record yet':'ఇంకా వ్యాపార రికార్డుతో అనుసంధానం లేదు'}</h3><p class="muted">${settings.lang==='en'?'There is no transaction history for this phone contact until you link it to a vendor or customer. Nothing has been merged.':'మీరు దీన్ని విక్రేత లేదా కస్టమర్‌తో అనుసంధానించే వరకు ఈ ఫోన్ పరిచయానికి లావాదేవీల చరిత్ర ఉండదు. ఏదీ కలపబడలేదు.'}</p></div>
 ${matches.length?`<h3>${settings.lang==='en'?'Same phone number in app contacts':'యాప్ పరిచయాలలో ఇదే ఫోన్ నంబర్'}</h3>${matches.map(m=>`<div class="spread" style="padding:8px 0;border-bottom:1px solid var(--line)"><span><b data-user-content>${esc(m.party.name)}</b><small>${esc(m.party.village||'')} · ${esc(m.kind)}</small></span><span class="flex"><button class="btn small secondary" onclick="window.__view${m.kind==='vendor'?'Vendor':'Customer'}('${esc(m.party.id)}')">Open</button><button class="btn small" onclick="window.__linkParty('${m.kind}','${esc(m.party.id)}')">Link</button></span></div>`).join('')}`:`<p class="muted">${settings.lang==='en'?'No app contact uses this exact phone number. Create the vendor/customer first, then link — similar names are never auto-merged.':'ఈ ఖచ్చితమైన ఫోన్ నంబర్ ఏ యాప్ పరిచయంలోనూ లేదు. ముందు విక్రేత/కస్టమర్‌ను సృష్టించి, ఆపై అనుసంధానించండి — పోలిక పేర్లు ఆటోగా కలపబడవు.'}</p>`}`);
};
function safeNavLayout(v){try{return v?validateNavLayout(structuredClone(v)):structuredClone(DEFAULT_NAV_LAYOUT);}catch{return structuredClone(DEFAULT_NAV_LAYOUT);}}
function effectiveNavLayout(){const personal=settings.profiles?.[currentOwner?.id]?.navLayout;if(personal)return safeNavLayout(personal);if(db.navDefaults)return safeNavLayout(db.navDefaults);return structuredClone(DEFAULT_NAV_LAYOUT);}
function navLabelFor(id){const map={dashboard:T('dashboard'),home:word('home',settings.lang),trade:word('trade',settings.lang),accounts:T('accounts'),money:word('money',settings.lang),organize:word('organize',settings.lang),connect:word('connect',settings.lang),history:settings.lang==='en'?'History':'చరిత్ర',contacts:T('contacts'),assistant:T('assistant'),settings:T('settings'),admin:T('admin'),more:word('more',settings.lang),schedule:T('scheduleCenter'),drafts:T('incompleteDrafts'),people:T('peopleLedgers'),activityCenter:settings.lang==='en'?'History':'చరిత్ర'};if(map[id])return map[id];const n=NAV.find(x=>x.id===id);return n?(settings.lang==='en'?n.en:n.te):id;}
function viewPeople(){
 return `${pageHead(T('peopleLedgers'),'Search customers and vendors together. Ledgers stay separate — similar names are never merged.',commandCTA(settings.lang))}
 <div class="card"><label>${T('search')}<input id="peopleSearch" type="search" placeholder="Name or village…"></label><div id="peopleResults">${peopleRows('')}</div></div>`;
}
function peopleRows(q){
 const needle=String(q||'').toLocaleLowerCase();
 const hit=p=>!needle||[p.name,p.nameTe,p.village,p.phone].filter(Boolean).join(' ').toLocaleLowerCase().includes(needle);
 const vend=db.vendors.filter(hit).map(v=>`<div class="widget-row"><span>${esc(v.name)}<small>${T('vendor')} · ${esc(v.village||'')} · ${esc(v.phone||'')} · Outstanding ${fmtINR(vendorBalance(db,v.id).balance)}</small></span><span class="flex"><button class="btn small secondary" onclick="window.__viewVendor('${v.id}')">${T('view')}</button><button class="btn small secondary" onclick="window.__downloadReport('vendor','${v.id}')">${T('download')}</button></span></div>`).join('');
 const cust=db.customers.filter(hit).map(c=>`<div class="widget-row"><span>${esc(c.name)}<small>${T('customer')} · ${esc(c.village||'')} · ${esc(c.phone||'')} · Outstanding ${fmtINR(customerBalance(db,c.id).balance)}</small></span><span class="flex"><button class="btn small secondary" onclick="window.__viewCustomer('${c.id}')">${T('view')}</button><button class="btn small secondary" onclick="window.__downloadReport('customer','${c.id}')">${T('download')}</button></span></div>`).join('');
 return (vend||cust)?vend+cust:`<p class="muted">${T('noData')}</p>`;
}
window.__openOrder=(id)=>{
 const o=db.orders.find(x=>x.id===id);if(!o)return toast('Order not found');
 const done=deliveredQty(db,id),remaining=Math.max(0,Number(o.quantity)-done);
 const history=(db.partialDeliveries||[]).filter(x=>x.orderId===id);
 openModal(`<div class="modal-head"><h2>Order ${esc(o.id)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
 <div class="confirm-card">
  <div class="confirm-row"><span>${T('customer')}</span><b><button class="btn small secondary" onclick="window.__viewCustomer('${o.customerId}')">${esc(custName(o.customerId))} · ${esc(db.customers.find(c=>c.id===o.customerId)?.village||'')}</button></b></div>
  <div class="confirm-row"><span>${T('product')}</span><b>${esc(prodName(o.productId))}</b></div>
  <div class="confirm-row"><span>${T('quantity')}</span><b>${o.quantity} ${esc(o.unit||'kg')}</b></div>
  <div class="confirm-row"><span>${T('rate')}</span><b>${fmtINR(o.rate)}/${esc(o.unit||'kg')}</b></div>
  <div class="confirm-row"><span>${T('total')}</span><b>${fmtINR(o.totalAmount)}</b></div>
  <div class="confirm-row"><span>Paid</span><b>${fmtINR(o.paidAmount||0)}</b></div>
  <div class="confirm-row"><span>Delivery date</span><b>${esc(o.deliveryDate||o.date)}</b></div>
  <div class="confirm-row"><span>Status</span><b>${statusBadge(o.status)}</b></div>
  <div class="confirm-row"><span>Delivered so far</span><b>${done} kg · Remaining ${remaining} kg</b></div>
  ${history.length?`<p class="muted">Partial deliveries: ${history.map(h=>`${h.quantity}kg (${esc(h.at||'')})`).join(', ')}</p>`:''}
 </div>
 ${remaining>0&&!['delivered','cancelled'].includes(o.status)?`<label>Delivered quantity now (kg)<input id="pd_qty" type="number" min="0" step="any" value="${remaining}"></label>
 <div class="flex" style="margin-top:10px;flex-wrap:wrap"><button class="btn green" onclick="window.__markOrderDelivered('${o.id}')">Mark as Delivered</button><button class="btn secondary" onclick="window.__partialDelivery('${o.id}')">Record partial delivery</button></div>`:''}
 <div class="flex" style="margin-top:10px"><button class="btn secondary" onclick="window.__closeModal();window.__nav('orders')">All orders</button><button class="btn secondary" onclick="window.__closeModal();window.__nav('deliveries')">Deliveries</button></div>`);
};
window.__markOrderDelivered=(id)=>{closeModal();changeOrderStatus(db,id,'delivered',currentOwner.id);saveAll();toast(T('saved'));navigate(route);};
window.__partialDelivery=(id)=>{const q=Number(document.querySelector('#pd_qty')?.value);closeModal();if(!(q>0))return toast('Enter delivered kg');recordPartialDelivery(db,id,q,currentOwner.id);saveAll();toast(T('saved'));navigate(route);};
function viewAssistant(){
 const lang=settings.lang;
 return `${pageHead(word('enter',lang),'',`<button class="btn secondary" onclick="window.__commandAIHelp()">${T('aiSettings')}</button>`)}<section class="card command-composer"><div class="command-intro"><span class="command-mark">${icon('enter')}</span><div><span class="eyebrow">${lang==='en'?'KEYBOARD FIRST':'మొదట కీబోర్డ్'}</span><h2>${lang==='en'?'Tell us what you need.':'మీకు ఏమి కావాలి?'}</h2></div></div><label for="chatInput">${word('keyboardHint',lang)}</label><textarea id="chatInput" rows="4" inputmode="text" enterkeyhint="send" autocomplete="off" autocapitalize="sentences" spellcheck="true" aria-describedby="commandKeyboardHelp" placeholder="${lang==='en'?'konugolu · village · name · boxes · kg · rate':'కొనుగోలు · గ్రామం · పేరు · బాక్సులు · కిలోలు · ధర'}">${esc(commandInputText())}</textarea><button class="btn block" id="interpretCommand" onclick="window.__sendChat()">${word('interpret',lang)} →</button><p class="muted" id="commandKeyboardHelp">${word('keyboardLimits',lang)}</p><div class="command-options"><button class="btn secondary" onclick="window.__resumeCommand()">${word('resume',lang)}</button><details><summary>${word('optionalVoice',lang)}</summary><label>${lang==='en'?'App voice language':'యాప్ వాయిస్ భాష'}<select id="voiceLocaleSel" onchange="try{localStorage.setItem('wholesale_voice_locale',this.value)}catch{}"><option value="auto">${lang==='en'?'Auto (Telugu + English)':'ఆటో (తెలుగు + ఇంగ్లీష్)'}</option><option value="te-IN" ${localStorage.getItem('wholesale_voice_locale')==='te-IN'?'selected':''}>తెలుగు (te-IN)${localStorage.getItem('wholesale_voice_locale')==='te-IN'?' · ✓ Default':''}</option><option value="en-IN" ${localStorage.getItem('wholesale_voice_locale')==='en-IN'?'selected':''}>English (en-IN)</option></select></label><button class="btn secondary" onclick="window.__saveTeluguDefault()">✔ ${lang==='en'?'Save Telugu as default mic language':'తెలుగును డిఫాల్ట్ మైక్ భాషగా సేవ్ చేయండి'}</button><p class="muted">${lang==='en'?'Auto uses Telugu recognition for mixed Telugu-English shop speech. Choosing తెలుగు (te-IN) uses cloud recognition over the internet — your recording is sent only when you press the mic and Stop. This dedicated microphone is separate from your keyboard microphone.':'ఆటో తెలుగు-ఇంగ్లీష్ కలిసిన మాటలకు తెలుగు గుర్తింపు వాడుతుంది. తెలుగు (te-IN) ఎంచుకుంటే ఇంటర్నెట్ ద్వారా క్లౌడ్ గుర్తింపు వాడుతుంది — మీరు మైక్ నొక్కి Stop చేసినప్పుడు మాత్రమే రికార్డింగ్ పంపుతుంది. ఈ మైక్ కీబోర్డ్ మైక్‌కు వేరు.'}</p><p>${lang==='en'?'Windows: press Win+H in the field for OS dictation. If native dictation is unavailable, the existing app speech fallback can be used on supported devices.':'Windows: ఫీల్డ్‌లో Win+H నొక్కండి. డిక్టేషన్ లేనప్పుడు మద్దతున్న పరికరాల్లో యాప్ వాయిస్ వాడవచ్చు.'}</p><button class="btn secondary big-mic" id="bigMicBtn" onclick="window.__startVoice()" ${voiceFeatureEnabled()?"":"disabled title=\"Voice features are OFF in Settings\""}>${word('optionalVoice',lang)}</button><p>${lang==='en'?'App voice needs supported device speech. Pause, then press Stop.':'యాప్ మైక్‌కు పరికర మద్దతు అవసరం. పూర్తయ్యాక ఆపు నొక్కండి.'}</p>${voiceFeatureEnabled()?'':`<p class="muted">${lang==='en'?'Voice features are OFF. Typing still works. Turn them on in Settings → Application Preferences. This does not control your keyboard microphone.':'వాయిస్ ఫీచర్లు ఆఫ్‌లో ఉన్నాయి. టైపింగ్ పనిచేస్తుంది. సెట్టింగ్స్ → యాప్ ప్రాధాన్యతల్లో ఆన్ చేయండి. ఇది మీ కీబోర్డ్ మైక్‌ను నియంత్రించదు.'}</p>`}</details></div></section><div class="chat-wrap" id="chatWrap" aria-live="polite" aria-relevant="additions text">${chatHistory.map(m=>`<div class="chat-msg ${m.role}"><span data-user-content>${esc(m.text)}</span></div>`).join('')}</div><div id="confirmArea" aria-live="polite"></div>`;
}
let voiceActive=false,voiceRun=0,voiceText='',voiceField=null,voiceFailed=false,sayAgainBase='';
function voiceState(active){voiceActive=active;$('#voiceBarStop').textContent=T('stopBriefingShort');voiceCancel.textContent=T('cancel');const big=$('#bigMicBtn');if(big)big.textContent=active?'■ '+T('stopBriefingShort'):word('optionalVoice',settings.lang);const b=$('#navMic');if(b){b.dataset.listening=String(active);b.setAttribute('aria-label',active?'Stop listening':T('voice'));b.setAttribute('aria-pressed',String(active));b.querySelector('span').textContent=active?'■':'🎤';}$('#voiceBar').classList.toggle('hidden',!active);}
window.__cancelVoice=()=>{voiceRun++;try{rec?.cancel?.();}catch{}rec=null;voiceState(false);orbHide();};
window.__setVoiceFeatureEnabled=(on)=>{setVoiceFeatureGate(!!on);if(!on){try{window.__cancelVoice?.();}catch{}stopSpeak();}const big=$('#bigMicBtn');if(big){big.disabled=!on;if(!on)big.textContent=word('optionalVoice',settings.lang);}const navMic=$('#navMic');if(navMic){navMic.disabled=!on;}};
window.__stopVoice=async()=>{
 if(!voiceActive)return;const text=voiceText,field=voiceField,failed=voiceFailed,run=voiceRun,owner=currentOwner?.id;
 voiceState(false);let finalText='';
 try{finalText=await rec?.stop();}catch{}
 if(run!==voiceRun||owner!==currentOwner?.id)return;
 let transcript=typeof finalText==='string'?finalText:(voiceText||text);voiceRun++;rec=null;if(sayAgainBase){transcript=(sayAgainBase.replace(/\s+$/,'')+' '+transcript.trim()).replace(/\s+/g,' ').trim();sayAgainBase='';}
 if(!transcript.trim())return toast('No speech captured. Try again or type. / మాటలు గుర్తించలేదు.');
 if(field){const f=document.getElementById(field);if(f){f.value=transcript;f.dispatchEvent(new Event('input',{bubbles:true}));}return;}
 if(failed||voiceFailed){const input=$('#chatInput');if(input)input.value=transcript;return;}
 void handleUserText(transcript);
};
window.__startVoice=(fieldId=null)=>{
 if(!voiceFeatureEnabled())return toast(settings.lang==='en'?'Voice features are OFF in Settings. Type instead — keyboard dictation is controlled by your device keyboard.':'వాయిస్ ఫీచర్లు సెట్టింగ్స్‌లో ఆఫ్‌లో ఉన్నాయి. టైప్ చేయండి — కీబోర్డ్ డిక్టేషన్ మీ పరికర కీబోర్డ్‌తో నియంత్రించబడుతుంది.');
 if(voiceActive){window.__stopVoice();return;}if(rec)return toast('Finishing microphone capture. Please wait a moment.');const run=++voiceRun;voiceText='';voiceField=fieldId;voiceFailed=false;voiceState(true);$('#voiceBarText').textContent='Listening — pause freely, then press Stop / ఆపు';
 rec=startListening(window.__voiceLocale(),(txt)=>{if(run!==voiceRun)return;voiceText=txt;orbWordsShow(txt);$('#voiceBarText').textContent=txt||'Listening — press Stop when finished';},err=>{if(run!==voiceRun)return;voiceFailed=true;voiceState(false);orbHide();const input=$('#chatInput');if(input&&voiceText)input.value=voiceText;toast(err);},()=>{if(run===voiceRun){if(voiceFailed)rec=null;orbHide();}},status=>{if(run===voiceRun&&voiceActive){$('#voiceBarText').textContent=(voiceText?voiceText+' · ':'')+status;orbWordsShow(voiceText,status);}});
 if(!rec)voiceState(false);
};
window.__voiceLocale=()=>{const stored=localStorage.getItem('wholesale_voice_locale');if(stored==='te-IN'||stored==='en-IN')return stored;const v=document.querySelector('#voiceLocaleSel')?.value||'auto';if(v==='te-IN'||v==='en-IN')return v;return settings.lang==='en'?'en-IN':'te-IN';};
let orbInstance=null,orbLevelTimer=null;
const ORB_COLORS={corbel:['#24506e','#8fb8d8','#0d141b'],fernly:['#1d7347','#3fae6d','#0a2e1c'],liquid:['#e2502b','#ffc46b','#7a1230']};
function centerButtonMode(){try{return localStorage.getItem('wholesale_center_btn')==='command'?'command':'mic';}catch{return 'mic';}}
function orbEls(){return{root:$('#voiceOrbOverlay'),canvas:$('#voiceOrbCanvas'),words:$('#orbWords'),label:$('#orbStateLabel')};}
function orbThemeColors(){return ORB_COLORS[document.documentElement.dataset.design]||ORB_COLORS.liquid;}
function orbEnsure(){const{canvas}=orbEls();if(!canvas)return null;if(!orbInstance)orbInstance=createVoiceOrb(canvas,{size:260,colors:orbThemeColors(),state:'listening',level:.7});else orbInstance.setColors(orbThemeColors());return orbInstance;}
function orbWordsShow(txt,status=''){const o=orbEls();if(!o.root||o.root.classList.contains('hidden'))return;if(o.words)o.words.textContent=txt||status||'';if(orbInstance&&txt)orbInstance.setState('listening');}
function orbHide(){const o=orbEls();if(o.root)o.root.classList.add('hidden');if(orbLevelTimer){clearInterval(orbLevelTimer);orbLevelTimer=null;}if(orbInstance)orbInstance.setState('idle');}
function orbStartLevel(){if(orbLevelTimer)return;const t0=performance.now();orbLevelTimer=setInterval(()=>{if(!orbInstance||!voiceActive)return;const t=(performance.now()-t0)/1000;orbInstance.setLevel(Math.max(.25,Math.min(1,.62+.28*Math.sin(t*2.3)+.12*Math.sin(t*5.9+1.3))));},90);}
window.__openVoiceOrb=()=>{const o=orbEls();if(!o.root)return window.__toggleNavVoice();if(!voiceFeatureEnabled())return window.__startVoice();o.root.classList.remove('hidden');const orb=orbEnsure();if(orb)orb.setState('listening');if(o.label)o.label.textContent=ORB_LABELS.listening||'Listening';if(o.words)o.words.textContent='';orbStartLevel();window.__toggleNavVoice();};
window.__closeVoiceOrb=()=>{if(voiceActive)window.__cancelVoice();orbHide();};
window.__orbStop=async()=>{if(orbInstance)orbInstance.setState('thinking');const o=orbEls();if(o.label)o.label.textContent=ORB_LABELS.thinking||'Thinking';orbStartLevel();await window.__stopVoice();orbHide();};
window.__orbCancel=()=>{window.__cancelVoice();orbHide();};
window.__voiceField=(fieldId)=>{const o=orbEls();if(!o.root||!voiceFeatureEnabled())return window.__startVoice(fieldId);o.root.classList.remove('hidden');const orb=orbEnsure();if(orb)orb.setState('listening');if(o.label)o.label.textContent=ORB_LABELS.listening||'Listening';if(o.words)o.words.textContent='';orbStartLevel();window.__startVoice(fieldId);};
window.__setCenterBtnMode=(v)=>{try{localStorage.setItem('wholesale_center_btn',v==='command'?'command':'mic');}catch{}renderNav();};
window.__setSttEngine=(v)=>{try{localStorage.setItem('wholesale_stt_engine',v==='azure'?'azure':'google');}catch{}toast(v==='azure'?'Telugu speech engine: Azure (A/B test)':'Telugu speech engine: Google');};
window.__saveTeluguDefault=()=>{try{localStorage.setItem('wholesale_voice_locale','te-IN');}catch{}const sel=$('#voiceLocaleSel');if(sel)sel.value='te-IN';toast(settings.lang==='en'?'Telugu (te-IN) saved as your default mic language.':'తెలుగు (te-IN) మీ డిఫాల్ట్ మైక్ భాషగా సేవ్ అయింది.');};
window.__toggleNavVoice=()=>{if(voiceActive)return window.__stopVoice();const input=document.querySelector('#modalRoot textarea:not([readonly]),#modalRoot input[type=text]');if(input){if(!input.id)input.id='voiceTextField';window.__startVoice(input.id);}else{if(route!=='assistant')navigate('assistant');window.__startVoice();}};
$('#voiceBarStop')?.addEventListener('click',()=>window.__stopVoice());
const voiceCancel=document.createElement('button');voiceCancel.className='btn secondary';voiceCancel.textContent=T('cancel');voiceCancel.onclick=()=>window.__cancelVoice();$('#voiceBar').append(voiceCancel);
document.addEventListener('input',event=>{if(event.target.id==='chatInput'){try{localStorage.setItem(commandInputKey(),event.target.value);}catch{}}});
window.__openCommand=()=>{if(voiceActive||rec)window.__cancelVoice();closeModal();navigate('assistant');const input=$('#chatInput');input?.focus({preventScroll:true});};
window.__sendChat=()=>{ const input=$("#chatInput"),v=input.value.trim(); if(!v||commandBusy||pendingConfirm) return; input.value="";try{localStorage.removeItem(commandInputKey());}catch{} return handleUserText(v); };

async function handleUserText(text){
 if(commandBusy)return toast('A command is already being interpreted. Please wait.');
 if(pendingConfirm)return toast('Review, cancel or keep the current draft before starting another command.');
 commandBusy=true;const button=$('#interpretCommand');if(button){button.disabled=true;button.setAttribute('aria-busy','true');}
 try{return await interpretUserText(text);}finally{commandBusy=false;const current=$('#interpretCommand');if(current){current.disabled=false;current.removeAttribute('aria-busy');}}
}
function focusedSpecForText(text){
 const t=String(text||'').toLowerCase();const en=settings.lang==='en';
 const today=/\b(today|this morning)\b|ఈరోజు|నేడు|ఈ రోజు|eeroju|nedu/.test(t);
 const people=matchPeople(db,text);const hasAmount=/\d/.test(text);
 if(/low stock|stock takkuva|తక్కువ స్టాక్|తక్కువ స్టాకు/.test(t))return {kind:'lowStock',title:en?'Low stock':'తక్కువ స్టాక్',subtitle:en?'Products with less than 100 kg available.':'100 kg కంటే తక్కువ అందుబాటులో ఉన్న ఉత్పత్తులు.'};
 if(/outstanding|balances? due|who owes|బకాయిలు|బాకీలు|bakayilu|baakeelu/.test(t)&&people.length!==1)return {kind:'outstanding',title:en?'Outstanding balances':'బకాయి బ్యాలెన్స్‌లు',subtitle:en?'Vendors to pay and customers to receive from.':'చెల్లించాల్సిన విక్రేతలు మరియు వసూలు చేయాల్సిన కస్టమర్లు.'};
 if(/upcoming deliveries|next deliveries|రాబోయే డెలివరీ/.test(t))return {kind:'upcomingDeliveries',title:en?'Upcoming deliveries':'రాబోయే డెలివరీలు',subtitle:en?'Deliveries scheduled from today onward.':'ఈరోజు నుండి షెడ్యూల్ అయిన డెలివరీలు.'};
 if(people.length===1&&/payments|receipts|చెల్లింపులు|చెల్లింపు వివరాలు/.test(t)&&!hasAmount){const pm=people[0];return {kind:'personPayments',title:`${pm.person.name} — ${en?'payments':'చెల్లింపులు'}`,subtitle:en?'Only payments and refunds for this person.':'ఈ వ్యక్తి చెల్లింపులు మరియు వాపసీలు మాత్రమే.',personKind:pm.kind,personId:pm.person.id};}
 if(today&&/payment|paid|receipt|చెల్లింపు/.test(t))return {kind:'todayPayments',title:en?"Today's payments":'ఈరోజు చెల్లింపులు',subtitle:en?'Payments and refunds recorded with today as the business date.':'నేడు వ్యాపార తేదీగా నమోదైన చెల్లింపులు మరియు వాపసీలు.'};
 if(today&&/order|ఆర్డర్/.test(t))return {kind:'todayOrders',title:en?"Today's new orders":'ఈరోజు కొత్త ఆర్డర్లు',subtitle:en?'Orders whose business date is today.':'వ్యాపార తేదీ ఈరోజు అయిన ఆర్డర్లు.'};
 if(today&&/purchase|buy|bought|కొనుగోలు|కొన్న/.test(t))return {kind:'todayPurchases',title:en?"Today's purchases":'ఈరోజు కొనుగోళ్లు',subtitle:en?'Purchases whose business date is today.':'వ్యాపార తేదీ ఈరోజు అయిన కొనుగోళ్లు.'};
 if(today&&/expense|ఖర్చు/.test(t))return {kind:'todayExpenses',title:en?"Today's expenses":'ఈరోజు ఖర్చులు',subtitle:en?'Expenses whose business date is today.':'వ్యాపార తేదీ ఈరోజు అయిన ఖర్చులు.'};
 if(today&&/deliver|డెలివరీ/.test(t))return {kind:'todayTransactions',title:en?"Today's transactions":'ఈరోజు లావాదేవీలు',subtitle:en?'All recorded business transactions with today as the business date.':'వ్యాపార తేదీ ఈరోజు అయిన అన్ని నమోదైన లావాదేవీలు.'};
 if(today&&/transaction|records|లావాదేవీ|రికార్డులు/.test(t))return {kind:'todayTransactions',title:en?"Today's transactions":'ఈరోజు లావాదేవీలు',subtitle:en?'All recorded business transactions with today as the business date.':'వ్యాపార తేదీ ఈరోజు అయిన అన్ని నమోదైన లావాదేవీలు.'};
 return null;
}
async function interpretUserText(text){
  chatHistory.push({role:"user", text, at:Date.now()}); renderChat();
  const focused=focusedSpecForText(text);if(focused){chatHistory.push({role:'agent',text:(settings.lang==='en'?'Showing: ':'చూపిస్తున్నాను: ')+focused.title,at:Date.now()});renderChat();window.__openFocused(focused.kind,focused.title,focused.subtitle,focused);return;}
  const short=parseShortCommand(text,db,[...(integrations?.aliases?.()||[]),...(db.learnedAliases||[])]);
  if(short){if(short.tool==='ambiguous_party')short.draft.__candidates=short.candidates;showConfirmation(short.tool,short.draft,'Recognized short command. Complete any missing details, then review.');return;}
  const people=matchPeople(db,text);
  // A financial instruction still goes through the reviewed draft flow.
  const financial=/purchase|buy|bought|order|payment|paid|pay |receive|expense|కొను|కొన్న|చెల్లి|ఇచ్చ|ఆర్డర్|ఇవ్వ|ivvali|ich|konn|khar|payment/i.test(text)||/[0-9]/.test(text);
  const searchIntent=/records|history|\bpayments\b|\bpurchases\b|last purchase|owe|outstanding|\bbalance\b|చెల్లింపులు|కొనుగోళ్లు|బకాయి/iu.test(text);
  if(people.length&&(!financial||searchIntent)){
   if(people.length===1)window[people[0].kind==='vendor'?'__viewVendor':'__viewCustomer'](people[0].person.id);
   else openModal(`<h2>${T('choosePerson')}</h2>${people.map(p=>`<button class="btn block secondary" onclick="window.__view${p.kind==='vendor'?'Vendor':'Customer'}('${p.person.id}')">${esc(p.person.name)} • ${esc(p.person.village)} • ${T(p.kind)}</button>`).join('')}`);
   return;
  }
  if(searchIntent&&people.length===0){chatHistory.push({role:'agent',text:'No existing customer/vendor matches that name. Nothing was created — add the person first in Vendors/Customers, or try name + village.',at:Date.now()});renderChat();return;}
  // Try Claude Gateway first if key present
  if(cloud?.session){
    const requestCloud=cloud,requestOwner=currentOwner?.id;
    try{
      toast(settings.lang==="en"?"Preparing an AI draft…":"AI డ్రాఫ్ట్ సిద్ధం చేస్తున్నాను…");
      const context=JSON.stringify({products:db.products.map(p=>({name:p.name,nameTe:p.nameTe})),vendors:db.vendors.map(p=>({name:p.name,village:p.village})),customers:db.customers.map(p=>({name:p.name,village:p.village})),today:todayStr()}).slice(0,12000);
      const res = await cloud.agent(text,context,AGENT_TOOLS,settings.lang);
      if(cloud!==requestCloud||currentOwner?.id!==requestOwner)return;
      if(res.toolUses && res.toolUses.length){
        const tu=res.toolUses[0];
        if(res.toolUses.length>1)toast("One action at a time. Only the first draft is shown.");
        showConfirmation(tu.name, tu.input, res.text||"Review extracted details before saving.");
        return;
      }
      const reply = res.text || "OK";
      chatHistory.push({role:"agent", text:reply, at:Date.now()}); speak(reply, settings.lang==="en"?"en-IN":"te-IN"); renderChat(); return;
    }catch(e){
      if(cloud!==requestCloud||currentOwner?.id!==requestOwner)return;
      const advice=gatewayAdvice(e);
      chatHistory.push({role:'agent',text:advice+' Built-in draft parsing is available; cloud AI has NOT succeeded.',at:Date.now()});renderChat();
      toast(advice);
    }
  }
  // Local fallback
  const parsed = localParse(text, db);const reply=localReply(parsed,settings.lang);
  if(parsed.intent==="summary"){ navigate("dashboard"); chatHistory.push({role:"agent", text:reply, at:Date.now()}); speak(reply, settings.lang==='en'?'en-IN':'te-IN'); renderChat(); return; }
  if(parsed.intent==="stock"||parsed.intent==="stock_all"){ chatHistory.push({role:"agent", text:reply, at:Date.now()}); speak(reply,settings.lang==='en'?'en-IN':'te-IN'); renderChat(); if(parsed.intent==="stock_all") navigate("inventory"); return; }
  if(parsed.intent==="navigate"){ chatHistory.push({role:"agent", text:reply, at:Date.now()}); speak(reply,settings.lang==='en'?'en-IN':'te-IN'); renderChat(); navigate(parsed.draft.section); return; }
  if(parsed.tool && parsed.draft){ showConfirmation(parsed.tool, parsed.draft, reply); return; }
  chatHistory.push({role:"agent", text:reply, at:Date.now()}); speak(reply,settings.lang==='en'?'en-IN':'te-IN'); renderChat();
}
function renderChat(){
  const wrap=$("#chatWrap"); if(!wrap) return;
  wrap.innerHTML = chatHistory.map(m=>`<div class="chat-msg ${m.role}">${esc(m.text)}<div class="meta">${m.role==="agent"?T("aiReply"):T("transcript")} • ${new Date(m.at).toLocaleTimeString("en-IN")}</div></div>`).join("");
  wrap.scrollTop=wrap.scrollHeight;
}
let lastAmbiguous=null;
function openPartyByName(name,village,kind){
  const matches=matchPeople(db,[name,village].filter(Boolean).join(' ')).filter(m=>!kind||m.kind===kind);
  if(matches.length===1){window[matches[0].kind==='vendor'?'__viewVendor':'__viewCustomer'](matches[0].person.id);return true;}
  if(matches.length>1){openModal(`<h2>${T('choosePerson')}</h2>${matches.map(x=>`<button class="btn block secondary" onclick="window.__view${x.kind==='vendor'?'Vendor':'Customer'}('${x.person.id}')">${esc(x.person.name)} • ${esc(x.person.village)} • ${T(x.kind)}</button>`).join('')}`);return true;}
  toast('No existing record for "'+String(name||'')+'". Nothing was created.');return false;
}
window.__resolveAmbiguous=(kind)=>{
  const a=lastAmbiguous;if(!a)return;
  const d=structuredClone(a.draft),ids=(a.candidates?.[kind==='vendor'?'vendorIds':'customerIds']||[]);
  if(ids.length===1){if(kind==='vendor'){d.vendorId=ids[0];d.vendorName=db.vendors.find(x=>x.id===ids[0])?.name;}else{d.customerId=ids[0];d.customerName=db.customers.find(x=>x.id===ids[0])?.name;}}
  closeModal();showConfirmation(kind==='vendor'?'create_purchase':'create_order',d,'Correct the highlighted fields, then review. Nothing is saved yet.');
};
function showConfirmation(tool, draft, replyTe){
  if(tool==='open_party'){openPartyByName(draft.name||draft.partyName,draft.village,draft.kind||null);return;}
  if(tool==='ambiguous_party'){lastAmbiguous={draft,candidates:draft.__candidates||null};openModal(`<h2>${settings.lang==='en'?'Purchase or order?':'కొనుగోలు లేదా ఆర్డర్?'}</h2><p>${settings.lang==='en'?'This name exists as both a supplier and a customer. Choose what this command means — nothing is saved yet and you can still edit in review.':'ఈ పేరు సరఫరాదారుగా మరియు కస్టమర్‌గా ఉంది. ఈ కమాండ్ అర్థం ఎంచుకోండి — ఇంకా ఏదీ సేవ్ కాలేదు, రివ్యూలో సవరించవచ్చు.'}</p><button class="btn block" onclick="window.__resolveAmbiguous('vendor')">${settings.lang==='en'?'Purchase from supplier':'సరఫరాదారు నుండి కొనుగోలు'}</button><button class="btn block secondary" onclick="window.__resolveAmbiguous('customer')">${settings.lang==='en'?'Order for customer':'కస్టమర్ కోసం ఆర్డర్'}</button>`);return;}
  if(tool==='navigate'){navigate(draft.section);return;}
  if(tool==='show_focused_results'){window.__openFocused(draft.kind||'todayTransactions',draft.title||'Results',draft.subtitle||'',draft);return;}
  if(tool==='check_stock'){const p=db.products.find(p=>p.name===draft.productName);const stock=p?getStock(db,p.id):null;chatHistory.push({role:'agent',text:stock?JSON.stringify(stock)+' kg':'Product not found',at:Date.now()});renderChat();return;}
  if(tool==='get_summary'){navigate('dashboard');window.__speakBriefing();return;}
  const prepared=prepareCommand(tool,draft,db);draft=prepared.draft;
  if(prepared.missing.length){pendingConfirm=null;commandDrafts.request(tool,draft);return;} // visual only — never spoken
  if(route!=='assistant')navigate('assistant');
  pendingConfirm={tool,draft};commandDrafts.remember(tool,draft);
  chatHistory.push({role:"agent", text:replyTe, at:Date.now()}); speak(replyTe,settings.lang==='en'?'en-IN':'te-IN'); renderChat();
  const area=$("#confirmArea"); if(!area) return;
  const dup=findDuplicate(tool,draft,db);
  const rows=Object.entries(draft).filter(([k])=>k!=='contactLink').map(([k,v])=>{const empty=v===undefined||v===null||v==='';const shown=typeof v==="object"?JSON.stringify(v):String(v??'');return `<div class="confirm-row${empty?' missing':''}"><span>${esc(draftLabel(k))}</span><input class="review-input" id="review_${esc(k)}" data-review-key="${esc(k)}" value="${esc(shown)}" aria-label="${esc(draftLabel(k))}"><button type="button" class="btn secondary small review-mic" onclick="window.__voiceField('review_${esc(k)}')" title="Speak this field" aria-label="Speak ${esc(draftLabel(k))}">🎤</button>${empty?`<small class="review-missing-note">Required — fill or speak the value. / తప్పనిసరి — విలువ రాయండి లేదా చెప్పండి.</small>`:''}</div>`;}).join("");
  area.innerHTML=`<div class="confirm-card"><div class="sheet-handle" aria-hidden="true"></div><h3>⚠️ ${T("confirmTitle")}</h3><div class="muted">${T("agentDid")}: ${esc(tool)}</div>${rows}${dup?`<div class="duplicate-warning" role="alert"><b>Possible duplicate:</b> an existing record on ${esc(dup.date||'')} for ${fmtINR(dup.amount||0)} (${esc(dup.id)}). Review it in the relevant module before saving a second copy.<label class="dup-ack"><input type="checkbox" id="dupAck"> I checked — this is intentional, save anyway</label></div>`:''}<div class="flex review-actions" style="margin-top:12px"><button class="btn green" id="confirmSaveBtn" onclick="window.__confirmSave()" ${dup?'disabled':''}>${settings.lang==='en'?'Confirm & Save':'నిర్ధారించి సేవ్ చేయండి'}</button><button class="btn secondary" onclick="window.__sayAgain()">${settings.lang==='en'?'Say Again':'మళ్లీ చెప్పండి'}</button><button class="btn secondary" onclick="window.__editDraft()">Edit details</button><button class="btn secondary" onclick="window.__cancelConfirm()">${T("cancel")}</button></div></div>`;
  const ack=$("#dupAck");if(ack)ack.onchange=()=>{const b=$("#confirmSaveBtn");if(b)b.disabled=!ack.checked;};
  localizeUI(area);
  area.scrollIntoView({behavior:"smooth"});
}
let confirmSaving=false;
window.__openSavedRecord=(kind,id)=>{
  if(kind==='create_order'&&id){window.__nav('orders');window.__openOrder(id);return;}
  if(kind==='create_purchase'){window.__openRecord('purchase',id);return;}
  if(kind==='record_payment'||kind==='add_expense'){window.__openRecord(kind==='record_payment'?'payment':'expense',id);return;}
  if(kind==='add_reminder')return window.__nav('reminders');
  window.__nav('dashboard');
};
window.__confirmSave=()=>{
 if(!pendingConfirm||confirmSaving)return;confirmSaving=true;
 try{
  const {tool}=pendingConfirm;const draft=structuredClone(pendingConfirm.draft);Object.keys(pendingConfirm.draft).forEach(k=>{const inp=document.querySelector('#confirmArea .review-input[data-review-key="'+k+'"]');if(!inp)return;const orig=pendingConfirm.draft[k];const val=inp.value;if(typeof orig==='number'){const n=Number(val);draft[k]=String(val).trim()===''?'':(Number.isFinite(n)?n:val);}else if(orig&&typeof orig==='object'){try{draft[k]=JSON.parse(val);}catch{draft[k]=val;}}else draft[k]=val;});
  const contactLink=draft.contactLink||null;delete draft.contactLink;
  const draftRecordId=draft.draftRecordId||null;delete draft.draftRecordId;
  const validation=prepareCommand(tool,draft,db);if(validation.missing.length){pendingConfirm=null;commandDrafts.request(tool,draft);return;}
  const next=structuredClone(db);normalizeDB(next);
  learnFromConfirmedDraft(next,tool,validation.draft);
  let savedId='';
  if(tool==='create_purchase'){
   const v=next.vendors.find(v=>draft.vendorId?v.id===draft.vendorId:v.name===draft.vendorName),p=next.products.find(p=>draft.productId?p.id===draft.productId:p.name===draft.productName||p.nameTe===draft.productName);
   if(!v||!p)throw Error('Select/create exact vendor and product in their modules first. No invented party is saved.');
   savedId=createPurchase(next,{...draft,vendorId:v.id,productId:p.id},currentOwner.id).id;
  }else if(tool==='create_order'){
   const c=next.customers.find(c=>draft.customerId?c.id===draft.customerId:c.name===draft.customerName),p=next.products.find(p=>draft.productId?p.id===draft.productId:p.name===draft.productName||p.nameTe===draft.productName);
   if(!c||!p)throw Error('Create exact customer/product first');savedId=createOrder(next,{...draft,customerId:c.id,productId:p.id},currentOwner.id).id;
  }else if(tool==='record_payment'){
   const list=draft.partyType==='vendor'?next.vendors:next.customers;const party=list.find(p=>draft.partyId?p.id===draft.partyId:p.name===draft.partyName);if(!party)throw Error('Party not found');savedId=recordPayment(next,{...draft,partyId:party.id},currentOwner.id).id;
  }else if(tool==='add_expense')savedId=addExpense(next,draft,currentOwner.id).id;
  else if(tool==='add_reminder'){if(!draft.text?.trim())throw Error('Reminder text required');const r={id:uid(),text:draft.text,dueDate:validDate(draft.dueDate),priority:draft.priority||'normal',status:'pending',...auditStamp(currentOwner.id,next)};next.reminders.unshift(r);savedId=r.id;logActivity(next,currentOwner.id,'reminders','AI created reminder',draft.text);}
  else throw Error('Unsupported tool. Nothing saved.');
  db=next;saveAll();
  if(draftRecordId){db.commandDrafts=db.commandDrafts.filter(x=>x.id!==draftRecordId);saveAll();}
  commandDrafts.clear();pendingConfirm=null;
  if(contactLink){
   const kind=tool==='create_purchase'?'vendor':tool==='create_order'?'customer':draft.partyType;
   const partyId=tool==='create_purchase'?draft.vendorId:tool==='create_order'?draft.customerId:draft.partyId;
   integrations?.confirmLink?.(kind,partyId,contactLink.contactId,contactLink.phone).then(()=>toast('Phone contact linked')).catch(err=>toast('Saved, but contact link failed: '+err.message));
  }
  chatHistory.push({role:'agent',text:cloud?.session?'Saved locally; check cloud sync status before relying on other devices.':'Saved on this device (demo).',at:Date.now()});renderChat();toast(T('saved'));
  const area=$("#confirmArea");
  if(area){const partyId=draft.vendorId||draft.customerId||draft.partyId;const partyKind=draft.vendorId?'vendor':draft.customerId?'customer':draft.partyType;
   area.innerHTML=`<div class="confirm-card success-card"><h3>✅ ${T('saved')}</h3><div class="flex" style="margin-top:10px;flex-wrap:wrap"><button class="btn" onclick="window.__openSavedRecord('${esc(tool)}','${esc(savedId)}')">View saved record</button>${partyId?`<button class="btn secondary" onclick="window.__view${partyKind==='vendor'?'Vendor':'Customer'}('${esc(partyId)}')">View related ${esc(partyKind||'person')}</button>`:''}<button class="btn secondary" onclick="window.__openCommand()">Create another entry</button><button class="btn secondary" onclick="document.querySelector('#confirmArea').innerHTML=''">Done</button></div></div>`;
   area.scrollIntoView({behavior:"smooth"});}
 }finally{confirmSaving=false;}
};
window.__cancelConfirm=()=>{ commandDrafts.clear();pendingConfirm=null; $("#confirmArea").innerHTML=""; chatHistory.push({role:"agent",text:"Cancel chesanu. / Cancelled.",at:Date.now()}); renderChat(); };
window.__sayAgain=()=>{if(!pendingConfirm)return;const base=pendingConfirm.draft.sourceTranscript||'';sayAgainBase=String(base);window.__cancelConfirm();const inp=$('#chatInput');if(inp)inp.value=String(base);if(voiceFeatureEnabled())window.__openVoiceOrb();else inp?.focus({preventScroll:true});};

// Mic FAB
document.addEventListener('click',event=>{const command=event.target.closest?.('#micFab[data-command-open]');if(command){event.preventDefault();window.__openCommand();}});
document.addEventListener('keydown',event=>{if(event.target.closest?.('#micFab[data-command-open]')&&event.key===' '){event.preventDefault();window.__openCommand();}});
document.addEventListener('click',event=>{const mic=event.target.closest?.('#micFab[data-voice-open]');if(mic){event.preventDefault();window.__openVoiceOrb();}});
document.addEventListener('keydown',event=>{if(event.target.closest?.('#micFab[data-voice-open]')&&event.key===' '){event.preventDefault();window.__openVoiceOrb();}});

// ---------- Settings ----------
function viewSettings(){
  const est=storageEstimate(db);
  return `${pageHead(T("settings"), isAdmin()?"👑 Master Admin":"Owner", `<button class="btn secondary" onclick="window.__switchOwner()">${T("logout")}</button>`)}
  <div class="grid grid2">
    <div class="card" data-admin-settings><h2>👤 ${T("owner")} Profiles</h2>${db.owners.map(o=>`<div class="spread" style="padding:10px 0;border-bottom:1px solid var(--line)"><span><b>${esc(o.name)}</b> <span class="muted">${esc(o.role)}</span></span><span class="flex"><button class="btn small secondary" onclick="window.__editOwner('${o.id}')">Edit</button><button class="btn small" onclick="window.__viewOwnerReport('${o.id}')">${T("view")}</button><button class="btn small secondary" onclick="window.__downloadReport('owner','${o.id}')">${T("download")}</button></span></div>`).join("")}
    <div class="divider"></div><label>${T("businessName")}</label><input id="set_biz" value="${esc(db.business.name)}"><button class="btn block" style="margin-top:10px" onclick="window.__saveBiz()">${T("save")}</button></div>

    <div class="card"><h2>🌐 ${T("language")} & 🎨 ${T("theme")}</h2>
      <label>${T("language")}</label><select id="set_lang"><option value="te" ${settings.lang==="te"?"selected":""}>${T("telugu")} (తెలుగు)</option><option value="en" ${settings.lang==="en"?"selected":""}>${T("english")} (English)</option><option value="mix" ${settings.lang==="mix"?"selected":""}>${T("mix")}</option></select>
      <label>${T("theme")}</label><select id="set_theme">${[['corbel','Corbel Glass'],['fernly','Fernly Fresh'],['liquid','Liquid Glow']].map(([value,label])=>`<option value="${value}" ${settings.theme===value?"selected":""}>${label}</option>`).join('')}</select>
      <div class="toggle-row"><span>${T("dark")} / ${T("light")}</span><label class="switch"><input type="checkbox" id="set_dark" ${settings.dark?"checked":""}><span class="slider"></span></label></div>
      <div class="toggle-row" data-admin-settings><span>${T("gstMode")} - ${settings.gstEnabled?T("gstOn"):T("gstOff")}</span><label class="switch"><input type="checkbox" id="set_gst" ${settings.gstEnabled?"checked":""}><span class="slider"></span></label></div>
      <button class="btn block" onclick="window.__saveLangTheme()">${T("save")} • ${T("settingsSaved")}</button>
      <p class="muted">${T("personalPreferencesNote")}</p><button class="btn secondary" onclick="window.__customizeNavigation()">📌 ${T("customizeNavigation")}</button></div>

    <div class="card"><h2>🤖 Claude Gateway (sk-cs4)</h2><p>Your existing key type is supported through the server proxy. Do not paste a secret into this website. Set CLAUDE_KEY, CLAUDE_BASE_URL and CLAUDE_MODEL in Supabase Edge Function secrets.</p><button class="btn" onclick="window.__testAI()">Test secure AI request</button><div id="aiTestResult" class="muted"></div><p class="muted">Gateway privacy/retention depends on your provider; no no-training guarantee is made by this app.</p></div>
    <div class="card"><h2>☁️ Shared Cloud</h2>
    <label>Supabase project URL</label><input id="set_sb_url" value="${esc(settings.supabase.url)}"><label>Public anon key (never service_role)</label><input id="set_sb_key" value="${esc(settings.supabase.anonKey)}">
    <button class="btn secondary" onclick="window.__saveSB()">Save project</button><button class="btn secondary" onclick="window.__testSB()">Test project</button>
    <label>Owner account email</label><input id="cloud_email" type="email" autocomplete="username"><label>Account password</label><input id="cloud_password" type="password" autocomplete="current-password">
    <div class="flex" style="margin-top:12px"><button class="btn" onclick="window.__cloudLogin()">Sign in & load shared shop</button><button class="btn secondary" onclick="window.__cloudLogout()">Sign out</button><button class="btn secondary" onclick="window.__cloudInitialize()">Admin: initialize EMPTY shop from device</button></div>
    <div class="flex" style="margin-top:10px"><button class="btn secondary" onclick="window.__exportDraft()">Export pending local draft</button><button class="btn secondary" onclick="window.__reloadCloud()">Discard local draft & reload cloud</button></div><div id="sbResult" class="muted">Sign in on each device. Sync polls every 5 seconds with revision/conflict checks.</div></div>

    <div class="card"><h2>💾 ${T("backup")} & ${T("importOld")}</h2>
      <div class="spread"><span>${T("storageUsage")}</span><b>${est.dbMB} MB DB • ${est.estMB} MB Files (${est.fileCount} docs)</b></div>
      <p class="muted">This is the local JSON/cache estimate, not measured cloud usage. Check Supabase Dashboard for actual database, Storage and bandwidth limits. Browser storage is much smaller.</p>
      <div class="divider"></div>
      <label>Historical export cutoff <input id="set_keep" type="number" min="1" value="${settings.keepMonths}" style="width:80px;display:inline-block"> months (copy only; never deletes)</label>
      <p class="muted">Automatic deletion is disabled to protect balances and stock history.</p>
      <div class="flex" style="margin-top:12px"><button class="btn" onclick="window.__backupNow()">${T("backupNow")}</button><button class="btn secondary" onclick="window.__runArchive()">Export old records (no deletion)</button></div>
      <div class="divider"></div>
      <h3>${T("importOld")}</h3><p class="muted">CSV import previews row count, validates all rows, preserves original dates and skips opening stock. Set actual opening stock separately.</p>
      <div class="flex"><button class="btn secondary" onclick="window.__downloadTemplate()">${T("downloadTemplate")}</button><label class="btn secondary" style="cursor:pointer">${T("uploadFile")}<input type="file" accept=".csv" class="hidden" onchange="window.__importCSV(this)"></label></div>
      <p class="muted">Backup both: Download to Computer + Upload to Google Drive (manual from Downloads folder). No automatic Drive upload or deletion. Check your actual cloud usage in Supabase.</p></div>

    <div class="card"><h2>📱 Device & backend health</h2><p>${window.WholesaleNative?'Native '+esc(window.WholesaleNative.platform):window.WholesaleDesktop?'Windows desktop':'Browser'} • Same shared business</p><div class="flex"><button class="btn secondary" onclick="window.__deviceLock()">Enable/disable biometric app lock</button><button class="btn secondary" onclick="window.__scheduleAlarms()">Enable/sync device reminders</button><button class="btn secondary" onclick="window.__health()">Check backend health</button></div><pre id="healthResult" style="white-space:pre-wrap"></pre><p class="muted">Windows: use Win+H in a text field for OS dictation if Chromium speech is unavailable. Native voice depends on installed device Telugu support. Device lock does not replace cloud login.</p></div>
    <div class="card"><h2>☁️ Complete backup: bills + database</h2><div class="flex"><button class="btn" onclick="window.__fullBackup()">Download verified ZIP to computer/Files</button><button class="btn secondary" onclick="window.__driveBackup()">Back up to Google Drive</button><label class="btn secondary">Restore full ZIP<input class="hidden" type="file" accept=".zip" onchange="window.__restoreZIP(this)"></label></div><p id="backupProgress" class="muted">Drive requires private server-side OAuth secrets. No source records are deleted. ZIP batches limited to 60MB of files; use Drive for larger archives.</p></div>
    <div class="card"><h2>🔐 Security & Admin</h2><p class="muted">Local PIN is not secure authentication. Cloud uses Supabase Auth + membership RLS. Optional native biometric lock, reminders and Drive backup are configured separately below. GST filing is not included.</p><label class="btn secondary">Restore JSON backup (admin)<input type="file" accept=".json" class="hidden" onchange="window.__restoreBackup(this)"></label><button class="btn red" onclick="window.__resetDemo()">Reset Demo Data (Admin only)</button></div>
  </div>`;
}
window.__saveBiz=()=>{if(!isAdmin())throw Error("Admin only"); db.business.name=$("#set_biz").value||db.business.name;logActivity(db,currentOwner.id,"settings","Updated business name",db.business.name); saveAll(); toast(T("settingsSaved")); renderNav(); };
window.__saveLangTheme=async()=>{
 const lang=$('#set_lang')?.value||settings.lang;
 const theme=$('#set_theme')?.value;
 const dark=$('#set_dark')?.checked;
 const gst=$('#set_gst')?.checked;
 if(gst!==undefined&&gst!==db.business.gstEnabled&&!isAdmin())throw Error('Admin only');
 const patch={lang};if(theme!==undefined)patch.theme=theme;if(dark!==undefined)patch.dark=dark;
 if(theme!==undefined||dark!==undefined){if(!isAdmin())throw Error('Admin only');}
 if(gst!==undefined&&gst!==db.business.gstEnabled){logActivity(db,currentOwner.id,'settings','Changed GST mode',String(gst));db.business.gstEnabled=gst;settings.gstEnabled=gst;}
 if(redesign?.savePrefs){await redesign.savePrefs(currentOwner.id,patch);if(theme!==undefined||dark!==undefined)redesign.saveDeviceAppearance?.({theme:theme??settings.theme,dark:dark??settings.dark,themeMode:dark?'dark':'light'});}else{settings.lang=lang;settings.profiles??={};settings.profiles[currentOwner.id]={...(settings.profiles[currentOwner.id]||{}),lang,theme:theme??settings.theme,dark:dark??settings.dark,pins:settings.pins||DEFAULT_PINS};saveAll();}
 if(gst!==undefined&&gst!==db.business.gstEnabled)saveAll();
 applyTheme();navigate(route);toast(T('settingsSaved'));
};
window.__testAI=async()=>{if(!cloud?.session)throw Error('Sign in to cloud first');$('#aiTestResult').textContent='Testing actual gateway inference (may use API credit)…';const r=await cloud.agent('Say connection successful. Do not create any transaction.','Connection test',[],settings.lang);$('#aiTestResult').textContent=r.text||'Connected (structured response received)';};
window.__saveSB=()=>{if(cloud?.session)throw Error('Sign out before changing project');const url=$('#set_sb_url').value.trim();if(!/^https:\/\/[a-zA-Z0-9.-]+\.supabase\.co$/.test(url))throw Error('Use Supabase HTTPS project URL');settings.supabase.url=url;settings.supabase.anonKey=$('#set_sb_key').value.trim();saveSettings(settings);toast('Project settings saved; not yet signed in');};
window.__testSB=async()=>{window.__saveSB();const r=await supabaseTest(settings);$('#sbResult').textContent=r.msg;};
window.__editOwner=(id)=>{if(!isAdmin())throw Error("Admin only"); const o=db.owners.find(x=>x.id===id); openModal(`<div class="modal-head"><h2>Edit Owner</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><label>Name</label><input id="f_name" value="${esc(o.name)}"><label ${o.role!=="admin"?'hidden':''}>${T("pin")}</label><input ${o.role!=="admin"?'hidden':''} id="f_pin" value="${esc(o.pin)}"><label>Photo URL</label><input id="f_photo" value="${esc(o.photo||"")}"><label>Role</label><select id="f_role" disabled><option value="owner" ${o.role==="owner"?"selected":""}>owner</option><option value="admin" ${o.role==="admin"?"selected":""}>admin</option></select><button class="btn block" onclick="window.__saveOwner('${id}')">${T("save")}</button>`); };
window.__saveOwner=(id)=>{if(!isAdmin())throw Error("Admin only");if(!/^\d{4,8}$/.test($("#f_pin").value))throw Error("PIN must be 4–8 digits");if(!$("#f_name").value.trim())throw Error("Name required");if(db.owners.find(o=>o.id===id).role==="admin"&&$("#f_role").value!=="admin"&&db.owners.filter(o=>o.role==="admin").length===1)throw Error("Keep at least one admin"); const o=db.owners.find(x=>x.id===id); o.name=$("#f_name").value; o.pin=$("#f_pin").value; o.photo=$("#f_photo").value; o.role=$("#f_role").value;logActivity(db,currentOwner.id,"settings","Updated owner profile",id); saveAll(); closeModal(); toast(T("saved")); navigate("settings"); };
window.__backupNow=()=>{ downloadFile(`wholesale_backup_${todayStr()}.json`, exportJSON(db)); toast("Backup downloaded - also upload to Google Drive"); };
window.__runArchive=()=>{if(!isAdmin())throw Error('Admin only');const keep=Number($('#set_keep').value);if(!Number.isInteger(keep)||keep<1)throw Error('Valid months required');downloadFile('historical_export_'+todayStr()+'.json',JSON.stringify(autoArchive(db,keep),null,2));toast('Exported historical copy. No records deleted.');};
window.__downloadTemplate=()=>{ downloadFile("old_data_template.csv","date,vendor,product,boxes,weight_per_box,rate_per_kg,total_amount,paid_amount,notes\n2025-01-01,Ramulu,Bellam,50,25,54,67500,20000,Old khata"); };
window.__importCSV=async(input)=>{if(!isAdmin())throw Error('Admin only');const file=input.files[0];if(!file)return;const rows=parseCSV(await file.text());if(!rows.length)throw Error('CSV empty');const next=importPurchases(db,rows,currentOwner.id);if(!confirm('Validated '+rows.length+' purchases. Import historical balances/payments only? Stock will NOT change; enter actual opening stock separately.'))return;db=next;saveAll();toast('Imported '+rows.length+' records');navigate('purchases');};
window.__resetDemo=()=>{ if(cloud?.session)throw Error("Cannot reset shared shop with demo reset");if(!isAdmin()) return toast("Admin only"); if(!confirm("Reset all demo data?")) return; localStorage.removeItem("wholesale_ecosystem_v1"); location.reload(); };

// ---------- Misc ----------
function renderTableOnly(r){if(!['purchases','orders'].includes(r))return;const pos=$('#globalSearch')?.selectionStart;navigate(r);const input=$('#globalSearch');if(input){input.focus();input.setSelectionRange(pos,pos);}}
window.__renderTableOnly=renderTableOnly;

// Init
applyTheme();
renderOwnerGate();
// Preload voices
if("speechSynthesis" in window){ window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged=()=>window.speechSynthesis.getVoices(); }


// ---------- Cloud, recovery and safety ----------
function cloudStatus(message,refreshOnly=false){if(cloud&&!refreshOnly){cloud.lastStatus=message;if(/^synced/.test(message))cloud.lastVerifiedAt=Date.now();}let bar=$('#syncStatus');if(!bar){bar=document.createElement('div');bar.id='syncStatus';bar.className='sync-status';document.body.classList.add('has-sync');$('#appShell').prepend(bar);if(typeof ResizeObserver!=='undefined')new ResizeObserver(([entry])=>document.documentElement.style.setProperty('--connection-height',entry.target.getBoundingClientRect().height+'px')).observe(bar);}const status=connectionStatus(cloud,message,navigator.onLine);bar.dataset.sync=status.cloud.state==='connected'?'synced':['pending','error'].includes(status.cloud.state)?'attention':'local';bar.innerHTML=`<div class="connection-badge" id="ecosystemStatus" data-state="${status.ecosystem.state}" title="This device's authorized shop link. Does not claim other phones are online."><i class="status-dot" aria-hidden="true"></i><span>${status.ecosystem.label}</span></div><span class="connection-identity">${esc(db.business.name)} · ${esc(currentOwner?.name||cloud?.membership?.owner_id||'Local device')}</span><div class="connection-badge" id="cloudStatus" data-state="${status.cloud.state}" role="status"><i class="status-dot" aria-hidden="true"></i><span>Cloud: ${status.cloud.label}</span></div>`;bar.title=message;document.documentElement.style.setProperty('--connection-height',bar.getBoundingClientRect().height+'px');}
setInterval(()=>{if($('#syncStatus'))cloudStatus(cloud?.lastStatus||'Local data only',true);},5000);
function makeCloud(){const candidate=new ShopCloud({...settings.supabase,ecosystem:true},{status:cloudStatus,integrations:()=>integrations?.poll(),session:s=>redesign.onSession(s),ideas:()=>ideas?.poll(),preferences:(rows,devices)=>{redesign.onPreferences(rows,devices);if(route==='ideas')ideas?.poll();},revoked:()=>redesign.revoked(),data:(data,m)=>{
  validateBackup(data);db=normalizeDB(data);saveDB(db);lastSaved=JSON.stringify(db);settings.gstEnabled=!!db.business.gstEnabled;
  currentOwner=db.owners.find(o=>o.id===m.owner_id);if(currentOwner){currentOwner={...currentOwner,role:m.role};if(settings.currentOwnerId!==currentOwner.id)Object.assign(settings,profilePreferences(settings,currentOwner));settings.currentOwnerId=currentOwner.id;}
  if(currentOwner){applyTheme();renderNav();}
  if(currentOwner&&!redesign?.layoutEditing&&!$('#modalRoot').children.length&&!document.activeElement?.matches('input,select,textarea')){applyTheme();renderNav();navigate(route,{preserveScroll:true});}
 }});
 setCloudSpeechRequest(body=>candidate.request('/functions/v1/telugu-stt',{method:'POST',body:JSON.stringify(body)}),()=>!!(candidate.session&&!candidate.revoked));
 return candidate;
}
window.__setCloudSpeechRequest=(fn)=>setCloudSpeechRequest(fn,()=>true);
window.__cloudLogin=async()=>{
 if(!isAdmin())throw Error('Admin only');if(cloud?.session)throw Error('Already signed in');
 if(!settings.supabase.url||!settings.supabase.anonKey)throw Error('Save project URL and public key first');
 const email=$('#cloud_email').value.trim(),password=$('#cloud_password').value;$('#cloud_password').value='';
 const candidate=makeCloud();
 cloud=candidate;
 try{await candidate.login(email,password);settings.deviceId=crypto.randomUUID();currentOwner={...db.owners.find(o=>o.id===candidate.membership.owner_id),role:candidate.membership.role};await enterApp();await redesign.enroll();toast('Cloud connected.');}
 catch(e){candidate.logout();cloud=null;throw e;}
};
window.__cloudInitialize=async()=>{if(!cloud?.session)throw Error('Sign in first');await cloud.initialize(db);toast('Cloud initialized');};
window.__cloudLogout=()=>{if(!cloud?.session)return;if(cloud.dirty&&!confirm('Pending local draft is NOT shared. Export it first. Sign out anyway?'))return;redesign.clearSession();cloud.logout();cloud=null;currentOwner=null;$('#syncStatus')?.remove();document.body.classList.remove('has-sync');renderOwnerGate();};
window.__exportDraft=()=>{if(!cloud?.dirty)throw Error('No pending draft');downloadFile('pending_local_draft_'+todayStr()+'.json',JSON.stringify(cloud.dirty,null,2));};
window.__reloadCloud=async()=>{if(!cloud?.session)throw Error('Sign in first');if(!confirm('Discard pending local changes? Export pending draft first. Then re-enter changes against latest cloud data.'))return;await cloud.reload();navigate(route);};
window.__restoreBackup=async(input)=>{if(!isAdmin())throw Error('Admin only');const file=input.files[0];if(!file)return;if(file.size>8e6)throw Error('Backup too large');const parsed=JSON.parse(await file.text());const next=validateBackup(parsed.data||parsed);if(!confirm('Replace current shop with '+next.business.name+' backup? Download current backup first.'))return;db=next;saveAll();currentOwner=db.owners.find(o=>o.id===currentOwner.id);closeModal();navigate('dashboard');toast('Restored locally; verify cloud status if connected.');};
const MODULE_FOLDERS=GROUPS;
function viewCalendar(){const work=calendarWork(db,calendarDate);return `${pageHead(T('calendar'),'',commandCTA(settings.lang))}<section class="card"><label>${T('calendar')}<input id="calendarWorkDate" type="date" value="${calendarDate}" onchange="window.__calendarDate(this.value)"></label><h2>${T('scheduledWork')}</h2>${work.map(w=>`<div class="widget-row"><span data-user-content>${esc(w.date)} · ${esc(w.time)} · ${esc(w.text)}</span><button class="btn small secondary" onclick="window.__nav('${w.route}')">${T('view')}</button></div>`).join('')||`<p class="muted">${T('noScheduledWork')}</p>`}</section>`;}
function moduleGrid(ids){return `<div class="module-cards">${ids.map(id=>NAV.find(n=>n.id===id)).filter(n=>n&&(n.id!=='admin'||isAdmin())).map(n=>`<button type="button" class="module-card" onclick="window.__closeModal();window.__nav('${n.id}')"><span class="module-symbol" aria-hidden="true">${n.icon}</span><strong>${T(n.id)}</strong><span aria-hidden="true">›</span></button>`).join('')}</div>`;}
function viewWorkspaceGroup(key){return `${pageHead(word(key,settings.lang),'',commandCTA(settings.lang))}<div class="section-intro">${moduleGrid(GROUPS[key])}</div>`;}
window.__moduleFolder=key=>{const ids=MODULE_FOLDERS[key];if(!ids)throw Error('Folder unavailable');openModal(`<div class="modal-head"><h2>${word(key,settings.lang)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>${moduleGrid(ids)}`);};
window.__moreNav=()=>{const layout=effectiveNavLayout();const visible=id=>layout.more.includes(id==='activityCenter'?'history':id);const categories=[['Schedule','షెడ్యూల్',[['schedule',T('scheduleCenter')],['deliveries',T('deliveries')],['calendar',T('calendar')],['reminders',T('reminders')],['drafts',T('incompleteDrafts')]]],['Business Records','వ్యాపార రికార్డులు',[['documents',T('documents')],['messages',T('messages')],['contacts',T('contacts')],['history',settings.lang==='en'?'History':'చరిత్ర'],['people',T('peopleLedgers')]]],['Insights','అంతర్దృష్టి',[['reports',T('reports')],['ideas',T('ideas')]]],['AI','AI',[['assistant',T('assistant')],['drafts',T('incompleteDrafts')]]],['Administration','పరిపాలన',[['settings',T('settings')],['admin',T('admin')],['contacts',T('contacts')]]]].map(([en,te,items])=>({en,te,items:items.filter(([id])=>visible(id)&&(id!=='admin'||isAdmin()))})).filter(c=>c.items.length);
openModal(`<div class="modal-head"><h2>${word('more',settings.lang)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
<div class="more-categories">
 ${categories.map(({en,te,items})=>`<details class="more-category"><summary><span>${settings.lang==='en'?en:te}</span><span aria-hidden="true">›</span></summary><div class="module-cards">${items.map(([id,label])=>`<button type="button" class="module-card" onclick="window.__closeModal();window.__nav('${id}')"><strong>${label}</strong><span aria-hidden="true">›</span></button>`).join('')}</div></details>`).join('')||'<p class="muted">No destinations are shown in More. Restore them in Customize navigation.</p>'}
</div>
<details class="shortcut-editor"><summary>${word('favorites',settings.lang)}</summary><div class="module-list">${NAV.filter(n=>n.id!=='admin'||isAdmin()).map(n=>`<div class="spread"><span>${T(n.id)}</span><div class="flex"><button class="btn small secondary" ${!pinned(n.id)||settings.pins.indexOf(n.id)===0?'disabled':''} aria-label="Move up ${n.id}" onclick="window.__movePin('${n.id}',-1)">↑</button><button class="btn small secondary" ${!pinned(n.id)||settings.pins.indexOf(n.id)===settings.pins.length-1?'disabled':''} aria-label="Move down ${n.id}" onclick="window.__movePin('${n.id}',1)">↓</button><button class="btn small" onclick="window.__togglePin('${n.id}')">${pinned(n.id)?T('moveToMore'):T('pinTab')}</button></div></div>`).join('')}</div><button class="btn secondary block" onclick="window.__resetPins()">${T('resetNavigation')}</button><button class="btn secondary block" onclick="window.__customizeNavigation()">${settings.lang==='en'?'Customize sidebar, bottom bar and More':'సైడ్‌బార్, దిగువ బార్ మరియు More అమర్చండి'}</button></details>`);};

function savePins(){settings.profiles??={};settings.profiles[currentOwner.id]={...(settings.profiles[currentOwner.id]||{}),lang:settings.lang,pins:settings.pins};saveSettings(settings);redesign.savePrefs(currentOwner.id,{pins:settings.pins}).catch(e=>toast(e.message));renderNav();window.__moreNav();}
window.__togglePin=id=>{settings.pins=pinned(id)?settings.pins.filter(x=>x!==id):[...(settings.pins||DEFAULT_PINS),id];savePins();};
window.__movePin=(id,delta)=>{const pins=[...(settings.pins||DEFAULT_PINS)];const i=pins.indexOf(id),j=i+delta;if(i<0||j<0||j>=pins.length)return;[pins[i],pins[j]]=[pins[j],pins[i]];settings.pins=pins;savePins();};
window.__resetPins=()=>{settings.pins=[...DEFAULT_PINS];savePins();};
function navEditorHTML(){
 const layout=structuredClone(navEditState.layout);const mode=navEditState.mode;
 const sections=[['sidebar',settings.lang==='en'?'Sidebar (Windows / desktop)':'సైడ్‌బార్ (Windows / డెస్క్‌టాప్)',NAV_SIDEBAR_ITEMS],['bottom',settings.lang==='en'?'Bottom navigation (phone)':'దిగువ నావిగేషన్ (ఫోన్)',NAV_BOTTOM_ITEMS],['more',settings.lang==='en'?'More menu':'More మెనూ']];
 const listHTML=(key,allowed)=>{const arr=layout[key]||[];const rows=arr.map((id,i)=>`<div class="spread nav-edit-row"><span>${esc(navLabelFor(id))}<small>${esc(id)}</small></span><span class="flex"><button class="btn small secondary" ${i===0?'disabled':''} onclick="window.__navEditMove('${key}',${i},-1)" aria-label="Move up ${esc(id)}">↑</button><button class="btn small secondary" ${i===arr.length-1?'disabled':''} onclick="window.__navEditMove('${key}',${i},1)" aria-label="Move down ${esc(id)}">↓</button><button class="btn small red" onclick="window.__navEditRemove('${key}',${i})">${settings.lang==='en'?'Hide':'దాచు'}</button></span></div>`).join('');const available=allowed.filter(id=>!arr.includes(id)&&(id!=='admin'||isAdmin()));return `${rows||`<p class="muted">${settings.lang==='en'?'No tabs shown here. Add one below.':'ఇక్కడ ట్యాబ్‌లు లేవు. కింద ఒకటి జోడించండి.'}</p>`}<div class="flex nav-add-row"><select id="nav_add_${key}" aria-label="Add tab to ${key}">${available.map(id=>`<option value="${esc(id)}">${esc(navLabelFor(id))}</option>`).join('')}</select><button class="btn secondary" ${available.length?'':'disabled'} onclick="window.__navEditAdd('${key}')">${settings.lang==='en'?'Add tab':'ట్యాబ్ జోడించు'}</button></div>`;};
 return `<div class="modal-head"><h2>${settings.lang==='en'?'Customize navigation':'నావిగేషన్ అమర్చండి'}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
 <p class="muted">${mode==='shop'?`${settings.lang==='en'?'Shop default layout. Members with their own personal layout keep theirs; everyone else uses this.':'షాప్ డిఫాల్ట్ లేఅవుట్. స్వంత పర్సనల్ లేఅవుట్ ఉన్న సభ్యులకు వారిదే ఉంటుంది; మిగిలినవారికి ఇదే వస్తుంది.'}`:`${settings.lang==='en'?'Your personal layout for this member. It overrides the shop default wherever you sign in.':'ఈ సభ్యుడికి మీ పర్సనల్ లేఅవుట్. మీరు ఎక్కడ సైన్ ఇన్ చేసినా ఇది షాప్ డిఫాల్ట్‌ను అధిగమిస్తుంది.'}`} ${settings.lang==='en'?'Hiding a tab only removes it from navigation — no data or feature is deleted.':'ట్యాబ్ దాచడం అంటే నావిగేషన్ నుండి తొలగించడం మాత్రమే — డేటా లేదా ఫీచర్ తొలగిపోదు.'}</p>
 <div class="flex" style="flex-wrap:wrap">${isAdmin()?`<button class="btn small ${mode==='shop'?'':'secondary'}" onclick="window.__navEditMode('shop')">${settings.lang==='en'?'Shop default':'షాప్ డిఫాల్ట్'}</button>`:''}<button class="btn small ${mode==='personal'?'':'secondary'}" onclick="window.__navEditMode('personal')">${settings.lang==='en'?'My layout':'నా లేఅవుట్'}</button><button class="btn small secondary" onclick="window.__navEditRestore()">${T('resetNavigation')}</button></div>
 ${sections.map(([key,label,allowed])=>`<h3 style="margin-top:16px">${esc(label)}</h3><div class="module-list nav-edit-list">${listHTML(key,allowed)}</div>`).join('')}
 <div class="flex" style="margin-top:16px"><button class="btn green" onclick="window.__navEditSave()">${T('save')}</button><button class="btn secondary" onclick="window.__closeModal()">${T('cancel')}</button></div>`;
}
window.__customizeNavigation=()=>{navEditState.mode='personal';navEditState.layout=structuredClone(effectiveNavLayout());openModal(navEditorHTML());};
window.__navEditMode=mode=>{navEditState.mode=mode;navEditState.layout=structuredClone(mode==='shop'?(db.navDefaults?safeNavLayout(db.navDefaults):DEFAULT_NAV_LAYOUT):effectiveNavLayout());openModal(navEditorHTML());};
window.__navEditMove=(key,i,delta)=>{const arr=navEditState.layout[key];const j=i+delta;if(!arr||j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];openModal(navEditorHTML());};
window.__navEditRemove=(key,i)=>{navEditState.layout[key].splice(i,1);openModal(navEditorHTML());};
window.__navEditAdd=key=>{const sel=document.querySelector('#nav_add_'+key);if(!sel?.value)return;navEditState.layout[key].push(sel.value);openModal(navEditorHTML());};
window.__navEditRestore=()=>{navEditState.layout=structuredClone(DEFAULT_NAV_LAYOUT);openModal(navEditorHTML());};
window.__navEditSave=async()=>{const layout=validateNavLayout(structuredClone(navEditState.layout));if(navEditState.mode==='shop'){if(!isAdmin())throw Error('Admin only');db.navDefaults=layout;logActivity(db,currentOwner.id,'settings','Updated shop navigation defaults','navDefaults',null,structuredClone(layout));saveAll();}else{if(!redesign?.savePrefs)throw Error('Preferences unavailable');await redesign.savePrefs(currentOwner.id,{navLayout:layout});settings.profiles??={};settings.profiles[currentOwner.id]={...(settings.profiles[currentOwner.id]||{}),navLayout:layout};saveSettings(settings);}closeModal();renderNav();toast(T('saved'));};

// Structured reports: bills and cash movements remain separate.
function reportRows(scope='all',id=''){
 const from=$('#report_from')?.value||'',to=$('#report_to')?.value||'';if(from&&to&&from>to)throw Error('From date must precede To date');
 if(scope==='owner')return db.activity.filter(a=>a.ownerId===id&&(!from||a.at.slice(0,10)>=from)&&(!to||a.at.slice(0,10)<=to)).map(a=>({date:a.at,owner:ownerName(id),module:a.module,action:a.action,details:a.details}));
 const rows=[];
 if(!['customer','payments','expenses','orders'].includes(scope))for(const p of db.purchases.filter(p=>scope!=='vendor'||p.vendorId===id).filter(p=>scope!=='purchase'||p.id===id))rows.push({date:p.date,type:'Purchase',party:vendorName(p.vendorId),product:prodName(p.productId),quantity_kg:p.totalWeight,rate:p.ratePerKg,billed:p.totalAmount,taxable:p.taxableAmount||p.totalAmount,cgst:p.cgst||0,sgst:p.sgst||0,igst:p.igst||0,payment:0,owner:ownerName(p.createdBy)});
 if(['all','customer','orders'].includes(scope))for(const o of db.orders.filter(o=>scope!=='customer'||o.customerId===id))rows.push({date:o.date,type:'Order '+o.status,party:custName(o.customerId),product:prodName(o.productId),quantity_kg:o.quantity,rate:o.rate,billed:o.status==='cancelled'?0:o.totalAmount,taxable:o.taxableAmount||o.totalAmount,cgst:o.cgst||0,sgst:o.sgst||0,igst:o.igst||0,payment:0,owner:ownerName(o.createdBy)});
 if(['all','vendor','customer','payments'].includes(scope))for(const p of db.payments.filter(p=>!['vendor','customer'].includes(scope)||(p.partyType===scope&&p.partyId===id)))rows.push({date:p.date,type:p.partyType==='vendor'?'Vendor payment':'Customer receipt',party:p.partyType==='vendor'?vendorName(p.partyId):custName(p.partyId),method:p.method,billed:0,payment:p.amount,owner:ownerName(p.createdBy)});
 if(['all','expenses'].includes(scope))for(const e of db.expenses)rows.push({date:e.date,type:'Expense',party:e.title,billed:0,payment:e.amount,owner:ownerName(e.createdBy)});
 for(const r of (db.returns||[]).filter(r=>scope==='all'||scope==='vendor'&&r.kind==='purchase'&&r.partyId===id||scope==='customer'&&r.kind==='order'&&r.partyId===id))rows.push({date:r.date,type:'Goods return credit',party:r.kind==='purchase'?vendorName(r.partyId):custName(r.partyId),quantity_kg:r.quantity,billed:-r.amount,payment:0,reason:r.reason});
 for(const r of (db.refunds||[]).filter(r=>scope==='all'||scope===r.partyType&&r.partyId===id))rows.push({date:r.date,type:'Cash refund '+r.partyType,party:r.partyType==='vendor'?vendorName(r.partyId):custName(r.partyId),billed:0,payment:-r.amount,reason:r.reason});
 return rows.filter(r=>(!from||r.date>=from)&&(!to||r.date<=to)).sort((a,b)=>a.date.localeCompare(b.date));
}
window.__downloadReport=(scope,id)=>{if(scope==='doc')return window.__downloadDoc(id);downloadXLSX(scope+'_report',reportRows(scope,id));toast('Excel workbook downloaded');};
window.__exportCSV=(kind)=>{const rows=kind==='inventory'?db.products.map(p=>({product:p.name,...getStock(db,p.id)})):reportRows(kind==='purchases'?'purchases':kind);downloadXLSX(kind+'_report',rows);};
window.__printReport=(title,scope='all',id='')=>{
 const rows=reportRows(scope,id),headers=[...new Set(rows.flatMap(r=>Object.keys(r)))];const native=window.WholesaleNative;let html='';const w=native?{document:{write:s=>html+=s,close:()=>{}},focus:()=>{},print:()=>native.printHTML(title,html).catch(e=>toast(e.message))}:window.open('','_blank');if(!w)throw Error('Allow pop-ups to print');
 const bal=scope==='vendor'?vendorBalance(db,id).balance:scope==='customer'?customerBalance(db,id).balance:null;
 w.document.write(`<html><head><title>${esc(title)}</title><style>@font-face{font-family:ReportTelugu;src:url("${esc(new URL('fonts/NotoSansTelugu.ttf',location.href).href)}")}body{font:13px system-ui,ReportTelugu;padding:24px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ddd;padding:6px;text-align:left}h1{font-size:22px}@page{size:A4 landscape;margin:12mm}</style></head><body><h1>${esc(db.business.name)}</h1><h2>${esc(title)}</h2><p>${esc(scope==='vendor'?vendorName(id):scope==='customer'?custName(id):scope==='owner'?ownerName(id):'')} • Generated ${esc(new Date().toLocaleString('en-IN'))}</p>${bal===null?'':`<p>Current all-date balance: ${fmtINR(bal)} (negative = advance/credit). Date-range rows below may exclude earlier activity.</p>`}<p>Bill values and payments are separate columns, not summed together as income. Not a GST tax invoice.</p><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${headers.map(h=>`<td>${esc(r[h]??'')}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`);w.document.close();w.focus();setTimeout(()=>w.print(),250);
};

window.__editDraft=()=>{if(!pendingConfirm)return;if(pendingConfirm.draft.sourceTranscript){const saved=structuredClone(pendingConfirm);pendingConfirm=null;return commandDrafts.request(saved.tool,saved.draft,true);}editingConfirm=structuredClone(pendingConfirm);openModal(`<div class="modal-head"><h2>${T("edit")} • ${T("details")}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>${Object.entries(editingConfirm.draft).filter(([k])=>!['totalWeight','totalAmount','vendorId','customerId','partyId','productId','sourceTranscript'].includes(k)).map(([k,v],i)=>`<label>${esc(draftLabel(k))}</label><input data-draft-key="${esc(k)}" data-number="${typeof v==='number'}" value="${esc(v)}">`).join('')}<button class="btn block" onclick="window.__saveEditedDraft()">Review updated draft</button>`);};
window.__saveEditedDraft=()=>{const edit=editingConfirm;if(!edit)return;$$('[data-draft-key]').forEach(el=>edit.draft[el.dataset.draftKey]=el.dataset.number==='true'?Number(el.value):el.value);for(const [name,id]of [['vendorName','vendorId'],['customerName','customerId'],['partyName','partyId'],['productName','productId']])if(pendingConfirm?.draft[name]!==edit.draft[name])delete edit.draft[id];closeModal();showConfirmation(edit.tool,edit.draft,'Review updated details. Totals will be recalculated on save.');};

function taxFields(){return settings.gstEnabled?`<label>GST % (tax-exclusive base)</label><select id="f_gst">${[0,0.1,0.25,1,1.5,3,5,6,7.5,9,12,14,18,28,40].map(n=>`<option>${n}</option>`).join('')}</select><label><input style="width:auto" id="f_inter" type="checkbox"> Interstate / IGST (otherwise CGST + SGST)</label>`:'';}
window.__extractBill=async(id)=>{
 if(!cloud?.session)throw Error('Sign in to cloud first');const doc=db.documents.find(d=>d.id===id);if(!doc?.storagePath)throw Error('Upload bill in cloud mode first');toast('Reading bill with AI. No transaction will be created.');
 const r=await cloud.request('/functions/v1/document-extract',{method:'POST',body:JSON.stringify({path:doc.storagePath})});doc.extracted=r.extracted;logActivity(db,currentOwner.id,'documents','Extracted bill for review',doc.id);saveAll();
 const e=r.extracted;const draft={vendorName:e.vendorName||'',productName:e.productName||'',boxes:e.boxes??0,weightPerBox:e.weightPerBox??0,ratePerKg:e.ratePerKg??0,date:e.date||todayStr(),paidAmount:e.paidAmount??0};
 openModal(`<div class="modal-head"><h2>Unverified bill extraction</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><pre style="white-space:pre-wrap">${esc(JSON.stringify(e,null,2))}</pre><p>Compare EVERY field with the original. Missing values must be supplied. Multi-product bills: review and enter each item separately. No transaction has been saved.</p><button class="btn block" onclick="window.__reviewExtracted('${id}')">Review editable purchase draft</button>`);
};
window.__reviewExtracted=(id)=>{const doc=db.documents.find(d=>d.id===id),e=doc.extracted||{};closeModal();showConfirmation('create_purchase',{vendorName:e.vendorName||'',productName:e.productName||'',boxes:e.boxes??0,weightPerBox:e.weightPerBox??0,ratePerKg:e.ratePerKg??0,date:e.date||todayStr(),paidAmount:e.paidAmount??0},'Unverified OCR: check the original bill, edit missing fields and exact existing names.');};
window.__health=async()=>{if(!cloud?.session)throw Error('Sign in first');const r=await cloud.request('/functions/v1/system-health',{method:'POST',body:'{}'});$('#healthResult').textContent=JSON.stringify(r,null,2);};
window.__deviceLock=async()=>{if(!window.WholesaleNative)throw Error('Biometric lock is available in the installed Android/iPhone app. Windows uses its OS account lock.');if(settings.biometricLock){await window.WholesaleNative.unlock();settings.biometricLock=false;}else{await window.WholesaleNative.unlock();settings.biometricLock=true;}saveSettings(settings);toast(settings.biometricLock?'Device biometric lock enabled':'Device biometric lock disabled');};
window.__scheduleAlarms=async()=>{if(!window.WholesaleNative)throw Error('Install the native APK/IPA for OS reminder alarms. Browser only shows the in-app list.');const count=await window.WholesaleNative.scheduleReminders(db.reminders);settings.nativeNotifications=true;saveSettings(settings);toast(count+' future reminders scheduled on this device. Re-sync after another owner changes tasks.');};
window.__fullBackup=async()=>{if(!isAdmin())throw Error('Admin only');if(cloud?.dirty||cloud?.conflict)throw Error('Resolve pending sync/conflict first');$('#backupProgress').textContent='Downloading and checksumming original bill files…';const bytes=await fullBackup(db,cloud);downloadFile('wholesale-complete-'+todayStr()+'.zip',bytes,'application/zip');$('#backupProgress').textContent='ZIP ready: database, bills and SHA-256 manifest. Save a private copy off this device.';};
window.__restoreZIP=async(input)=>{if(!isAdmin())throw Error('Admin only');const file=input.files[0];if(!file)return;const restored=await restoreFull(new Uint8Array(await file.arrayBuffer()),cloud);if(!restored)return;db=restored;saveAll();navigate('dashboard');toast('Full backup restored. Verify bill access and cloud status.');};
window.__driveBackup=async()=>{if(!cloud?.session||!isAdmin())throw Error('Sign in as cloud admin');if(cloud.dirty||cloud.conflict)throw Error('Wait for synced state first');if(!confirm('Copy database and all bill files to the private Google Drive account configured by admin?'))return;let next=0,revision;for(let batch=0;batch<2000;batch++){const r=await cloud.request('/functions/v1/drive-backup',{method:'POST',body:JSON.stringify({offset:next,revision})});revision=r.revision;next=r.nextOffset;if($('#backupProgress'))$('#backupProgress').textContent=`Google Drive: ${next}/${r.totalFiles} bills verified (revision ${revision})`;if(r.done){toast('Drive backup and checksums verified. No source data deleted.');return;}}throw Error('Batch safety limit reached; contact operator');};
window.__returnForm=()=>{const sources=[...db.purchases.map(p=>({kind:'purchase',p,name:vendorName(p.vendorId)})),...db.orders.filter(o=>o.status==='delivered').map(p=>({kind:'order',p,name:custName(p.customerId)}))];openModal(`<h2>Goods return & credit</h2><p>Use actual returned kg and agreed tax-inclusive credit. This does not move cash.</p><label>Original transaction</label><select id="r_source">${sources.map(x=>`<option value="${x.kind}:${x.p.id}">${esc(x.kind+' '+x.name+' '+x.p.date+' '+fmtINR(x.p.totalAmount))}</option>`).join('')}</select><label>Returned kg</label><input type="number" id="r_qty"><label>Agreed credit ₹ (including tax if applicable)</label><input type="number" id="r_amount"><label>Reason</label><input id="r_reason"><button class="btn block" onclick="window.__saveReturn()">Confirm goods return / credit</button>`);};
window.__saveReturn=()=>{const [kind,sourceId]=$('#r_source').value.split(':');returnGoods(db,{kind,sourceId,quantity:$('#r_qty').value,amount:$('#r_amount').value,reason:$('#r_reason').value},currentOwner.id);saveAll();closeModal();navigate('accounts');toast('Goods return and ledger credit saved; no cash refund recorded.');};
window.__refundForm=()=>openModal(`<h2>Record actual cash refund</h2><p>Customer refund = money paid back to customer. Vendor refund = money received back from vendor. Record a goods credit separately if required.</p><label>Party</label><select id="r_party">${db.vendors.map(p=>`<option value="vendor:${p.id}">Vendor ${esc(p.name)}</option>`).join('')}${db.customers.map(p=>`<option value="customer:${p.id}">Customer ${esc(p.name)}</option>`).join('')}</select><label>Amount ₹</label><input type="number" id="r_amount"><label>Method</label><select id="r_method"><option>Cash</option><option>UPI</option><option>Bank Transfer</option></select><label>Reason</label><input id="r_reason"><button class="btn block" onclick="window.__saveRefund()">Confirm actual refund</button>`);
window.__saveRefund=()=>{const [partyType,partyId]=$('#r_party').value.split(':');refund(db,{partyType,partyId,amount:$('#r_amount').value,method:$('#r_method').value,reason:$('#r_reason').value},currentOwner.id);saveAll();closeModal();navigate('accounts');toast('Cash refund saved');};

window.__resumeUnlock=async()=>{if(!window.WholesaleNative)throw Error('Native device required');await window.WholesaleNative.unlock();deviceLocked=false;$('#deviceLockOverlay')?.remove();};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&settings.biometricLock&&window.WholesaleNative&&currentOwner){deviceLocked=true;let overlay=$('#deviceLockOverlay');if(!overlay){overlay=document.createElement('div');overlay.id='deviceLockOverlay';overlay.style.cssText='position:fixed;inset:0;z-index:10000;background:var(--bg);display:grid;place-content:center;gap:20px;padding:24px';overlay.innerHTML='<h2>Wholesale Family — Locked</h2><p>Unlock with your device credentials.</p><button class="btn" onclick="window.__resumeUnlock()">Unlock</button>';document.body.appendChild(overlay);}}});

function viewAdmin(){
 if(!isAdmin())return '';
 return `${pageHead(T('adminControls'),T('sharedSettings'))}<div class="grid grid2"><div class="card"><h2>${T('sharedSettings')}</h2><label>${T('businessName')}</label><input id="admin_biz" value="${esc(db.business.name)}"><label>${T('notice')}</label><textarea id="admin_notice">${esc(db.business.notice||'')}</textarea><div class="toggle-row"><span>${T('gstMode')}</span><input type="checkbox" id="admin_gst" ${db.business.gstEnabled?'checked':''}></div><label>${T('addVillage')}</label><input id="admin_village"><button class="btn block" onclick="window.__saveShared()">${T('saveShared')}</button><p class="muted">${T('personalPreferencesNote')}</p></div><div class="card"><h2>${T('owner')}</h2>${db.owners.map(o=>`<div class="spread"><span>${esc(o.name)} • ${T(o.role)} ${o.role==='admin'?'🔐':'🔓'}</span><button class="btn secondary" onclick="window.__editOwner('${o.id}')">${T('edit')}</button></div>`).join('')}<p>Cloud roles are managed by secure backend membership, not by local profile selection.</p><label class="btn secondary">Restore JSON backup (admin)<input type="file" accept=".json" class="hidden" onchange="window.__restoreBackup(this)"></label></div><div class="card"><h2>${T('pendingCorrections')}</h2>${db.reminders.filter(r=>r.correction).map(r=>`<div style="padding:12px 0;border-bottom:1px solid var(--line)"><p data-user-content>${esc(r.text)}</p>${statusBadge(r.status)}${r.status!=='completed'?`<button class="btn small secondary" onclick="window.__resolveCorrection('${r.id}')">${T('resolve')}</button>`:`<p data-user-content>${esc(r.resolution||'')}</p>`}</div>`).join('')||T('noData')}</div></div>`;
}
window.__saveShared=()=>{
 if(!isAdmin())throw Error('Admin only');const name=$('#admin_biz').value.trim();if(!name)throw Error('Name required');const prev=structuredClone(db.business);
 db.business.name=name;db.business.notice=$('#admin_notice').value.trim();db.business.gstEnabled=$('#admin_gst').checked;settings.gstEnabled=db.business.gstEnabled;
 const village=$('#admin_village').value.trim();if(village&&!db.villages.includes(village))db.villages.push(village);
 logActivity(db,currentOwner.id,'settings','Changed shared shop settings',village,prev,structuredClone(db.business));saveAll();navigate('admin');toast(T('saved'));
};
/* Vendor/customer profiles are full pages now; their Edit/Add/Correction actions live on the profile page. */
window.__linkedTransaction=(kind,id)=>{closeModal();if(kind==='vendor'){navigate('purchases');window.__purchaseForm();$('#f_vendor').value=id;}else{navigate('orders');window.__orderForm();$('#f_customer').value=id;}};
window.__correctionForm=(kind,id)=>openModal(`<h2>${T('correction')}</h2><p>${T('correctionNote')}</p><label>${T('reason')}</label><textarea id="correction_reason"></textarea><button class="btn block" onclick="window.__saveCorrection('${kind}','${id}')">${T('confirm')} → ${T('save')}</button>`);
window.__saveCorrection=(kind,id)=>{const reason=$('#correction_reason').value.trim();if(reason.length<5)throw Error('A detailed reason is required');const r={id:uid(),text:`Correction • ${kind} • ${id}: ${reason}`,dueDate:todayStr(),priority:'high',status:'pending',correction:{kind,id,reason},...auditStamp(currentOwner.id,db)};db.reminders.unshift(r);logActivity(db,currentOwner.id,'corrections','Requested financial correction',id,null,r);saveAll();closeModal();toast(T('saved'));};
window.__resolveCorrection=id=>{if(!isAdmin())throw Error('Admin only');openModal(`<h2>${T('resolution')}</h2><p>${T('correctionNote')}</p><textarea id="correction_resolution"></textarea><button class="btn block" onclick="window.__saveResolution('${id}')">${T('save')}</button>`);};
window.__saveResolution=id=>{if(!isAdmin())throw Error('Admin only');const r=db.reminders.find(r=>r.id===id);const text=$('#correction_resolution').value.trim();if(text.length<5)throw Error('Reconciliation reference required');r.resolution=text;r.status='completed';r.resolvedBy=currentOwner.id;r.resolvedAt=new Date().toISOString();logActivity(db,currentOwner.id,'corrections','Reviewed correction',r.id,null,{resolution:text});saveAll();closeModal();navigate('admin');};
window.__uploadHub=()=>openModal(`<div class="modal-head"><h2>${T('uploadHelp')}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><p>${T('uploadNote')}</p><button class="btn block" onclick="window.__closeModal();window.__nav('documents')">${T('addDocument')}</button><label>${T('importOld')}</label><select id="master_kind"><option value="customers">${T('customers')}</option><option value="vendors">${T('vendors')}</option><option value="products">${T('products')}</option></select><button class="btn block secondary" onclick="window.__masterTemplate()">${T('downloadCSVTemplate')}</button><label class="btn block secondary">${T('reviewImport')}<input type="file" accept=".csv" class="hidden" onchange="window.__reviewMaster(this)"></label>${isAdmin()?`<button class="btn block secondary" onclick="window.__closeModal();window.__nav('settings')">${T('importOld')} • ${T('purchases')}</button>`:''}`);
window.__masterTemplate=()=>{const kind=$('#master_kind').value;downloadFile(kind+'_template.csv',kind==='products'?'name,category,unit\nExample product,General,kg':'name,village,phone,address,notes,aliases\nExample person,Example village,9876543210,,,');};
let masterDraft=null;
window.__reviewMaster=async input=>{masterDraft=null;const f=input.files[0];if(!f)return;if(f.size>1024*1024)throw Error('CSV limit is 1MB');const kind=$('#master_kind').value;const rows=parseCSV(await f.text());if(!rows.length||rows.length>500)throw Error('CSV must contain 1–500 rows');const seen=new Set(db[kind].map(p=>p.name.trim().toLowerCase()));for(const r of rows){if(!r.name?.trim())throw Error('Every row needs a name');const key=r.name.trim().toLowerCase();if(seen.has(key))throw Error('Duplicate name: '+r.name);seen.add(key);if(kind==='products'&&r.unit&&r.unit!=='kg')throw Error('Product unit must be kg');}
 masterDraft={kind,rows};openModal(`<h2>${T('confirmTitle')} • ${T(kind)} (${rows.length})</h2><p>${T('uploadNote')}</p><div style="max-height:300px;overflow:auto">${rows.map(r=>`<p data-user-content>${esc(r.name)} • ${esc(r.village||r.category||'')} • ${esc(r.phone||'')}</p>`).join('')}</div><button class="btn block" onclick="window.__confirmMaster()">${T('confirm')} → ${T('save')}</button>`);
};
window.__confirmMaster=()=>{if(!masterDraft)throw Error('No reviewed import');const {kind,rows}=masterDraft;const next=structuredClone(db);for(const r of rows){if(next[kind].some(p=>p.name.trim().toLowerCase()===r.name.trim().toLowerCase()))throw Error('Duplicate name');const base={id:uid(),name:r.name.trim(),createdAt:new Date().toISOString()};if(kind==='products')next.products.push({...base,category:r.category||'General',unit:'kg',packaging:[],active:true,purchaseRates:[],sellingRates:[]});else{const v=r.village?.trim()||'';next[kind].push({...base,village:v,phone:r.phone||'',address:r.address||'',notes:r.notes||'',aliases:(r.aliases||'').split(',').map(x=>x.trim()).filter(Boolean),...(kind==='vendors'?{products:[]}:{})});if(v&&!next.villages.includes(v))next.villages.push(v);}}logActivity(next,currentOwner.id,kind,'Imported reviewed CSV',String(rows.length));db=next;masterDraft=null;saveAll();closeModal();navigate(kind);toast(T('saved'));};
window.__editSchedule=(kind,id)=>{const item=db[kind].find(x=>x.id===id);if(!item)return;openModal(`<h2>${T('editSchedule')}</h2><label>${T('date')}</label><input id="schedule_date" type="date" value="${esc(kind==='reminders'?item.dueDate:item.date)}"><label>${T('notes')}</label><input id="schedule_text" value="${esc(kind==='reminders'?item.text:item.driver||'')}"><button class="btn block" onclick="window.__saveSchedule('${kind}','${id}')">${T('save')}</button>`);};
window.__saveSchedule=(kind,id)=>{if(!['reminders','deliveries'].includes(kind))throw Error('Invalid schedule');const item=db[kind].find(x=>x.id===id);if(!item)throw Error('Schedule missing');if(item.correction)throw Error('Use Admin correction review');if(['completed','delivered','cancelled'].includes(item.status))throw Error('Completed schedule is locked');const prev=structuredClone(item),date=validDate($('#schedule_date').value);if(kind==='reminders'){item.dueDate=date;item.text=$('#schedule_text').value.trim();if(!item.text){Object.assign(item,prev);throw Error('Text required');}}else{item.date=date;item.driver=$('#schedule_text').value.trim();}touchRecord(item,currentOwner.id,db);logActivity(db,currentOwner.id,kind,'Edited schedule',id,prev,structuredClone(item));saveAll();closeModal();navigate(kind);};

window.__editDocument=id=>{const d=db.documents.find(x=>x.id===id);if(!d)return;openModal(`<h2>${T('edit')} • ${T('documents')}</h2><label>${T('name')}</label><input id="doc_name" value="${esc(d.name)}"><label>${T('notes')}</label><textarea id="doc_notes">${esc(d.notes||'')}</textarea><button class="btn block" onclick="window.__saveDocument('${id}')">${T('save')}</button>`);};
window.__saveDocument=id=>{const d=db.documents.find(x=>x.id===id);const name=$('#doc_name').value.trim();if(!name)throw Error('Name required');const prev={name:d.name,notes:d.notes||""};d.name=name;d.notes=$('#doc_notes').value;logActivity(db,currentOwner.id,'documents','Edited document metadata',id,prev,{name:d.name,notes:d.notes});saveAll();closeModal();navigate('documents');};

const originalSettingsV21=viewSettings,originalAdminV21=viewAdmin,originalDashboardV21=viewDashboard;
redesign=installRedesign({
 settings,db:()=>db,owner:()=>currentOwner,cloud:()=>cloud,route:()=>route,isAdmin,T,toast,openModal,closeModal,navigate,pageHead,
 renderNav,calendarDate:()=>calendarDate,saveSettings:()=>saveSettings(settings),saveAll,download:downloadFile,
 log:(module,action,details,prev=null,next=null)=>logActivity(db,currentOwner.id,module,action,details,prev,next),
 originalSettings:originalSettingsV21,originalAdmin:originalAdminV21,originalDashboard:originalDashboardV21,
 hasLocalRecords:()=>['purchases','orders','payments','expenses','documents'].some(k=>db[k].length),voiceEnabled:()=>voiceFeatureEnabled(),voiceSetEnabled:on=>window.__setVoiceFeatureEnabled(on),
 resume:async(session,cached)=>{const candidate=makeCloud();cloud=candidate;try{try{await candidate.connectSession(session);}catch(e){
   if(cached?.membership&&(!navigator.onLine||/fetch|network|timeout|abort/i.test(e.message))){candidate.startOffline(cached);}else throw e;
  }currentOwner={...db.owners.find(o=>o.id===candidate.membership.owner_id),role:candidate.membership.role};settings.currentOwnerId=currentOwner.id;if(currentOwner.role==='admin'){currentOwner=null;renderOwnerGate();}else await enterApp();}catch(e){candidate.logout();cloud=null;throw e;}}

});
viewSettings=redesign.viewSettings;viewAdmin=redesign.viewAdmin;viewDashboard=redesign.viewDashboard;renderOwnerGate=redesign.renderGate;applyTheme=redesign.apply;

ideas=installIdeas({settings,cloud:()=>cloud,owner:()=>currentOwner,isAdmin,route:()=>route,T,pageHead,navigate,openModal,closeModal,download:downloadFile,saveSettings:()=>saveSettings(settings)});

commandDrafts=installCommandDrafts({lang:()=>settings.lang,db:()=>db,cloud:()=>cloud,owner:()=>currentOwner,contactName:(kind,id)=>integrations?.contactName?.(kind,id),
 contactMatch:(kind,id,name)=>integrations?.matchContacts?.(kind,id,name)||{status:'none',candidates:[]},
 saveDraftRecord:(tool,draft,missing)=>{try{normalizeDB(db);const rec={id:uid(),tool,draft:structuredClone(draft),missing:missing||[],status:'incomplete',...(currentOwner?auditStamp(currentOwner.id,db):{}),createdBy:currentOwner?.id||''};db.commandDrafts.unshift(rec);saveAll();return true;}catch(err){toast('Draft could not be saved: '+err.message);return false;}},
 openModal,closeModal,toast,review:showConfirmation});
window.__resumeCommand=()=>commandDrafts.resume();
window.__commandAIHelp=()=>commandDrafts.gateway(new Error('provider setup'));
integrations=installIntegrations({db:()=>db,cloud:()=>cloud,owner:()=>currentOwner,isAdmin,route:()=>route,navigate,pageHead,openModal,closeModal,toast});
window.WholesaleIntegrations=integrations;
function tableRows(kind){
 if(['purchases','orders'].includes(kind))return reportRows(kind);
 if(['accounts','reports'].includes(kind))return reportRows('all');
 if(kind==='inventory')return db.products.map(p=>({product:p.name,...getStock(db,p.id)}));
 if(['contacts','messages'].includes(kind))return integrations.tableRows(kind);
 if(kind==='ideas')return ideas.repo.list().filter(x=>!x.data.deleted).map(x=>({id:x.id,title:x.data.title,description:x.data.description,category:x.data.category,tags:x.data.tags.join(', '),priority:x.data.priority,status:x.data.status,deadline:x.data.deadline,progress:x.data.progress,archived:x.data.archived,pending:!!x.pending}));
 if(Array.isArray(db[kind]))return db[kind].map(x=>Object.fromEntries(Object.entries(x).filter(([k])=>!['dataUrl','image'].includes(k)).map(([k,v])=>[k,typeof v==='object'?JSON.stringify(v):v])));
 throw Error('No table for this workspace');
}
entryTools=installEntryTools({T,tableRows,download:downloadFile,toCSV,db:()=>db,cloud:()=>cloud,isAdmin,route:()=>route,navigate,openModal,closeModal,toast});

// Catch user-action errors and block edits while a conflict needs owner review.
const writes=new Set(['__commitRecordedEdit','__archiveProfile','__saveDocument','__saveShared','__saveCorrection','__saveResolution','__confirmMaster','__saveSchedule','__savePurchase','__saveOrder','__orderStatus','__deleteOrder','__saveAdjust','__saveProduct','__deleteProduct','__saveVendor','__saveCustomer','__saveExpense','__savePayment','__saveDelivery','__deliveryDone','__markOrderDelivered','__partialDelivery','__deleteDraftRecord','__resumeDraftRecord','__saveReminder','__reminderDone','__reminderPostpone','__deleteReminder','__uploadDoc','__confirmSave','__saveOwner','__saveBiz','__importCSV','__restoreBackup','__saveLangTheme','__saveReturn','__saveRefund','__restoreZIP']);
for(const name of Object.keys(window).filter(k=>k.startsWith('__')&&typeof window[k]==='function')){
 const fn=window[name];window[name]=(...args)=>{
  try{if(writes.has(name))entryTools?.checkSelectors();if(writes.has(name)&&cloud?.revoked)throw Error('Device access revoked. Export pending work.');if(writes.has(name)&&deviceLocked)throw Error('Unlock this device first');if(writes.has(name)&&cloud?.conflict)throw Error('Cloud conflict: export draft and reload cloud before further changes.');if(writes.has(name)&&cloud?.session&&cloud.isEmpty)throw Error('Admin must initialize the empty shop first.');
   const result=fn(...args);if(result?.catch)result.catch(e=>toast(e.message||String(e)));return result;
  }catch(e){toast(e.message||String(e));}
 };
}
window.addEventListener('storage',e=>{if(e.key==='wholesale_ecosystem_v1'){if(!cloud?.session){db=loadDB();if(currentOwner){currentOwner=db.owners.find(o=>o.id===currentOwner.id);navigate(route);}}}});
window.addEventListener('online',()=>cloud?.poll());
window.addEventListener('offline',()=>cloudStatus('Offline: changes remain local drafts until sync succeeds.'));
window.addEventListener('beforeunload',e=>{if(cloud?.dirty){e.preventDefault();e.returnValue='Pending local changes';}});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});

queueMicrotask(()=>redesign.boot().catch(e=>toast(e.message)));

window.addEventListener('briefing-error',e=>toast(e.detail));
