import {prepareCommand,gatewayAdvice} from './command-draft.js';
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function installCommandDrafts(c){
 let active=null,scope='';
 const local=s=>{const parts=s.split(' / ');return parts.length>1?parts[c.lang?.()==='en'?0:1]:s;};
 const say=(en,te)=>c.lang?.()==='en'?en:te;
 const key=()=>[c.cloud()?.url||'local',c.cloud()?.membership?.shop_id||'device',c.owner()?.id||'locked'].join(':');
 function sync(){const next=key();if(next!==scope){scope=next;active=null;}return 'wholesale_unfinished_command_v1:'+scope;}
 function remember(tool,draft){const k=sync();active={tool,draft:structuredClone(draft)};try{localStorage.setItem(k,JSON.stringify(active));}catch{c.toast('Draft storage unavailable. Keep this screen open or copy the transcript.');}}
 function clear(){const k=sync();active=null;localStorage.removeItem(k);}
 const labels={vendorId:'Supplier / సరఫరాదారు (name + village)',customerId:'Customer / కస్టమర్ (name + village)',productId:'Product / ఉత్పత్తి',partyId:'Person / వ్యక్తి',partyType:'Payment direction / చెల్లింపు రకం',boxes:'Boxes / బాక్సులు',spokenWeight:'Spoken weight in kg / చెప్పిన కిలోలు',weightBasis:'Does that kg mean total or each box? / మొత్తం లేదా బాక్సుకు?',rateBasis:'Confirm rate unit / రేటు యూనిట్',ratePerKg:'Rate ₹ per kg / కిలో ధర',rate:'Rate ₹ per kg / కిలో ధర',weightPerBox:'Kg per box / బాక్సుకు కిలోలు',quantity:'Total kg / మొత్తం కిలోలు',piecesPerBox:'Pieces in EACH box / ప్రతి బాక్సులో ముక్కలు',amount:'Amount ₹ / మొత్తం',title:'Expense description / ఖర్చు వివరం',text:'Reminder / గుర్తుచేయిక',dueDate:'Due date / తేదీ'};
 const selects={weightBasis:[['total','Total kg across ALL boxes / మొత్తం కిలోలు'],['perBox','Kg in EACH box / బాక్సుకు కిలోలు']],rateBasis:[['kg','₹ per kg / కిలోకి రూపాయలు']],partyType:[['vendor','Paid TO supplier / సరఫరాదారుకు ఇచ్చాను'],['customer','Received FROM customer / కస్టమర్ నుండి వచ్చింది']]};
 function options(k,d){
  const list=k==='vendorId'?c.db().vendors:k==='customerId'?c.db().customers:k==='productId'?c.db().products:k==='partyId'?(d.partyType==='vendor'?c.db().vendors:d.partyType==='customer'?c.db().customers:[]):null;
  return list?list.map(p=>[p.id,[c.contactName?.(k==='vendorId'?'vendor':k==='customerId'?'customer':d.partyType,p.id),p.name,p.nameTe,p.village].filter(Boolean).join(' · ')]):selects[k];
 }
 function field(k,d){const choices=options(k,d),label=local(labels[k]||k);
  if(choices)return `<label>${e(label)}<select id="command_${e(k)}" data-command-field="${e(k)}"><option value="">${say('Choose','ఎంచుకోండి')}</option>${choices.map(([v,t])=>`<option value="${e(v)}" ${d[k]===v?'selected':''}>${e(selects[k]?local(t):t)}</option>`).join('')}</select></label>`;
  const text=['text','title','dueDate'].includes(k);return `<label>${e(label)}<input data-command-field="${e(k)}" type="${k==='dueDate'?'date':text?'text':'number'}" ${text?'':'step="any" min="0" inputmode="decimal"'} value="${e(d[k]??'')}"></label>`;
 }
 function request(tool,draft,editing=false){
  const result=prepareCommand(tool,draft,c.db());remember(tool,result.draft);
  const d=result.draft;
  const allFields=tool==='create_purchase'?['vendorId','productId','boxes',...(d.boxType?['piecesPerBox']:['spokenWeight','weightBasis']),'ratePerKg','rateBasis']:tool==='create_order'?['customerId','productId',...(d.boxType?['boxes','piecesPerBox']:['spokenWeight','weightBasis']),'rate','rateBasis']:tool==='record_payment'?['partyType','partyId','amount']:tool==='add_expense'?['title','amount']:['text','dueDate'];
  const fields=editing?[...new Set([...result.missing,...allFields])]:result.missing;
  c.openModal(`<h2>${say('Complete missing details','మిగిలిన వివరాలు')}</h2><p>${say('Recognized information is kept. Fill only missing or unclear fields; no need to repeat the command. Nothing financial is saved yet.','గుర్తించిన వివరాలు భద్రంగా ఉన్నాయి. మిగిలినవి మాత్రమే పూరించండి. మళ్లీ చెప్పనవసరం లేదు. లావాదేవీ ఇంకా సేవ్ కాలేదు.')}</p><blockquote data-user-content>${e(d.sourceTranscript||'')}</blockquote><details><summary>${say('Recognized details','గుర్తించిన వివరాలు')}</summary>${Object.entries(d).filter(([k])=>!['sourceTranscript'].includes(k)).map(([k,v])=>`<p>${e(local(labels[k]||k))}: <b>${e(v)}</b></p>`).join('')}</details><div id="commandMissingFields">${fields.map(k=>field(k,d)).join('')}</div><p id="commandDraftError" role="status"></p><button class="btn block" id="completeCommandDraft">${say('Review completed draft','వివరాలు తనిఖీ చేయండి')}</button><button class="btn secondary block" id="keepCommandDraft">${say('Keep unfinished draft','తరువాత పూర్తి చేయండి')}</button>`);
  const collect=()=>{for(const el of document.querySelectorAll('[data-command-field]')){const k=el.dataset.commandField;if(el.value==='')delete d[k];else d[k]=el.type==='number'?Number(el.value):el.value;}remember(tool,d);};
  document.querySelectorAll('[data-command-field]').forEach(el=>el.addEventListener('input',collect));
  document.querySelector('#completeCommandDraft').onclick=()=>{
   collect();const next=prepareCommand(tool,d,c.db());
   if(next.missing.length){request(tool,next.draft);document.querySelector('#commandDraftError').textContent='Please complete the highlighted missing/ambiguous details.';return;}
   c.closeModal();c.review(tool,next.draft,'Review all recognized and completed details. Nothing is saved until you confirm.');
  };
  document.querySelector('#keepCommandDraft').onclick=()=>{collect();c.closeModal();c.toast('Unfinished draft kept on this device for this profile. Use Resume draft.');};
 }
 function resume(){const k=sync();try{const saved=JSON.parse(localStorage.getItem(k)||'null');if(!saved?.tool||!saved.draft)return c.toast('No unfinished command for this profile.');const check=prepareCommand(saved.tool,saved.draft,c.db());if(check.missing.length)request(saved.tool,check.draft);else c.review(saved.tool,check.draft,'Resumed unfinished draft. Review again before saving.');}catch{c.toast('Cannot read this unfinished draft. Enter it again; no financial write occurred.');}}
 function gateway(error){c.openModal(`<h2>Cloud AI setup / AI సెటప్</h2><p>${e(gatewayAdvice(error))}</p><p>Built-in commands remain available without a paid AI service. They create reviewable drafts only. This is not proof cloud AI is connected.</p><button class="btn secondary" id="aiSetupClose">Keep working locally</button>`);document.querySelector('#aiSetupClose').onclick=()=>c.closeModal();}
 return {remember,clear,request,resume,gateway};
}
