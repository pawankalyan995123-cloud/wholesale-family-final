const {app,BrowserWindow,session,shell,dialog,ipcMain,safeStorage}=require('electron');
const http=require('node:http');const fs=require('node:fs');const path=require('node:path');
const PORT=17482,ORIGIN='http://127.0.0.1:'+PORT;let server,main;
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.ttf':'font/ttf'};
const gotLock=app.requestSingleInstanceLock();if(!gotLock)app.quit();
function localURL(url){try{return new URL(url).origin===ORIGIN;}catch{return false;}}
function external(url){try{const u=new URL(url);if(['https:','mailto:','tel:','sms:'].includes(u.protocol))shell.openExternal(url).catch(()=>{});}catch{}}
function secureWindow(win){
 win.webContents.setWindowOpenHandler(({url})=>{if(url==='about:blank')return {action:'allow',overrideBrowserWindowOptions:{webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true},width:1100,height:800}};external(url);return {action:'deny'};});
 win.webContents.on('will-navigate',(event,url)=>{if(!localURL(url)){event.preventDefault();external(url);}});
}
app.on('second-instance',()=>{if(main){if(main.isMinimized())main.restore();main.focus();}});
app.whenReady().then(async()=>{
 const root=path.join(app.getAppPath(),'web-bundle');
 server=http.createServer((req,res)=>{
  if(req.headers.host!=='127.0.0.1:'+PORT){res.writeHead(403);res.end();return;}
  try{const pathname=decodeURIComponent(new URL(req.url,ORIGIN).pathname);const relative=pathname==='/'?'index.html':pathname.slice(1);const file=path.resolve(root,relative);if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
   fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);res.end('Not found');return;}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-cache');res.end(data);});
  }catch{res.writeHead(400);res.end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(PORT,'127.0.0.1',resolve);}).catch(async e=>{await dialog.showMessageBox({type:'error',message:'Wholesale Family could not start',detail:'Port '+PORT+' may already be occupied. Close the other app instance and retry. '+e.message});app.quit();throw e;});
 session.defaultSession.setPermissionRequestHandler((contents,permission,callback)=>{if(!localURL(contents.getURL()))return callback(false);if(!['media','notifications'].includes(permission))return callback(false);dialog.showMessageBox(main,{type:'question',buttons:['Deny','Allow'],defaultId:0,message:'Allow '+permission+' for Wholesale Family?'}).then(r=>callback(r.response===1));});
 session.defaultSession.on('will-download',(event,item)=>{item.setSaveDialogOptions({title:'Save wholesale export',defaultPath:path.join(app.getPath('downloads'),item.getFilename())});});
 main=new BrowserWindow({width:1400,height:960,minWidth:900,minHeight:640,title:'Wholesale Family',icon:path.join(root,'icon.svg'),webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,preload:path.join(__dirname,'preload.cjs')}});
 secureWindow(main);app.on('web-contents-created',(_,contents)=>{contents.on('will-attach-webview',event=>event.preventDefault());});
 main.removeMenu();await main.loadURL(ORIGIN);
});
app.on('window-all-closed',()=>app.quit());app.on('before-quit',()=>server?.close());
ipcMain.handle('app-version',event=>{if(!localURL(event.senderFrame.url))throw Error('Forbidden');return app.getVersion();});

function trusted(event){if(!event.senderFrame||!localURL(event.senderFrame.url))throw Error('Forbidden');}
function vaultPath(){return path.join(app.getPath('userData'),'cloud-session.secure');}
ipcMain.handle('vault-get',event=>{trusted(event);if(!safeStorage.isEncryptionAvailable()||(process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text'))return null;try{return JSON.parse(safeStorage.decryptString(fs.readFileSync(vaultPath())));}catch{return null;}});
ipcMain.handle('vault-set',(event,data)=>{trusted(event);if(!safeStorage.isEncryptionAvailable()||(process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text'))throw Error('Secure OS storage unavailable; session will not be remembered.');const text=JSON.stringify(data);if(text.length>50000)throw Error('Invalid session size');fs.writeFileSync(vaultPath(),safeStorage.encryptString(text),{mode:0o600});});
ipcMain.handle('vault-clear',event=>{trusted(event);fs.rmSync(vaultPath(),{force:true});});
ipcMain.handle('device-info',event=>{trusted(event);const os=require('node:os');return {name:os.hostname(),platform:process.platform,model:os.arch()};});
ipcMain.handle('create-desktop-shortcut',event=>{trusted(event);if(process.platform!=='win32')throw Error('Windows desktop required');if(!app.isPackaged)throw Error('Install the packaged app first');const dest=path.join(app.getPath('desktop'),'Wholesale Family.lnk');if(!shell.writeShortcutLink(dest,'create',{target:process.execPath,cwd:path.dirname(process.execPath),description:'Open Wholesale Family',icon:process.execPath,iconIndex:0,appUserModelId:'com.wholesalefamily.ecosystem'}))throw Error('Could not create shortcut');return true;});
