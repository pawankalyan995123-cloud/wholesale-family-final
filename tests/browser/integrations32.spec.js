import {test,expect}from '@playwright/test';
async function admin(p){await p.goto('/');await p.evaluate(()=>window.__selectOwner('o3'));await p.fill('#pinInput','1234');await p.evaluate(()=>window.__checkPin('o3'));await p.evaluate(()=>window.__nav('settings'));await p.selectOption('#set_lang','en');await p.evaluate(()=>window.__saveLangTheme());}
async function mockCloud(p,prepare,{linkDelayMs=0}={}){await admin(p);if(prepare)await prepare(p);const state=await p.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_ecosystem_v1')));const contacts=[],links=[],saved=[],edits=[];let cfg=null,revision=0;
 await p.route('https://new32.supabase.co/**',async route=>{const req=route.request(),u=new URL(req.url());const h={'access-control-allow-origin':'*','access-control-allow-headers':'*','content-type':'application/json'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:h});let r;
 if(u.pathname.endsWith('/token'))r={access_token:'test-admin',refresh_token:'not-persisted',expires_in:3600};
 else if(u.pathname.endsWith('shop_members'))r=[{shop_id:'20000000-0000-0000-0000-000000000001',owner_id:'o3',role:'admin'}];
 else if(u.pathname.endsWith('shop_state'))r=[{revision:1,data:state}];
 else if(u.pathname.endsWith('device_allowed'))r=true;
 else if(u.pathname.endsWith('register_device'))r=null;
 else if(/\/(member_preferences|connected_devices|message_outbox)$/.test(u.pathname))r=[];
 else if(u.pathname==='/rest/v1/shop_contacts')r=contacts;
 else if(u.pathname==='/rest/v1/party_contact_links')r=links;
 else if(u.pathname==='/rest/v1/shop_message_settings')r=cfg?[{revision,data:cfg}]:[];
 else if(u.pathname.endsWith('import_shop_contacts')){const rows=req.postDataJSON().p_contacts;for(const x of rows)if(!contacts.some(c=>c.name===x.name))contacts.push({...x,id:'50000000-0000-0000-0000-'+String(contacts.length+1).padStart(12,'0')});r=rows.length;}
 else if(u.pathname.endsWith('link_party_contact')){const b=req.postDataJSON();if(linkDelayMs)await new Promise(resolve=>setTimeout(resolve,linkDelayMs));links.push({party_type:b.p_type,party_id:b.p_party,phone:b.p_phone,contact_id:b.p_contact,consent_sms:b.p_sms,consent_whatsapp:b.p_whatsapp});r=null;}
 else if(u.pathname.endsWith('amend_shop_transaction')){edits.push(req.postDataJSON());r=2;}
  else if(u.pathname.endsWith('save_message_settings')){cfg=req.postDataJSON().p_data;revision++;r=null;}
 else if(u.pathname.endsWith('/integration-admin')){const b=req.postDataJSON();if(b.action==='list')r={providers:[],masterConfigured:true};else{saved.push(b);r={ok:true};}}
 else throw Error('Unexpected32 mocked endpoint '+u.pathname);
 return route.fulfill({status:200,headers:h,body:JSON.stringify(r)});
 });
 await p.evaluate(()=>window.__adminSection('advanced'));await p.fill('#set_sb_url','https://new32.supabase.co');await p.fill('#set_sb_key','test-public-key');await p.evaluate(()=>window.__saveSB());await p.fill('#cloud_email','admin@example.test');await p.fill('#cloud_password','test-only');await p.evaluate(()=>window.__cloudLogin());return{contacts,links,saved,edits,state,getSettings:()=>cfg};}
test('typing search filters real financial selectors without silently choosing another person',async({page})=>{await admin(page);await page.evaluate(()=>{window.__nav('purchases');window.__purchaseForm();});await expect(page.locator('[data-select-search=f_vendor]')).toBeVisible();await page.fill('[data-select-search=f_vendor]','NONEXISTENT');await page.fill('#f_rate','54');await page.evaluate(()=>window.__savePurchase());expect((await page.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_ecosystem_v1')))).purchases).toHaveLength(0);await expect(page.locator('#toastRoot')).toContainText('Choose the correct matching option');});
test('briefing uses Telugu regardless of UI language and a visible Stop cancels native speech (mock)',async({page})=>{await page.addInitScript(()=>{window.spoken=[];window.stopped=0;window.WholesaleNative={platform:'ios',speak:async(text,lang)=>window.spoken.push({text,lang}),stopSpeak:async()=>window.stopped++};});await admin(page);await page.evaluate(()=>window.__nav('dashboard'));await page.evaluate(()=>window.__speakBriefing());expect((await page.evaluate(()=>window.spoken)).at(-1).lang).toBe('te-IN');await page.getByRole('button',{name:'■ Stop'}).click();expect(await page.evaluate(()=>window.stopped)).toBeGreaterThan(0);});
test('contacts import reviews shared data, keeps village separate and confirmed links reuse actual phone (mock)',async({page})=>{
 // Keep latency in the mock so a click cannot accidentally stand in for a completed save.
 const m=await mockCloud(page,undefined,{linkDelayMs:250});
 page.on('dialog',d=>d.accept());
 await page.evaluate(()=>window.WholesaleNative={platform:'ios',readContacts:async()=>({permission:'limited',contacts:[{name:{display:'Different Phone Name'},phones:[{number:'9876543210'}]}]}),speak:async()=>{},stopSpeak:async()=>{}});
 await page.evaluate(()=>window.__nav('contacts'));
 await page.evaluate(()=>window.__importPhoneContacts());
 await expect(page.locator('.modal')).toContainText('limited');
 await expect(page.locator('.modal')).toContainText('whole authorized shop');
 await page.evaluate(()=>window.__confirmContactImport());
 expect(m.contacts).toHaveLength(1);
 expect(m.contacts[0].phones[0]).toBe('+919876543210');
 await page.evaluate(()=>window.__linkParty('vendor','v1'));
 await page.fill('#contact_link_query','Different');
 await expect(page.locator('#link_contact_results')).toContainText('Different Phone Name');
 await page.locator('#link_contact_results button').click();
 await page.check('#consent_sms');
 await page.click('#confirmContactLink');
 // click() waits for the click, not the asynchronous link_party_contact RPC.
 // Fail with an explicit assertion if no link saves; do not skip or hide a missing phone.
 await expect.poll(()=>m.links.length,{message:'Confirmed contact link must finish saving'}).toBe(1);
 expect(m.links[0].phone).toBe('+919876543210');
 expect(m.links[0]).toMatchObject({party_type:'vendor',party_id:'v1',contact_id:m.contacts[0].id,consent_sms:true,consent_whatsapp:false});
 await expect(page.locator('#confirmContactLink')).toHaveCount(0);
 const db=await page.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_ecosystem_v1')));
 expect(db.vendors[0].name).not.toBe('Different Phone Name');
 expect(db.vendors).toEqual(m.state.vendors);
 await page.evaluate(()=>window.__nav('vendors'));
 const card=page.locator('.card').filter({has:page.locator('h3', {hasText:'Different Phone Name'})});
 await expect(card).toContainText('Different Phone Name');
 await expect(card).toContainText(db.vendors[0].name);
 await expect(card).toContainText(db.vendors[0].village);
 await page.evaluate(()=>window.__viewVendor('v1'));
 await expect(page.locator('.profile-page h1')).toContainText('Different Phone Name');
 await expect(page.locator('#main')).toContainText(db.vendors[0].name);

});
test('Admin saves independent Telugu/English message language and manual-first choice (mock)',async({page})=>{const m=await mockCloud(page);await page.evaluate(()=>window.__adminSection('integrations'));await expect(page.locator('#msg_language')).toHaveValue('te');await page.selectOption('#msg_language','en');await page.fill('#msg_en','Hello {{name}}, amount {{amount}}');await page.evaluate(()=>window.__saveMessageSettings());expect(m.getSettings().language).toBe('en');expect(m.getSettings().automatic).toBe(false);expect(m.getSettings().templates.en).toContain('{{amount}}');await page.selectOption('#msg_language','te');await page.evaluate(()=>window.__saveMessageSettings());expect(m.getSettings().language).toBe('te');});
test('Admin custom AI config sends a key only to backend and never persists it in local settings (mock)',async({page})=>{const m=await mockCloud(page);await page.evaluate(()=>window.__adminSection('integrations'));await page.evaluate(()=>window.__providerForm('ai'));await page.fill('#provider_name','My compatible gateway');await page.fill('#provider_base','https://api.example.test');await page.selectOption('#provider_format','openai');await page.fill('#provider_model','my-text-model');await page.fill('#provider_key','test-credential-not-real-123');await page.evaluate(()=>window.__saveProvider());expect(m.saved[0].config.format).toBe('openai');expect(m.saved[0].key).toBe('test-credential-not-real-123');expect(await page.evaluate(()=>localStorage.getItem('wholesale_settings_v1'))).not.toContain('test-credential-not-real-123');await expect(page.locator('body')).not.toContainText('test-credential-not-real-123');});
test('theme tuning previews/cancels and saves only target profile',async({page})=>{await admin(page);await page.evaluate(()=>window.__appearanceFor('o3'));await page.evaluate(()=>window.__previewAppearance({themeMode:'dark',display:{radius:'28',blur:'26',opacity:'80',density:'spacious'}}));await expect(page.locator('html')).toHaveAttribute('data-mode','dark');expect(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--surface-blur'))).toBe('26px');await page.evaluate(()=>window.__cancelAppearance());expect(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--surface-blur'))).toBe('18px');await page.evaluate(()=>window.__appearanceFor('o1'));await page.evaluate(()=>window.__previewDisplay('radius','28'));await page.evaluate(()=>window.__applyAppearance());const settings=await page.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_settings_v1')));expect(settings.profiles.o1.display.radius).toBe('28');expect(settings.profiles.o3.display?.radius).not.toBe('28');});

test('saved financial edit requires reason and confirmation; sends revision-checked patch without identity rewrite (mock)',async({page})=>{
 const m=await mockCloud(page,async p=>{await p.evaluate(()=>{window.__nav('purchases');window.__purchaseForm();});await p.fill('#f_rate','54');await p.evaluate(()=>window.__savePurchase());});
 const id=m.state.purchases[0].id;
 await page.evaluate(id=>window.__editRecorded('purchases',id),id);
 await expect(page.locator('.modal')).toContainText('original and revised values remain in audit history');
 await page.fill('[data-edit-key=boxes]','40');
 await expect(page.evaluate(()=>window.__commitRecordedEdit())).rejects.toThrow('detailed edit reason');expect(m.edits).toHaveLength(0);
 await page.fill('#saved_edit_reason','Correct supplier weight after bill verification');
 page.once('dialog',d=>d.dismiss());await page.evaluate(()=>window.__commitRecordedEdit());expect(m.edits).toHaveLength(0);
 page.once('dialog',d=>d.accept());await page.evaluate(()=>window.__commitRecordedEdit());
 expect(m.edits).toHaveLength(1);expect(m.edits[0]).toMatchObject({p_id:id,p_kind:'purchases',p_expected:1,p_patch:{boxes:40}});
 expect(m.edits[0].p_patch).not.toHaveProperty('vendorId');expect(m.edits[0].p_patch).not.toHaveProperty('paidAmount');
});
test('CSV tables download from contact, message and Ideas routes without unsupported toolbar actions',async({page})=>{await admin(page);for(const route of ['contacts','messages','ideas','vendors','purchases']){await page.evaluate(r=>window.__nav(r),route);const dl=page.waitForEvent('download');await page.getByRole('button',{name:'CSV table',exact:true}).click();const f=await dl;expect(f.suggestedFilename()).toBe(route+'_table.csv');}await page.evaluate(()=>window.__nav('dashboard'));await expect(page.getByRole('button',{name:'CSV table',exact:true})).toHaveCount(0);});
test('Admin System appearance follows OS light/dark changes without changing another member',async({page})=>{await page.emulateMedia({colorScheme:'light'});await admin(page);await page.evaluate(()=>window.__appearanceFor('o3'));await page.getByLabel('Appearance mode',{exact:true}).selectOption('auto');await page.evaluate(()=>window.__applyAppearance());await expect(page.locator('html')).toHaveAttribute('data-mode','light');await page.emulateMedia({colorScheme:'dark'});await expect(page.locator('html')).toHaveAttribute('data-mode','dark');const settings=await page.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_settings_v1')));expect(settings.profiles.o3.themeMode).toBe('auto');expect(settings.profiles.o1?.themeMode).not.toBe('auto');});

test('shared surfaces retain bundled Telugu font fallback when OS Telugu fonts are absent',async({page})=>{await admin(page);expect(await page.evaluate(()=>getComputedStyle(document.body).fontFamily)).toContain('Wholesale Telugu');expect(await page.evaluate(async()=>{await document.fonts.load('16px "Wholesale Telugu"','తెలుగు');return document.fonts.check('16px "Wholesale Telugu"','తెలుగు');})).toBe(true);});

test('cloud gateway failure gives actionable setup help without claiming cloud success or saving data (mock)',async({page})=>{
 await mockCloud(page);
 await page.route('https://new32.supabase.co/functions/v1/claude-agent',route=>route.fulfill({status:404,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify({error:'404 function not deployed'})}));
 await page.evaluate(()=>window.__nav('assistant'));await page.fill('#chatInput','hello assistant');await page.evaluate(()=>window.__sendChat());
 await expect(page.locator('#chatWrap')).toContainText('deploy claude-agent');
 await expect(page.locator('#chatWrap')).toContainText('cloud AI has NOT succeeded');
 await expect(page.locator('#toastRoot')).not.toContainText('using local demo parser');
 expect((await page.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_ecosystem_v1')))).purchases).toHaveLength(0);
});
test('incomplete AI tool output opens the same missing-field popup without discarding recognized amount (mock)',async({page})=>{
 await mockCloud(page);
 await page.route('https://new32.supabase.co/functions/v1/claude-agent',route=>route.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify({text:'Draft only',toolUses:[{name:'record_payment',input:{amount:500}}]})}));
 await page.evaluate(()=>window.__nav('assistant'));await page.fill('#chatInput','interpret this business note');await page.evaluate(()=>window.__sendChat());
 await expect(page.locator('[data-command-field="partyType"]')).toBeVisible();await expect(page.locator('[data-command-field="amount"]')).toHaveValue('500'); // recognized amount retained and editable
  expect((await page.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_ecosystem_v1')))).payments).toHaveLength(0);
});
