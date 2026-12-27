// Contacts8.0.0 references CNAuthorizationStatus.limited (iOS18) while targeting iOS15.
// Keep iOS15 compatibility with explicit availability guards. No vendored dependency graph change.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
export function patchContactsSwift(source){
 if(source.includes('// Wholesale Family: guard iOS18 limited contacts'))return source;
 const a='        case .limited:\n            permissionState = "limited"\n';
 const b='        case .authorized, .limited:\n';
 const c='        let permissionState: String\n';
 const d='    private func isContactsPermissionGranted() -> Bool {\n';
 for(const x of [a,b,c,d])if(!source.includes(x))throw Error('Contacts Swift source changed; inspect compatibility patch before building.');
 return source.replace(c,c+'        // Wholesale Family: guard iOS18 limited contacts\n        if #available(iOS 18.0, *), CNContactStore.authorizationStatus(for: .contacts) == .limited {\n            call.resolve(["contacts": "limited"])\n            return\n        }\n').replace(a,'').replace(b,'        case .authorized:\n').replace(d,d+'        if #available(iOS 18.0, *), CNContactStore.authorizationStatus(for: .contacts) == .limited { return true }\n');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const path=new URL('../node_modules/@capacitor-community/contacts/ios/Sources/ContactsPlugin/ContactsPlugin.swift',import.meta.url);
 fs.writeFileSync(path,patchContactsSwift(fs.readFileSync(path,'utf8')));
 console.log('Applied/verified contacts iOS15+ availability guards (requires Xcode runtime verification).');
}
