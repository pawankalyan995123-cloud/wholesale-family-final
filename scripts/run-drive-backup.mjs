// Optional scheduled backup runner. Use ONLY in a PRIVATE repository.
const url=process.env.SUPABASE_URL?.replace(/\/$/,''),key=process.env.SUPABASE_ANON_KEY,email=process.env.BACKUP_ADMIN_EMAIL,password=process.env.BACKUP_ADMIN_PASSWORD;
if(!url||!key||!email||!password)throw Error('Missing private repository backup secrets');
const login=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password})});if(!login.ok)throw Error('Backup admin login failed');const session=await login.json();
let offset=0,revision;for(let n=0;n<2000;n++){
 const r=await fetch(url+'/functions/v1/drive-backup',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json',Origin:'http://127.0.0.1:17482'},body:JSON.stringify({offset,revision}),signal:AbortSignal.timeout(150000)});
 if(!r.ok)throw Error('Backup failed HTTP '+r.status+': '+(await r.text()).slice(0,250));const j=await r.json();revision=j.revision;offset=j.nextOffset;console.log('Verified',offset,'of',j.totalFiles,'bills at revision',revision);if(j.done){console.log('Drive backup complete. Nothing was deleted.');process.exit(0);}
}throw Error('Backup batch limit');
