import {zipSync,unzipSync,strToU8,strFromU8} from './vendor/fflate.js';
import {validateBackup} from './core.js';
export async function fullBackup(db,cloud){
 const files={'database.json':strToU8(JSON.stringify(db,null,2))},manifest={schemaVersion:2,exportedAt:new Date().toISOString(),files:[]};let total=0;
 for(const d of db.documents){let url=d.dataUrl;if(d.storagePath){if(!cloud?.session)throw Error('Sign in to download private bills');url=await cloud.fileURL(d.storagePath);}if(!url)continue;const r=await fetch(url);if(!r.ok)throw Error('Cannot read bill '+d.name);const bytes=new Uint8Array(await r.arrayBuffer());total+=bytes.length;if(total>60*1024*1024)throw Error('Backup exceeds 60MB batch limit. Use Google Drive batch backup and database export.');const name='bills/'+d.id;files[name]=bytes;manifest.files.push({id:d.id,path:name,sha256:await sha(bytes),name:d.name});}
 manifest.databaseSha256=await sha(files['database.json']);files['manifest.json']=strToU8(JSON.stringify(manifest,null,2));return zipSync(files,{level:1});
}
export async function restoreFull(bytes,cloud){
 if(bytes.length>65*1024*1024)throw Error('ZIP too large');
 // Limit advertised uncompressed lengths before decompressing to avoid ZIP bombs.
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let declared=0;for(let i=0;i+46<bytes.length;i++)if(view.getUint32(i,true)===0x02014b50){const size=view.getUint32(i+24,true);if(size===0xffffffff)throw Error('ZIP64 backups not accepted');declared+=size;if(declared>70*1024*1024)throw Error('Uncompressed backup too large');}
 const files=unzipSync(bytes);if(!files['database.json']||!files['manifest.json'])throw Error('Backup manifest/database missing');const manifest=JSON.parse(strFromU8(files['manifest.json']));if(await sha(files['database.json'])!==manifest.databaseSha256)throw Error('Database checksum mismatch');const db=validateBackup(JSON.parse(strFromU8(files['database.json'])));
 for(const record of manifest.files){if(!files[record.path]||await sha(files[record.path])!==record.sha256)throw Error('Bill checksum mismatch: '+record.name);if(!db.documents.some(d=>d.id===record.id))throw Error('Bill reference missing');}
 if(!confirm('Verified database and '+manifest.files.length+' bills. Replace current shop? Current backup must already be saved.'))return null;
 for(const d of db.documents){const rec=manifest.files.find(f=>f.id===d.id);if(!rec)continue;const blob=new Blob([files[rec.path]],{type:d.mime||'image/jpeg'});if(cloud?.session){d.storagePath=await cloud.uploadFile(blob,d.name);delete d.dataUrl;}else{if(blob.size>300000)throw Error('Local restore limited to small attachments; sign into cloud for complete restore');d.dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});delete d.storagePath;}}
 return db;
}
async function sha(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');}
