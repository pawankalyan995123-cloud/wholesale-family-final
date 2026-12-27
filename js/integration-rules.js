// Pure, shared rules: never infer recipient from a fuzzy name match.
export function normalizedPhone(value,country='91'){
 let s=String(value||'').trim().replace(/[\s().-]/g,'');if(s.startsWith('00'))s='+'+s.slice(2);if(/^\d{10}$/.test(s))s='+'+country+s;
 return /^\+[1-9]\d{7,14}$/.test(s)?s:null;
}
export function contactRows(records,country='91'){
 const seen=new Set(),out=[];for(const r of records||[]){const name=String(r.name?.display||r.displayName||[r.name?.given,r.name?.family].filter(Boolean).join(' ')||'').trim().slice(0,160);
 const phones=[...new Set((r.phones||[]).map(p=>normalizedPhone(p.number||p,country)).filter(Boolean))].sort().slice(0,15);if(!name||!phones.length)continue;const key=name.toLocaleLowerCase()+':'+phones.join(',');if(seen.has(key))continue;seen.add(key);out.push({name,phones});}return out;
}
function nearName(a,b){
 if(a.length<4||b.length<4||Math.abs(a.length-b.length)>2)return false;
 let previous=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,previous[j]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));previous=row;}
 return previous[b.length]<= (Math.max(a.length,b.length)>=8?2:1);
}
export function suggestContacts(rows,query){
 const q=String(query||'').toLocaleLowerCase().trim(),tokens=q.split(/\s+/).filter(Boolean);
 return rows.map(c=>{const n=c.name.toLocaleLowerCase(),words=n.split(/\s+/);const score=!q?1:n===q?100:n.includes(q)?80:tokens.reduce((a,t)=>a+(n.includes(t)?10:words.some(w=>nearName(w,t))?4:0),0)+(c.phones?.some(p=>p.includes(q))?60:0);return{c,score};}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.c.name.localeCompare(b.c.name)).slice(0,30).map(x=>x.c);
}
export function defaultMessage(event,party,shop,language='te',preferred=''){
 const f=event.facts||{},amount=f.totalAmount??f.amount??0;
 const facts={shop:String(shop||''),name:String(party?.name||''),village:String(party?.village||''),activity:String(event.event_type),date:String(f.date||''),amount:String(amount),quantity:String(f.totalWeight??f.quantity??''),rate:String(f.ratePerKg??f.rate??''),status:String(f.status||'')};
 const base=language==='te'?'{{name}} గారికి, {{shop}}లో {{date}} తేదీన {{activity}} నమోదు అయింది. మొత్తం ₹{{amount}}. గ్రామం: {{village}}.':'Hello {{name}}, {{activity}} was recorded at {{shop}} on {{date}}. Amount ₹{{amount}}. Village: {{village}}.';
 const names={purchase:'కొనుగోలు',order:'ఆర్డర్',payment:'చెల్లింపు',status:'ఆర్డర్ స్థితి మార్పు',refund:'నగదు వాపసు',return:'సరుకు వాపసు'};if(language==='te')facts.activity=names[facts.activity]||facts.activity;
 return String(preferred||base).replace(/\{\{(\w+)\}\}/g,(_,k)=>facts[k]??'').slice(0,1500);
}
// Retained compatibility export.3.3 policy requires explicit human review for every send.
export function mayAutoSend(){return false;}
