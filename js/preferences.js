export const THEMES=['corbel','fernly','liquid'];
export const WIDGETS=['briefing','totals','stock','deliveries','tasks','activity','chart','todayDeliveries','upcomingPayments','upcomingOrders','rateTracker'];
export const DEFAULT_LAYOUT=[{id:'briefing',size:'large'},{id:'totals',size:'large'},{id:'todayDeliveries',size:'medium'},{id:'upcomingPayments',size:'medium'},{id:'upcomingOrders',size:'medium'},{id:'rateTracker',size:'medium'},{id:'stock',size:'medium'},{id:'tasks',size:'medium'},{id:'deliveries',size:'medium'},{id:'activity',size:'medium'},{id:'chart',size:'large'}];
export function validateLayout(layout){if(!Array.isArray(layout)||layout.length>WIDGETS.length)throw Error('Invalid dashboard layout');const ids=new Set();return layout.map(w=>{if(!WIDGETS.includes(w.id)||ids.has(w.id)||!['small','medium','large','wide'].includes(w.size))throw Error('Invalid dashboard widget');ids.add(w.id);return {id:w.id,size:w.size==='wide'?'large':w.size};});}
export function validatePreferences(patch,admin=false){
 if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('Invalid preferences');const next={};
 for(const [k,v]of Object.entries(patch)){
  if(!['lang','dashboard','pins','theme','dark','accent','glass','themeMode','accessibility','display','homeScreen','voiceEnabled','navLayout'].includes(k))throw Error('Unknown preference');
  if(['theme','dark','accent','glass','themeMode','display'].includes(k)&&!admin)throw Error('Only Admin changes appearance');
  if(k==='themeMode'&&!['light','dark','auto'].includes(v))throw Error('Invalid theme mode');
  if(k==='homeScreen'&&!['dashboard','purchases','orders','ideas','reminders'].includes(v))throw Error('Invalid home screen');
  if(k==='accessibility'){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(x=>!['fontScale','contrast','reducedMotion'].includes(x))||v.fontScale!==undefined&&(!Number.isFinite(v.fontScale)||v.fontScale<1||v.fontScale>1.4)||['contrast','reducedMotion'].some(x=>v[x]!==undefined&&typeof v[x]!=='boolean'))throw Error('Invalid accessibility');}
  if(k==='display'){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(x=>!['buttons','density','background','radius','blur','opacity'].includes(x))||v.buttons&&!['pill','rounded','square','outline'].includes(v.buttons)||v.density&&!['comfortable','compact','spacious'].includes(v.density)||v.background&&!['plain','gradient'].includes(v.background))throw Error('Invalid display');for(const [key,allowed]of Object.entries({radius:['12','20','28'],blur:['0','8','18','26'],opacity:['80','90','100']}))if(v[key]!==undefined&&!allowed.includes(v[key]))throw Error('Invalid '+key);}
  if(k==='lang'&&!['en','te','mix'].includes(v))throw Error('Invalid language');
  if(k==='voiceEnabled'&&typeof v!=='boolean')throw Error('Invalid voice setting');
  if(k==='navLayout'){next[k]=validateNavLayout(v);continue;}
  if(k==='dashboard'){next[k]=validateLayout(v);continue;}
  if(k==='theme'){const tv=({glass:'liquid',ember:'liquid',rose:'liquid',teal:'fernly',classic:'corbel'}[v]||v);if(!THEMES.includes(tv))throw Error('Invalid theme');next[k]=tv;continue;}
  if(k==='dark'&&typeof v!=='boolean')throw Error('Invalid appearance');
  if(k==='accent'&&!/^#[0-9a-f]{6}$/i.test(v))throw Error('Invalid accent');
  if(k==='glass'&&(!Number.isFinite(v)||v<0||v>100))throw Error('Invalid glass intensity');
  if(k==='pins'&&(!Array.isArray(v)||v.some(x=>!['dashboard','purchases','orders','inventory','products','customers','vendors','accounts','deliveries','reminders','reports','documents','assistant','settings','admin','ideas','contacts','messages','calendar','drafts','schedule','activityCenter','people','history'].includes(x))))throw Error('Invalid tabs');
  next[k]=v;
 }return next;
}
export const NAV_SIDEBAR_ITEMS=['dashboard','trade','accounts','organize','connect','history','contacts','assistant','admin','settings'];
export const NAV_BOTTOM_ITEMS=['home','trade','orders','purchases','money','organize','connect','history','contacts','assistant','settings','more'];
export const NAV_MORE_ROUTES=['schedule','deliveries','calendar','reminders','drafts','documents','messages','contacts','history','people','reports','ideas','assistant','settings','admin','purchases','orders','inventory','products','vendors','customers','accounts'];
export const DEFAULT_NAV_LAYOUT={sidebar:['dashboard','trade','accounts','organize','connect','history','contacts','assistant','settings','admin'],bottom:['home','orders','purchases','contacts'],more:[...NAV_MORE_ROUTES]};
function navList(v,allowed,{required=[]}={}){if(v===null)return null;if(!Array.isArray(v))throw Error('Invalid navigation layout');const out=[];for(const x of v){if(!allowed.includes(x)||out.includes(x))throw Error('Invalid navigation tab');out.push(x);}for(const r of required)if(!out.includes(r))out.push(r);return out;}
export function validateNavLayout(v){if(v===null)return null;if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['sidebar','bottom','more'].includes(k)))throw Error('Invalid navigation layout');return {sidebar:navList(v.sidebar??DEFAULT_NAV_LAYOUT.sidebar,NAV_SIDEBAR_ITEMS),bottom:navList(v.bottom??DEFAULT_NAV_LAYOUT.bottom,NAV_BOTTOM_ITEMS),more:navList(v.more??DEFAULT_NAV_LAYOUT.more,NAV_MORE_ROUTES)};}
export function appearance(p={}){const migrate={glass:'liquid',ember:'liquid',rose:'liquid',teal:'fernly',classic:'corbel'};const theme=THEMES.includes(p.theme)?p.theme:(migrate[p.theme]||'liquid');return {theme,dark:p.dark!==undefined?!!p.dark:true,accent:{corbel:'#24506e',fernly:'#1d7347',liquid:'#ff9b45'}[theme]||'#ff9b45',glass:Number.isFinite(p.glass)?Math.max(0,Math.min(100,p.glass)):55};}
export function mergePreferences(local={},remote={},overrides={}){return {...local,...remote,...Object.fromEntries(Object.entries(overrides).filter(([k])=>['theme','dark','accent','glass','themeMode','display'].includes(k)))};}
export function moveWidget(layout,id,delta){const next=structuredClone(layout),i=next.findIndex(w=>w.id===id),j=i+delta;if(i>=0&&j>=0&&j<next.length)[next[i],next[j]]=[next[j],next[i]];return next;}
