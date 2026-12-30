import {word,icon,GROUPS,dock,commandCTA,sectionFor} from './workspace.js';
import {parseShortCommand,prepareCommand,gatewayAdvice} from './command-draft.js';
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
import {createPurchase,createOrder,changeOrderStatus,recordPayment,addExpense,validateBackup,parseCSV,importPurchases,positive,validDate} from './core.js';
import {ShopCloud} from './cloud.js';
import { loadDB, saveDB, loadSettings, saveSettings, logActivity, getStock, addMovement, vendorBalance, customerBalance, calcPurchase, calcOrder, exportJSON, downloadFile, toCSV, autoArchive, storageEstimate, supabaseTest, uid, todayStr, fmtINR, fmtDate } from "./store.js";
import { t } from "./i18n.js";
import { startListening, speak, stopSpeak, AGENT_TOOLS, localParse } from "./ai.js";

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

const $ = (s)=>document.querySelector(s);
const $$ = (s)=>[...document.querySelectorAll(s)];
const esc = (s)=>String(s??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ownerName = (id)=> db.owners.find(o=>o.id===id)?.name || id;
const prodName = (id)=> db.products.find(p=>p.id===id)?.name || id;
const vendorName = (id)=> [integrations?.contactName?.('vendor',id),db.vendors.find(v=>v.id===id)?.name].filter(Boolean).join(' · ') || id;
const custName = (id)=> [integrations?.contactName?.('customer',id),db.customers.find(c=>c.id===id)?.name].filter(Boolean).join(' · ') || id;
const partyHTML=(kind,p)=>{const linked=integrations?.contactName?.(kind,p.id);return linked?`<span data-user-content>${esc(linked)}</span><small class="muted" style="display:block" data-user-content>${esc(p.name)} · ${esc(p.village||'')}</small>`:esc(p.name);};
const contactButton=(kind,id)=>`<button class="btn small secondary" onclick="window.__linkParty('${kind}','${id}')">Link / review phone contact</button>`;
const T = (k)=> t(k, settings.lang);
const draftLabel=k=>T(({vendorName:"vendor",customerName:"customer",productName:"product",partyName:"name",partyType:"type",ratePerKg:"rate",paidAmount:"paid",totalAmount:"total",deliveryDate:"deliveryDate",dueDate:"dueDate",method:"method",text:"text",title:"title"})[k]||k);
const localizeUI=root=>translateUI(root,settings.lang);
const isAdmin = ()=> cloud?.session ? cloud.membership?.role==="admin" : currentOwner?.role==="admin";

function toast(msg){ const el=document.createElement("div"); el.className="toast"; el.textContent=msg; $("#toastRoot").appendChild(el);localizeUI(el); setTimeout(()=>el.remove(),3200); }
function applyTheme(){
  document.documentElement.dataset.theme = settings.dark ? "dark" : (settings.theme==="original" ? "original" : "apple");
  document.documentElement.lang = settings.lang==="en" ? "en" : "te";
}
function saveAll(){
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
  settings.gstEnabled=!!db.business.gstEnabled;saveSettings(settings);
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
  {id:"messages",icon:"✉",en:"Messages",te:"సందేశాలు"},
  {id:"ideas",icon:"💡",en:"Ideas",te:"ఆలోచనలు"},
  {id:"assistant", icon:"🤖", en:"AI Assistant", te:"AI అసిస్టెంట్"},
  {id:"calendar", icon:"▦", en:"Calendar", te:"క్యాలెండర్"},
  {id:"admin", icon:"👑", en:"Admin", te:"అడ్మిన్"},
  {id:"settings", icon:"⚙️", en:"Settings", te:"సెట్టింగ్స్"},
];
function pinned(id){return (settings.pins||DEFAULT_PINS).includes(id);}
function renderNav(){
 const lang=settings.lang,active=sectionFor(route);
 $('#sidebar').innerHTML=`<button class="sidebar-toggle" aria-label="Collapse or expand sidebar" onclick="window.__collapseSidebar()">☰</button><div class="logo"><span class="brand-mark">W</span><div>${esc(db.business.name)}<small data-user-content>${esc(currentOwner?.name||'')}</small></div></div><div class="brand-divider" aria-hidden="true">◆</div><nav class="workspace-rail" aria-label="Main sections">${[['home','dashboard'],['trade','trade'],['money','accounts'],['organize','organize'],['connect','connect']].map(([key,id])=>`<button class="nav-item ${active===key||route===id?'active':''}" onclick="window.__nav('${id}')">${icon(key)}<span>${word(key,lang)}</span></button>`).join('')}</nav>${commandCTA(lang)}<div class="rail-shortcuts"><small>${word('favorites',lang)}</small>${(settings.pins||DEFAULT_PINS).filter(id=>id!=='dashboard'&&id!=='admin').map(id=>NAV.find(n=>n.id===id)).filter(Boolean).slice(0,6).map(n=>`<button class="nav-item" onclick="window.__nav('${n.id}')"><span>${n.icon}</span><span>${T(n.id)}</span></button>`).join('')}</div><div class="rail-footer"><button class="nav-item" onclick="window.__nav('settings')">⚙ <span>${T('settings')}</span></button>${isAdmin()?`<button class="nav-item" onclick="window.__nav('admin')">♔ <span>${T('admin')}</span></button>`:''}<button class="nav-item" onclick="window.__switchOwner()">⇄ <span>${T('logout')}</span></button><small>Wholesale Family · 3.4</small></div>`;
 $('#bottomNav').innerHTML=dock(route,lang);
 $('#micFab').innerHTML=icon('enter')+`<span>${word('enter',lang)}</span>`;$('#micFab').setAttribute('aria-label',word('enter',lang));$('#micFab').title=word('enter',lang);
}
window.__collapseSidebar=()=>{settings.sidebarCollapsed=!settings.sidebarCollapsed;saveSettings(settings);document.documentElement.dataset.sidebar=settings.sidebarCollapsed?'collapsed':'expanded';};
window.__nav = (r)=>{redesign?.endEditing();navigate(r);};
window.__switchOwner = ()=>{redesign?.endEditing();window.__cancelVoice?.();route='dashboard';$('#main').innerHTML='';settings.resumeProfile=null;saveSettings(settings); currentOwner=null;settings.isAdmin=false;pendingConfirm=null;stopSpeak();renderOwnerGate(); };
window.__closeModal = ()=> closeModal();

function navigate(r,{preserveScroll=false}={}){
  const oldScroll=window.scrollY;const nested=[...document.querySelectorAll(".editor-workspace")].map(el=>el.scrollTop);
  if(typeof voiceActive!=="undefined"&&(voiceActive||rec)&&r!==route)window.__cancelVoice();
  if(r!=="admin"&&redesign)redesign.cancelPreview();
  if(r==="admin"&&!isAdmin())return toast(T("adminOnly"));
  if(r!==route){searchText="";pendingConfirm=null;} route=r; renderNav();
  const main=$("#main");
  const views={dashboard:viewDashboard,purchases:viewPurchases,orders:viewOrders,inventory:viewInventory,products:viewProducts,customers:viewCustomers,vendors:viewVendors,accounts:viewAccounts,deliveries:viewDeliveries,reminders:viewReminders,reports:viewReports,documents:viewDocuments,assistant:viewAssistant,settings:viewSettings,admin:viewAdmin,calendar:viewCalendar,trade:()=>viewWorkspaceGroup('trade'),organize:()=>viewWorkspaceGroup('organize'),connect:()=>viewWorkspaceGroup('connect'),contacts:()=>integrations.renderContacts(),messages:()=>integrations.renderMessages(),ideas:()=>ideas.render()};
  main.innerHTML = (views[r]||viewDashboard)();
  if(r==='settings'){
   main.querySelectorAll('[data-admin-settings]').forEach(e=>{e.hidden=true;});

   main.querySelectorAll('.card').forEach(c=>{if(c.textContent.includes('Security & Admin')){c.querySelectorAll('label,button').forEach(e=>e.hidden=true);}});
  }
  localizeUI(main);
  window.scrollTo(0,preserveScroll?oldScroll:0);if(preserveScroll)document.querySelectorAll(".editor-workspace").forEach((el,i)=>el.scrollTop=nested[i]||0);redesign?.updatePhonePreview();if(r==='ideas')queueMicrotask(()=>ideas?.poll());queueMicrotask(()=>integrations?.poll());
  // bind search if present
  const sb=$("#globalSearch"); if(sb){sb.value=searchText;sb.addEventListener("input",()=>{searchText=sb.value;renderTableOnly(r);});}
}

// ---------- Modal ----------
function openModal(html){ $("#modalRoot").innerHTML=`<div class="modal-overlay" onclick="if(event.target===this)window.__closeModal()"><div class="modal">${html}</div></div>`;localizeUI($("#modalRoot"));
 const panel=$('#modalRoot .modal');if(panel&&!panel.querySelector('.close-btn')&&!panel.textContent.includes(T('cancel'))){const cancel=document.createElement('button');cancel.className='btn block secondary modal-cancel';cancel.textContent=T('cancel');cancel.onclick=closeModal;panel.append(cancel);}
 (()=>{const first=[...panel?.querySelectorAll('input:not([type=file]):not([type=checkbox]):not([type=hidden]),textarea')||[]].find(el=>el.getClientRects().length&&!el.disabled);panel?.querySelectorAll('input[type=number]').forEach(el=>el.inputMode='decimal');if(first&&!first.readOnly)first.focus({preventScroll:true});})();
}
function closeModal(){ $("#modalRoot").innerHTML=""; pendingConfirm=null; integrations?.modalClosed(); }
window.__closeModal = closeModal;

// ---------- Helpers for tables ----------
function pageHead(title, subtitle, actions=""){
  return `<div class="page-head"><div><h1>${title}</h1><div class="muted">${subtitle||""}</div></div><div class="toolbar">${actions}${['purchases','orders','inventory','products','customers','vendors','deliveries','reminders','accounts'].includes(route)?`<button class="btn secondary" onclick="window.__uploadHub()">📤 ${T('uploadFile')}</button>`:''}</div></div>
  ${['assistant','trade','organize','connect','calendar'].includes(route)?'':`<div class="search-bar"><input id="globalSearch" placeholder="${T("search")}"><button class="btn secondary" onclick="window.__nav('${route}')">↻</button></div>`}`;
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
window.__viewPurchase = (id)=>{ const p=db.purchases.find(x=>x.id===id); if(!p) return; openModal(`<div class="modal-head"><h2>${T("purchases")}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><pre style="white-space:pre-wrap;background:var(--card2);padding:16px;border-radius:12px">${esc(JSON.stringify(p,null,2))}</pre><div class="flex"><button class="btn" onclick="window.__printReport('Purchase','purchase','${p.id}')">${T("print")}</button><button class="btn secondary" onclick="window.__correctionForm('purchase','${p.id}')">${T("correction")}</button><button class="btn secondary" onclick="window.__exportCSV('purchases')">${T("exportExcel")}</button></div>`); };
window.__deletePurchase=()=>toast('Financial deletion disabled. Record a documented correction after reconciliation.');

// ---------- Orders ----------
function viewOrders(){
  const q=searchText.toLowerCase();
  const rows=db.orders.filter(o=>!q||(JSON.stringify(o)+custName(o.customerId)+prodName(o.productId)).toLowerCase().includes(q));
  return `${pageHead(T("orders"), T("walkinNote"), `<button class="btn" onclick="window.__orderForm()">+ ${T("addOrder")}</button><button class="btn secondary" onclick="window.__exportCSV('orders')">⬇ Excel</button>`)}
  ${rows.length? `<div class="table-wrap"><table><thead><tr><th>${T("date")}</th><th>${T("customer")}</th><th>${T("product")}</th><th>${T("quantity")}</th><th>${T("rate")}</th><th>${T("total")}</th><th>${T("status")}</th><th></th></tr></thead><tbody>
  ${rows.map(o=>`<tr><td>${fmtDate(o.date)}</td><td>${esc(custName(o.customerId))}</td><td>${esc(prodName(o.productId))}</td><td>${o.quantity} ${esc(o.unit||"kg")}</td><td>₹${o.rate}</td><td><b>${fmtINR(o.totalAmount)}</b></td><td>${statusBadge(o.status)}<div class="muted">Paid ${fmtINR(o.paidAmount||0)}</div></td><td><select onchange="window.__orderStatus('${o.id}',this.value)">${["new","confirmed","preparing","ready","dispatched","delivered","cancelled"].map(s=>`<option ${o.status===s?"selected":""}>${s}</option>`).join("")}</select> <button class="btn small secondary" onclick="window.__correctionForm('order','${o.id}')">${T("correction")}</button><button class="btn small red" onclick="window.__deleteOrder('${o.id}')">✕</button></td></tr>`).join("")}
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
window.__saveAdjust = ()=>{ const r=$("#f_reason").value.trim(); if(!r) return toast("Reason required"); const qty=Number($("#f_qty").value);if(!Number.isFinite(qty)||qty===0)throw Error("Non-zero quantity required");if(getStock(db,$("#f_product").value).available+qty<0)throw Error("Cannot remove reserved/unavailable stock");addMovement(db,$("#f_product").value,"adjust",qty,uid(),r); logActivity(db,currentOwner.id,"inventory","Stock adjust",r,null,null); saveAll(); closeModal(); toast(T("saved")); navigate("inventory"); };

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
  if(id){ const p=db.products.find(x=>x.id===id); Object.assign(p,data); if($("#f_buy").value) p.purchaseRates.push({rate:Number($("#f_buy").value),date:new Date().toISOString()}); if($("#f_sell").value) p.sellingRates.push({rate:Number($("#f_sell").value),date:new Date().toISOString()}); }
  else { db.products.push({id:uid(),...data,purchaseRates:$("#f_buy").value?[{rate:Number($("#f_buy").value),date:new Date().toISOString()}]:[],sellingRates:$("#f_sell").value?[{rate:Number($("#f_sell").value),date:new Date().toISOString()}]:[]}); }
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
 Object.assign(p,{name,village:$('#f_village').value.trim(),phone:$('#f_phone').value.trim(),address:$('#f_address').value.trim(),aliases:$('#f_aliases').value.split(',').map(x=>x.trim()).filter(Boolean),notes:$('#f_notes').value});
 if(p.village&&!db.villages.includes(p.village))db.villages.push(p.village);
 logActivity(db,currentOwner.id,kind+'s',prev?'Edited person':'Created person',p.id,prev,structuredClone(p));saveAll();editingPerson=null;closeModal();navigate(kind==='vendor'?'vendors':'customers');toast(T('saved'));
}
window.__vendorForm=id=>personForm('vendor',id);
window.__customerForm=id=>personForm('customer',id);
window.__saveVendor=()=>savePerson('vendor');
window.__saveCustomer=()=>savePerson('customer');
window.__viewVendor=(id)=>{ const v=db.vendors.find(x=>x.id===id); const b=vendorBalance(db,id); const hist=db.purchases.filter(p=>p.vendorId===id); const pays=db.payments.filter(p=>p.partyId===id); openModal(`<div class="modal-head"><h2>${partyHTML('vendor',v)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><p>${esc(v.phone||"")} • ${esc(v.village||"")}</p><div class="confirm-card"><div class="confirm-row"><span>${T("total")}</span><b>${fmtINR(b.purchased)}</b></div><div class="confirm-row"><span>${T("paid")}</span><b>${fmtINR(b.paid)}</b></div><div class="confirm-row"><span>${T("balance")}</span><b>${fmtINR(b.balance)}</b></div></div>${contactButton('vendor',id)}<h3>Purchases (${hist.length})</h3>${hist.map(p=>`<div class="spread" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${fmtDate(p.date)} ${esc(prodName(p.productId))}</span><b>${fmtINR(p.totalAmount)}</b></div>`).join("")||"<p class='muted'>No purchases</p>"}<h3 style="margin-top:12px">Payments (${pays.length})</h3>${pays.map(p=>`<div class="spread" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${fmtDate(p.date)} ${esc(p.method||"Cash")}</span><b>${fmtINR(p.amount)}</b></div>`).join("")||"<p class='muted'>No payments</p>"}<div class="flex" style="margin-top:12px"><button class="btn secondary" onclick="window.__printReport('Vendor ledger','vendor','${id}')">Print / PDF</button><button class="btn" onclick="window.__downloadReport('vendor','${id}')">${T("download")}</button><button class="btn secondary" onclick="window.__paymentForm('vendor','${id}')">${T("recordPayment")}</button></div>`); };
window.__viewCustomer=(id)=>{ const c=db.customers.find(x=>x.id===id); const b=customerBalance(db,id); const hist=db.orders.filter(o=>o.customerId===id); const pays=db.payments.filter(p=>p.partyId===id); openModal(`<div class="modal-head"><h2>${partyHTML('customer',c)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><p>${esc(c.phone||"")} • ${esc(c.village||"")}</p><div class="confirm-card"><div class="confirm-row"><span>${T("total")}</span><b>${fmtINR(b.ordered)}</b></div><div class="confirm-row"><span>${T("paid")}</span><b>${fmtINR(b.paid)}</b></div><div class="confirm-row"><span>${T("balance")}</span><b>${fmtINR(b.balance)}</b></div></div>${contactButton('customer',id)}<h3>Orders (${hist.length})</h3>${hist.map(o=>`<div class="spread" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${fmtDate(o.date)} ${esc(prodName(o.productId))} ${statusBadge(o.status)}</span><b>${fmtINR(o.totalAmount)}</b></div>`).join("")||"<p class='muted'>No orders</p>"}<div class="flex" style="margin-top:12px"><button class="btn secondary" onclick="window.__printReport('Customer ledger','customer','${id}')">Print / PDF</button><button class="btn" onclick="window.__downloadReport('customer','${id}')">${T("download")}</button><button class="btn secondary" onclick="window.__paymentForm('customer','${id}')">${T("recordPayment")}</button></div>`); };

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
window.__saveDelivery=()=>{ db.deliveries.unshift({id:uid(),customerName:$("#f_cust").value,date:$("#f_date").value,driver:$("#f_driver").value,vehicle:$("#f_vehicle").value,status:"scheduled",createdAt:new Date().toISOString()});logActivity(db,currentOwner.id,"deliveries","Created delivery",$("#f_cust").value); saveAll(); closeModal(); toast(T("saved")); navigate("deliveries"); };
window.__deliveryDone=(id)=>{const d=db.deliveries.find(x=>x.id===id);if(d.orderId)changeOrderStatus(db,d.orderId,"delivered",currentOwner.id);else d.status="delivered";logActivity(db,currentOwner.id,"deliveries","Delivered",id);saveAll();navigate("deliveries");};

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
function viewAssistant(){
 const lang=settings.lang;
 return `${pageHead(word('enter',lang),'',`<button class="btn secondary" onclick="window.__commandAIHelp()">${T('aiSettings')}</button>`)}<section class="card command-composer"><label for="chatInput">${word('keyboardHint',lang)}</label><textarea id="chatInput" rows="4" enterkeyhint="done" autocomplete="off" spellcheck="false" placeholder="${lang==='en'?'konugolu · village · name · boxes · kg · rate':'కొనుగోలు · గ్రామం · పేరు · బాక్సులు · కిలోలు · ధర'}">${esc(commandInputText())}</textarea><button class="btn block" id="interpretCommand" onclick="window.__sendChat()">${word('interpret',lang)} →</button><p class="muted">${word('keyboardLimits',lang)}</p><div class="command-options"><button class="btn secondary" onclick="window.__resumeCommand()">${word('resume',lang)}</button><details><summary>${word('optionalVoice',lang)}</summary><button class="btn secondary big-mic" id="bigMicBtn" onclick="window.__startVoice()">🎤 ${word('optionalVoice',lang)}</button><p>${lang==='en'?'App voice needs supported device speech. Pause, then press Stop.':'యాప్ మైక్‌కు పరికర మద్దతు అవసరం. పూర్తయ్యాక ఆపు నొక్కండి.'}</p></details></div></section><div class="chat-wrap" id="chatWrap">${chatHistory.map(m=>`<div class="chat-msg ${m.role}"><span data-user-content>${esc(m.text)}</span></div>`).join('')}</div><div id="confirmArea"></div>`;
}
let voiceActive=false,voiceRun=0,voiceText='',voiceField=null,voiceFailed=false;
function voiceState(active){voiceActive=active;$('#voiceBarStop').textContent=T('stopBriefingShort');voiceCancel.textContent=T('cancel');const big=$('#bigMicBtn');if(big)big.textContent=active?'■ '+T('stopBriefingShort'):'🎤 '+word('optionalVoice',settings.lang);const b=$('#navMic');if(b){b.dataset.listening=String(active);b.setAttribute('aria-label',active?'Stop listening':T('voice'));b.setAttribute('aria-pressed',String(active));b.querySelector('span').textContent=active?'■':'🎤';}$('#voiceBar').classList.toggle('hidden',!active);}
window.__cancelVoice=()=>{voiceRun++;try{rec?.cancel?.();}catch{}rec=null;voiceState(false);};
window.__stopVoice=async()=>{
 if(!voiceActive)return;const text=voiceText,field=voiceField,failed=voiceFailed,run=voiceRun,owner=currentOwner?.id;
 voiceState(false);let finalText='';
 try{finalText=await rec?.stop();}catch{}
 if(run!==voiceRun||owner!==currentOwner?.id)return;
 const transcript=typeof finalText==='string'?finalText:(voiceText||text);voiceRun++;rec=null;
 if(!transcript.trim())return toast('No speech captured. Try again or type. / మాటలు గుర్తించలేదు.');
 if(field){const f=document.getElementById(field);if(f){f.value=transcript;f.dispatchEvent(new Event('input',{bubbles:true}));}return;}
 if(failed||voiceFailed){const input=$('#chatInput');if(input)input.value=transcript;return;}
 void handleUserText(transcript);
};
window.__startVoice=(fieldId=null)=>{
 if(voiceActive){window.__stopVoice();return;}if(rec)return toast('Finishing microphone capture. Please wait a moment.');const run=++voiceRun;voiceText='';voiceField=fieldId;voiceFailed=false;voiceState(true);$('#voiceBarText').textContent='Listening — pause freely, then press Stop / ఆపు';
 rec=startListening(settings.lang==='en'?'en-IN':'te-IN',(txt)=>{if(run!==voiceRun)return;voiceText=txt;$('#voiceBarText').textContent=txt||'Listening — press Stop when finished';},err=>{if(run!==voiceRun)return;voiceFailed=true;voiceState(false);const input=$('#chatInput');if(input&&voiceText)input.value=voiceText;toast(err);},()=>{if(run===voiceRun&&voiceFailed)rec=null;},status=>{if(run===voiceRun&&voiceActive)$('#voiceBarText').textContent=(voiceText?voiceText+' · ':'')+status;});
 if(!rec)voiceState(false);
};
window.__toggleNavVoice=()=>{if(voiceActive)return window.__stopVoice();const input=document.querySelector('#modalRoot textarea:not([readonly]),#modalRoot input[type=text]');if(input){if(!input.id)input.id='voiceTextField';window.__startVoice(input.id);}else{if(route!=='assistant')navigate('assistant');window.__startVoice();}};
$('#voiceBarStop')?.addEventListener('click',()=>window.__stopVoice());
const voiceCancel=document.createElement('button');voiceCancel.className='btn secondary';voiceCancel.textContent=T('cancel');voiceCancel.onclick=()=>window.__cancelVoice();$('#voiceBar').append(voiceCancel);
document.addEventListener('input',event=>{if(event.target.id==='chatInput'){try{localStorage.setItem(commandInputKey(),event.target.value);}catch{}}});
window.__openCommand=()=>{if(voiceActive||rec)window.__cancelVoice();closeModal();navigate('assistant');const input=$('#chatInput');input?.focus({preventScroll:true});};
window.__sendChat=()=>{ const v=$("#chatInput").value.trim(); if(!v||commandBusy||pendingConfirm) return; $("#chatInput").value="";try{localStorage.removeItem(commandInputKey());}catch{} handleUserText(v); };

async function handleUserText(text){
 if(commandBusy)return toast('A command is already being interpreted. Please wait.');
 if(pendingConfirm)return toast('Review, cancel or keep the current draft before starting another command.');
 commandBusy=true;
 try{return await interpretUserText(text);}finally{commandBusy=false;}
}
async function interpretUserText(text){
  chatHistory.push({role:"user", text, at:Date.now()}); renderChat();
  const short=parseShortCommand(text,db,integrations?.aliases?.()||[]);
  if(short){showConfirmation(short.tool,short.draft,'Recognized short command. Complete any missing details, then review.');return;}
  const people=matchPeople(db,text);
  // A financial instruction still goes through the reviewed draft flow.
  const financial=/purchase|buy|bought|order|payment|paid|pay |receive|expense|కొను|కొన్న|చెల్లి|ఇచ్చ|ఆర్డర్|ఇవ్వ|ivvali|ich|konn|khar|payment/i.test(text)||/[0-9]/.test(text);
  if(people.length&&!financial){
   if(people.length===1)window[people[0].kind==='vendor'?'__viewVendor':'__viewCustomer'](people[0].person.id);
   else openModal(`<h2>${T('choosePerson')}</h2>${people.map(p=>`<button class="btn block secondary" onclick="window.__view${p.kind==='vendor'?'Vendor':'Customer'}('${p.person.id}')">${esc(p.person.name)} • ${esc(p.person.village)} • ${T(p.kind)}</button>`).join('')}`);
   return;
  }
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
function showConfirmation(tool, draft, replyTe){
  if(tool==='navigate'){navigate(draft.section);return;}
  if(tool==='check_stock'){const p=db.products.find(p=>p.name===draft.productName);const stock=p?getStock(db,p.id):null;chatHistory.push({role:'agent',text:stock?JSON.stringify(stock)+' kg':'Product not found',at:Date.now()});renderChat();return;}
  if(tool==='get_summary'){navigate('dashboard');window.__speakBriefing();return;}
  const prepared=prepareCommand(tool,draft,db);draft=prepared.draft;
  if(prepared.missing.length){pendingConfirm=null;commandDrafts.request(tool,draft);return;}
  if(route!=='assistant')navigate('assistant');
  pendingConfirm={tool,draft};commandDrafts.remember(tool,draft);
  chatHistory.push({role:"agent", text:replyTe, at:Date.now()}); speak(replyTe,settings.lang==='en'?'en-IN':'te-IN'); renderChat();
  const area=$("#confirmArea"); if(!area) return;
  const rows=Object.entries(draft).map(([k,v])=>`<div class="confirm-row"><span>${esc(draftLabel(k))}</span><b>${esc(typeof v==="object"?JSON.stringify(v):v)}</b></div>`).join("");
  area.innerHTML=`<div class="confirm-card"><h3>⚠️ ${T("confirmTitle")}</h3><div class="muted">${T("agentDid")}: ${esc(tool)}</div>${rows}<div class="flex" style="margin-top:12px"><button class="btn green" onclick="window.__confirmSave()">${T("confirm")} → ${T("save")}</button><button class="btn secondary" onclick="window.__editDraft()">Edit details</button><button class="btn secondary" onclick="window.__cancelConfirm()">${T("cancel")}</button></div></div>`;
  localizeUI(area);
  area.scrollIntoView({behavior:"smooth"});
}
window.__confirmSave=()=>{
 if(!pendingConfirm)return;const {tool,draft}=pendingConfirm;const validation=prepareCommand(tool,draft,db);if(validation.missing.length){pendingConfirm=null;commandDrafts.request(tool,draft);return;}const next=structuredClone(db);
 if(tool==='create_purchase'){
  const v=next.vendors.find(v=>draft.vendorId?v.id===draft.vendorId:v.name===draft.vendorName),p=next.products.find(p=>draft.productId?p.id===draft.productId:p.name===draft.productName||p.nameTe===draft.productName);
  if(!v||!p)throw Error('Select/create exact vendor and product in their modules first. No invented party is saved.');
  createPurchase(next,{...draft,vendorId:v.id,productId:p.id},currentOwner.id);
 }else if(tool==='create_order'){
  const c=next.customers.find(c=>draft.customerId?c.id===draft.customerId:c.name===draft.customerName),p=next.products.find(p=>draft.productId?p.id===draft.productId:p.name===draft.productName||p.nameTe===draft.productName);
  if(!c||!p)throw Error('Create exact customer/product first');createOrder(next,{...draft,customerId:c.id,productId:p.id},currentOwner.id);
 }else if(tool==='record_payment'){
  const list=draft.partyType==='vendor'?next.vendors:next.customers;const party=list.find(p=>draft.partyId?p.id===draft.partyId:p.name===draft.partyName);if(!party)throw Error('Party not found');recordPayment(next,{...draft,partyId:party.id},currentOwner.id);
 }else if(tool==='add_expense')addExpense(next,draft,currentOwner.id);
 else if(tool==='add_reminder'){if(!draft.text?.trim())throw Error('Reminder text required');next.reminders.unshift({id:uid(),text:draft.text,dueDate:validDate(draft.dueDate),priority:draft.priority||'normal',status:'pending',createdBy:currentOwner.id,createdAt:new Date().toISOString()});logActivity(next,currentOwner.id,'reminders','AI created reminder',draft.text);}
 else throw Error('Unsupported tool. Nothing saved.');
 db=next;saveAll();commandDrafts.clear();pendingConfirm=null;$("#confirmArea").innerHTML='';chatHistory.push({role:'agent',text:cloud?.session?'Saved locally; check cloud sync status before relying on other devices.':'Saved on this device (demo).',at:Date.now()});renderChat();toast(T('saved'));
};
window.__cancelConfirm=()=>{ commandDrafts.clear();pendingConfirm=null; $("#confirmArea").innerHTML=""; chatHistory.push({role:"agent",text:"Cancel chesanu. / Cancelled.",at:Date.now()}); renderChat(); };

// Mic FAB
$("#micFab").addEventListener("click",()=>window.__openCommand());

// ---------- Settings ----------
function viewSettings(){
  const est=storageEstimate(db);
  return `${pageHead(T("settings"), isAdmin()?"👑 Master Admin":"Owner", `<button class="btn secondary" onclick="window.__switchOwner()">${T("logout")}</button>`)}
  <div class="grid grid2">
    <div class="card" data-admin-settings><h2>👤 ${T("owner")} Profiles</h2>${db.owners.map(o=>`<div class="spread" style="padding:10px 0;border-bottom:1px solid var(--line)"><span><b>${esc(o.name)}</b> <span class="muted">${esc(o.role)}</span></span><span class="flex"><button class="btn small secondary" onclick="window.__editOwner('${o.id}')">Edit</button><button class="btn small" onclick="window.__viewOwnerReport('${o.id}')">${T("view")}</button><button class="btn small secondary" onclick="window.__downloadReport('owner','${o.id}')">${T("download")}</button></span></div>`).join("")}
    <div class="divider"></div><label>${T("businessName")}</label><input id="set_biz" value="${esc(db.business.name)}"><button class="btn block" style="margin-top:10px" onclick="window.__saveBiz()">${T("save")}</button></div>

    <div class="card"><h2>🌐 ${T("language")} & 🎨 ${T("theme")}</h2>
      <label>${T("language")}</label><select id="set_lang"><option value="te" ${settings.lang==="te"?"selected":""}>${T("telugu")} (తెలుగు)</option><option value="en" ${settings.lang==="en"?"selected":""}>${T("english")} (English)</option><option value="mix" ${settings.lang==="mix"?"selected":""}>${T("mix")}</option></select>
      <label>${T("theme")}</label><select id="set_theme"><option value="apple" ${settings.theme==="apple"?"selected":""}>${T("appleTheme")}</option><option value="original" ${settings.theme==="original"?"selected":""}>${T("originalTheme")}</option></select>
      <div class="toggle-row"><span>${T("dark")} / ${T("light")}</span><label class="switch"><input type="checkbox" id="set_dark" ${settings.dark?"checked":""}><span class="slider"></span></label></div>
      <div class="toggle-row" data-admin-settings><span>${T("gstMode")} - ${settings.gstEnabled?T("gstOn"):T("gstOff")}</span><label class="switch"><input type="checkbox" id="set_gst" ${settings.gstEnabled?"checked":""}><span class="slider"></span></label></div>
      <button class="btn block" onclick="window.__saveLangTheme()">${T("save")} • ${T("settingsSaved")}</button>
      <p class="muted">${T("personalPreferencesNote")}</p><button class="btn secondary" onclick="window.__moreNav()">📌 ${T("customizeNavigation")}</button></div>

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
window.__saveLangTheme=()=>{
 const gst=$('#set_gst')?.checked??db.business.gstEnabled;if(gst!==db.business.gstEnabled&&!isAdmin())throw Error('Admin only');
 settings.lang=$('#set_lang').value;settings.theme=$('#set_theme').value;settings.dark=$('#set_dark').checked;
 settings.profiles??={};settings.profiles[currentOwner.id]={lang:settings.lang,theme:settings.theme,dark:settings.dark,pins:settings.pins||DEFAULT_PINS};
 if(gst!==db.business.gstEnabled){logActivity(db,currentOwner.id,'settings','Changed GST mode',String(gst));db.business.gstEnabled=gst;}
 settings.gstEnabled=gst;saveAll();applyTheme();navigate(route);toast(T('settingsSaved'));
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
function makeCloud(){return new ShopCloud({...settings.supabase,ecosystem:true},{status:cloudStatus,integrations:()=>integrations?.poll(),session:s=>redesign.onSession(s),ideas:()=>ideas?.poll(),preferences:(rows,devices)=>{redesign.onPreferences(rows,devices);if(route==='ideas')ideas?.poll();},revoked:()=>redesign.revoked(),data:(data,m)=>{
  validateBackup(data);db=data;saveDB(db);lastSaved=JSON.stringify(db);settings.gstEnabled=!!db.business.gstEnabled;
  currentOwner=db.owners.find(o=>o.id===m.owner_id);if(currentOwner){currentOwner={...currentOwner,role:m.role};if(settings.currentOwnerId!==currentOwner.id)Object.assign(settings,profilePreferences(settings,currentOwner));settings.currentOwnerId=currentOwner.id;}
  if(currentOwner){applyTheme();renderNav();}
  if(currentOwner&&!redesign?.layoutEditing&&!$('#modalRoot').children.length&&!document.activeElement?.matches('input,select,textarea')){applyTheme();renderNav();navigate(route,{preserveScroll:true});}
 }});
}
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
window.__moreNav=()=>openModal(`<div class="modal-head"><h2>${word('more',settings.lang)}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div><div class="more-groups">${['organize','money','connect','settings','trade'].map(key=>`<section><h3>${key==='settings'?T('settings'):word(key,settings.lang)}</h3>${moduleGrid(GROUPS[key])}</section>`).join('')}</div><details class="shortcut-editor"><summary>${word('favorites',settings.lang)}</summary><div class="module-list">${NAV.filter(n=>n.id!=='admin'||isAdmin()).map(n=>`<div class="spread"><span>${T(n.id)}</span><div class="flex"><button class="btn small secondary" ${!pinned(n.id)||settings.pins.indexOf(n.id)===0?'disabled':''} aria-label="Move up ${n.id}" onclick="window.__movePin('${n.id}',-1)">↑</button><button class="btn small secondary" ${!pinned(n.id)||settings.pins.indexOf(n.id)===settings.pins.length-1?'disabled':''} aria-label="Move down ${n.id}" onclick="window.__movePin('${n.id}',1)">↓</button><button class="btn small" onclick="window.__togglePin('${n.id}')">${pinned(n.id)?T('moveToMore'):T('pinTab')}</button></div></div>`).join('')}</div><button class="btn secondary block" onclick="window.__resetPins()">${T('resetNavigation')}</button></details>`);

function savePins(){settings.profiles??={};settings.profiles[currentOwner.id]={...profilePreferences(settings,currentOwner),pins:settings.pins};saveSettings(settings);redesign.savePrefs(currentOwner.id,{pins:settings.pins}).catch(e=>toast(e.message));renderNav();window.__moreNav();}
window.__togglePin=id=>{settings.pins=pinned(id)?settings.pins.filter(x=>x!==id):[...(settings.pins||DEFAULT_PINS),id];savePins();};
window.__movePin=(id,delta)=>{const pins=[...(settings.pins||DEFAULT_PINS)];const i=pins.indexOf(id),j=i+delta;if(i<0||j<0||j>=pins.length)return;[pins[i],pins[j]]=[pins[j],pins[i]];settings.pins=pins;savePins();};
window.__resetPins=()=>{settings.pins=[...DEFAULT_PINS];savePins();};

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
for(const kind of ['Vendor','Customer']){
 const original=window['__view'+kind];window['__view'+kind]=id=>{original(id);const bar=document.createElement('div');bar.className='flex';bar.style.marginTop='16px';bar.innerHTML=`<button class="btn secondary" onclick="window.__${kind.toLowerCase()}Form('${id}')">${T('edit')}</button><button class="btn" onclick="window.__linkedTransaction('${kind.toLowerCase()}','${id}')">+ ${T(kind==='Vendor'?'addPurchase':'addOrder')}</button><button class="btn secondary" onclick="window.__correctionForm('${kind.toLowerCase()}','${id}')">${T('correction')}</button>`;$('#modalRoot .modal').append(bar);};
}
window.__linkedTransaction=(kind,id)=>{closeModal();if(kind==='vendor'){navigate('purchases');window.__purchaseForm();$('#f_vendor').value=id;}else{navigate('orders');window.__orderForm();$('#f_customer').value=id;}};
window.__correctionForm=(kind,id)=>openModal(`<h2>${T('correction')}</h2><p>${T('correctionNote')}</p><label>${T('reason')}</label><textarea id="correction_reason"></textarea><button class="btn block" onclick="window.__saveCorrection('${kind}','${id}')">${T('confirm')} → ${T('save')}</button>`);
window.__saveCorrection=(kind,id)=>{const reason=$('#correction_reason').value.trim();if(reason.length<5)throw Error('A detailed reason is required');const r={id:uid(),text:`Correction • ${kind} • ${id}: ${reason}`,dueDate:todayStr(),priority:'high',status:'pending',correction:{kind,id,reason},createdBy:currentOwner.id,createdAt:new Date().toISOString()};db.reminders.unshift(r);logActivity(db,currentOwner.id,'corrections','Requested financial correction',id,null,r);saveAll();closeModal();toast(T('saved'));};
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
window.__saveSchedule=(kind,id)=>{if(!['reminders','deliveries'].includes(kind))throw Error('Invalid schedule');const item=db[kind].find(x=>x.id===id);if(!item)throw Error('Schedule missing');if(item.correction)throw Error('Use Admin correction review');if(['completed','delivered','cancelled'].includes(item.status))throw Error('Completed schedule is locked');const prev=structuredClone(item),date=validDate($('#schedule_date').value);if(kind==='reminders'){item.dueDate=date;item.text=$('#schedule_text').value.trim();if(!item.text){Object.assign(item,prev);throw Error('Text required');}}else{item.date=date;item.driver=$('#schedule_text').value.trim();}logActivity(db,currentOwner.id,kind,'Edited schedule',id,prev,structuredClone(item));saveAll();closeModal();navigate(kind);};

window.__editDocument=id=>{const d=db.documents.find(x=>x.id===id);if(!d)return;openModal(`<h2>${T('edit')} • ${T('documents')}</h2><label>${T('name')}</label><input id="doc_name" value="${esc(d.name)}"><label>${T('notes')}</label><textarea id="doc_notes">${esc(d.notes||'')}</textarea><button class="btn block" onclick="window.__saveDocument('${id}')">${T('save')}</button>`);};
window.__saveDocument=id=>{const d=db.documents.find(x=>x.id===id);const name=$('#doc_name').value.trim();if(!name)throw Error('Name required');const prev={name:d.name,notes:d.notes||""};d.name=name;d.notes=$('#doc_notes').value;logActivity(db,currentOwner.id,'documents','Edited document metadata',id,prev,{name:d.name,notes:d.notes});saveAll();closeModal();navigate('documents');};

const originalSettingsV21=viewSettings,originalAdminV21=viewAdmin,originalDashboardV21=viewDashboard;
redesign=installRedesign({
 settings,db:()=>db,owner:()=>currentOwner,cloud:()=>cloud,route:()=>route,isAdmin,T,toast,openModal,closeModal,navigate,pageHead,
 renderNav,calendarDate:()=>calendarDate,saveSettings:()=>saveSettings(settings),saveAll,download:downloadFile,
 log:(module,action,details,prev=null,next=null)=>logActivity(db,currentOwner.id,module,action,details,prev,next),
 originalSettings:originalSettingsV21,originalAdmin:originalAdminV21,originalDashboard:originalDashboardV21,
 hasLocalRecords:()=>['purchases','orders','payments','expenses','documents'].some(k=>db[k].length),
 resume:async(session,cached)=>{const candidate=makeCloud();cloud=candidate;try{try{await candidate.connectSession(session);}catch(e){
   if(cached?.membership&&(!navigator.onLine||/fetch|network|timeout|abort/i.test(e.message))){candidate.startOffline(cached);}else throw e;
  }currentOwner={...db.owners.find(o=>o.id===candidate.membership.owner_id),role:candidate.membership.role};settings.currentOwnerId=currentOwner.id;if(currentOwner.role==='admin'){currentOwner=null;renderOwnerGate();}else await enterApp();}catch(e){candidate.logout();cloud=null;throw e;}}

});
viewSettings=redesign.viewSettings;viewAdmin=redesign.viewAdmin;viewDashboard=redesign.viewDashboard;renderOwnerGate=redesign.renderGate;applyTheme=redesign.apply;

ideas=installIdeas({settings,cloud:()=>cloud,owner:()=>currentOwner,isAdmin,route:()=>route,T,pageHead,navigate,openModal,closeModal,download:downloadFile,saveSettings:()=>saveSettings(settings)});

commandDrafts=installCommandDrafts({lang:()=>settings.lang,db:()=>db,cloud:()=>cloud,owner:()=>currentOwner,contactName:(kind,id)=>integrations?.contactName?.(kind,id),openModal,closeModal,toast,review:showConfirmation});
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
const writes=new Set(['__commitRecordedEdit','__archiveProfile','__saveDocument','__saveShared','__saveCorrection','__saveResolution','__confirmMaster','__saveSchedule','__savePurchase','__saveOrder','__orderStatus','__deleteOrder','__saveAdjust','__saveProduct','__deleteProduct','__saveVendor','__saveCustomer','__saveExpense','__savePayment','__saveDelivery','__deliveryDone','__saveReminder','__reminderDone','__reminderPostpone','__deleteReminder','__uploadDoc','__confirmSave','__saveOwner','__saveBiz','__importCSV','__restoreBackup','__saveLangTheme','__saveReturn','__saveRefund','__restoreZIP']);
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
