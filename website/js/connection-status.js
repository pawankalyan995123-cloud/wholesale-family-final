// Ecosystem authorization and recent cloud verification are different states.
export function connectionStatus(cloud,message='',online=true,now=Date.now()){
 const linked=!!cloud?.membership&&!cloud?.revoked;
 let state='local',label='Not connected';
 if(cloud?.revoked){state='error';label='Access revoked';}
 else if(!online||cloud?.offlineBoot||/offline|error|failed|revoked/i.test(message)){state='error';label='Offline / error';}
 else if(cloud?.conflict||/conflict/i.test(message)){state='pending';label='Conflict — review needed';}
 else if(cloud?.dirty||/pending/i.test(message)){state='pending';label='Connected · pending changes';}
 else if(cloud?.session&&/^synced/.test(message)&&now-(cloud.lastVerifiedAt||0)<20000){state='connected';label='Connected · synced';}
 else if(cloud?.session){state='checking';label='Checking connection';}
 return {ecosystem:{state:linked?'connected':'local',label:linked?'Ecosystem linked':'Ecosystem not linked'},cloud:{state,label}};
}
