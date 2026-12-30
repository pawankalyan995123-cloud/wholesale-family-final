// Store - LocalStorage DB (demo) + Supabase-ready layer
// In production, replace save() with Supabase queries. Schema in supabase-schema.sql
const LS_KEY = "wholesale_ecosystem_v1";
const SETTINGS_KEY = "wholesale_settings_v1";

export function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,8); }
export function todayStr(){ return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()); }
export function fmtINR(n){ return "₹" + Number(n||0).toLocaleString("en-IN"); }
export function fmtDate(d){ try{ return new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});}catch{return d;} }

function seed(){
  const now = new Date().toISOString();
  return {
    business:{ id:"biz1", name:"Wholesale Family", gstin:"", address:"", gstEnabled:false },
    owners:[
      {id:"o1", name:"Owner 1", nameTe:"యజమాని 1", photo:"", pin:"1234", role:"owner", lang:"te", notif:true},
      {id:"o2", name:"Owner 2", nameTe:"యజమాని 2", photo:"", pin:"1234", role:"owner", lang:"te", notif:true},
      {id:"o3", name:"Owner 3", nameTe:"యజమాని 3", photo:"", pin:"1234", role:"admin", lang:"te", notif:true},
    ],
    villages:["Ramapuram","Srinivasapuram","Lakshmi Nagar"],
    products:[
      {id:"p1", name:"Bellam (Jaggery)", nameTe:"బెల్లం", category:"Sweet", unit:"kg", packaging:[{type:"Box 25kg", weight:25},{type:"Bag 50kg", weight:50}], photo:"", active:true, purchaseRates:[{rate:54,date:now}], sellingRates:[{rate:62,date:now}]},
      {id:"p2", name:"Rice", nameTe:"బియ్యం", category:"Grains", unit:"kg", packaging:[{type:"Bag 50kg", weight:50},{type:"Bag 1kg", weight:1}], photo:"", active:true, purchaseRates:[{rate:38,date:now}], sellingRates:[{rate:45,date:now}]},
      {id:"p3", name:"Wheat Flour", nameTe:"గోధుమ పిండి", category:"Grains", unit:"kg", packaging:[{type:"Bag 10kg", weight:10}], photo:"", active:true, purchaseRates:[{rate:32,date:now}], sellingRates:[{rate:40,date:now}]},
    ],
    vendors:[
      {id:"v1", name:"Ramulu", village:"Ramapuram", phone:"9876543210", address:"", products:["p1"], notes:"", createdAt:now},
      {id:"v2", name:"Suresh Traders", village:"Srinivasapuram", phone:"9876543211", address:"", products:["p2"], notes:"", createdAt:now},
    ],
    customers:[
      {id:"c1", name:"Suresh", village:"Ramapuram", phone:"9876543212", address:"", notes:"", createdAt:now},
      {id:"c2", name:"Lakshmi Store", village:"Lakshmi Nagar", phone:"9876543213", address:"", notes:"", createdAt:now},
    ],
    returns:[],refunds:[],purchases:[], orders:[], payments:[], expenses:[], inventory:[], deliveries:[], reminders:[], documents:[], activity:[], notifications:[], commandDrafts:[], learnedAliases:[], partialDeliveries:[],
    monthlySummaries:[], // kept forever even after archive
    inventoryMovements:[],
  };
}

export function loadDB(){
  try{
    const raw = localStorage.getItem(LS_KEY);
    if(raw){ const db = JSON.parse(raw); if(db && db.business) return normalizeDB(db); }
  }catch(e){ console.error(e); }
  const db = seed();
  saveDB(db);
  return db;
}
export function normalizeDB(db){
 // Additive, backward-compatible defaults. Drafts/aliases/partials live in the
 // existing shop_state snapshot (like returns/refunds) so they sync atomically
 // with the shop revision and never need a destructive schema change.
 if(!Array.isArray(db.commandDrafts))db.commandDrafts=[];
 if(!Array.isArray(db.learnedAliases))db.learnedAliases=[];
 if(!Array.isArray(db.partialDeliveries))db.partialDeliveries=[];
 if(!Array.isArray(db.returns))db.returns=[];
 if(!Array.isArray(db.refunds))db.refunds=[];
 if(db.navDefaults!==undefined&&(!db.navDefaults||typeof db.navDefaults!=='object'||Array.isArray(db.navDefaults)))db.navDefaults=undefined;
 return db;
}
export function saveDB(db){ localStorage.setItem(LS_KEY, JSON.stringify(db)); }

export function loadSettings(){
  const def = {
    lang:"te", theme:"liquid", dark:true,
    ai:{ baseUrl:"https://api.llmsrelay.com", apiKey:"", model:"claude-sonnet-4-5", useGateway:true },
    supabase:{ url:"", anonKey:"", connected:false },
    gstEnabled:false, keepMonths:12, autoArchive:false,
    currentOwnerId:"o1", isAdmin:false,
  };
  try{ const s = JSON.parse(localStorage.getItem(SETTINGS_KEY)); if(s) { delete s.ai?.apiKey; return {...def, ...s, ai:{...def.ai, ...(s.ai||{})}, supabase:{...def.supabase, ...(s.supabase||{})}}; } }catch{}
  return def;
}
export function saveSettings(s){ const clean=structuredClone(s); delete clean.ai.apiKey; localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean)); }

// Activity log - every action records owner, time, module, prev/new
export function logActivity(db, ownerId, module, action, details, prev=null, next=null){
  const entry = { id:uid(), ownerId, module, action, details, prev, next, at:new Date().toISOString(), reversible: false };
  db.activity.unshift(entry);
  if(db.activity.length>500) db.activity = db.activity.slice(0,500);
  return entry;
}

// Inventory helpers - prevent duplicate deductions
export function getStock(db, productId){
  let total=0, reserved=0;
  db.inventoryMovements.filter(m=>m.productId===productId).forEach(m=>{
    if(m.type==="purchase_in") total+=m.qtyKg;
    if(m.type==="order_reserve") reserved+=m.qtyKg;
    if(m.type==="delivery_out"){ total-=m.qtyKg; reserved-=m.qtyKg; }
    if(m.type==="cancel_release") reserved-=m.qtyKg;
    if(m.type==="return_in") total+=m.qtyKg;
    if(m.type==="damage_out") total-=m.qtyKg;
    if(m.type==="adjust") total+=m.qtyKg;
  });
  return { total: Math.max(0,total), reserved: Math.max(0,reserved), available: Math.max(0,total-reserved) };
}
export function addMovement(db, productId, type, qtyKg, refId, reason=""){
  if(['purchase_in','order_reserve','delivery_out','cancel_release'].includes(type)){
    const existing=db.inventoryMovements.find(m=>m.refId===refId&&m.type===type);
    if(existing)return existing;
  }
  if(!Number.isFinite(Number(qtyKg)))throw Error('Invalid stock quantity');
  const m = { id:uid(), productId, type, qtyKg:Number(qtyKg)||0, refId, reason, at:new Date().toISOString() };
  db.inventoryMovements.push(m);
  return m;
}

// Balances
export function vendorBalance(db, vendorId){
  const purch = db.purchases.filter(p=>p.vendorId===vendorId).reduce((s,p)=>s+Number(p.totalAmount||0),0);
  const paid = db.payments.filter(p=>p.partyId===vendorId && p.partyType==="vendor").reduce((s,p)=>s+Number(p.amount||0),0);
  const credit=(db.returns||[]).filter(r=>r.kind==='purchase'&&r.partyId===vendorId).reduce((s,r)=>s+Number(r.amount),0);
  const refunded=(db.refunds||[]).filter(r=>r.partyType==='vendor'&&r.partyId===vendorId).reduce((s,r)=>s+Number(r.amount),0);
  return { purchased:purch, paid,credit,refunded,balance:Math.round((purch-credit-paid+refunded)*100)/100 };
}
export function customerBalance(db, customerId){
  const ord = db.orders.filter(o=>o.customerId===customerId && o.status!=="cancelled").reduce((s,o)=>s+Number(o.totalAmount||0),0);
  const paid = db.payments.filter(p=>p.partyId===customerId && p.partyType==="customer").reduce((s,p)=>s+Number(p.amount||0),0);
  const credit=(db.returns||[]).filter(r=>r.kind==='order'&&r.partyId===customerId).reduce((s,r)=>s+Number(r.amount),0);
  const refunded=(db.refunds||[]).filter(r=>r.partyType==='customer'&&r.partyId===customerId).reduce((s,r)=>s+Number(r.amount),0);
  return { ordered:ord, paid,credit,refunded,balance:Math.round((ord-credit-paid+refunded)*100)/100 };
}

// Calculations - Decimal-safe (use cents)
export function calcPurchase({boxes, weightPerBox, ratePerKg}){
  const b=Number(boxes)||0, w=Number(weightPerBox)||0, r=Number(ratePerKg)||0;
  const totalWeight = Math.round(b*w*100)/100;
  const totalAmount = Math.round(totalWeight*r*100)/100;
  return { totalWeight, totalAmount };
}
export function calcOrder({quantity, rate}){
  const q=Number(quantity)||0, r=Number(rate)||0;
  return { totalAmount: Math.round(q*r*100)/100 };
}

// Backup / Export
export function exportJSON(db){ return JSON.stringify(db, null, 2); }
export function downloadFile(name, content, type="application/json"){
  const blob = new Blob([content], {type});
  if(globalThis.window?.WholesaleNative){window.WholesaleNative.saveBlob(name,blob).catch(e=>alert('Export failed: '+e.message));return;}
  const url = URL.createObjectURL(blob);
  const a=document.createElement("a"); a.href=url; a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export function toCSV(rows){
  if(!rows.length) return "";
  const headers = [...new Set(rows.flatMap(r=>Object.keys(r)))];
  const esc = v=>{ let s=String(v??""); if(typeof v!=='number'&&(/^[=+@\-\t\r]/.test(s)||/^\s+[=+@-]/.test(s)))s="'"+s; return /[",\n\r]/.test(s)? `"${s.replace(/"/g,'""')}"`:s; };
  return "\uFEFF"+[headers.map(esc).join(","), ...rows.map(r=>headers.map(h=>esc(r[h])).join(","))].join("\n");
}

// Auto-archive logic - keep 12 months live, archive older, keep monthly summaries forever
export function autoArchive(db, keepMonths=12){
  // Read-only export. Deleting transaction rows breaks balances and stock references.
  // Retention must only run after verified external backup and carry-forward design.
  const cutoff=new Date();cutoff.setMonth(cutoff.getMonth()-keepMonths);
  const date=cutoff.toISOString().slice(0,10);
  return {schemaVersion:1,exportedAt:new Date().toISOString(),note:'Read-only historical export; no records deleted',
    purchases:db.purchases.filter(p=>p.date<date),orders:db.orders.filter(o=>o.date<date),
    payments:db.payments.filter(p=>p.date<date),expenses:db.expenses.filter(e=>e.date<date),
    documents:db.documents.filter(d=>d.createdAt?.slice(0,10)<date)};
}

// Storage estimate for UI (20 photos/day compressed)
export function storageEstimate(db){
  const fileCount = db.documents.length;
  const estMB = db.documents.reduce((s,d)=>s+(d.size||((d.dataUrl?.length||0)*.75)),0)/1024/1024;
  const dbMB = (JSON.stringify(db).length/1024/1024);
  return { fileCount, estMB: Math.round(estMB*10)/10, dbMB: Math.round(dbMB*100)/100, filePct: Math.min(100, estMB/1024*100), dbPct: Math.min(100, dbMB/500*100) };
}

// Supabase-ready stub - when URL+key provided, this will use @supabase/supabase-js via CDN dynamic import
export async function supabaseTest(settings){
  if(!settings.supabase.url||!settings.supabase.anonKey)return {ok:false,msg:'URL and public anon key required'};
  try{const r=await fetch(settings.supabase.url.replace(/\/$/,'')+'/auth/v1/settings',{headers:{apikey:settings.supabase.anonKey}});
    return {ok:r.ok,msg:r.ok?'Project reachable. Sign in to enable shared sync.':'Project/API key rejected'};
  }catch(e){return {ok:false,msg:e.message};}
}
