/* Lightweight DOM mock: executes the actual panel, verifies its controls and persistence. */
'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const Core=require('../core.js');
const {shotStatus,resolveMainTank,tankStatus,Journal}=require('../client.js');
class Element {
  constructor(tag='div'){
    this.tagName=tag.toUpperCase();this.children=[];this.handlers={};this.style={};
    this.classList={toggle(){}};this.hidden=false;this.checked=false;this.value='';this.textContent='';this.attrs={};
  }
  append(...nodes){this.children.push(...nodes);}
  appendChild(node){this.append(node);return node;}
  replaceChildren(...nodes){this.children=nodes;}
  click(){this.fire('click');}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,fn){(this.handlers[k]??=[]).push(fn);}
  fire(k){for(const fn of this.handlers[k]??[])fn({target:this});}
  attachShadow(){return this.shadowRoot=new Shadow();}
  remove(){}
  getBoundingClientRect(){return {top:0,left:0,right:300,bottom:200};}
}
class Shadow extends Element {
  constructor(){super();this.byId=new Map();}
  set innerHTML(html){
    this.html=html;
    for(const match of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*\bid="([^"]+)"[^>]*)>/gi)){
      const [,tag,attrs,id]=match;const el=new Element(tag);
      el.hidden=/\bhidden\b/.test(attrs);el.open=/\bopen\b/.test(attrs);
      this.byId.set(id,el);
    }
  }
  getElementById(id){return this.byId.get(id)??null;}
  querySelector(){return new Element('header');}
}
const memory=new Map();
const journalMemory=new Map();
const storage={get length(){return journalMemory.size;},key:i=>[...journalMemory.keys()][i],setItem:(k,v)=>journalMemory.set(k,v),getItem:k=>journalMemory.get(k)??null,removeItem:k=>journalMemory.delete(k)};
const body=new Element('body');
let last,downloaded;
body.appendChild=node=>{if(node.tagName==='DIV')last=node;return node;};
const document={body,hidden:false,createElement:tag=>new Element(tag)};
class Controller{
  constructor(a,config){this.config=config;this.running=false;this.dry=false;this.status='Остановлен';this.shotRequests=new Map();this.tankName='';this.journal=new Journal(storage);}
  peek(){return {self:{hp:3000,maxHp:3000,dead:false,id:1},shots:{state:'active'}};}
  setConfig(config){this.config=config;}
  start(dry){this.running=true;this.dry=dry;this.status='Активен';}
  setTankName(name){this.tankName=name;}
  stop(){this.running=false;this.status='Остановлен';this.tankName='';}
}
const context={document,localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},
  __BishopHelperCore:Core,__BishopHelperClient:{Adapter:class{},Controller,shotStatus,resolveMainTank,tankStatus},
  addEventListener(){},removeEventListener(){},ResizeObserver:class{observe(){}disconnect(){}},
  setInterval:()=>1,clearInterval(){},innerWidth:1000,innerHeight:1000,confirm:()=>true,Blob,URL:{createObjectURL:blob=>{downloaded=blob;return 'blob:mock';},revokeObjectURL(){}},setTimeout:()=>1};
context.window=context;
const source=fs.readFileSync(path.join(__dirname,'../panel.js'),'utf8');
const sandbox=vm.createContext(context);
const mount=()=>{vm.runInContext(source,sandbox);return last.shadowRoot;};
const getSetting=(shadow,label,upper=false)=>{
  const rows=['settings','general'].flatMap(id=>shadow.getElementById(id).children);
  const row=rows.find(e=>e.children[0]?.textContent===label);
  assert(row,'Missing setting: '+label);return row.children[upper?3:1];
};
memory.set('bishop-helper-v01-settings',JSON.stringify({start:75,emergency:40,groupStart:70,groupMin:3,finish:94,potionMp:55,skills:{major:true,bene:false}}));
let shadow=mount();
assert.match(shadow.html,/Необходимые требования/);
assert.match(shadow.html,/\.panel\{width:180px;min-width:min\(152px,calc\(100vw - 12px\)\);max-width:min\(188px,/);
assert.match(shadow.html,/\.setting\.range\{display:grid/);
assert.equal(shadow.getElementById('settings').children[0].className,'setting range');
assert.equal(shadow.getElementById('mainView').hidden,false);
assert.match(shadow.html, /id="mainView"[\s\S]*?id="diagnostics"[\s\S]*?id="openSettings"[\s\S]*?id="settingsView"/);
assert.equal(shadow.getElementById('diagnostics').open,false);
assert.equal(shadow.getElementById('settingsView').hidden,true);
shadow.getElementById('openSettings').fire('click');
assert.equal(shadow.getElementById('mainView').hidden,true);
assert.equal(shadow.getElementById('settingsView').hidden,false);
const heal=shadow.getElementById('healingSettings'),general=shadow.getElementById('generalSettings');
assert.equal(heal.open,false);assert.equal(general.open,false);
heal.open=true;heal.fire('toggle');general.open=true;general.fire('toggle');assert.equal(heal.open,false);
heal.open=true;heal.fire('toggle');assert.equal(general.open,false);
assert(shadow.getElementById('settings').children.some(r=>r.children[0]?.textContent==='Major Heal'));
assert(!shadow.getElementById('settings').children.some(r=>r.children[0]?.textContent==='Следовать за танком или лидером'));
assert(shadow.getElementById('general').children.some(r=>r.children[0]?.textContent==='Следовать за танком или лидером'));
shadow.getElementById('backMain').fire('click');assert.equal(shadow.getElementById('mainView').hidden,false);assert.equal(shadow.getElementById('settingsView').hidden,true);assert.equal(heal.open,false);assert.equal(general.open,false);
assert.equal(shadow.getElementById('diagnostics').open,false);
assert.equal(shadow.getElementById('diagnosticSettings').children[0].children[1].checked,false);
assert.equal(getSetting(shadow,'Сообщать о нехватке ресурсов').checked,false);
assert.equal(getSetting(shadow,'Major Heal: начало (%)').value,78);
assert.equal(getSetting(shadow,'Major Heal: начало (%)',true).value,90);
assert.equal(getSetting(shadow,'Greater Battle Heal: экстренный HP (%)').value,40);
assert.equal(getSetting(shadow,'Greater Battle Heal: экстренный HP (%)',true).value,40);
assert.equal(getSetting(shadow,'Major Group Heal: начало (%)').value,78);
assert.equal(getSetting(shadow,'Major Group Heal: начало (%)',true).value,90);
assert.equal(getSetting(shadow,'Major Group Heal: мин. раненых').value,3);
assert.equal(getSetting(shadow,'Окончание лечения (%)').value,95);
assert.equal(getSetting(shadow,'Зелье при MP ≤ (%)').value,60);
assert.equal(getSetting(shadow,'Зелье при MP ≤ (%)',true).value,70);
assert.equal(getSetting(shadow,'Окончание лечения (%)',true).value,100);
assert.equal(getSetting(shadow,'Benediction').checked,false);
assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).thresholds014,true);
const emergency=getSetting(shadow,'Greater Battle Heal: экстренный HP (%)');emergency.value='35';emergency.fire('change');
assert.equal(shadow.getElementById('reference').open,false);
assert.equal(shadow.getElementById('healingSettings').open,false);
assert.equal(shadow.getElementById('skills').children.length,16);
assert.equal(getSetting(shadow,'Restore Life: дефицит HP (%)').value,30);
assert.equal(getSetting(shadow,'Restore Life: дефицит HP (%)',true).value,40);
assert.match(shadow.html,/Einhasad's Holy Water/);
assert.match(shadow.html,/Превосходное зелье маны<\/li><li>Spirit Ore<\/li><li>Blessed Spiritshot/);
assert.match(shadow.html,/Мин. уровень: 40/);
for(const id of ['party','numMembers','mpbar','mp','log','pot','ore','shots','shotStatus','potioncd'])assert.equal(shadow.getElementById(id),null);
assert.doesNotMatch(shadow.html,/1 Ore|4 Ore|Журнал действий/);
const finish=getSetting(shadow,'Окончание лечения (%)');
finish.value='94';finish.fire('change');
const finishMax=getSetting(shadow,'Окончание лечения (%)',true);finishMax.value='99';finishMax.fire('change');
const skill=getSetting(shadow,'Major Heal');skill.checked=false;skill.fire('change');
assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).finish,94);
assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).finishMax,99);
assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).thresholds016,true);
assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).skills.major,false);
const might=getSetting(shadow,'Might of Heaven (Zaken)');
assert.equal(might.checked,false);
assert(shadow.getElementById('general').children.some(r=>r.children[0]?.textContent==='Might of Heaven (Zaken)'));
might.checked=true;might.fire('change');
assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).skills.mightOfHeaven,true);
const noblesse=getSetting(shadow,'Noblesse Blessing');
assert.equal(noblesse.checked,true);
noblesse.checked=false;noblesse.fire('change');
assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).skills.noblesse,false);
noblesse.checked=true;noblesse.fire('change');
const summon=getSetting(shadow,'Лечение саммонов');assert.equal(summon.checked,true);
summon.checked=false;summon.fire('change');assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).healSummons,false);
const follow=getSetting(shadow,'Следовать за танком или лидером'), alert=getSetting(shadow,'Сообщать об атаке на бишопа');
const oath=getSetting(shadow,'Возвращаться к месту обета вслед за танком или лидером');assert.equal(oath.checked,false);oath.checked=true;oath.fire('change');assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).oathReturn,true);
assert.equal(follow.checked,false);assert.equal(alert.checked,false);
follow.checked=true;follow.fire('change');alert.checked=true;alert.fire('change');
assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).followLeader,true);
assert.equal(JSON.parse(memory.get('bishop-helper-v01-settings')).attackAlert,true);
const tankInput=getSetting(shadow,'Ник основного танка');
tankInput.value='DRCrafter';tankInput.fire('input');
assert.equal(sandbox.__BishopHelperPanel.controller.tankName,'DRCrafter');
assert(!memory.get('bishop-helper-v01-settings').includes('DRCrafter'));
shadow.getElementById('toggle').fire('click');
assert.equal(sandbox.__BishopHelperPanel.controller.running,true);
assert.equal(sandbox.__BishopHelperPanel.controller.tankName,'DRCrafter');
shadow.getElementById('toggle').fire('click');
assert.equal(tankInput.value,'');
assert.equal(sandbox.__BishopHelperPanel.controller.tankName,'');
tankInput.value='OtherTank';tankInput.fire('input');
shadow.getElementById('toggle').fire('click');
assert.equal(sandbox.__BishopHelperPanel.controller.tankName,'OtherTank');
shadow.getElementById('openSettings').fire('click');shadow.getElementById('backMain').fire('click');assert.equal(sandbox.__BishopHelperPanel.controller.running,true);
shadow.getElementById('fold').fire('click');
assert.equal(shadow.getElementById('window').hidden,true);
assert.equal(sandbox.__BishopHelperPanel.controller.running,true);
shadow=mount();
assert.equal(getSetting(shadow,'Might of Heaven (Zaken)').checked,true);
assert.equal(shadow.getElementById('reference').open,false);
assert.equal(shadow.getElementById('healingSettings').open,false);
assert.equal(getSetting(shadow,'Окончание лечения (%)').value,94);
assert.equal(getSetting(shadow,'Окончание лечения (%)',true).value,99);
assert.equal(getSetting(shadow,'Major Heal').checked,false);
assert.equal(getSetting(shadow,'Greater Battle Heal: экстренный HP (%)').value,35);
assert.equal(getSetting(shadow,'Следовать за танком или лидером').checked,true);
assert.equal(getSetting(shadow,'Возвращаться к месту обета вслед за танком или лидером').checked,true);
assert.equal(getSetting(shadow,'Сообщать об атаке на бишопа').checked,true);
assert.equal(sandbox.__BishopHelperPanel.controller.running,false);
assert.equal(shadow.getElementById('toggle').textContent,'Включить');
assert.equal(getSetting(shadow,'Ник основного танка').value,'');
console.log('PASS separate settings view, main-screen collapsed diagnostics, static reference, navigation while running, saved settings and safe reload (DOM mock)');

const journal=sandbox.__BishopHelperPanel.controller.journal;
for(let i=1;i<=11;i++){journal.start(Core.DEFAULTS,1,false,false);journal.add('test',{i});journal.end('off');}
const diag=shadow.getElementById('diagnostics');diag.open=true;diag.fire('toggle');
const selector=shadow.getElementById('logSession');assert.equal(selector.children.length,10);assert.equal(selector.value,'11');
selector.value='2';shadow.getElementById('downloadLog').fire('click');
assert(downloaded);downloaded.text().then(text=>{const data=JSON.parse(text);assert.equal(data.events[1].i,2);assert.equal(data.sequence,2);console.log('PASS diagnostic history, selection and actual JSON download (DOM mock)');}).catch(e=>{console.error(e);process.exitCode=1;});
shadow.getElementById('clearLog').fire('click');assert.equal(selector.children.length,0);assert.equal(journal.list().length,0);

journal.start(Core.DEFAULTS,1,false,false);journal.end('off');
const savedSettings=memory.get('bishop-helper-v01-settings');
shadow.getElementById('openSettings').fire('click');
assert.match(shadow.html,/id="settingsView"[\s\S]*id="clearLogsSettings">Очистить логи/);
context.confirm=()=>false;shadow.getElementById('clearLogsSettings').fire('click');assert.equal(journal.list().length,1);
context.confirm=()=>true;shadow.getElementById('clearLogsSettings').fire('click');assert.equal(journal.list().length,0);
assert.equal(memory.get('bishop-helper-v01-settings'),savedSettings);
console.log('PASS settings clear logs with confirmation preserves preferences');
