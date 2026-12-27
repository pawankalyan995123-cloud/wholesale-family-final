from pathlib import Path
import plistlib,json
from PIL import Image
root=Path(__file__).resolve().parents[1]
p=root/'ios/App/App/Info.plist'
with p.open('rb')as f:d=plistlib.load(f)
d.update(NSContactsUsageDescription='Import the contact names and phone numbers you authorize into the shared shop directory only when you choose to import. Village details stay in the app.',NSMicrophoneUsageDescription='Record Telugu or English instructions only when you tap the microphone.',NSSpeechRecognitionUsageDescription='Convert your spoken wholesale instructions to reviewed transaction drafts.',NSFaceIDUsageDescription='Unlock the locally cached wholesale app using Face ID.',CFBundleShortVersionString='3.4.0',CFBundleVersion='9',UIFileSharingEnabled=True,LSSupportsOpeningDocumentsInPlace=True)
with p.open('wb')as f:plistlib.dump(d,f)
p=root/'android/app/src/main/AndroidManifest.xml';s=p.read_text().replace('android:allowBackup="true"','android:allowBackup="false"')
for perm in ['RECORD_AUDIO','POST_NOTIFICATIONS','USE_BIOMETRIC','VIBRATE','READ_CONTACTS']:
 if f'android.permission.{perm}'not in s:s=s.replace('</manifest>',f'    <uses-permission android:name="android.permission.{perm}" />\n</manifest>')
if 'android.speech.RecognitionService'not in s:s=s.replace('<application','<queries><intent><action android:name="android.speech.RecognitionService" /></intent><intent><action android:name="android.intent.action.TTS_SERVICE" /></intent></queries>\n    <application',1)
p.write_text(s)
im=Image.open(root/'assets/icon.png')
for folder,size in [('mipmap-mdpi',48),('mipmap-hdpi',72),('mipmap-xhdpi',96),('mipmap-xxhdpi',144),('mipmap-xxxhdpi',192)]:
 dest=root/'android/app/src/main/res'/folder;dest.mkdir(exist_ok=True)
 for name in ['ic_launcher.png','ic_launcher_round.png','ic_launcher_foreground.png']:im.resize((size,size)).save(dest/name)
dest=root/'ios/App/App/Assets.xcassets/AppIcon.appiconset';dest.mkdir(exist_ok=True);im.save(dest/'AppIcon-1024.png');(dest/'Contents.json').write_text(json.dumps({'images':[{'filename':'AppIcon-1024.png','idiom':'universal','platform':'ios','size':'1024x1024'}],'info':{'author':'xcode','version':1}},indent=2))
# Avoid platform template's foreground mascot/adaptive resources.
for p in (root/'android/app/src/main/res/mipmap-anydpi-v26').glob('*.xml'):p.unlink()
print('Configured iOS privacy, Android permissions, versions and application icons')
