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
 const sale=/అమ్మకం|అమ్మకము|అమ్మాను|\b(ammakam|ammakamu|ammina|sale|sell|sold|order)\b/iu.test(t);
 const future=/రేపు|చెల్లించాలి|\b(repu|tomorrow|ivvali)\b/iu.test(t);
 // Preserve the established unlabelled legacy pattern: Ramulu Bellam purchase 50 25 54.
 const tagged=/box|బాక్స్|పెట్టె|kg|కిలో|rate|రేటు|rup|రూపా|₹/iu.test(raw);
 if((purchase||sale)&&!tagged&&/\bpurchase\b/iu.test(t)&&!raw.includes('-')&&(t.match(/\d+(?:\.\d+)?/g)||[]).length===3)return null;
 if(purchase||sale){
  const tool=purchase?'create_purchase':'create_order',kind=purchase?'vendor':'customer';
  const people=resolveSpokenPeople(db[purchase?'vendors':'customers'],text,aliases.filter(a=>a.kind===kind));
  const products=db.products.filter(p=>[p.name,p.nameTe,...String(p.name).split(/[ (]/).slice(0,1)].some(n=>includes(t,n)));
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
 return null;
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
 if(/master|encrypt/i.test(s))return 'Admin must configure the private INTEGRATION_MASTER_KEY on the backend. Never paste it into this app or chat.';
 if(/active|configured|provider|model|allowlist|allowed host/i.test(s))return 'Admin: select an active AI provider, verify HTTPS base URL, model, API credit and backend AI_ALLOWED_HOSTS, then use Test.';
 if(/429|limit|quota|credit/i.test(s))return 'Cloud AI usage limit or API credit reached. Check provider credit and the daily safety limit; no automatic paid retry.';
 return 'Cloud AI could not be reached. Check internet, cloud sign-in and Admin → AI providers → Test. Keep this draft; no transaction was saved by AI.';
}
