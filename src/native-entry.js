import {manualNativeSpeech} from '../js/manual-speech.js';
import {preferredVoiceIndex} from '../js/voice.js';
import {Contacts} from '@capacitor-community/contacts';
import {SecureStorage} from '@aparajita/capacitor-secure-storage';
import {Device} from '@capacitor/device';
import {Printer} from '@capgo/capacitor-printer';
import {Capacitor} from '@capacitor/core';
import {Filesystem,Directory} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import {LocalNotifications} from '@capacitor/local-notifications';
import {SpeechRecognition} from '@capacitor-community/speech-recognition';
import {TextToSpeech} from '@capacitor-community/text-to-speech';
import {BiometricAuth} from '@aparajita/capacitor-biometric-auth';

if(Capacitor.isNativePlatform()){
 const native={platform:Capacitor.getPlatform(),
  async readContacts(){const p=await Contacts.requestPermissions();if(!['granted','limited'].includes(p.contacts))throw Error('Contacts permission denied. Use manual entry or grant appropriate access in phone settings.');const r=await Contacts.getContacts({projection:{name:true,phones:true}});return {...r,permission:p.contacts};},
  deviceInfo:()=>Device.getInfo(),
  vault:{get:()=>SecureStorage.get('wholesale_session_v3',false,false),set:data=>SecureStorage.set('wholesale_session_v3',data,false,false),clear:()=>SecureStorage.remove('wholesale_session_v3',false)},
  printHTML:(name,html)=>Printer.printHtml({name,html}),
  listen:(language,onResult,onError,onEnd,onStatus)=>manualNativeSpeech(SpeechRecognition,language,onResult,onError,onEnd,onStatus),
  stopListening:()=>SpeechRecognition.stop(),
  async speak(text,lang,rate){const support=await TextToSpeech.isLanguageSupported({lang});if(!support.supported)throw Error('Install Telugu speech data in device settings');const {voices}=await TextToSpeech.getSupportedVoices();const voice=preferredVoiceIndex(voices,lang);await TextToSpeech.speak({text,lang,rate,volume:1,...(voice>=0?{voice}:{})});},
  stopSpeak:()=>TextToSpeech.stop(),
  async unlock(){const check=await BiometricAuth.checkBiometry();if(!check.isAvailable&&!check.deviceIsSecure)throw Error('Set up device lock/biometrics first');await BiometricAuth.authenticate({reason:'Unlock wholesale app on this device',allowDeviceCredential:true});return true;},
  async saveBlob(name,blob){const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});const safe=name.replace(/[^a-zA-Z0-9._-]/g,'_');const result=await Filesystem.writeFile({path:'exports/'+Date.now()+'-'+safe,data,directory:Directory.Cache,recursive:true});await Share.share({title:name,url:result.uri,dialogTitle:'Save to Files / Drive / Share'});},
  async scheduleReminders(reminders){const permission=await LocalNotifications.requestPermissions();if(permission.display!=='granted')throw Error('Enable notifications for this app in device settings');
   const pending=await LocalNotifications.getPending();if(pending.notifications.length)await LocalNotifications.cancel({notifications:pending.notifications.map(n=>({id:n.id}))});
   const notifications=reminders.filter(r=>r.status!=='completed').map(r=>{const at=new Date(r.dueDate+'T'+(r.dueTime||'09:00')+':00');return {id:numericId(r.id),title:'Wholesale reminder',body:r.text,schedule:{at},extra:{reminderId:r.id}};}).filter(n=>n.schedule.at>new Date()).sort((a,b)=>a.schedule.at-b.schedule.at).slice(0,50);
   if(notifications.length)await LocalNotifications.schedule({notifications});return notifications.length;
  }
 };
 window.WholesaleNative=native;
 document.documentElement.dataset.platform=native.platform;
}
function numericId(s){let h=0;for(const c of s)h=((h<<5)-h+c.charCodeAt(0))|0;return (h>>>0)%2000000000+1;}
