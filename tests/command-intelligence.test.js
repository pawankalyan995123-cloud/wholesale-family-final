import test from 'node:test';
import assert from 'node:assert/strict';
import {parseShortCommand,parseDeliveryDate,findDuplicate,matchContactsForName,learnConfirmedAlias,learnFromConfirmedDraft,prepareCommand} from '../js/command-draft.js';
import {widgetData,renderWidget} from '../js/dashboard.js';
import {createPurchase,createOrder,recordPartialDelivery,changeOrderStatus,deliveredQty} from '../js/core.js';
import {validateLayout,DEFAULT_LAYOUT} from '../js/preferences.js';
import {readFileSync} from 'node:fs';

const fixture=()=>({villages:['Kongulu','Vijayawada'],vendors:[{id:'v1',name:'Srikanth',village:'Vijayawada'},{id:'v2',name:'Ramulu',village:'Ramapuram'}],customers:[{id:'c1',name:'Ramulu',village:'Vijayawada'},{id:'c2',name:'Suresh',village:'Guntur'}],products:[{id:'p1',name:'Bellam (Jaggery)',nameTe:'బెల్లం'}],purchases:[],orders:[],payments:[],expenses:[],deliveries:[],reminders:[],activity:[],inventoryMovements:[],commandDrafts:[]});

test('spec examples: all four word orders map to the same fields without a fixed sequence',()=>{
 for(const text of ['Kongulu-Vijayawada-Bellam-Srikanth-Rate 50','Srikanth - Rate 50 - Bellam - Kongulu - Vijayawada','Rate 50 Bellam Srikanth Vijayawada Kongulu','Bellam rate 50, Srikanth, Kongulu, Vijayawada']){
  const db=fixture(),r=parseShortCommand(text,db);
  assert.equal(r.tool,'create_purchase',text);
  assert.equal(r.draft.vendorId,'v1',text);
  assert.equal(r.draft.productId,'p1',text);
  assert.equal(r.draft.ratePerKg,50,text);
  assert.equal(r.draft.village,'Vijayawada',text);
  assert.equal(r.draft.location,'Kongulu',text);
  const missing=prepareCommand(r.tool,r.draft,db).missing;
  assert.ok(missing.includes('rateBasis'),'per-kg unit must be confirmed in review, not guessed: '+text);
  assert.ok(!missing.includes('vendorId')&&!missing.includes('productId')&&!missing.includes('ratePerKg'),text);
 }
});

test('order command parses customer, quantity, product, place and delivery date in any order',()=>{
 const db=fixture(),r=parseShortCommand('delivery on 30 December, 50 kg bellam, Ramulu Vijayawada ordered',db);
 assert.equal(r.tool,'create_order');assert.equal(r.draft.customerId,'c1');assert.equal(r.draft.productId,'p1');
 assert.equal(r.draft.spokenWeight,50);assert.equal(r.draft.deliveryDate,parseDeliveryDate('30 December'));
 assert.equal(parseDeliveryDate('రేపు',new Date('2026-12-25T00:00:00Z')),'2026-12-26');
});

test('spelling variations fuzzy-match known names but unknowns never invent a party',()=>{
 const db=fixture();
 const r=parseShortCommand('Rate 50 Belam Srikant Vijayawada',db);
 assert.equal(r.draft.productId,'p1');assert.equal(r.draft.vendorId,'v1');
 const none=parseShortCommand('Rate 50 Bellam Nobodyxyz Vijayawada',db);
 assert.ok(!none||!none.draft.vendorId&&!none.draft.customerId);
});

test('ambiguous vendor/customer name asks instead of guessing',()=>{
 const db=fixture();
 const r=parseShortCommand('Ramulu Bellam Rate 50 Vijayawada',db);
 assert.equal(r.tool,'ambiguous_party');
 assert.deepEqual(r.candidates.vendorIds,['v2']);assert.deepEqual(r.candidates.customerIds,['c1']);
});

test('duplicate detection matches the same party/product/date/rate/quantity only',()=>{
 const db=fixture();db.purchases=[{id:'b1',vendorId:'v1',productId:'p1',date:'2026-12-27',ratePerKg:50,totalWeight:100,totalAmount:5000}];
 assert.equal(findDuplicate('create_purchase',{vendorId:'v1',productId:'p1',date:'2026-12-27',ratePerKg:50,totalWeight:100},db).id,'b1');
 assert.equal(findDuplicate('create_purchase',{vendorId:'v1',productId:'p1',date:'2026-12-27',ratePerKg:51,totalWeight:100},db),null);
 assert.equal(findDuplicate('create_purchase',{vendorId:'v2',productId:'p1',date:'2026-12-27',ratePerKg:50,totalWeight:100},db),null);
});

test('contact matching: confirmed reuse, exact-unique suggestion, similar names need a choice, none stays none',()=>{
 const contacts=[{id:'c-a',name:'Srikanth Kumar',phones:['+9111']},{id:'c-b',name:'Srikanth Reddy',phones:['+9122']},{id:'c-c',name:'Srikanth (Vijayawada)',phones:['+9133']}];
 const links=[{party_type:'vendor',party_id:'v1',contact_id:'c-b',phone:'+9122'}];
 assert.equal(matchContactsForName('Srikanth',contacts,links,'vendor','v1').status,'confirmed');
 assert.equal(matchContactsForName('Srikanth',contacts,links,'vendor','v2').status,'multiple');
 assert.equal(matchContactsForName('Srikanth Kumar',contacts,[],null,null).status,'exact_unique');
 assert.equal(matchContactsForName('Zebra Nobody',contacts,[],null,null).status,'none');
});

test('confirmed review corrections are learned as aliases and never rewrite saved records',()=>{
 const db=fixture();
 assert.equal(learnConfirmedAlias(db,'vendor','v1','Srikant Garu'),true);
 assert.equal(learnConfirmedAlias(db,'vendor','v1','Srikant Garu'),false);
 const r=parseShortCommand('konugolu Srikant Garu Vijayawada Bellam 50 boxes',db,db.learnedAliases);
 assert.equal(r.draft.vendorId,'v1');
 const db2=fixture();db2.vendors[0].name='Srikanth Kumar';
 assert.equal(learnFromConfirmedDraft(db2,'create_purchase',{vendorId:'v1',vendorName:'Srikant',productId:'p1',productName:'Bellam (Jaggery)'}),1);
 assert.equal(db2.learnedAliases[0].name,'Srikant');assert.equal(db2.vendors[0].name,'Srikanth Kumar');
});

test('missing-field validation stays visual: command-ui contains no speech call',()=>{
 const src=readFileSync(new URL('../js/command-ui.js',import.meta.url),'utf8');
 assert.ok(!/speak\s*\(|speechSynthesis|startListening/.test(src));
 assert.ok(src.includes('missing-field')&&src.includes('Save as Draft'));
});

test('new dashboard widgets use real orders/payments/rates and validate as layouts',()=>{
 const db=fixture();
 db.purchases=[{id:'b1',vendorId:'v2',productId:'p1',date:'2026-12-20',ratePerKg:54,totalWeight:100,totalAmount:5400,createdAt:'2026-12-20'},{id:'b2',vendorId:'v2',productId:'p1',date:'2026-12-26',ratePerKg:60,totalWeight:100,totalAmount:6000,createdAt:'2026-12-26'}];
 db.orders=[{id:'o1',customerId:'c2',productId:'p1',quantity:50,unit:'kg',rate:70,totalAmount:3500,date:'2026-12-26',deliveryDate:'2026-12-27',status:'new',paidAmount:0},{id:'o2',customerId:'c2',productId:'p1',quantity:10,unit:'kg',rate:70,totalAmount:700,date:'2026-12-26',deliveryDate:'2026-12-30',status:'new',paidAmount:0},{id:'o3',customerId:'c2',productId:'p1',quantity:5,unit:'kg',rate:70,totalAmount:350,date:'2026-12-20',deliveryDate:'2026-12-27',status:'delivered',paidAmount:0}];
 const d=widgetData(db,'2026-12-27');
 assert.equal(d.todayDeliveries.length,1);assert.equal(d.todayDeliveries[0].id,'o1');
 assert.deepEqual(d.upcomingOrders.map(o=>o.id),['o2']);
 assert.equal(d.rateTracker[0].rate,60);assert.equal(d.rateTracker[0].previousRate,54);assert.equal(d.rateTracker[0].vendor,'Ramulu');
 assert.ok(d.upcomingPayments.some(x=>x.kind==='vendor'&&x.amount===11400));
 assert.ok(d.upcomingPayments.some(x=>x.kind==='customer'));
 assert.ok(d.briefingLines[0].includes('Today deliveries: 1'));
 for(const id of ['todayDeliveries','upcomingPayments','upcomingOrders','rateTracker'])assert.ok(renderWidget(id,'medium',{db,T:k=>k,date:'2026-12-27'}).includes('widget-content'));
 assert.ok(validateLayout(DEFAULT_LAYOUT).length>=11);
 // drafts never enter financial totals
 const beforeTotals=JSON.stringify(widgetData(db,'2026-12-27').totals);
 db.commandDrafts=[{id:'d1',tool:'create_order',draft:{customerId:'c2',quantity:999,rate:999},missing:['rate']}];
 assert.equal(JSON.stringify(widgetData(db,'2026-12-27').totals),beforeTotals);
});

test('partial delivery deducts stock once per quantity and final delivery moves only the remainder',()=>{
 const db={business:{gstEnabled:false},products:[{id:'p1',name:'Bellam',purchaseRates:[],sellingRates:[]}],vendors:[{id:'v1',name:'V'}],customers:[{id:'c1',name:'C'}],purchases:[],orders:[],payments:[],expenses:[],deliveries:[],reminders:[],activity:[],inventoryMovements:[],returns:[],refunds:[]};
 createPurchase(db,{vendorId:'v1',productId:'p1',boxes:10,weightPerBox:100,ratePerKg:50,date:'2026-12-20',paidAmount:0},'o1');
 const o=createOrder(db,{customerId:'c1',productId:'p1',quantity:100,rate:70,date:'2026-12-21',deliveryDate:'2026-12-27',paidAmount:0},'o1');
 recordPartialDelivery(db,o.id,40,'o1');
 assert.equal(deliveredQty(db,o.id),40);
 assert.throws(()=>recordPartialDelivery(db,o.id,61,'o1'),/exceeds remaining/);
 changeOrderStatus(db,o.id,'delivered','o1');
 changeOrderStatus(db,o.id,'delivered','o1'); // repeated click: no second deduction, no throw
 const live=db.inventoryMovements.filter(m=>m.productId==='p1');
 assert.equal(live.filter(m=>m.type==='purchase_in').reduce((a,m)=>a+m.qtyKg,0),1000);
 assert.equal(live.filter(m=>m.type==='delivery_out').reduce((a,m)=>a+m.qtyKg,0),100);
 assert.equal(db.orders[0].status,'delivered');
 assert.throws(()=>recordPartialDelivery(db,o.id,1,'o1'),/locked/);
});
