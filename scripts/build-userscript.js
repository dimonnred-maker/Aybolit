/* Rebuild the versioned userscript from local extension source. No remote code loaders. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const {version}=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
const url='https://raw.githubusercontent.com/dimonnred-maker/Aybolit/main/Aybolit.user.js';
const header=`// ==UserScript==
// @name         Aybolit
// @namespace    https://github.com/dimonnred-maker/Aybolit
// @version      ${version}
// @description  Помощник бишопа L2W.io: автохил группы и зелье маны
// @match        https://l2w.io/*
// @match        https://*.l2w.io/*
// @run-at       document-idle
// @grant        none
// @sandbox      raw
// @noframes
// @updateURL    ${url}
// @downloadURL  ${url}
// ==/UserScript==
`;
const panelFile=path.join(root,'panel.js');
const panel=fs.readFileSync(panelFile,'utf8').replace(/(<div class="sub">)v[\d.]+( · L2W<\/div>)/,(_,a,b)=>a+'v'+version+b);
fs.writeFileSync(panelFile,panel);
const body=['core.js','client.js','panel.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8').trimEnd()).join('\n;\n');
fs.writeFileSync(path.join(root,'Aybolit.user.js'),header+'\n'+body+'\n');
