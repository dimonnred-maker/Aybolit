/* Rebuild userscript, version descriptor and page payload from local source. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const write=(f,s)=>fs.writeFileSync(path.join(root,f),s);
const {version}=JSON.parse(read('manifest.json'));
const url='https://raw.githubusercontent.com/dimonnred-maker/Aybolit/main/Aybolit.user.js';
const header=[
  '// ==UserScript==','// @name         Aybolit','// @namespace    https://github.com/dimonnred-maker/Aybolit',
  '// @version      '+version,'// @description  Помощник бишопа L2W.io: автохил группы и зелье маны',
  '// @match        https://l2w.io/*','// @match        https://*.l2w.io/*','// @run-at       document-idle',
  '// @grant        unsafeWindow','// @grant        GM_xmlhttpRequest','// @grant        GM_getValue','// @grant        GM_setValue','// @grant        GM_addElement',
  '// @connect      raw.githubusercontent.com','// @sandbox      JavaScript','// @noframes',
  '// @updateURL    '+url,'// @downloadURL  '+url,'// ==/UserScript==',''
].join('\n');
write('client.js',read('client.js').replace(/const VERSION='[\d.]+';/,"const VERSION='"+version+"';"));
const panel=read('panel.js').replace(/(<div class="sub">)v[\d.]+( · L2W<\/div>)/,(_,a,b)=>a+'v'+version+b);
write('panel.js',panel);
const body=['core.js','client.js','panel.js'].map(f=>read(f).trimEnd()).join('\n;\n');
const payload='/* Aybolit payload '+version+' */\n'+body+'\n';
const release={name:'Aybolit',format:1,version,sha256:crypto.createHash('sha256').update(payload,'utf8').digest('hex')};
write('Aybolit.payload.js',payload);
write('Aybolit.release.json',JSON.stringify(release,null,2)+'\n');
const entry=read('userscript-entry.js').replace('__VERSION__',version).replace('/*__EMBEDDED_PAYLOAD__*/',()=>body);
write('Aybolit.user.js',header+'\n'+read('loader.js').trimEnd()+'\n;\n'+entry);
