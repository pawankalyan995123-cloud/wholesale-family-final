// Editable command review + incomplete drafts.
// IMPORTANT: missing-field validation is VISUAL ONLY. This module never speaks
// a missing-fields announcement (no speech calls here by design).
import {prepareCommand,gatewayAdvice,matchContactsForName} from './command-draft.js';
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function installCommandDrafts(c){
 let active=null,scope='';
 const local=s=>{const parts=s.split(' / ');return parts.length>1?parts[c.lang?.()==='en'?0:1]:s;};
 const say=(en,te)=>c.lang?.()==='en'?en:te;
 const key=()=>[c.cloud()?.url||'local',c.cloud()?.membership?.shop_id||'device',c.owner()?.id||'locked'].join(':');
 function sync(){const next=key();if(next!==scope){scope=next;active=null;}return 'wholesale_unfinished_command_v1:'+scope;}
 function remember(tool,draft){const k=sync();active={tool,draft:structuredClone(draft)};try{localStorage.setItem(k,JSON.stringify(active));}catch{c.toast('Draft storage unavailable. Keep this screen open or copy the transcript.');}}
 function clear(){const k=sync();active=null;localStorage.removeItem(k);}
 const labels={vendorId:'Supplier / సరఫరాదారు (name + village)',customerId:'Customer / కస్టమర్ (name + village)',productId:'Product / ఉత్పత్తి',partyId:'Person / వ్యక్తి',partyType:'Payment direction / చెల్లింపు రకం',village:'Village / గ్రామం',location:'Location / ప్రాంతం',boxes:'Boxes / బాక్సులు',spokenWeight:'Spoken weight in kg / చెప్పిన కిలోలు',weightBasis:'Does that kg mean total or each box? / మొత్తం లేదా బాక్సుకు?',rateBasis:'Confirm rate unit / రేటు యూనిట్',ratePerKg:'Rate ₹ per kg / కిలో ధర',rate:'Rate ₹ per kg / కిలో ధర',weightPerBox:'Kg per box / బాక్సుకు కిలోలు',quantity:'Total kg / మొత్తం కిలోలు',piecesPerBox:'Pieces in EACH box / ప్రతి బాక్సులో ముక్కలు',amount:'Amount ₹ / మొత్తం',paidAmount:'Paid now ₹ / ఇప్పుడు చెల్లించినది',method:'Payment method / చెల్లింపు పద్దతి',title:'Expense description / ఖర్చు వివరం',text:'Reminder / గుర్తుచేయిక',date:'Date / తేదీ',deliveryDate:'Delivery date / డెలివరీ తేదీ',dueDate:'Due date / తేదీ'};
 const selects={weightBasis:[['total','Total kg across ALL boxes / మొత్తం కిలోలు'],['perBox','Kg in EACH box / బాక్సుకు కిలోలు']],rateBasis:[['kg','₹ per kg / కిలోకి రూపాయలు']],partyType:[['vendor','Paid TO supplier / సరఫరాదారుకు ఇచ్చాను'],['customer','Received FROM customer / కస్టమర్ నుండి వచ్చింది']],method:[['Cash','Cash / నగదు'],['UPI','UPI / యూపీఐ'],['Bank','Bank / బ్యాంక్']]};
 const textKeys=new Set(['title','text','village','location']);
 const dateKeys=new Set(['date','deliveryDate','dueDate']);
 function options(k,d){
  const list=k==='vendorId'?c.db().vendors:k==='customerId'?c.db().customers:k==='productId'?c.db().products:k==='partyId'?(d.partyType==='vendor'?c.db().vendors:d.partyType==='customer'?c.db().customers:[]):null;
  return list?list.map(p=>[p.id,[c.contactName?.(k==='vendorId'?'vendor':k==='customerId'?'customer':d.partyType,p.id),p.name,p.nameTe,p.village].filter(Boolean).join(' · ')]):selects[k];
 }
 function field(k,d,missing){
  const choices=options(k,d),label=local(labels[k]||k);
  const control=choices
   ?`<select id="command_${e(k)}" data-command-field="${e(k)}" aria-invalid="${missing?'true':'false'}"><option value="">${say('Choose','ఎంచుకోండి')}</option>${choices.map(([v,t])=>`<option value="${e(v)}" ${String(d[k]??'')===String(v)?'selected':''}>${e(selects[k]?local(t):t)}</option>`).join('')}</select>`
   :`<input id="command_${e(k)}" data-command-field="${e(k)}" type="${dateKeys.has(k)?'date':textKeys.has(k)?'text':'number'}" ${(!dateKeys.has(k)&&!textKeys.has(k))?'step="any" min="0" inputmode="decimal"':''} value="${e(d[k]??'')}" aria-invalid="${missing?'true':'false'}">`;
  return `<div class="review-row${missing?' missing-field':''}" data-review-row="${e(k)}"><span class="review-label">${e(label)}${missing?` <span class="missing-badge">${say('Missing · Required','లేదు · తప్పనిసరి')}</span>`:''}</span><span class="review-value">${control}${missing?`<small class="missing-hint">${say('Please enter or choose this value.','ఈ విలువను నమోదు చేయండి లేదా ఎంచుకోండి.')}</small>`:''}</span></div>`;
 }
 function contactHtml(tool,d){
  const kind=tool==='create_purchase'?'vendor':tool==='create_order'?'customer':d.partyType;
  const id=tool==='create_purchase'?d.vendorId:tool==='create_order'?d.customerId:d.partyId;
  const name=tool==='create_purchase'?d.vendorName:tool==='create_order'?d.customerName:d.partyName;
  const match=c.contactMatch?c.contactMatch(kind,id,name):null;
  if(!match||match.status==='none')return '';
  if(match.status==='confirmed')return `<div class="contact-match confirmed" role="status">☎ ${e(match.contact?.name||'')} · ${e(match.phone||'')} — <span>${say('confirmed contact reused','నిర్ధారించిన పరిచయం వాడారు')}</span></div>`;
  const label=match.status==='exact_unique'?say('One matching phone contact — confirm to link:','సరిపోయే ఫోన్ పరిచయం ఒకటి — లింక్ చేయడానికి నిర్ధారించండి:'):say('Similar phone contacts — choose the correct person:','పోలిన ఫోన్ పరిచయాలు — సరైన వ్యక్తిని ఎంచుకోండి:');
  return `<div class="contact-match" data-contact-suggestions><p>${e(label)}</p>${match.candidates.map(ct=>`<button type="button" class="btn small secondary" data-contact-pick="${e(ct.id)}" data-contact-phone="${e((ct.phones||[])[0]||'')}">☎ ${e(ct.name)} · ${e((ct.phones||[]).join(', '))}</button>`).join('')}</div>`;
 }
 function request(tool,draft,editing=false){
  const result=prepareCommand(tool,draft,c.db());remember(tool,result.draft);
  const d=result.draft,missing=new Set(result.missing);
  const allFields=tool==='create_purchase'?['vendorId','productId','village','date','boxes',...(d.boxType?['piecesPerBox']:['spokenWeight','weightBasis']),'ratePerKg','rateBasis','paidAmount','method']
   :tool==='create_order'?['customerId','productId','village','location','date','deliveryDate',...(d.boxType?['boxes','piecesPerBox']:['spokenWeight','weightBasis']),'quantity','rate','rateBasis','paidAmount','method']
   :tool==='record_payment'?['partyType','partyId','amount','date','method']
   :tool==='add_expense'?['title','amount','date']
   :['text','dueDate'];
  const fields=[...new Set([...allFields,...result.missing])];
  let pickedContact=null;
  c.openModal(`<div class="modal-head"><h2>${say('Review extracted details','సేకరించిన వివరాలను చూడండి')}</h2><button class="close-btn" onclick="window.__closeModal()">✕</button></div>
  <p class="muted">${say('Check and correct everything before saving. Nothing financial is saved until you confirm. Red fields are required before finalizing — or tap Save as Draft and complete them later.','సేవ్ చేసే ముందు అన్నీ సరిచూసి సరిదిద్దండి. నిర్ధారించే వరకు ఏ ఆర్థిక వివరమూ సేవ్ కాదు. ఎరుపు ఫీల్డులు తప్పనిసరి — లేదా డ్రాఫ్ట్‌గా సేవ్ చేసి తర్వాత పూర్తి చేయండి.')}</p>
  <blockquote data-user-content>${e(d.sourceTranscript||'')}</blockquote>
  <div id="contactMatchSlot">${contactHtml(tool,d)}</div>
  <div class="review-grid" id="commandMissingFields">${fields.map(k=>field(k,d,missing.has(k))).join('')}</div>
  <p id="commandDraftError" role="alert"></p>
  <div class="review-actions">
   <button class="btn" id="completeCommandDraft">${say('Confirm & Save','నిర్ధారించి సేవ్ చేయండి')}</button>
   <button class="btn secondary" id="keepCommandDraft">${say('Save as Draft','డ్రాఫ్ట్‌గా సేవ్ చేయండి')}</button>
   <button class="btn secondary" id="continueEditingDraft">${say('Continue Editing','సవరించడం కొనసాగించండి')}</button>
  </div>`);
  const collect=()=>{for(const el of document.querySelectorAll('[data-command-field]')){const k=el.dataset.commandField;if(el.value==='')delete d[k];else d[k]=el.type==='number'?Number(el.value):el.value;}if(pickedContact)d.contactLink=pickedContact;remember(tool,d);};
  document.querySelectorAll('[data-command-field]').forEach(el=>el.addEventListener('input',()=>{
   collect();
   const row=el.closest('[data-review-row]');if(row&&el.value){row.classList.remove('missing-field');row.querySelector('.missing-badge,.missing-hint')?.remove();}
   const slot=document.querySelector('#contactMatchSlot');if(slot&&(el.dataset.commandField==='vendorId'||el.dataset.commandField==='customerId'||el.dataset.commandField==='partyId'||el.dataset.commandField==='partyType'))slot.innerHTML=contactHtml(tool,d);
  }));
  document.querySelectorAll('[data-contact-pick]').forEach(btn=>btn.addEventListener('click',()=>{
   pickedContact={contactId:btn.dataset.contactPick,phone:btn.dataset.contactPhone};
   document.querySelectorAll('[data-contact-pick]').forEach(b=>b.classList.toggle('picked',b===btn));
   c.toast(say('Contact selected. It will link when you save.','పరిచయం ఎంచుకున్నారు. సేవ్ చేసినప్పుడు లింక్ అవుతుంది.'));
  }));
  document.querySelector('#continueEditingDraft').onclick=()=>{collect();const first=document.querySelector('[data-review-row].missing-field input,[data-review-row].missing-field select');first?.focus({preventScroll:true});c.toast(say('Keep editing — your changes are kept in this draft.','సవరిస్తూ ఉండండి — మార్పులు డ్రాఫ్ట్‌లో ఉంటాయి.'));};
  document.querySelector('#completeCommandDraft').onclick=()=>{
   collect();const next=prepareCommand(tool,d,c.db());
   if(next.missing.length){request(tool,next.draft);const err=document.querySelector('#commandDraftError');if(err)err.textContent=say('Please complete the red required fields, or Save as Draft to finish later.','దయచేసి ఎరుపు తప్పనిసరి ఫీల్డులు పూరించండి, లేదా తర్వాత పూర్తి చేయడానికి డ్రాఫ్ట్‌గా సేవ్ చేయండి.');return;}
   const finalDraft=structuredClone(next.draft);if(pickedContact)finalDraft.contactLink=pickedContact;
   c.closeModal();c.review(tool,finalDraft,'Review all recognized and completed details. Nothing is saved until you confirm.');
  };
  document.querySelector('#keepCommandDraft').onclick=()=>{
   collect();
   const check=prepareCommand(tool,d,c.db());
   const saved=c.saveDraftRecord?c.saveDraftRecord(tool,check.draft,check.missing):false;
   c.closeModal();
   if(saved)c.toast(say('Incomplete draft saved. Open Incomplete Drafts to complete it later. It is not counted in totals.','అసంపూర్ణ డ్రాఫ్ట్ సేవ్ అయింది. తర్వాత పూర్తి చేయడానికి అసంపూర్ణ డ్రాఫ్ట్‌లు తెరవండి. మొత్తాల్లో లెక్కించబడదు.'));
   else c.toast(say('Unfinished draft kept on this device for this profile. Use Resume draft.','అసంపూర్ణ డ్రాఫ్ట్ ఈ పరికరంలో ఉంచారు. డ్రాఫ్ట్ కొనసాగించండి వాడండి.'));
  };
 }
 function resume(){const k=sync();try{const saved=JSON.parse(localStorage.getItem(k)||'null');if(!saved?.tool||!saved.draft)return c.toast('No unfinished command for this profile.');const check=prepareCommand(saved.tool,saved.draft,c.db());if(check.missing.length)request(saved.tool,check.draft);else c.review(saved.tool,check.draft,'Resumed unfinished draft. Review again before saving.');}catch{c.toast('Cannot read this unfinished draft. Enter it again; no financial write occurred.');}}
 function gateway(error){c.openModal(`<h2>Cloud AI setup / AI సెటప్</h2><p>${e(gatewayAdvice(error))}</p><p>Built-in commands remain available without a paid AI service. They create reviewable drafts only. This is not proof cloud AI is connected.</p><button class="btn secondary" id="aiSetupClose">Keep working locally</button>`);document.querySelector('#aiSetupClose').onclick=()=>c.closeModal();}
 return {remember,clear,request,resume,gateway};
}
export {matchContactsForName};
