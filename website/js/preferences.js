export const THEMES=['glass','ember','teal','classic','rose'];
export const WIDGETS=['briefing','totals','stock','deliveries','tasks','activity','chart'];
export const DEFAULT_LAYOUT=[{id:'briefing',size:'large'},{id:'totals',size:'large'},{id:'stock',size:'medium'},{id:'tasks',size:'medium'},{id:'deliveries',size:'medium'},{id:'activity',size:'medium'},{id:'chart',size:'large'}];
export function validateLayout(layout){if(!Array.isArray(layout)||layout.length>WIDGETS.length)throw Error('Invalid dashboard layout');const ids=new Set();return layout.map(w=>{if(!WIDGETS.includes(w.id)||ids.has(w.id)||!['small','medium','large','wide'].includes(w.size))throw Error('Invalid dashboard widget');ids.add(w.id);return {id:w.id,size:w.size==='wide'?'large':w.size};});}
export function validatePreferences(patch,admin=false){
 if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('Invalid preferences');const next={};
 for(const [k,v]of Object.entries(patch)){
  if(!['lang','dashboard','pins','theme','dark','accent','glass','themeMode','accessibility','display','homeScreen'].includes(k))throw Error('Unknown preference');
  if(['theme','dark','accent','glass','themeMode','display'].includes(k)&&!admin)throw Error('Only Admin changes appearance');
  if(k==='themeMode'&&!['light','dark','auto'].includes(v))throw Error('Invalid theme mode');
  if(k==='homeScreen'&&!['dashboard','purchases','orders','ideas','reminders'].includes(v))throw Error('Invalid home screen');
  if(k==='accessibility'){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(x=>!['fontScale','contrast','reducedMotion'].includes(x))||v.fontScale!==undefined&&(!Number.isFinite(v.fontScale)||v.fontScale<1||v.fontScale>1.4)||['contrast','reducedMotion'].some(x=>v[x]!==undefined&&typeof v[x]!=='boolean'))throw Error('Invalid accessibility');}
  if(k==='display'){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(x=>!['buttons','density','background','radius','blur','opacity'].includes(x))||v.buttons&&!['pill','rounded','square','outline'].includes(v.buttons)||v.density&&!['comfortable','compact','spacious'].includes(v.density)||v.background&&!['plain','gradient'].includes(v.background))throw Error('Invalid display');for(const [key,allowed]of Object.entries({radius:['12','20','28'],blur:['0','8','18','26'],opacity:['80','90','100']}))if(v[key]!==undefined&&!allowed.includes(v[key]))throw Error('Invalid '+key);}
  if(k==='lang'&&!['en','te','mix'].includes(v))throw Error('Invalid language');
  if(k==='dashboard'){next[k]=validateLayout(v);continue;}
  if(k==='theme'&&!THEMES.includes(v))throw Error('Invalid theme');
  if(k==='dark'&&typeof v!=='boolean')throw Error('Invalid appearance');
  if(k==='accent'&&!/^#[0-9a-f]{6}$/i.test(v))throw Error('Invalid accent');
  if(k==='glass'&&(!Number.isFinite(v)||v<0||v>100))throw Error('Invalid glass intensity');
  if(k==='pins'&&(!Array.isArray(v)||v.some(x=>!['dashboard','purchases','orders','inventory','products','customers','vendors','accounts','deliveries','reminders','reports','documents','assistant','settings','admin','ideas','contacts','messages','calendar'].includes(x))))throw Error('Invalid tabs');
  next[k]=v;
 }return next;
}
export function appearance(p={}){return {theme:THEMES.includes(p.theme)?p.theme:'glass',dark:p.dark!==undefined?!!p.dark:false,accent:/^#[0-9a-f]{6}$/i.test(p.accent||'')?p.accent:({glass:'#8bb4ff',ember:'#b74e05',teal:'#087f73',classic:'#947000',rose:'#4f082f'}[p.theme]||'#8bb4ff'),glass:Number.isFinite(p.glass)?Math.max(0,Math.min(100,p.glass)):55};}
export function mergePreferences(local={},remote={},overrides={}){return {...local,...remote,...Object.fromEntries(Object.entries(overrides).filter(([k])=>['theme','dark','accent','glass','themeMode','display'].includes(k)))};}
export function moveWidget(layout,id,delta){const next=structuredClone(layout),i=next.findIndex(w=>w.id===id),j=i+delta;if(i>=0&&j>=0&&j<next.length)[next[i],next[j]]=[next[j],next[i]];return next;}
