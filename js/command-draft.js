// Speech extraction creates incomplete DRAFTS only. Never writes to the financial database.
import {todayStr} from './store.js';
export const normalizedWords=s=>String(s??'').normalize('NFKC').toLocaleLowerCase().replace(/[౦-౯]/g,c=>String(c.charCodeAt(0)-0xc66)).replace(/[,](?=\d{3}\b)/g,'').replace(/[^\p{L}\p{M}\p{N}.]+/gu,' ').trim();
const number='(\\d+(?:\\.\\d+)?)';
function labelled(t,unit){return t.match(new RegExp(number+'\\s*(?:'+unit+')','iu'))?.[1];}
const numeric=v=>v===undefined?undefined:Number(v);
const includes=(text,name)=>{const n=normalizedWords(name);return !!n&&(' '+text+' ').includes(' '+n+' ');};
export function resolveSpokenPeople(rows,text,aliases=[]){
 const t=normalizedWords(text);
 const matches=rows.filter(p=>[p.name,p.nameTe,p.voiceName,...(p.aliases||[]),...aliases.filter(a=>a.partyId===p.id).map(a=>a.name)].some(n=>includes(t,n)));
 const villagers=matches.filter(p=>p.village&&includes(t,p.village));
 return villagers.length?villagers:matches;
}
export function parseShortCommand(text,db,aliases=[]){
 const t=normalizedWords(text),raw=String(text);
 const purchase=/కొనుగోలు|కొన్న|\b(konugolu|konugoolu|konna|purchase|bought|buy)\b/iu.test(t);
 const sale=/అమ్మకం|అమ్మకము|అమ్మాను|\b(ammakam|ammakamu|ammina|sale|sell|sold|order|ordered|ordering)\b/iu.test(t);
 const future=/రేపు|చెల్లించాలి|\b(repu|tomorrow|ivvali)\b/iu.test(t);
 // Preserve the established unlabelled legacy pattern: Ramulu Bellam purchase 50 25 54.
 const tagged=/box|బాక్స్|పెట్టె|kg|కిలో|rate|రేటు|rup|రూపా|₹/iu.test(raw);
 if((purchase||sale)&&!tagged&&/\bpurchase\b/iu.test(t)&&!raw.includes('-')&&(t.match(/\d+(?:\.\d+)?/g)||[]).length===3)return null;
 if(purchase||sale){
  const tool=purchase?'create_purchase':'create_order',kind=purchase?'vendor':'customer';
  const people=resolveSpokenPeople(db[purchase?'vendors':'customers'],text,aliases.filter(a=>a.kind===kind));
  const products=db.products.filter(p=>[p.name,p.nameTe,...String(p.name).split(/[ (]/).slice(0,1),...aliases.filter(a=>a.kind==='product'&&(a.entityId===p.id||a.partyId===p.id)).map(a=>a.name)].some(n=>includes(t,n)));
  const d={date:todayStr(),paidAmount:0,sourceTranscript:raw};
  const village=[...new Set([...db.vendors,...db.customers].map(p=>p.village).filter(Boolean))].filter(v=>includes(t,v));
  if(village.length===1)d.village=village[0];
  if(people.length===1){d[kind+'Id']=people[0].id;d[purchase?'vendorName':'customerName']=people[0].name;d.village=people[0].village||d.village;}
  if(products.length===1){d.productId=products[0].id;d.productName=products[0].name;}
  d.boxes=numeric(labelled(t,'box(?:es|s|lu)?|బాక్సులు|బాక్స్|పెట్టెలు|పెట్టె'));
  const kg=labelled(t,'కేజీలు|కేజీ|kgs?\\b|kilograms?\\b|కిలోలు|కిలోల|కిలో');
  if(kg!==undefined){d.spokenWeight=Number(kg);d.weightBasis=/per box|each box|box ki|బాక్సుకు|పెట్టెకు/iu.test(t)?'perBox':/total|మొత్తం/iu.test(t)?'total':'';}
  const rateAfter=t.match(/(?:rate|రేటు)\s*(\d+(?:\.\d+)?)/iu)?.[1];
  const rate=rateAfter??labelled(t,'rate|రేటు|rupees?|rupayalu|rupesss|rs\\b|రూపాయలు|రూపాయల|రూపాయి')??raw.match(/₹\s*(\d+(?:\.\d+)?)/)?.[1];
  if(rate!==undefined){d[purchase?'ratePerKg':'rate']=Number(rate);d.rateBasis=/per kg|kg ki|కిలోకు|కేజీకి|\/\s*kg/iu.test(raw)?'kg':'';}
  if(!purchase){const dd=parseDeliveryDate(raw);if(dd)d.deliveryDate=dd;}
  const packing=/పావుల|పావు|\b(pavula|paavula|pavu)\b/iu.test(t)?'pavula':/కేజీల|కేజిల|\b(kegila|kejila|kgila)\b/iu.test(t)?'kegila':null;
  if(packing){if(!d.boxes)d.boxes=numeric(t.match(/(\d+(?:\.\d+)?)\s*(?:pavula|paavula|pavu|kegila|kejila|kgila|పావుల|పావు|కేజీల|కేజిల)\s*(?:box|బాక్స్|పెట్టె)/iu)?.[1]);d.boxType=packing;d.pieceWeight=packing==='pavula'?0.25:1;}
  return {tool,draft:Object.fromEntries(Object.entries(d).filter(([,v])=>v!==undefined)),intent:purchase?'purchase':'order'};
 }
 if(!future&&/చెల్లింపు|చెల్లించాను|ఇచ్చాను|వసూలు|\b(payment|paid|ichanu|chellimpu|received|receipt)\b/iu.test(t)){
  const vs=resolveSpokenPeople(db.vendors,text,aliases.filter(a=>a.kind==='vendor')),cs=resolveSpokenPeople(db.customers,text,aliases.filter(a=>a.kind==='customer'));
  const explicit=/vendor|supplier|సరఫరా/iu.test(t)?'vendor':/customer|receipt|received|వసూలు/iu.test(t)?'customer':null;
  const kind=explicit||((vs.length&&!cs.length)?'vendor':(!vs.length&&cs.length)?'customer':null);
  const p=kind==='vendor'?vs:kind==='customer'?cs:[];
  const nums=t.match(/\d+(?:\.\d+)?/g)||[];
  return {tool:'record_payment',intent:'payment',draft:{sourceTranscript:raw,date:todayStr(),method:'Cash',...(kind?{partyType:kind}:{}),...(p.length===1?{partyId:p[0].id,partyName:p[0].name}:{}),...(nums.length===1?{amount:Number(nums[0])}:{})}};
 }
 if(/ఖర్చు|\b(expense|kharchu|karchu)\b/iu.test(t)){
  const nums=t.match(/\d+(?:\.\d+)?/g)||[];
  return {tool:'add_expense',intent:'expense',draft:{sourceTranscript:raw,date:todayStr(),title:raw.replace(/\d+(?:\.\d+)?/g,'').replace(/expense|kharchu|karchu|ఖర్చు|rupees|rupayalu|రూపాయలు/giu,'').replace(/[-—]+/g,' ').trim(),...(nums.length===1?{amount:Number(nums[0])}:{})}};
 }
 // Flexible order-independent fallback: no purchase/order keyword is required when a
 // labelled rate, kg quantity, boxes or a delivery date is present with a known party+product.
 const flex=parseFlexibleSlots(text,db,aliases);
 if(flex)return flex;
 return null;
}
const editDist=(a,b)=>{let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,prev[j]+1,(a[i-1]===b[j-1]?prev[j-1]:prev[j-1]+1));prev=row;}return prev[b.length];};
export const fuzzyTokenMatch=(text,name)=>{const t=normalizedWords(text),n=normalizedWords(name);if(!t||!n)return false;if((' '+t+' ').includes(' '+n+' '))return true;const toks=t.split(' ');return n.split(' ').filter(w=>w.length>=4).some(w=>toks.some(x=>Math.abs(x.length-w.length)<=2&&editDist(x,w)<=(w.length>=8?2:1)));};
const MONTHS={january:1,february:2,march:3,april:4,may:5,june:6,july:7,august:8,september:9,october:10,november:11,december:12,jan:1,feb:2,mar:3,apr:4,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12,'జనవరి':1,'ఫిబ్రవరి':2,'మార్చి':3,'ఏప్రిల్':4,'మే':5,'జూన్':6,'జూలై':7,'ఆగస్టు':8,'ఆగస్ట్':8,'సెప్టెంబర్':9,'అక్టోబర్':10,'నవంబర్':11,'డిసెంబర్':12};
export function parseDeliveryDate(text,from=new Date()){
 const raw=String(text||''),t=normalizedWords(raw),base=new Date(Date.UTC(from.getUTCFullYear(),from.getUTCMonth(),from.getUTCDate()));
 const iso=d=>d.toISOString().slice(0,10);
 if(/\b(tomorrow)\b|రేపు/.test(t)){base.setUTCDate(base.getUTCDate()+1);return iso(base);}
 let m=t.match(/(\d{1,2})\s*(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|జనవరి|ఫిబ్రవరి|మార్చి|ఏప్రిల్|మే|జూన్|జూలై|ఆగస్టు|ఆగస్ట్|సెప్టెంబర్|అక్టోబర్|నవంబర్|డిసెంబర్)(?:\s*(\d{4}))?/u);
 if(m)return iso(new Date(Date.UTC(m[3]?Number(m[3]):base.getUTCFullYear(),MONTHS[m[2]]-1,Number(m[1]))));
 m=t.match(/(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|జనవరి|ఫిబ్రవరి|మార్చి|ఏప్రిల్|మే|జూన్|జూలై|ఆగస్టు|ఆగస్ట్|సెప్టెంబర్|అక్టోబర్|నవంబర్|డిసెంబర్)\s*(\d{1,2})(?:\s*(\d{4}))?/u);
 if(m)return iso(new Date(Date.UTC(m[3]?Number(m[3]):base.getUTCFullYear(),MONTHS[m[1]]-1,Number(m[2]))));
 m=t.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/);
 if(m&&(Number(m[1])<=31&&Number(m[2])<=12))return iso(new Date(Date.UTC(m[3]?Number(m[3]):base.getUTCFullYear(),Number(m[2])-1,Number(m[1]))));
 return undefined;
}
function fuzzyPeople(rows,text,aliases,kind){const t=normalizedWords(text);const exact=resolveSpokenPeople(rows,text,aliases.filter(a=>a.kind===kind));if(exact.length)return exact;return rows.filter(p=>[p.name,p.nameTe,p.voiceName,...(p.aliases||[]),...aliases.filter(a=>a.kind===kind&&(a.partyId===p.id||a.entityId===p.id)).map(a=>a.name)].filter(Boolean).some(n=>fuzzyTokenMatch(t,n)));}
export function parseFlexibleSlots(text,db,aliases=[]){
 const t=normalizedWords(text),raw=String(text);
 const products=db.products.filter(p=>[p.name,p.nameTe,...String(p.name).split(/[ (]/).slice(0,1),...aliases.filter(a=>a.kind==='product'&&(a.entityId===p.id||a.partyId===p.id)).map(a=>a.name)].some(n=>fuzzyTokenMatch(t,n)));
 const vendors=fuzzyPeople(db.vendors,text,aliases,'vendor'),customers=fuzzyPeople(db.customers,text,aliases,'customer');
 const rateAfter=t.match(/(?:rate|రేటు)\s*(\d+(?:\.\d+)?)/iu)?.[1];
 const rate=rateAfter??labelled(t,'rate|రేటు|rupees?|rupayalu|rs\\b|రూపాయలు|రూపాయల|రూపాయి')??raw.match(/₹\s*(\d+(?:\.\d+)?)/)?.[1];
 const kg=labelled(t,'కేజీలు|కేజీ|kgs?\\b|kilograms?\\b|కిలోలు|కిలోల|కిలో');
 const boxes=labelled(t,'box(?:es|s|lu)?|బాక్సులు|బాక్స్|పెట్టెలు|పెట్టె');
 const deliveryDate=parseDeliveryDate(raw);
 const tagged=rate!==undefined||kg!==undefined||boxes!==undefined||deliveryDate!==undefined;
 if(!tagged||(!products.length&&!vendors.length&&!customers.length))return null;
 const places=[...new Set([...(db.villages||[]),...db.vendors.map(p=>p.village),...db.customers.map(p=>p.village)].filter(Boolean))].filter(v=>fuzzyTokenMatch(t,v));
 const build=(purchase,people)=>{
  const d={date:todayStr(),paidAmount:0,sourceTranscript:raw};
  if(people.length===1){const kind=purchase?'vendor':'customer';d[kind+'Id']=people[0].id;d[purchase?'vendorName':'customerName']=people[0].name;d.village=people[0].village||'';}
  if(places.length)d.village=d.village||places[0];
  const extra=places.filter(v=>v!==d.village);if(extra.length===1)d.location=extra[0];
  if(products.length===1){d.productId=products[0].id;d.productName=products[0].name;}
  if(boxes!==undefined)d.boxes=Number(boxes);
  if(kg!==undefined){d.spokenWeight=Number(kg);d.weightBasis=/per box|each box|బాక్సుకు|పెట్టెకు/iu.test(t)?'perBox':/total|మొత్తం/iu.test(t)?'total':'';}
  if(rate!==undefined){d[purchase?'ratePerKg':'rate']=Number(rate);d.rateBasis=/per kg|kg ki|కిలోకు|కేజీకి|\/\s*kg/iu.test(raw)?'kg':'';}
  if(!purchase&&deliveryDate)d.deliveryDate=deliveryDate;
  return {tool:purchase?'create_purchase':'create_order',draft:Object.fromEntries(Object.entries(d).filter(([,v])=>v!==undefined)),intent:purchase?'purchase':'order'};
 };
 if(vendors.length&&customers.length&&!deliveryDate)return {tool:'ambiguous_party',intent:'ambiguous_party',draft:{sourceTranscript:raw,...(products.length===1?{productId:products[0].id,productName:products[0].name}:{})},candidates:{vendorIds:vendors.map(p=>p.id),customerIds:customers.map(p=>p.id)}};
 if(vendors.length&&!customers.length)return build(true,vendors);
 if(customers.length&&!vendors.length)return build(false,customers);
 if(deliveryDate)return build(false,customers); // an order with a delivery date, customer chosen in review if unclear
 return null;
}
const approx=(a,b)=>Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<0.005;
export function findDuplicate(tool,draft,db){
 const d=draft||{};let found=null;
 if(tool==='create_purchase')found=db.purchases.find(p=>p.vendorId===d.vendorId&&p.productId===d.productId&&p.date===d.date&&approx(p.ratePerKg,d.ratePerKg)&&(d.totalWeight===undefined||approx(p.totalWeight,d.totalWeight)));
 else if(tool==='create_order')found=db.orders.find(o=>o.customerId===d.customerId&&o.productId===d.productId&&(o.deliveryDate||o.date)===(d.deliveryDate||d.date)&&approx(o.rate,d.rate)&&(d.quantity===undefined||approx(o.quantity,d.quantity)));
 else if(tool==='record_payment')found=db.payments.find(p=>p.partyId===d.partyId&&p.partyType===d.partyType&&p.date===d.date&&approx(p.amount,d.amount));
 else if(tool==='add_expense')found=db.expenses.find(x=>String(x.title||'').trim().toLowerCase()===String(d.title||'').trim().toLowerCase()&&x.date===d.date&&approx(x.amount,d.amount));
 return found?{id:found.id,date:found.date||found.deliveryDate,amount:found.totalAmount??found.amount}:null;
}
export function matchContactsForName(name,contacts=[],links=[],kind=null,partyId=null){
 if(kind&&partyId){const l=(links||[]).find(x=>x.party_type===kind&&x.party_id===partyId);if(l){const c=(contacts||[]).find(x=>x.id===l.contact_id);if(c)return {status:'confirmed',contact:c,phone:l.phone,candidates:[c]};}}
 const q=normalizedWords(name);if(!q)return {status:'none',candidates:[]};
 const exact=(contacts||[]).filter(c=>normalizedWords(c.name)===q);
 const similar=(contacts||[]).filter(c=>{const n=normalizedWords(c.name);return !exact.includes(c)&&(n.includes(q)||q.split(' ').some(tok=>tok.length>=4&&fuzzyTokenMatch(tok,c.name))||fuzzyTokenMatch(q,c.name));});
 if(exact.length===1)return {status:'exact_unique',candidates:exact};
 const seen=new Set(),cand=[];for(const c of[...exact,...similar]){if(!seen.has(c.id)){seen.add(c.id);cand.push(c);}}
 return cand.length?{status:'multiple',candidates:cand.slice(0,6)}:{status:'none',candidates:[]};
}
export function learnConfirmedAlias(db,kind,entityId,alias){
 const name=String(alias||'').trim();if(!name||!entityId)return false;
 db.learnedAliases=db.learnedAliases||[];
 const norm=normalizedWords(name);
 if(db.learnedAliases.some(a=>a.kind===kind&&(a.entityId===entityId||a.partyId===entityId)&&normalizedWords(a.name)===norm))return false;
 db.learnedAliases.unshift({kind,entityId,partyId:entityId,name,source:'confirmed-review',createdAt:new Date().toISOString()});
 return true;
}
export function learnFromConfirmedDraft(db,tool,draft){
 const d=draft||{};let n=0;
 const check=(kind,id,typed,actual)=>{if(id&&typed&&actual&&normalizedWords(typed)!==normalizedWords(actual)&&learnConfirmedAlias(db,kind,id,typed))n++;};
 if(tool==='create_purchase'){check('vendor',d.vendorId,d.vendorName,db.vendors.find(p=>p.id===d.vendorId)?.name);check('product',d.productId,d.productName,db.products.find(p=>p.id===d.productId)?.name);}
 else if(tool==='create_order'){check('customer',d.customerId,d.customerName,db.customers.find(p=>p.id===d.customerId)?.name);check('product',d.productId,d.productName,db.products.find(p=>p.id===d.productId)?.name);}
 else if(tool==='record_payment'){check(d.partyType,d.partyId,d.partyName,(d.partyType==='vendor'?db.vendors:db.customers).find(p=>p.id===d.partyId)?.name);}
 return n;
}
export function prepareCommand(tool,input,db){
 const d=structuredClone(input||{}),missing=[];
 if(d.boxType==='pavula')d.pieceWeight=0.25;else if(d.boxType==='kegila')d.pieceWeight=1;
 if(d.boxType&&d.sourceTranscript&&d.piecesPerBox!==undefined){delete d.spokenWeight;delete d.weightPerBox;delete d.quantity;delete d.totalWeight;}
 const need=(key,valid)=>{if(!valid)missing.push(key);};
 const pos=v=>Number.isFinite(Number(v))&&Number(v)>0;
 if(['create_purchase','create_order'].includes(tool)){
  const purchase=tool==='create_purchase',name=purchase?'vendorName':'customerName',id=purchase?'vendorId':'customerId',list=db[purchase?'vendors':'customers'];
  const candidates=list.filter(p=>(d[id]?p.id===d[id]:p.name===d[name])&&(!d.village||p.village===d.village));
  need(id,candidates.length===1);
  if(candidates.length===1){d[id]=candidates[0].id;d[name]=candidates[0].name;d.village=candidates[0].village||'';}
  const products=db.products.filter(p=>d.productId?p.id===d.productId:p.name===d.productName||p.nameTe===d.productName);
  need('productId',products.length===1);if(products.length===1){d.productId=products[0].id;d.productName=products[0].name;}
  if(d.sourceTranscript||d.spokenWeight!==undefined||d.boxType){
   if(d.boxType&&!pos(d.spokenWeight)&&!pos(d.quantity)&&!pos(d.weightPerBox)){
    need('piecesPerBox',pos(d.piecesPerBox));need('boxes',pos(d.boxes));
    if(pos(d.piecesPerBox)&&pos(d.boxes)){d.spokenWeight=Number(d.boxes)*Number(d.piecesPerBox)*Number(d.pieceWeight);d.weightBasis='total';}
   }
   if(d.spokenWeight!==undefined){
    need('weightBasis',['total','perBox'].includes(d.weightBasis));need('spokenWeight',pos(d.spokenWeight));
    if(d.weightBasis==='perBox'){need('boxes',pos(d.boxes));if(pos(d.boxes))d.totalWeight=Number(d.spokenWeight)*Number(d.boxes);}
    if(d.weightBasis==='total')d.totalWeight=Number(d.spokenWeight);
    if(pos(d.boxes)&&pos(d.totalWeight))d.weightPerBox=d.totalWeight/Number(d.boxes);
    if(!purchase&&pos(d.totalWeight))d.quantity=d.totalWeight;
   }else if(!d.boxType&&!pos(purchase?d.weightPerBox:d.quantity)){missing.push('spokenWeight');need('weightBasis',['total','perBox'].includes(d.weightBasis));}
   need('rateBasis',d.rateBasis==='kg');
  }
  if(purchase){need('boxes',pos(d.boxes));if(!missing.some(k=>['spokenWeight','piecesPerBox','weightBasis'].includes(k)))need('weightPerBox',pos(d.weightPerBox));need('ratePerKg',pos(d.ratePerKg));}
  else{if(!missing.some(k=>['spokenWeight','piecesPerBox','weightBasis'].includes(k)))need('quantity',pos(d.quantity));need('rate',pos(d.rate));}
 }else if(tool==='record_payment'){
  need('partyType',['vendor','customer'].includes(d.partyType));
  const rows=d.partyType==='vendor'?db.vendors:d.partyType==='customer'?db.customers:[];
  const candidates=rows.filter(p=>d.partyId?p.id===d.partyId:p.name===d.partyName);need('partyId',candidates.length===1);
  if(candidates.length===1){d.partyId=candidates[0].id;d.partyName=candidates[0].name;}
  need('amount',pos(d.amount));
 }else if(tool==='add_expense'){need('title',String(d.title||'').trim().length>0);need('amount',pos(d.amount));}
 else if(tool==='add_reminder'){need('text',String(d.text||'').trim().length>0);need('dueDate',/^\d{4}-\d{2}-\d{2}$/.test(d.dueDate||''));}
 else if(!['navigate','check_stock','get_summary'].includes(tool))missing.push('tool');
 return {tool,draft:d,missing:[...new Set(missing)]};
}
export function gatewayAdvice(error){
 const s=String(error?.message||error||'');
 if(/401|jwt|token|unauthor/i.test(s))return 'Cloud AI sign-in expired or unauthorized. Reconnect the existing shop; do not change projects.';
 if(/404|not found|not deployed/i.test(s))return 'Cloud AI function is unavailable. Admin must deploy claude-agent and the matching shared backend functions to the existing shop.';
 if(/provider.*(401|403)|invalid.*(api )?key|api key.*(reject|invalid|unauthor)/i.test(s))return 'AI provider rejected the configured key. The key type must match the backend base URL, model and format (for example an Anthropic key with api.anthropic.com, or a gateway key with its gateway host/model). Test it in Admin → AI providers → Test; never paste keys into the app or chat.';
 if(/master|encrypt/i.test(s))return 'Admin must configure the private INTEGRATION_MASTER_KEY on the backend. Never paste it into this app or chat.';
 if(/active|configured|provider|model|allowlist|allowed host/i.test(s))return 'Admin: select an active AI provider, verify HTTPS base URL, model, API credit and backend AI_ALLOWED_HOSTS, then use Test.';
 if(/429|limit|quota|credit/i.test(s))return 'Cloud AI usage limit or API credit reached. Check provider credit and the daily safety limit; no automatic paid retry.';
 return 'Cloud AI could not be reached. Check internet, cloud sign-in and Admin → AI providers → Test. Keep this draft; no transaction was saved by AI.';
}
