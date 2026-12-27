// Reusable, platform-neutral settings navigation. The application owns all handlers.
const paths = {
  language: 'M3 5h12M9 3v2m3 0c0 6-3 9-8 11m2-8c1 3 3 5 6 7M13 21l4-10 4 10m-6.5-3h5',
  account: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  appearance: 'M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 1.4-3.4 1.4 1.4 0 0 1 1-2.4H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3ZM7 12h.01M9 8h.01M14 7h.01M17 10h.01',
  notifications: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
  privacy: 'M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Zm-3 9 2 2 4-4',
  permissions: 'M8 12V8a4 4 0 1 1 8 0v4M6 12h12v9H6ZM12 16v2',
  devices: 'M3 4h18v13H3ZM8 21h8m-4-4v4M7 8h10',
  integrations: 'M8 3v4M16 3v4M5 7h14v4a7 7 0 0 1-14 0V7Zm7 11v3',
  data: 'M20 6c0 2-3.6 3-8 3S4 8 4 6s3.6-3 8-3 8 1 8 3Zm0 0v12c0 2-3.6 3-8 3s-8-1-8-3V6m0 6c0 2 3.6 3 8 3s8-1 8-3',
  sync: 'M7 18H6a4 4 0 0 1-.6-8A6 6 0 0 1 17 8a4 4 0 0 1 1 8h-1M12 13v8m-3-3 3 3 3-3',
  preferences: 'M4 7h16M4 17h16M8 4v6m8 4v6',
  dashboard: 'M3 3h7v7H3ZM14 3h7v4h-7ZM3 14h7v7H3ZM14 11h7v10h-7Z',
  admin: 'M3 7l4 4 5-7 5 7 4-4-2 13H5L3 7Zm3 9h12',
  ai: 'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3Zm6 13v5m-2.5-2.5h5',
};

export const SETTING_CATEGORIES = [
  { id:'language', icon:'language', en:'Language', te:'భాష', description:['Choose the language used throughout your workspace.','మీ వర్క్‌స్పేస్‌లో వాడే భాషను ఎంచుకోండి.'] },
  { id:'account', icon:'account', en:'Account / Profile', te:'ఖాతా / ప్రొఫైల్', description:['Your profile and how you enter the application.','మీ ప్రొఫైల్, యాప్‌లోకి ప్రవేశించే విధానం.'] },
  { id:'appearance', icon:'appearance', en:'Appearance', te:'రూపం', description:['Themes, color, glass and device-specific appearance.','థీమ్‌లు, రంగు, గ్లాస్, పరికరానికి ప్రత్యేక రూపం.'] },
  { id:'notifications', icon:'notifications', en:'Notifications', te:'నోటిఫికేషన్లు', description:['Reminders and activity message preferences.','గుర్తుచేయికలు, కార్యకలాప సందేశాల సెట్టింగ్స్.'] },
  { id:'privacy', icon:'privacy', en:'Privacy / Security', te:'గోప్యత / భద్రత', description:['Understand authentication, device locking and private data.','గుర్తింపు, పరికర లాక్, ప్రైవేట్ డేటా వివరాలు.'] },
  { id:'permissions', icon:'permissions', en:'Permissions', te:'అనుమతులు', description:['Device access and authorized integrations.','పరికర అనుమతులు, అనుమతించిన ఇంటిగ్రేషన్లు.'] },
  { id:'devices', icon:'devices', en:'Device Management', te:'పరికర నిర్వహణ', description:['Connected phones, computers and device health.','అనుసంధానించిన ఫోన్లు, కంప్యూటర్లు, పరికర స్థితి.'] },
  { id:'integrations', icon:'integrations', en:'Integrations', te:'ఇంటిగ్రేషన్లు', description:['Messaging providers and connected business services.','సందేశ ప్రొవైడర్లు, వ్యాపార సేవలు.'] },
  { id:'ai', icon:'ai', en:'AI Key', te:'AI కీ', accessible:'AI providers & API keys', description:['Manage secure AI providers and test your connection.','భద్రమైన AI ప్రొవైడర్లు, కనెక్షన్ పరీక్ష.'], admin:true },
  { id:'data', icon:'data', en:'Data Management', te:'డేటా నిర్వహణ', description:['Import, export, restore and protect business history.','డేటా దిగుమతి, ఎగుమతి, పునరుద్ధరణ, రక్షణ.'], admin:true },
  { id:'sync', icon:'sync', en:'Backup / Sync', te:'బ్యాకప్ / సింక్', description:['Cloud project, account connection and synchronization.','క్లౌడ్ ప్రాజెక్ట్, ఖాతా కనెక్షన్, సింక్.'], admin:true },
  { id:'preferences', icon:'preferences', en:'Application Preferences', te:'యాప్ ప్రాధాన్యతలు', description:['Accessibility and your preferred starting screen.','అందుబాటు, మీరు మొదట చూసే పేజీ.'] },
  { id:'dashboard', icon:'dashboard', en:'Dashboard', te:'డాష్‌బోర్డ్', description:['Arrange cards and customize navigation.','కార్డులు అమర్చండి, నావిగేషన్ మార్చండి.'] },
  { id:'admin', icon:'admin', en:'Admin Control', te:'అడ్మిన్ నియంత్రణ', description:['Shared shop settings and administrative tools.','అందరికీ వ్యాపార సెట్టింగ్స్, అడ్మిన్ సాధనాలు.'], admin:true },
];

export function settingIcon(name) {
  return `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.preferences}"/></svg>`;
}

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function settingsShell({ selected, admin=false, lang='en', content='' }) {
  const categories = SETTING_CATEGORIES.filter(category => !category.admin || admin);
  const current = categories.find(category => category.id === selected) || categories[0];
  const translated = item => lang === 'en' ? item.en : item.te;
  return `<div class="settings-layout"><nav class="settings-nav" aria-label="${lang === 'en' ? 'Settings categories' : 'సెట్టింగ్స్ విభాగాలు'}"><div class="settings-nav-heading"><span class="eyebrow">${lang === 'en' ? 'YOUR WORKSPACE' : 'మీ వర్క్‌స్పేస్'}</span><strong>${lang === 'en' ? 'Settings' : 'సెట్టింగ్స్'}</strong></div>${categories.map(item => `<button type="button" class="settings-category ${current.id === item.id ? 'active' : ''}" data-settings-category="${item.id}" aria-controls="settingsPanel" ${current.id === item.id ? 'aria-current="page"' : ''} ${item.accessible && lang === 'en' ? `aria-label="${escape(item.accessible)}"` : ''} onclick="window.__settingsCategory('${item.id}')">${settingIcon(item.icon)}<span>${escape(translated(item))}</span><span class="settings-chevron" aria-hidden="true">›</span></button>`).join('')}</nav><section id="settingsPanel" class="settings-panel" aria-label="${escape(translated(current))}" data-settings-panel="${current.id}"><header class="settings-panel-heading"><span class="settings-panel-icon">${settingIcon(current.icon)}</span><div><span class="eyebrow">${lang === 'en' ? 'SETTINGS / ' : 'సెట్టింగ్స్ / '}${escape(translated(current))}</span><h2>${escape(translated(current))}</h2><p>${escape(current.description[lang === 'en' ? 0 : 1])}</p></div></header><div class="settings-panel-content">${content}</div></section></div>`;
}
