import test from 'node:test';
import assert from 'node:assert/strict';
import {parseShortCommand,prepareCommand,gatewayAdvice} from '../js/command-draft.js';
const fixture=()=>({vendors:[{id:'v1',name:'Ramulu',village:'Vijayawada'},{id:'v2',name:'Ramulu',village:'Guntur'}],customers:[{id:'c1',name:'Suresh',village:'Guntur'}],products:[{id:'p1',name:'Bellam (Jaggery)',nameTe:'బెల్లం'}]});
test('short purchase retains all slots and asks for product/ambiguous units, not a repeated sentence',()=>{
 const db=fixture(),before=JSON.stringify(db),p=parseShortCommand('konugolu-vijayawada-ramulu--50boxlu-250kgs-75rupesss',db);
 assert.equal(p.draft.vendorId,'v1');assert.equal(p.draft.boxes,50);assert.equal(p.draft.spokenWeight,250);assert.equal(p.draft.ratePerKg,75);
 assert.deepEqual(prepareCommand(p.tool,p.draft,db).missing.sort(),['productId','rateBasis','weightBasis']);assert.equal(JSON.stringify(db),before);
});
test('confirmed total kg converts once to per-box weight: 50 boxes, total250kg, rate75 = 18750',()=>{
 const db=fixture(),p=parseShortCommand('konugolu Vijayawada Ramulu 50boxlu total 250kgs rate 75 per kg Bellam',db);
 const r=prepareCommand(p.tool,p.draft,db);assert.deepEqual(r.missing,[]);assert.equal(r.draft.weightPerBox,5);assert.equal(r.draft.totalWeight,250);assert.equal(r.draft.boxes*r.draft.weightPerBox*r.draft.ratePerKg,18750);
});
test('explicit kg per box is different from total kg; neither rate nor weight defaults silently',()=>{
 const db=fixture(),p=parseShortCommand('konugolu Ramulu Vijayawada Bellam 50 boxes 25kg per box 54 rate per kg',db),r=prepareCommand(p.tool,p.draft,db);
 assert.deepEqual(r.missing,[]);assert.equal(r.draft.totalWeight,1250);assert.equal(r.draft.weightPerBox,25);
 const missing=parseShortCommand('konugolu Ramulu Vijayawada 50 boxes',db);assert.ok(prepareCommand(missing.tool,missing.draft,db).missing.includes('spokenWeight'));assert.ok(prepareCommand(missing.tool,missing.draft,db).missing.includes('ratePerKg'));
});
test('village disambiguates identical party names; without it popup must select a record ID',()=>{
 const db=fixture(),p=parseShortCommand('konugolu Ramulu Bellam 50boxlu 250kgs 75rate',db);assert.equal(p.draft.vendorId,undefined);assert.ok(prepareCommand(p.tool,p.draft,db).missing.includes('vendorId'));
});
test('Telugu aliases and numerals normalize without inventing a person or product',()=>{
 const db=fixture();db.vendors[0].nameTe='రాములు';db.vendors[0].village='విజయవాడ';
 const p=parseShortCommand('కొనుగోలు విజయవాడ రాములు బెల్లం ౫౦ బాక్సులు మొత్తం ౨౫౦ కిలోలు ౭౫ రేటు కిలోకు',db);
 assert.equal(p.draft.vendorId,'v1');assert.equal(p.draft.boxes,50);assert.equal(p.draft.spokenWeight,250);assert.equal(p.draft.productId,'p1');
});
test('sale uses customer and total kg; it is an order draft, never a silently delivered sale',()=>{
 const db=fixture(),p=parseShortCommand('ammakam Guntur Suresh Bellam 2 boxes total 10kg 75rate per kg',db),r=prepareCommand(p.tool,p.draft,db);
 assert.equal(r.tool,'create_order');assert.equal(r.draft.customerId,'c1');assert.equal(r.draft.quantity,10);assert.equal(r.draft.status,undefined);assert.deepEqual(r.missing,[]);
});
test('pavula/kegila denote piece weight, never a guessed weight for a whole box',()=>{
 const db=fixture();for(const [word,weight]of [['pavula',0.25],['kegila',1]]){
  const p=parseShortCommand(`konugolu Ramulu Vijayawada Bellam 50 ${word} box 75 rate per kg`,db);assert.equal(p.draft.boxes,50);assert.equal(p.draft.pieceWeight,weight);
  assert.ok(prepareCommand(p.tool,p.draft,db).missing.includes('piecesPerBox'));
  p.draft.piecesPerBox=20;const r=prepareCommand(p.tool,p.draft,db);assert.equal(r.draft.totalWeight,50*20*weight);assert.deepEqual(r.missing,[]);
 }
});
test('missing payment amount/person goes to editable fields; payer direction is not guessed',()=>{
 const db=fixture(),p=parseShortCommand('payment',db),r=prepareCommand(p.tool,p.draft,db);assert.deepEqual(r.missing,['partyType','partyId','amount']);
 const q=parseShortCommand('Ramulu paid 500',db);assert.equal(q.draft.partyId,undefined);assert.equal(q.draft.amount,500);
});
test('short expense keeps description, asks only missing amount and keeps reminder intentions separate',()=>{
 const db=fixture(),p=parseShortCommand('kharchu diesel',db);assert.equal(p.draft.title,'diesel');assert.deepEqual(prepareCommand(p.tool,p.draft,db).missing,['amount']);assert.equal(parseShortCommand('repu Ramulu payment 500 ivvali',db),null);
});
test('confirmed linked contact alias resolves only its own supplier/customer ID',()=>{
 const db=fixture(),p=parseShortCommand('konugolu Phone Ramulu 50 boxes',db,[{kind:'vendor',partyId:'v1',name:'Phone Ramulu'}]);
 // The business name Ramulu also matches v2; village or explicit selection still required.
 assert.equal(p.draft.vendorId,undefined);
 db.vendors[0].name='Business R';db.vendors[1].name='Other';
 assert.equal(parseShortCommand('konugolu Phone Ramulu 50 boxes',db,[{kind:'vendor',partyId:'v1',name:'Phone Ramulu'}]).draft.vendorId,'v1');
});
test('legacy unlabelled purchase commands remain on their established parser path',()=>assert.equal(parseShortCommand('Ramulu purchase Bellam 50 25 54',fixture()),null));
test('gateway advice is actionable without exposing raw provider errors or credentials',()=>{
 for(const [err,expected]of [['401 JWT expired','sign-in'],['404 not found','deploy'],['master key missing','INTEGRATION_MASTER_KEY'],['No active AI provider','active AI provider'],['429 quota','limit'],['network failed secret-test-key','internet']]){const s=gatewayAdvice(new Error(err));assert.ok(s.includes(expected),s);assert.ok(!s.includes('secret-test-key'));}
});
test('changing packing pieces recalculates total, never retains the previous derived kg',()=>{
 const db=fixture(),p=parseShortCommand('konugolu Ramulu Vijayawada Bellam 50 pavula box 75 rate per kg',db);
 p.draft.piecesPerBox=20;let r=prepareCommand(p.tool,p.draft,db);assert.equal(r.draft.totalWeight,250);
 r.draft.piecesPerBox=40;r=prepareCommand(r.tool,r.draft,db);assert.equal(r.draft.totalWeight,500);assert.equal(r.draft.weightPerBox,10);
});
test('known box type fixes piece weight even when an AI response supplied an incorrect number',()=>{
 const db=fixture(),r=prepareCommand('create_purchase',{vendorId:'v1',productId:'p1',sourceTranscript:'pavula',boxType:'pavula',pieceWeight:50,piecesPerBox:20,boxes:2,ratePerKg:75,rateBasis:'kg'},db);assert.equal(r.draft.pieceWeight,0.25);assert.equal(r.draft.totalWeight,10);
});
test('AI draft schemas allow incomplete slots, while local validation still blocks financial writes',async()=>{
 const {AGENT_TOOLS}=await import('../js/ai.js');for(const name of ['create_purchase','create_order','record_payment','add_expense','add_reminder']){const schema=AGENT_TOOLS.find(t=>t.name===name).input_schema;assert.deepEqual(schema.required,[]);assert.ok(prepareCommand(name,{},fixture()).missing.length>0);}
});
