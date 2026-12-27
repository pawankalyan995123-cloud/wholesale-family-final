import {test,expect} from '@playwright/test';

async function login(page,owner,{pin=null}={}){
  await page.goto('/');
  await page.evaluate(o=>window.__selectOwner(o),owner);
  if(pin){await page.fill('#pinInput',pin);await page.evaluate(()=>window.__checkPin('o3'));}
  await expect(page.locator('#appShell')).toBeVisible();
}
async function admin(page){await login(page,'o3',{pin:'1234'});await page.evaluate(()=>window.__nav('settings'));await page.selectOption('#set_lang','en');await page.evaluate(()=>window.__saveLangTheme());}
async function sendCommand(page,text){
  await page.evaluate(()=>window.__nav('assistant'));
  await page.fill('#chatInput',text);
  await page.click('#interpretCommand');
}

test('flexible word-order command opens full editable review with red missing fields, then saves as a persistent draft',async({page})=>{
  await admin(page);
  await sendCommand(page,'Rate 54 Bellam Ramulu Ramapuram');
  await expect(page.locator('#commandMissingFields')).toBeVisible();
  expect(await page.locator('.review-row').count()).toBeGreaterThan(6);
  await expect(page.locator('.missing-field').first()).toBeVisible();
  await expect(page.locator('.missing-badge').first()).toBeVisible();
  // every extracted field is editable (supplier and rate controls exist)
  await expect(page.locator('[data-command-field="vendorId"]')).toBeVisible();
  await expect(page.locator('[data-command-field="ratePerKg"]')).toHaveValue('54');
  await page.click('#keepCommandDraft');
  await page.evaluate(()=>window.__nav('drafts'));
  await expect(page.locator('.draft-card').first()).toBeVisible();
  await expect(page.locator('.draft-card')).toContainText('purchase');
  // reopening the draft restores the same extracted values
  await page.click('.draft-card .btn');
  await expect(page.locator('#commandMissingFields')).toBeVisible();
  await expect(page.locator('[data-command-field="ratePerKg"]')).toHaveValue('54');
  await page.reload();
  await page.evaluate(o=>window.__selectOwner(o),'o3');
  if(await page.locator('#pinInput').isVisible().catch(()=>false)){await page.fill('#pinInput','1234');await page.evaluate(()=>window.__checkPin('o3'));}
  await page.evaluate(()=>window.__nav('drafts'));
  await expect(page.locator('.draft-card').first()).toBeVisible();
});

test('complete flexible purchase goes through review confirmation and saves exactly once',async({page})=>{
  await admin(page);
  await sendCommand(page,'konugolu Ramapuram Ramulu Bellam 50 boxes total 250 kg rate 54 per kg');
  await expect(page.locator('#confirmArea .confirm-card')).toBeVisible();
  await page.click('#confirmSaveBtn');
  await expect(page.locator('#confirmArea .success-card')).toBeVisible();
  await page.evaluate(()=>window.__nav('purchases'));
  await expect(page.locator('#main')).toContainText('13,500');
});

test('order command recognizes delivery date and the review field carries it',async({page})=>{
  await admin(page);
  await sendCommand(page,'50 kg Bellam Suresh Ramapuram ordered delivery on 30 December');
  await expect(page.locator('#commandMissingFields')).toBeVisible();
  const value=await page.locator('[data-command-field="deliveryDate"]').inputValue();
  expect(value).toMatch(/-12-30$/);
  await page.click('#keepCommandDraft');
});

test('record search opens the exact existing vendor profile without creating anything',async({page})=>{
  await admin(page);
  await sendCommand(page,'Ramulu Ramapuram records');
  await expect(page.locator('.profile-page')).toBeVisible();
  await expect(page.locator('.profile-page')).toContainText('Ramulu');
  await expect(page.locator('.profile-page')).toContainText('Purchases');
  await expect(page.locator('#modalRoot .modal')).toHaveCount(0);
});

test('dashboard shows the six selected widgets with real-data sections',async({page})=>{
  await admin(page);
  await page.evaluate(()=>window.__nav('dashboard'));
  for(const id of ['todayDeliveries','upcomingPayments','upcomingOrders','rateTracker','briefing','activity'])
    await expect(page.locator(`[data-widget="${id}"]`)).toBeVisible();
});

test('mobile review stacks fields in one column and the sheet fits the phone screen',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await admin(page);
  await sendCommand(page,'Rate 54 Bellam Ramulu Ramapuram');
  await expect(page.locator('#commandMissingFields')).toBeVisible();
  const cols=await page.locator('.review-row').first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(cols).toBe(1);
  const box=await page.locator('#modalRoot .modal').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x+box.width).toBeLessThanOrEqual(390);
  await page.click('#keepCommandDraft');
});
