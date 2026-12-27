import fs from 'node:fs/promises';import path from 'node:path';import {build} from 'esbuild';
const root=path.resolve(import.meta.dirname,'..'),out=path.join(root,'web-bundle');
await fs.rm(out,{recursive:true,force:true});await fs.mkdir(out,{recursive:true});
for(const name of ['index.html','manifest.webmanifest','sw.js','icon.svg','css','js','fonts'])await fs.cp(path.join(root,name),path.join(out,name),{recursive:true});
await build({entryPoints:[path.join(root,'src/native-entry.js')],bundle:true,format:'iife',target:['safari16','chrome110'],outfile:path.join(out,'js/native.js'),minify:true,legalComments:'eof'});
console.log('Built self-contained web-bundle/ with native bridge');
