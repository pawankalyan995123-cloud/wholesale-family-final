import {dock,word} from './workspace.js';
import {getStock,vendorBalance,customerBalance,fmtINR,todayStr} from './store.js';
import {calendarWork} from './ux.js';
import {validateLayout,DEFAULT_LAYOUT} from './preferences.js';
export const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e=escapeHTML;
export const WIDGET_LABELS={briefing:'dailyBriefing',totals:'shopTotals',stock:'inventory',deliveries:'deliveries',tasks:'reminders',activity:'recentActivity',chart:'purchaseChart',todayDeliveries:'todayDeliveries',upcomingPayments:'upcomingPayments',upcomingOrders:'upcomingOrders',rateTracker:'purchaseRateTracker'};
export function widgetData(db,date=todayStr()){
 const stock=db.products.map(p=>({name:p.name,...getStock(db,p.id)}));
 const custName=id=>db.customers.find(c=>c.id===id)?.name||'Customer';
 const prodName=id=>db.products.find(p=>p.id===id)?.name||'Product';
 const byDelivery=(a,b)=>String(a.deliveryDate||a.date).localeCompare(String(b.deliveryDate||b.date));
 const openOrders=db.orders.filter(o=>!['delivered','cancelled'].includes(o.status));
 const todayDeliveries=[
  ...openOrders.filter(o=>(o.deliveryDate||o.date)===date).map(o=>({kind:'order',id:o.id,customer:custName(o.customerId),customerId:o.customerId,product:prodName(o.productId),quantity:o.quantity,unit:o.unit||'kg',date:o.deliveryDate||o.date,status:o.status,paidAmount:o.paidAmount||0,totalAmount:o.totalAmount||0})),
  ...db.deliveries.filter(d=>d.date===date&&!['delivered','cancelled'].includes(d.status)&&!openOrders.some(o=>o.id===d.orderId)).map(d=>({kind:'delivery',id:d.id,orderId:d.orderId,customer:d.customerName||custName(d.customerId),customerId:d.customerId,product:'',quantity:'',unit:'',date:d.date,status:d.status,paidAmount:0,totalAmount:0})),
 ].sort(byDelivery);
 const overdueDeliveries=openOrders.filter(o=>(o.deliveryDate||o.date)<date).sort(byDelivery);
 const upcomingOrders=openOrders.filter(o=>(o.deliveryDate||o.date)>date).sort(byDelivery).map(o=>({id:o.id,customer:custName(o.customerId),customerId:o.customerId,product:prodName(o.productId),quantity:o.quantity,unit:o.unit||'kg',date:o.deliveryDate||o.date,status:o.status}));
 const upcomingPayments=[
  ...db.vendors.map(v=>({kind:'vendor',id:v.id,name:v.name,village:v.village||'',amount:vendorBalance(db,v.id).balance,direction:'pay'})).filter(x=>x.amount>0.005),
  ...db.customers.map(c=>({kind:'customer',id:c.id,name:c.name,village:c.village||'',amount:customerBalance(db,c.id).balance,direction:'collect'})).filter(x=>x.amount>0.005),
 ].sort((a,b)=>b.amount-a.amount);
 const rateTracker=db.products.map(pr=>{
   const hist=db.purchases.filter(x=>x.productId===pr.id).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
   const last=hist[0],prev=hist[1];
   return last?{product:pr.name,productId:pr.id,rate:last.ratePerKg,date:last.date,vendor:db.vendors.find(v=>v.id===last.vendorId)?.name||'',previousRate:prev?prev.ratePerKg:null,previousDate:prev?prev.date:null,unit:pr.unit||'kg'}:null;
 }).filter(Boolean);
 const briefingLines=[
  `Today deliveries: ${todayDeliveries.length}`,
  `Upcoming orders: ${upcomingOrders.length}`,
  `To collect from customers: ${fmtINR(upcomingPayments.filter(x=>x.direction==='collect').reduce((a,x)=>a+x.amount,0))}`,
  `To pay suppliers: ${fmtINR(upcomingPayments.filter(x=>x.direction==='pay').reduce((a,x)=>a+x.amount,0))}`,
  ...overdueDeliveries.slice(0,3).map(o=>`Overdue delivery: ${custName(o.customerId)} \u00b7 ${o.deliveryDate||o.date}`),
  ...stock.filter(x=>x.available<100).slice(0,3).map(x=>`Low stock: ${x.name} ${x.available} kg`),
 ];
 return {stock,low:stock.filter(s=>s.available<100),work:calendarWork(db,date),tasks:db.reminders.filter(r=>!['completed','cancelled'].includes(r.status)&&r.dueDate<=date),deliveries:db.deliveries.filter(d=>!['delivered','cancelled'].includes(d.status)),activity:db.activity.slice(0,12),totals:[db.purchases.filter(p=>p.date===date).reduce((a,p)=>a+Number(p.totalAmount||0),0),db.orders.filter(o=>o.date===date).reduce((a,o)=>a+Number(o.totalAmount||0),0),db.vendors.reduce((a,v)=>a+Math.max(0,vendorBalance(db,v.id).balance),0),db.customers.reduce((a,c)=>a+Math.max(0,customerBalance(db,c.id).balance),0)],todayDeliveries,overdueDeliveries,upcomingOrders,upcomingPayments,rateTracker,briefingLines};
}
function list(rows,render,empty){return rows.length?rows.map(render).join(''):`<p class="muted">${e(empty)}</p>`;}
export function renderWidget(id,size,{db,T,date=todayStr(),data=widgetData(db,date),preview=false}){
 const count=size==='small'?2:size==='medium'?4:12;
 const row=(a,b)=>`<div class="widget-row"><span>${e(a)}</span><strong>${e(b)}</strong></div>`;
 const go=(route,label)=>`<button class="btn small secondary" ${preview?'disabled':`onclick="window.__nav('${route}')"`}>${e(label)} →</button>`;
 let body='';
 if(id==='briefing')body=`<div class="widget-value">${data.work.length}</div><p>${e(T('scheduledWork'))}</p>${size!=='small'?`${db.business.notice||!data.work.length?`<p>${e(db.business.notice||T('noScheduledWork'))}</p>`:''}${`<label>${e(T('calendar'))}<input id="briefingDate" type="date" value="${e(date)}" ${preview?'disabled':`onchange="window.__calendarDate(this.value)"`}></label>`}${list((data.briefingLines||[]).slice(0,3),l=>row(l,''),'')}${list(data.work.slice(0,count),w=>row(w.text,w.date),'')}`:''}${go('reminders',T('todayTasks'))}<button class="btn small secondary" ${preview?'disabled':'onclick="window.__speakBriefing()"'}>🔊 ${e(T('readBriefing'))}</button><button class="btn small secondary" ${preview?'disabled':'onclick="window.__stopBriefing()"'}>■ ${e(T('stopBriefingShort'))}</button>`;
 if(id==='totals')body=`<div class="widget-totals">${data.totals.slice(0,size==='small'?1:4).map((n,i)=>`<div><span class="muted">${e(T(['todayPurchase','todayOrders','pendingVendor','pendingCustomer'][i]))}</span><div class="widget-value">${fmtINR(n)}</div></div>`).join('')}</div>${size==='large'?go('reports',T('reports')):''}`;
 if(id==='stock')body=`<div class="widget-value">${Number(data.stock.reduce((a,s)=>a+s.available,0).toFixed(2)).toLocaleString('en-IN')} <small>kg</small></div><p class="stock-warning">${data.low.length} ${e(T('lowStock'))}</p>${size!=='small'?list(data.stock.slice(0,count),s=>row(s.name,s.available+' kg'),T('noData')):''}${size==='large'?stockBars(data.stock):''}${go('inventory',T('view'))}`;
 if(id==='deliveries')body=`<div class="widget-value">${data.deliveries.length}</div><p>${e(T('upcomingDeliveries'))}</p>${size!=='small'?list(data.deliveries.slice(0,count),d=>row(d.customerName||db.customers.find(c=>c.id===d.customerId)?.name||T('deliveries'),d.date),T('noData')):''}${go('deliveries',T('view'))}`;
 if(id==='tasks')body=`<div class="widget-value">${data.tasks.length}</div><p>${e(T('reminders'))}</p>${size!=='small'?list(data.tasks.slice(0,count),r=>row(r.text,r.dueDate||''),T('noData')):''}${go('reminders',T('view'))}`;
 if(id==='activity')body=`<p class="muted">${data.activity.length} ${e(T('recentActivity'))}</p>${list(data.activity.slice(0,count),a=>`<div class="widget-row"><span>${e(a.action)}${size==='large'?`<small>${e(a.details)}</small>`:''}<small>${e(a.at||'')}</small></span><small>${e(db.owners.find(o=>o.id===a.ownerId)?.name||'')}</small></div>`,T('noData'))}`;
 if(id==='todayDeliveries')body=`<div class="widget-value">${data.todayDeliveries.length}</div><p>${e(T('todayDeliveries'))}</p>${size!=='small'?list(data.todayDeliveries.slice(0,count),d=>`<button class="widget-link" ${preview?'disabled':`onclick="window.__openOrder('${e(d.orderId||d.id)}')"`}><span>${e(d.customer)}${d.product?` \u00b7 ${e(d.product)} ${e(d.quantity)}${e(d.unit)}`:''}<small>${e(d.status)} \u00b7 ${e(d.date)}</small></span></button>`,T('noData')):''}${go('deliveries',T('view'))}`;
 if(id==='upcomingPayments')body=`<div class="widget-value">${data.upcomingPayments.length}</div><p>${e(T('upcomingPayments'))}</p>${size!=='small'?list(data.upcomingPayments.slice(0,count),x=>row(`${e(x.name)} (${x.direction==='collect'?'collect \u2193':'pay \u2191'})`,fmtINR(x.amount)),T('noData')):''}${go('accounts',T('view'))}`;
 if(id==='upcomingOrders')body=`<div class="widget-value">${data.upcomingOrders.length}</div><p>${e(T('upcomingOrders'))}</p>${size!=='small'?list(data.upcomingOrders.slice(0,count),o=>`<button class="widget-link" ${preview?'disabled':`onclick="window.__openOrder('${e(o.id)}')"`}><span>${e(o.customer)} \u00b7 ${e(o.product)} ${e(o.quantity)}${e(o.unit)}<small>${e(o.date)} \u00b7 ${e(o.status)}</small></span></button>`,T('noData')):''}${go('orders',T('view'))}`;
 if(id==='rateTracker')body=`${size==='small'?`<div class="widget-value">${data.rateTracker.length?fmtINR(data.rateTracker[0].rate):'\u2014'}</div><p class="muted">${e(data.rateTracker[0]?.product||T('noData'))}</p>`:list(data.rateTracker.slice(0,count),r=>row(`${e(r.product)} \u00b7 ${e(r.vendor)} \u00b7 ${e(r.date)}${r.previousRate!=null?` (was ${fmtINR(r.previousRate)})`:''}`,fmtINR(r.rate)+'/'+e(r.unit)),T('noData'))}${size==='large'?go('purchases',T('view')):''}`;
 if(id==='chart'){
  const days=Array.from({length:size==='small'?3:7},(_,i)=>{const d=new Date(date+'T12:00:00');d.setDate(d.getDate()-(size==='small'?2:6)+i);const key=d.toISOString().slice(0,10);return {label:key.slice(5),value:db.purchases.filter(p=>p.date===key).reduce((a,p)=>a+Number(p.totalAmount||0),0)};});
  const max=Math.max(1,...days.map(d=>d.value));body=`<div class="widget-value">${fmtINR(days.reduce((a,d)=>a+d.value,0))}</div><p class="muted">${size==='small'?'3':'7'} days · ${e(T('purchases'))}</p><div class="widget-bars" role="img" aria-label="${e(days.map(d=>d.label+': '+d.value).join(', '))}">${days.map(d=>`<div><i style="height:${Math.max(2,d.value/max*100)}%"></i><small>${e(d.label)}</small>${size==='large'?`<small>${fmtINR(d.value)}</small>`:''}</div>`).join('')}</div>`;
 }
 return `<div class="card widget-content"><h3>${e(T(WIDGET_LABELS[id]))}</h3>${body}</div>`;
}
function stockBars(stock){const max=Math.max(1,...stock.map(s=>s.available));return `<div class="stock-breakdown">${stock.slice(0,10).map(s=>`<label>${e(s.name)}<progress max="${max}" value="${Math.max(0,s.available)}"></progress></label>`).join('')}</div>`;}
export function renderDashboard({layout=DEFAULT_LAYOUT,editing=false,...context}){
 const data=widgetData(context.db,context.date),T=context.T;
 return `<div class="widget-grid ${editing?'editing':''}">${layout.length?'':`<div class="card empty-dashboard">${e(T('noWidgetMessage'))}</div>`}${validateLayout(layout).map(w=>`<section class="dashboard-widget size-${w.size}${w.size==='large'?' size-wide':''}" data-widget="${w.id}" data-size="${w.size}">${editing?`<div class="widget-controls"><button class="widget-grip" data-widget-action="move" data-id="${w.id}" aria-label="Drag ${w.id}; use arrow buttons to reorder">⠿</button><strong>${e(T(WIDGET_LABELS[w.id]))}</strong><div class="flex"><button class="btn small secondary" aria-label="Move ${w.id} up" onclick="window.__moveWidget('${w.id}',-1)">↑</button><button class="btn small secondary" aria-label="Move ${w.id} down" onclick="window.__moveWidget('${w.id}',1)">↓</button><select aria-label="${e(T('widgetSize'))}" onchange="window.__resizeWidget('${w.id}',this.value)">${['small','medium','large'].map(s=>`<option value="${s}" ${w.size===s?'selected':''}>${e(T(s+'Widget'))}</option>`).join('')}</select><button class="btn small secondary" aria-label="Remove ${w.id}" onclick="window.__removeWidget('${w.id}')">✕</button></div></div>`:''}${renderWidget(w.id,w.size,{...context,data})}${editing?`<button class="widget-resize-edge" data-widget-action="resize" data-id="${w.id}" aria-label="Resize ${w.id} from edge">⋮</button><button class="widget-resize" data-widget-action="resize" data-id="${w.id}" aria-label="Resize ${w.id}; use size selector for keyboard">↘</button>`:''}</section>`).join('')}</div>`;
}
export function renderMobileNavigation(items,{active='dashboard',preview=false,T=k=>k,lang='en',centerMode='command'}={}){return dock(active,lang,preview,null,centerMode);}
