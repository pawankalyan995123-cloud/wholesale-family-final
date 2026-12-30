import {manualWebSpeech} from './manual-speech.js';
import {manualCloudSpeech,cloudSpeechSupported} from './cloud-speech.js';
import {preferredVoiceIndex} from './voice.js';
// AI Agent - Free Voice (Web Speech API) + Claude Gateway (sk-cs4) + Local Fallback Parser
import { uid, todayStr, calcPurchase, calcOrder, getStock } from "./store.js";

// ---------- Voice gate ----------
// The authoritative setting is the member preference `voiceEnabled` (synced like
// other prefs, default ON). This localStorage mirror lets speech entry points
// fail closed before preferences finish loading. Typing is never affected.
export function voiceEnabled(){try{return localStorage.getItem('wholesale_voice_enabled')!=='0';}catch{return true;}}
export function setVoiceEnabled(v){try{localStorage.setItem('wholesale_voice_enabled',v?'1':'0');}catch{} if(!v)stopSpeak();}
// ---------- Voice: STT (free) ----------
// Cloud Telugu speech is registered by app.js when a signed-in cloud session
// exists. Telugu (te-IN) routes here first because several phone recognisers
// (notably iOS locales without Telugu) silently return nothing for te-IN.
let cloudSpeechRequest=null,cloudSpeechAvailable=null;
export function setCloudSpeechRequest(fn,available=null){cloudSpeechRequest=typeof fn==='function'?fn:null;cloudSpeechAvailable=typeof available==='function'?available:null;}
export function cloudTeluguReady(){return !!(cloudSpeechRequest&&cloudSpeechSupported()&&(!cloudSpeechAvailable||cloudSpeechAvailable()));}
// Telugu STT engine for the Google-vs-Azure A/B test: Settings > Preferences
// stores 'azure' or 'google' (default google) in wholesale_stt_engine.
export function cloudSpeechEngine(){try{return localStorage.getItem('wholesale_stt_engine')==='azure'?'azure':'google';}catch{return 'google';}}
export function startListening(lang="te-IN", onResult, onError, onEnd,onStatus){
  if(!voiceEnabled()){onError?.('Voice features are OFF in Settings. Type the command instead.');return null;}
  if(lang==='te-IN'&&cloudTeluguReady()){
    onStatus?.('Telugu cloud mic — speak, then press Stop / తెలుగు క్లౌడ్ మైక్ — మాట్లాడి Stop నొక్కండి');
    return manualCloudSpeech(cloudSpeechRequest,onResult,onError,onEnd,onStatus,{engine:cloudSpeechEngine()});
  }
  if(window.WholesaleNative?.listen){
    const controller=window.WholesaleNative.listen(lang,onResult,onError,onEnd,onStatus);
    // Older native bridges are allowed for typed/manual field dictation, never auto-submit.
    return {stop:()=>controller?.stop?controller.stop():window.WholesaleNative.stopListening?.(),cancel:()=>controller?.cancel?controller.cancel():window.WholesaleNative.stopListening?.()};
  }
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){onError?.('Speech recognition unavailable. Use supported microphone dictation or type the command.');return null;}
  return manualWebSpeech(SR,lang,onResult,onError,onEnd,onStatus);
}

// ---------- Voice: TTS (free) ----------
export function speak(text, lang="te-IN", rate=0.95){
  if(!voiceEnabled())return;
  try{
    if(window.WholesaleNative){window.WholesaleNative.speak(text,lang,rate).catch(e=>{console.warn('Native voice:',e.message);window.dispatchEvent(new CustomEvent('briefing-error',{detail:e.message}));});return;}
    if(!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = rate; u.pitch = 1;
    const voices = window.speechSynthesis.getVoices();
    const v = voices[preferredVoiceIndex(voices,lang)];
    if(v) u.voice = v;else if(lang==='te-IN'){window.dispatchEvent(new CustomEvent('briefing-error',{detail:'Telugu system voice unavailable. Install/select a supported Telugu voice in device settings; use the written briefing meanwhile.'}));return;}
    window.speechSynthesis.speak(u);
  }catch(e){ console.warn(e); }
}
export function stopSpeak(){ if(window.WholesaleNative?.stopSpeak){window.WholesaleNative.stopSpeak().catch(()=>{});return;}try{ window.speechSynthesis && window.speechSynthesis.cancel(); }catch{} }

export const AGENT_TOOLS = [
  {name:"create_purchase", description:"Create a purchase from vendor. Accept short Telugu/English purchase details. Omit missing fields for the client popup; never invent units or values.", input_schema:{type:"object", properties:{village:{type:"string"},spokenWeight:{type:"number"},weightBasis:{type:"string",enum:["total","perBox",""]},rateBasis:{type:"string",enum:["kg",""]},sourceTranscript:{type:"string"},boxType:{type:"string",enum:["pavula","kegila"]},piecesPerBox:{type:"number"},pieceWeight:{type:"number"},vendorName:{type:"string"}, productName:{type:"string"}, boxes:{type:"number"}, weightPerBox:{type:"number"}, ratePerKg:{type:"number"}, date:{type:"string"}, paidAmount:{type:"number"}}, required:[]}},
  {name:"create_order", description:"Create customer order. Requires customer name, product name, quantity, rate, delivery date.", input_schema:{type:"object", properties:{village:{type:"string"},spokenWeight:{type:"number"},weightBasis:{type:"string",enum:["total","perBox",""]},rateBasis:{type:"string",enum:["kg",""]},sourceTranscript:{type:"string"},customerName:{type:"string"}, productName:{type:"string"}, quantity:{type:"number"}, rate:{type:"number"}, deliveryDate:{type:"string"}, paidAmount:{type:"number"}}, required:[]}},
  {name:"record_payment", description:"Record payment to vendor or from customer. Requires party name, party type vendor/customer, amount, date.", input_schema:{type:"object", properties:{partyName:{type:"string"}, partyType:{type:"string", enum:["vendor","customer"]}, amount:{type:"number"}, date:{type:"string"}, method:{type:"string"}}, required:[]}},
  {name:"add_expense", description:"Add daily expense. Requires title and amount.", input_schema:{type:"object", properties:{title:{type:"string"}, amount:{type:"number"}, date:{type:"string"}}, required:[]}},
  {name:"add_reminder", description:"Create reminder. Requires text and due date. Future payment intention goes here, NOT as payment.", input_schema:{type:"object", properties:{text:{type:"string"}, dueDate:{type:"string"}, priority:{type:"string"}}, required:[]}},
  {name:"get_summary", description:"Get daily/monthly summary. No params.", input_schema:{type:"object", properties:{period:{type:"string", enum:["today","month"]}}}},
  {name:"check_stock", description:"Check stock for product. Requires product name.", input_schema:{type:"object", properties:{productName:{type:"string"}}, required:["productName"]}},
  {name:"open_party", description:"Open an existing customer/vendor profile and history (read-only navigation). Never creates a party. Use for commands like 'Ramu Vijayawada records'.", input_schema:{type:"object", properties:{name:{type:"string"}, village:{type:"string"}, kind:{type:"string",enum:["vendor","customer",""]}}, required:["name"]}},
  {name:"navigate", description:"Navigate to a section. Section names: dashboard, purchases, orders, inventory, products, customers, vendors, accounts, deliveries, reminders, reports, documents, settings, contacts, messages, calendar, drafts, schedule, activityCenter, people.", input_schema:{type:"object", properties:{section:{type:"string"}}, required:["section"]}},
  {name:"show_focused_results", description:"Show a focused result list instead of navigating. Kinds: todayTransactions, todayPayments, todayOrders, todayPurchases, todayExpenses, upcomingDeliveries, personPayments, personHistory, outstanding, lowStock. For a person results request include personKind (vendor/customer), personId only if already known, title and subtitle.", input_schema:{type:"object", properties:{kind:{type:"string",enum:["todayTransactions","todayPayments","todayOrders","todayPurchases","todayExpenses","upcomingDeliveries","personPayments","personHistory","outstanding","lowStock"]},title:{type:"string"},subtitle:{type:"string"},personKind:{type:"string",enum:["vendor","customer"]},personId:{type:"string"}}, required:["kind"]}},
];

// ---------- Local Fallback Parser (works without key, for demo/testing) ----------
// Parses Telugu/English mixed sentences with numbers
export function localParse(text, db){
  // Convert Telugu numerals ౦౧౨౩౪౫౬౭౮౯ to English digits (bug fix from testing)
  const teDigits = {"౦":"0","౧":"1","౨":"2","౩":"3","౪":"4","౫":"5","౬":"6","౭":"7","౮":"8","౯":"9"};
  text = String(text).split("").map(ch=> teDigits[ch]||ch).join("");
  const t = text.toLowerCase();
  const nums = text.match(/\d[\d,]*(?:\.\d+)?/g)?.map(s=>Number(s.replace(/,/g,"")))||[];
  const has = (...words)=> words.some(w=> t.includes(w) || text.includes(w));
  // Summary queries
  if(has("ఈరోజు","today","total kharchu","total expense","ఖర్చు entha","summary","రిపోర్ట్","report") && !has("కొనుగోలు","purchase","ఆర్డర్","order")){
    return { intent:"summary", replyTe:"ఈరోజు సారాంశం చూడండి - డాష్‌బోర్డ్‌లో చూపిస్తున్నాను.", tool:null };
  }
  if(has("stock","స్టాక్","ఎంత ఉంది","available")){
    // find product
    const prod = db.products.find(p=> text.includes(p.name) || (p.nameTe && text.includes(p.nameTe)) || p.name.toLowerCase().split(" ")[0] && t.includes(p.name.toLowerCase().split(" ")[0]));
    if(prod){ const s=getStock(db, prod.id); return { intent:"stock", replyTe:`${prod.name} స్టాక్: మొత్తం ${s.total} kg, అందుబాటులో ${s.available} kg, రిజర్వ్ ${s.reserved} kg.`, tool:null, data:{product:prod, stock:s} }; }
    return { intent:"stock_all", replyTe:"అన్ని ఉత్పత్తుల స్టాక్ చూడండి - Inventory పేజీలో చూపిస్తున్నాను.", tool:null };
  }
  // Reminder / future payment: "repu ... ivvali", "tomorrow ... pay"
  if(has("repu","tomorrow","రేపు","గుర్తు","reminder","ivvali","చెల్లించాలి")){
    const d=new Date(todayStr()+"T12:00:00Z");if(has("repu","tomorrow","రేపు"))d.setUTCDate(d.getUTCDate()+1);
    return {intent:"reminder",draft:{text,dueDate:d.toISOString().slice(0,10),priority:"high"},replyTe:"చెల్లింపు కాదు. గుర్తుచేయికగా సేవ్ చేయాలా? తేదీని నిర్ధారించండి.",tool:"add_reminder"};
  }
  // Payment: "20,000 chllinchina", "paid", "ichanu", "ivva"
  if(has("చెల్లించాను","paid","ichanu","ఇచ్చాను","payment","చెల్లింపు","chllinchina","chellinchina") && nums.length>=1){
    const amount = nums[nums.length-1];
    const party = db.vendors.find(v=>t.includes(v.name.toLowerCase())) || db.customers.find(c=>t.includes(c.name.toLowerCase()));
    const partyType = db.vendors.find(v=>t.includes(v.name.toLowerCase())) ? "vendor" : (db.customers.find(c=>t.includes(c.name.toLowerCase())) ? "customer" : "vendor");
    if(!party)return {intent:"unknown",replyTe:"Vendor/customer పేరు స్పష్టంగా చెప్పండి. / Please name an existing party.",tool:null};
    return { intent:"payment", draft:{ partyName: party?.name||"Unknown", partyType, amount, date:todayStr(), method:"Cash" }, replyTe:`${party?.name||"పార్టీ"} కు ₹${amount} చెల్లింపు నమోదు చేయాలా? నిర్ధారించండి.`, tool:"record_payment" };
  }
  // Purchase: boxes + kg + rate pattern, or "konna", "purchase", "కొనుగోలు"
  if(has("కొనుగోలు","konna","purchase","కొన్నాను","bought") && nums.length>=2){
    const vendor = db.vendors.find(v=>t.includes(v.name.toLowerCase()));
    const product = db.products.find(p=>text.includes(p.name)||(p.nameTe && text.includes(p.nameTe))||t.includes(p.name.toLowerCase().split(" ")[0]));
    if(nums.length!==3 || !vendor || !product)return {intent:"unknown",replyTe:"Vendor, product, boxes, kg per box, rate చెప్పండి. Example: Ramulu Bellam purchase 50 25 54. Missing details are not assumed.",tool:null};
    // Heuristic: first number = boxes, second = weight/box or rate. If 3 numbers: boxes, weight, rate
    let boxes=nums[0], weightPerBox=25, ratePerKg=nums[1]||0;
    if(nums.length>=3){ boxes=nums[0]; weightPerBox=nums[1]; ratePerKg=nums[2]; }
    const calc = calcPurchase({boxes, weightPerBox, ratePerKg});
    return { intent:"purchase", draft:{ vendorName: vendor?.name||"New Vendor", productName: product?.name||"New Product", boxes, weightPerBox, ratePerKg, totalWeight:calc.totalWeight, totalAmount:calc.totalAmount, date:todayStr(), paidAmount:0 }, replyTe:`కొనుగోలు: ${boxes} పెట్టెలు × ${weightPerBox} kg × ₹${ratePerKg} = ${calc.totalWeight} kg = ₹${calc.totalAmount}. నిర్ధారించండి.`, tool:"create_purchase" };
  }
  // Order: "order", "ఆర్డర్", "create order"
  if(has("ఆర్డర్","order") && nums.length>=2){
    const customer = db.customers.find(c=>t.includes(c.name.toLowerCase()));
    const product = db.products.find(p=>text.includes(p.name)||(p.nameTe && text.includes(p.nameTe)));
    if(!customer||!product||nums.length!==2)return {intent:"unknown",replyTe:"Existing customer, product, quantity kg, rate చెప్పండి.",tool:null};
    const quantity=nums[0], rate=nums[1];
    const calc = calcOrder({quantity, rate});
    return { intent:"order", draft:{ customerName: customer?.name||"New Customer", productName: product?.name||"Product", quantity, rate, totalAmount:calc.totalAmount, deliveryDate:todayStr(), paidAmount:0 }, replyTe:`ఆర్డర్: ${quantity} × ₹${rate} = ₹${calc.totalAmount}. నిర్ధారించండి.`, tool:"create_order" };
  }
  // Expense: "kharchu", "rent", "expense"
  if(has("ఖర్చు","kharchu","expense","rent","అద్దె") && nums.length>=1){
    return { intent:"expense", draft:{ title:text.slice(0,60), amount:nums[nums.length-1], date:todayStr() }, replyTe:`ఖర్చు ₹${nums[nums.length-1]} నమోదు చేయాలా? నిర్ధారించండి.`, tool:"add_expense" };
  }
  // Navigate
  if(has("inventory","స్టాక్ చూడు","stock chudu")) return { intent:"navigate", draft:{section:"inventory"}, replyTe:"Inventory పేజీకి వెళ్తున్నాను.", tool:"navigate" };
  if(has("vendor","వెండర్")) return { intent:"navigate", draft:{section:"vendors"}, replyTe:"Vendors పేజీకి వెళ్తున్నాను.", tool:"navigate" };
  if(has("customer","కస్టమర్")) return { intent:"navigate", draft:{section:"customers"}, replyTe:"Customers పేజీకి వెళ్తున్నాను.", tool:"navigate" };
  if(has("report","రిపోర్ట్","summary")) return { intent:"navigate", draft:{section:"reports"}, replyTe:"Reports పేజీకి వెళ్తున్నాను.", tool:"navigate" };

  return { intent:"unknown", replyTe:"అర్థం కాలేదు. దయచేసి మళ్లీ స్పష్టంగా చెప్పండి. ఉదాహరణ: '50 పెట్టెల బెల్లం కొన్నాను, పెట్టెకు 25 కిలోలు, కిలో 54 రూపాయలు'", tool:null };
}
