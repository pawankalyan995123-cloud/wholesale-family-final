// Personal UI settings are device-local and never part of the shared shop snapshot.
export const DEFAULT_PINS=['dashboard','purchases','orders'];
export function profilePreferences(settings,owner){
 const p=settings.profiles?.[owner.id]||{};
 return {lang:p.lang||owner.lang||'en',theme:({glass:'liquid',ember:'liquid',rose:'liquid',teal:'fernly',classic:'corbel'}[p.theme]||p.theme||'liquid'),dark:p.dark!==undefined?!!p.dark:true,accent:p.accent,glass:p.glass,themeMode:p.themeMode,display:p.display,accessibility:p.accessibility,pins:Array.isArray(p.pins)?[...new Set(p.pins)]:[...DEFAULT_PINS]};
}
export function calendarWork(db,date){
 return [
 ...db.reminders.filter(r=>!['completed','cancelled'].includes(r.status)).map(r=>({kind:'reminder',id:r.id,date:r.dueDate,time:r.dueTime||'09:00',text:r.text,route:'reminders'})),
 ...db.deliveries.filter(d=>!['delivered','cancelled'].includes(d.status)&&!db.orders.some(o=>o.id===d.orderId&&o.status==='cancelled')).map(d=>({kind:'delivery',id:d.id,date:d.date,time:d.time||'',text:d.customerName||db.customers.find(c=>c.id===d.customerId)?.name||'Delivery',route:'deliveries'})),
 ...db.orders.filter(o=>!['delivered','cancelled'].includes(o.status)&&!db.deliveries.some(d=>d.orderId===o.id)).map(o=>({kind:'order',id:o.id,date:o.deliveryDate,time:'',text:db.customers.find(c=>c.id===o.customerId)?.name||'Order',route:'orders'}))
 ].filter(w=>w.date&&w.date<=date).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
}
export function matchPeople(db,text){
 const norm=s=>String(s||'').normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const q=' '+norm(text)+' ';
 return ['customer','vendor'].flatMap(kind=>db[kind==='customer'?'customers':'vendors'].filter(p=>[p.name,p.nameTe,...(p.aliases||[])].filter(Boolean).some(n=>q.includes(' '+norm(n)+' ')||norm(n)===norm(text))).map(p=>({kind,person:p})));
}
export function villageGroups(customers){return [...new Set(customers.map(c=>c.village?.trim()||'Other'))].sort((a,b)=>a.localeCompare(b));}

export function localReply(parsed,lang){
 const d=parsed.draft||{};const en={summary:'Showing the current dashboard summary.',stock:parsed.data?`${parsed.data.product.name}: total ${parsed.data.stock.total} kg, available ${parsed.data.stock.available} kg, reserved ${parsed.data.stock.reserved} kg.`:'Showing stock.',stock_all:'Showing stock for all products.',navigate:`Opening ${d.section||'dashboard'}.`,reminder:'This is a reminder, not a payment. Review the date before saving.',payment:`Review payment of ₹${d.amount||0} for ${d.partyName||'the selected person'}.`,purchase:`Review purchase: ${d.boxes||0} boxes × ${d.weightPerBox||0} kg × ₹${d.ratePerKg||0}.`,order:`Review order: ${d.quantity||0} kg × ₹${d.rate||0}.`,expense:`Review expense of ₹${d.amount||0}.`,unknown:'Please include the existing person and product names, quantity and rate. No missing financial details will be assumed.'}[parsed.intent]||'Review the details before saving.';
 return lang==='en'?en:lang==='mix'?en+' / '+parsed.replyTe:parsed.replyTe;
}
