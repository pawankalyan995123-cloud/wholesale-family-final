import {test,expect} from '@playwright/test';
test('telugu te-IN mic records in the app, transcribes via cloud request on Stop, then runs the command (mocked recorder + backend)',async({page})=>{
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
 await page.evaluate(()=>window.__nav('assistant'));
 // Backend stand-in: captures the recording payload, returns a Telugu-shop transcript.
 await page.evaluate(async()=>{const ai=await import('/js/ai.js');ai.setCloudSpeechRequest(async body=>{window.__cloudPayload=body;return {text:'Ramulu details'};},()=>true);});
 await page.locator('.command-options details summary').first().click();
 await page.selectOption('#voiceLocaleSel','te-IN');
 await page.click('#bigMicBtn');
 await expect(page.locator('#voiceBarText')).toContainText('speak Telugu now');
 await page.click('#voiceBarStop');
 // Transcript goes through the normal command flow (person lookup -> profile, no writes).
 await expect(page.locator('.profile-page h1')).toHaveText('Ramulu',{timeout:10000});
 const payload=await page.evaluate(()=>window.__cloudPayload);
 expect(payload.languageCode).toBe('te-IN');
 expect(payload.mimeType).toBe('audio/mp4');
 expect(payload.audio.length).toBeGreaterThan(100);
 const db=await page.evaluate(()=>JSON.parse(localStorage.getItem('wholesale_ecosystem_v1')));
 expect(db.purchases).toHaveLength(0);
});
test('telugu cloud mic shows a clear message when the backend is not configured',async({page})=>{
 await page.addInitScript(()=>{
  class StubMediaRecorder{
   constructor(stream,opts){this.mimeType=opts?.mimeType||'audio/mp4';}
   start(){this.ondataavailable?.({data:new Blob([new Uint8Array(2048).fill(5)],{type:this.mimeType})});}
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
 await page.evaluate(()=>window.__nav('assistant'));
 await page.evaluate(async()=>{const ai=await import('/js/ai.js');ai.setCloudSpeechRequest(async()=>{throw Error('Telugu cloud speech is not configured yet. Admin: add the GOOGLE_STT_API_KEY secret and deploy the telugu-stt function.');},()=>true);});
 await page.locator('.command-options details summary').first().click();
 await page.selectOption('#voiceLocaleSel','te-IN');
 await page.click('#bigMicBtn');
 await page.click('#voiceBarStop');
 await expect(page.locator('body')).toContainText('GOOGLE_STT_API_KEY',{timeout:10000});
});
