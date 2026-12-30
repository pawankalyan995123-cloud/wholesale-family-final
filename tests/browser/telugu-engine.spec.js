import {test,expect} from '@playwright/test';
async function loginEnglish(page){
 await page.addInitScript(()=>{
  class StubMediaRecorder{
   constructor(stream,opts){this.mimeType=opts?.mimeType||'audio/mp4';}
   start(){this.ondataavailable?.({data:new Blob([new Uint8Array(2048).fill(9)],{type:this.mimeType})});}
   stop(){this.onstop?.();}
   static isTypeSupported(){return true;}
  }
  window.MediaRecorder=StubMediaRecorder;
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>({getTracks:()=>[({stop(){}})]})}});
 });
 await page.goto('/');
 await page.evaluate(()=>window.__selectOwner('o3'));
 await page.fill('#pinInput','1234');
 await page.evaluate(()=>window.__checkPin('o3'));
 await page.evaluate(()=>window.__nav('settings'));
 await page.selectOption('#set_lang','en');
 await page.evaluate(()=>window.__saveLangTheme());
}
test('azure engine flag reaches the telugu-stt payload when the A/B switch is on',async({page})=>{
 await loginEnglish(page);
 await page.evaluate(()=>{localStorage.setItem('wholesale_stt_engine','azure');window.__nav('assistant');});
 await page.evaluate(async()=>{const ai=await import('/js/ai.js');ai.setCloudSpeechRequest(async body=>{window.__cloudPayload=body;return {text:'Ramulu details'};},()=>true);});
 await page.locator('.command-options details summary').first().click();
 await page.selectOption('#voiceLocaleSel','te-IN');
 await page.click('#bigMicBtn');
 await expect(page.locator('#voiceBarText')).toContainText('speak Telugu now');
 await page.click('#voiceBarStop');
 await expect(page.locator('.profile-page h1')).toHaveText('Ramulu',{timeout:10000});
 const payload=await page.evaluate(()=>window.__cloudPayload);
 expect(payload.engine).toBe('azure');
 expect(payload.languageCode).toBe('te-IN');
});
test('default google engine sends no engine flag (server default applies)',async({page})=>{
 await loginEnglish(page);
 await page.evaluate(()=>{localStorage.removeItem('wholesale_stt_engine');window.__nav('assistant');});
 await page.evaluate(async()=>{const ai=await import('/js/ai.js');ai.setCloudSpeechRequest(async body=>{window.__cloudPayload=body;return {text:'Ramulu details'};},()=>true);});
 await page.locator('.command-options details summary').first().click();
 await page.selectOption('#voiceLocaleSel','te-IN');
 await page.click('#bigMicBtn');
 await page.click('#voiceBarStop');
 await expect(page.locator('.profile-page h1')).toHaveText('Ramulu',{timeout:10000});
 const payload=await page.evaluate(()=>window.__cloudPayload);
 expect(payload.engine).toBeUndefined();
});
test('Settings > Preferences engine switch persists google/azure choice',async({page})=>{
 await loginEnglish(page);
 await page.evaluate(()=>window.__settingsCategory('preferences'));
 await expect(page.locator('#pref_stt_engine')).toBeVisible({timeout:10000});
 await page.selectOption('#pref_stt_engine','azure');
 expect(await page.evaluate(()=>localStorage.getItem('wholesale_stt_engine'))).toBe('azure');
 await page.selectOption('#pref_stt_engine','google');
 expect(await page.evaluate(()=>localStorage.getItem('wholesale_stt_engine'))).toBe('google');
});
