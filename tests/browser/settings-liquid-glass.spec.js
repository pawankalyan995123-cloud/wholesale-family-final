import {test,expect} from '@playwright/test';

async function login(page,owner,{pin=null}={}){
  await page.goto('/');
  await page.evaluate(o=>window.__selectOwner(o),owner);
  if(pin){await page.fill('#pinInput',pin);await page.evaluate(()=>window.__checkPin('o3'));}
  await expect(page.locator('#appShell')).toBeVisible();
}

async function admin(page){await login(page,'o3',{pin:'1234'});await page.evaluate(()=>window.__nav('settings'));await page.selectOption('#set_lang','en');await page.evaluate(()=>window.__saveLangTheme());}
async function member(page){await login(page,'o1');}

test('Settings shell shows categorized navigation and keeps the selected category across navigation',async({page})=>{
  await admin(page);
  await page.evaluate(()=>window.__nav('settings'));
  await expect(page.locator('.settings-layout')).toBeVisible();
  await expect(page.locator('.settings-nav .settings-category')).toHaveCount(14);
  await expect(page.locator('[data-settings-panel="language"]')).toBeVisible();

  await page.evaluate(()=>window.__settingsCategory('appearance'));
  await expect(page.locator('[data-settings-panel="appearance"]')).toBeVisible();
  await expect(page.locator('[data-settings-category="appearance"]')).toHaveClass(/active/);

  await page.evaluate(()=>window.__nav('dashboard'));
  await page.evaluate(()=>window.__nav('settings'));
  await expect(page.locator('[data-settings-panel="appearance"]')).toBeVisible();
  await expect(page.locator('[data-settings-category="appearance"]')).toHaveClass(/active/);

  await page.evaluate(()=>window.__nav('dashboard'));
  await page.evaluate(()=>window.__nav('settings'));
  await expect(page.locator('[data-settings-panel="appearance"]')).toBeVisible();
});

test('member Settings omits admin-only categories and technical provider controls',async({page})=>{
  await member(page);
  await page.evaluate(()=>window.__nav('settings'));
  await expect(page.locator('.settings-layout')).toBeVisible();
  await expect(page.locator('.settings-nav .settings-category')).toHaveCount(10);
  await expect(page.locator('[data-settings-category="ai"]')).toHaveCount(0);
  await expect(page.locator('[data-settings-category="data"]')).toHaveCount(0);
  await expect(page.locator('[data-settings-category="sync"]')).toHaveCount(0);
  await expect(page.locator('[data-settings-category="admin"]')).toHaveCount(0);
  await expect(page.locator('#set_sb_url,#cloud_email,#set_dark,#set_theme')).toHaveCount(0);
});

test('admin advanced Settings retains legacy theme/GST controls and saves them through the shared handler',async({page})=>{
  await admin(page);
  await page.evaluate(()=>window.__adminSection('advanced'));
  await expect(page.locator('#set_theme')).toBeVisible();
  await expect(page.locator('#set_dark')).toBeVisible();
  await expect(page.locator('#set_gst')).toBeVisible();

  await page.selectOption('#set_theme','fernly');
  await page.check('#set_dark');
  await page.uncheck('#set_gst');
  await page.evaluate(()=>window.__saveLangTheme());
  await expect(page.locator('html')).toHaveAttribute('data-design','fernly');
  await expect(page.locator('html')).toHaveAttribute('data-mode','dark');
  const db=await page.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_ecosystem_v1')));
  expect(db.business.gstEnabled).toBe(false);
});

test('mobile dock has five positions with a dedicated command button that opens the assistant without voice',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{window.micStarts=0;try{localStorage.setItem('wholesale_center_btn','command')}catch{};window.WholesaleNative={platform:'ios',speak:async()=>{},listen:()=>{window.micStarts++;return new Promise(()=>{});},stopListening:()=>{}};});
  await member(page);
  await page.evaluate(()=>window.__nav('dashboard'));
  await expect(page.locator('#bottomNav button')).toHaveCount(5);
  await expect(page.locator('#bottomNav button').nth(2)).toHaveAttribute('id','micFab');
  await page.click('#micFab');
  await expect(page.locator('#chatInput')).toBeFocused();
  expect(await page.evaluate(()=>window.micStarts)).toBe(0);
});
