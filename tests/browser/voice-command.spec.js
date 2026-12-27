import {test,expect} from '@playwright/test';
async function admin(page){await page.goto('/');await page.evaluate(()=>window.__selectOwner('o3'));await page.fill('#pinInput','1234');await page.evaluate(()=>window.__checkPin('o3'));await page.evaluate(()=>window.__nav('settings'));await page.selectOption('#set_lang','en');await page.evaluate(()=>window.__saveLangTheme());await page.evaluate(()=>window.__nav('assistant'));}
const database=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_ecosystem_v1')));
async function command(page,text){await page.fill('#chatInput',text);await page.evaluate(()=>window.__sendChat());}
const field=(page,key)=>page.locator(`[data-command-field="${key}"]`);

test('short slots retain boxes/kg/rate; missing product and units use one popup; explicit review saves correct math once',async({page})=>{
 await admin(page);await command(page,'konugolu-Ramapuram-Ramulu-50boxlu-250kgs-75rupesss');
 await expect(page.locator('#commandMissingFields')).toBeVisible();
 await expect(field(page,'boxes')).toHaveValue('50');await expect(field(page,'ratePerKg')).toHaveValue('75'); // recognized values stay editable in the full review
 await field(page,'productId').selectOption('p1');await field(page,'weightBasis').selectOption('total');await field(page,'rateBasis').selectOption('kg');
 expect((await database(page)).purchases).toHaveLength(0);
 await page.click('#completeCommandDraft');await expect(page.locator('.confirm-card')).toContainText('250');
 expect((await database(page)).purchases).toHaveLength(0);
 await page.evaluate(()=>{window.__confirmSave();window.__confirmSave();});
 const d=await database(page);expect(d.purchases).toHaveLength(1);expect(d.purchases[0]).toMatchObject({vendorId:'v1',productId:'p1',boxes:50,weightPerBox:5,totalWeight:250,ratePerKg:75,totalAmount:18750});
});
test('unfinished fields survive popup close and page reload, scoped to the original member',async({page})=>{
 await admin(page);await command(page,'konugolu Ramulu Ramapuram Bellam 50 boxes');
 await field(page,'spokenWeight').fill('250');await field(page,'weightBasis').selectOption('total');
 await page.click('#keepCommandDraft');await page.reload();await page.evaluate(()=>window.__selectOwner('o1'));await page.evaluate(()=>window.__nav('assistant'));await page.evaluate(()=>window.__resumeCommand());
 await expect(page.locator('#commandMissingFields')).toHaveCount(0);await expect(page.locator('#toastRoot')).toContainText('No unfinished command');
 await page.evaluate(()=>window.__switchOwner());await page.evaluate(()=>window.__selectOwner('o3'));await page.fill('#pinInput','1234');await page.evaluate(()=>window.__checkPin('o3'));await page.evaluate(()=>window.__nav('assistant'));await page.evaluate(()=>window.__resumeCommand());
 await expect(field(page,'spokenWeight')).toHaveValue('250');await expect(field(page,'ratePerKg')).toBeVisible(); // earlier edits survive reloadawait expect(page.locator('.modal')).toContainText('250');
 expect((await database(page)).purchases).toHaveLength(0);
});
test('mic final segments and pauses do not interpret until Stop; prior words retained across restart (browser mock)',async({page})=>{
 await page.addInitScript(()=>{window.speechSegments=[];window.SpeechRecognition=class{constructor(){window.speechSegments.push(this);}start(){}stop(){this.onend?.();}abort(){}};});
 await admin(page);await page.locator('.command-options summary').click();await page.click('#bigMicBtn');
 await page.evaluate(()=>{const r=window.speechSegments.at(-1);r.onresult({results:[Object.assign([{transcript:'konugolu Ramapuram Ramulu'}],{isFinal:true})]});r.onend();});
 await expect.poll(()=>page.evaluate(()=>window.speechSegments.length)).toBe(2);
 await page.evaluate(()=>window.speechSegments.at(-1).onresult({results:[Object.assign([{transcript:'50 boxlu 250kgs 75rate'}],{isFinal:true})]}));
 await expect(page.locator('#commandMissingFields')).toHaveCount(0);await expect(page.locator('#voiceBar')).toBeVisible();
 await page.click('#voiceBarStop');await expect(page.locator('#commandMissingFields')).toBeVisible();await expect(page.locator('.modal blockquote')).toContainText('konugolu Ramapuram Ramulu 50 boxlu 250kgs 75rate');expect((await database(page)).purchases).toHaveLength(0);
});
test('cancel or switching member discards active speech without creating a draft for another member',async({page})=>{
 await page.addInitScript(()=>{window.SpeechRecognition=class{constructor(){window.fakeMic=this;}start(){}stop(){}abort(){window.aborted=true;}};});await admin(page);await page.locator('.command-options summary').click();await page.click('#bigMicBtn');
 await page.evaluate(()=>window.fakeMic.onresult({results:[Object.assign([{transcript:'konugolu Ramulu 50 boxes'}],{isFinal:true})]}));
 await page.evaluate(()=>window.__switchOwner());await page.evaluate(()=>window.__selectOwner('o1'));await page.evaluate(()=>window.__nav('assistant'));
 await expect(page.locator('#commandMissingFields')).toHaveCount(0);expect(await page.evaluate(()=>window.aborted)).toBe(true);expect((await database(page)).purchases).toHaveLength(0);
});
test('pavula packaging asks pieces-per-box; changing packing input cannot guess a box weight',async({page})=>{
 await admin(page);await command(page,'konugolu Ramapuram Ramulu Bellam 50 pavula box 75 rate per kg');await expect(field(page,'piecesPerBox')).toBeVisible();expect((await database(page)).purchases).toHaveLength(0);
 await field(page,'piecesPerBox').fill('20');await page.click('#completeCommandDraft');await expect(page.locator('.confirm-card')).toContainText('250');await page.evaluate(()=>window.__confirmSave());expect((await database(page)).purchases[0].totalWeight).toBe(250);
});
test('missing payment/expense fields use popup and retain original transcript; no invented payment direction',async({page})=>{
 await admin(page);await command(page,'payment');await expect(field(page,'partyType')).toBeVisible();await expect(field(page,'amount')).toBeVisible();await page.click('#keepCommandDraft');
 await command(page,'kharchu diesel');await expect(field(page,'amount')).toBeVisible();await expect(field(page,'title')).toHaveValue('diesel');await expect(page.locator('.modal')).toContainText('diesel');expect((await database(page)).payments).toHaveLength(0);expect((await database(page)).expenses).toHaveLength(0);
});
test('editing a short draft changes source units and recomputes total before final save',async({page})=>{
 await admin(page);await command(page,'konugolu Ramapuram Ramulu Bellam 50 boxes total 250kg rate 75 per kg');
 await expect(page.locator('.confirm-card')).toBeVisible();await page.evaluate(()=>window.__editDraft());
 await field(page,'spokenWeight').fill('500');await page.click('#completeCommandDraft');await page.evaluate(()=>window.__confirmSave());
 const d=await database(page);expect(d.purchases[0]).toMatchObject({boxes:50,totalWeight:500,weightPerBox:10,totalAmount:37500});
});
test('sale action without quantities asks missing fields instead of opening a person ledger',async({page})=>{
 await admin(page);await command(page,'ammakam Suresh');await expect(page.locator('#commandMissingFields')).toBeVisible();await expect(field(page,'spokenWeight')).toBeVisible();expect((await database(page)).orders).toHaveLength(0);
});
