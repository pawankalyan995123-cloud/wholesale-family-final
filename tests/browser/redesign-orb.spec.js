import {test,expect} from '@playwright/test';
async function login(p){await p.goto('/');await p.evaluate(()=>window.__selectOwner('o3'));await p.fill('#pinInput','1234');await p.evaluate(()=>window.__checkPin('o3'));}
test('centre button defaults to Voice Mic: tap opens orb, mic starts, Stop submits through cloud Telugu',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(()=>{
  class StubMediaRecorder{constructor(stream,opts){this.mimeType=opts?.mimeType||'audio/mp4';}start(){this.ondataavailable?.({data:new Blob([new Uint8Array(2048).fill(9)],{type:this.mimeType})});}stop(){this.onstop?.();}static isTypeSupported(){return true;}}
  window.MediaRecorder=StubMediaRecorder;
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>({getTracks:()=>[({stop(){}})]})}});
 });
 await login(page);
 await page.evaluate(()=>window.__nav('dashboard'));
 await expect(page.locator('#micFab')).toHaveAttribute('data-voice-open','');
 await page.evaluate(async()=>{const ai=await import('/js/ai.js');ai.setCloudSpeechRequest(async body=>{window.__cloudPayload=body;return {text:'konugolu 50 boxes'};},()=>true);try{localStorage.setItem('wholesale_voice_locale','te-IN');}catch{}});
 await page.click('#micFab');
 await expect(page.locator('#voiceOrbOverlay')).toBeVisible();
 await expect(page.locator('#orbStateLabel')).toContainText('Listening');
 await expect(page.locator('#orbWords')).not.toBeEmpty();
 await page.click('#orbStopBtn');
 await expect(page.locator('#voiceOrbOverlay')).toBeHidden({timeout:15000});
 const payload=await page.evaluate(()=>window.__cloudPayload);
 expect(payload.languageCode).toBe('te-IN');
 const db=await page.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_ecosystem_v1')));
 expect(db.purchases).toHaveLength(0);
});
test('Settings switch changes centre button to Enter Command; command opens assistant without starting voice',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(()=>{window.micStarts=0;window.WholesaleNative={platform:'ios',speak:async()=>{},listen:()=>{window.micStarts++;return new Promise(()=>{});},stopListening:()=>{}};try{localStorage.setItem('wholesale_center_btn','mic');}catch{}});
 await login(page);
 await page.evaluate(()=>window.__settingsCategory('preferences'));
 await expect(page.locator('#pref_center_btn')).toBeVisible();
 await page.selectOption('#pref_center_btn','command');
 await page.evaluate(()=>window.__nav('dashboard'));
 await expect(page.locator('#micFab')).toHaveAttribute('data-command-open','');
 await page.click('#micFab');
 await expect(page.locator('#chatInput')).toBeFocused();
 expect(await page.evaluate(()=>window.micStarts)).toBe(0);
 await expect(page.locator('#voiceOrbOverlay')).toBeHidden();
});
