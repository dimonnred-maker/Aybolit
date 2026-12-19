/* Aybolit v0.1 — local in-game control panel. */
(() => {
  'use strict';
  const C=window.__BishopHelperCore, Client=window.__BishopHelperClient;
  if(!C||!Client||!document.body)return;
  const OLD=window.__BishopHelperPanel;
  if(OLD?.dispose)OLD.dispose();
  const KEY='bishop-helper-v01-settings';
  let settings;
  try { settings=C.config(JSON.parse(localStorage.getItem(KEY)||'{}')); } catch {settings=C.config();}
  const controller=new Client.Controller(new Client.Adapter(),settings);
  const host=document.createElement('div');host.id='bishop-helper-v01';
  Object.assign(host.style,{position:'fixed',top:'78px',right:'18px',zIndex:'2147483600',width:'max-content',maxWidth:'calc(100vw - 8px)'});
  document.body.appendChild(host);
  const shadow=host.attachShadow({mode:'open'});
  shadow.innerHTML=`<style>
    :host{font:13px/1.35 system-ui,Arial,sans-serif;color:#e8ede8;box-sizing:border-box;pointer-events:auto;color-scheme:dark;display:block}
    *{box-sizing:border-box} button,input{font:inherit} button{cursor:pointer;color:inherit} button:disabled{opacity:.45;cursor:default}
    .panel{width:340px;min-width:260px;max-width:calc(100vw - 12px);min-height:180px;max-height:calc(100vh - 26px);background:#121917f5;border:1px solid #385347;border-radius:12px;box-shadow:0 12px 35px #0009;overflow:hidden;resize:both;display:flex;flex-direction:column}.panel[hidden],.mini[hidden]{display:none!important}.mini{display:flex;align-items:center;gap:7px;padding:8px 11px;background:#1a2821;border:1px solid #496651;border-radius:8px;box-shadow:0 4px 16px #0008;font-weight:700;touch-action:none}.mini.on{border-color:#71d99c;color:#71d99c}.req{color:#ff7777;font-size:11px;margin-top:8px;font-weight:650}.learn{color:#ff7777;font-size:10px;white-space:nowrap;margin-left:5px}.spell-name,.spell-summary{color:#9ed7ff!important}.resource-summary,.resource-name{color:#f3cf70!important}
    .head{padding:10px 12px;display:flex;align-items:center;gap:8px;background:#1a2821;cursor:move;user-select:none;touch-action:none}
    .mark{display:grid;place-items:center;width:30px;height:30px;border-radius:7px;background:#71d99c;color:#14251c;font-size:23px;font-weight:800;line-height:1}
    .brand{font-weight:750;font-size:15px;letter-spacing:.015em}.sub{color:#93b5a2;font-size:10px}.head button{margin-left:auto;background:#24372c;border:1px solid #3c5547;border-radius:6px;padding:3px 8px}
    .body{padding:11px 12px;overflow:auto;scrollbar-width:thin}.body[hidden]{display:none}
    .status{display:flex;gap:7px;align-items:center;color:#c3d6c9;font-size:12px;min-height:20px;overflow-wrap:anywhere}.dot{width:8px;height:8px;border-radius:50%;background:#7b8981;flex:none}.dot.on{background:#68db93;box-shadow:0 0 7px #68db9366}
    .actions{display:flex;margin:9px 0}.actions button{width:100%}.actions button{border-radius:7px;padding:8px 6px;font-weight:750;border:1px solid #51685b;background:#2c3b32}.actions .start{background:#70d69b;border-color:#70d69b;color:#10271b}.actions .stop{background:#a54141;border-color:#b85757;color:#fff}
    .row{display:flex;justify-content:space-between;align-items:center;gap:6px}.quiet{color:#9eaea3;font-size:11px}.section{border-top:1px solid #324339;margin-top:10px;padding-top:9px}.section-title{font-size:11px;font-weight:650;color:#a8c1b1;letter-spacing:.055em;text-transform:uppercase;margin-bottom:7px}
    .member{margin:0 0 7px}.member:last-child{margin-bottom:0}.name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:155px;font-weight:650}.dist{font-size:10px;color:#a2b3aa}.num{font-variant-numeric:tabular-nums;font-size:11px;white-space:nowrap}
    .bar{height:6px;background:#29342e;overflow:hidden;border-radius:3px;margin-top:3px}.fill{height:100%;border-radius:3px;background:#64bd83}.fill.mp{background:#6f9edb}.fill.low{background:#db6767}.fill.mid{background:#d9aa55}
    .resources{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin-top:8px}.resource{padding:6px;background:#1d2a23;border-radius:6px;min-width:0}.resource div{font-size:10px;color:#a8b8ad;white-space:nowrap}.resource strong{font-size:14px;font-variant-numeric:tabular-nums}
    .skills{display:grid;grid-template-columns:1fr;gap:3px}.skill{font-size:11px;border-bottom:1px solid #28352d;padding:2px 0}.skill:last-child{border:0}.ready{color:#71d99c}.cool{color:#e4b46a}.off{color:#8f9b93}
    details{border-top:1px solid #324339;margin-top:10px;padding-top:8px}summary{cursor:pointer;color:#cce0d1;font-weight:650;user-select:none}.settings{padding-top:7px;display:grid;gap:6px}.setting{display:flex;justify-content:space-between;align-items:center;gap:7px;min-height:25px;font-size:11px}.setting input[type=number]{width:60px;border:1px solid #486052;background:#1a251e;color:#eef6ee;border-radius:4px;padding:4px;text-align:right}.setting input[type=checkbox]{accent-color:#70d69b;width:15px;height:15px;margin:0}.setting small{color:#9aac9f}.setting .label{flex:1}.reset{font-size:11px;background:#223229;border:1px solid #43584a;border-radius:5px;padding:6px}.log{font:10px/1.5 ui-monospace,Consolas,monospace;color:#acbfb0;max-height:130px;overflow:auto;margin-top:6px;overflow-wrap:anywhere}.log div{border-bottom:1px solid #26342c;padding:3px 0}.foot{font-size:10px;color:#9bad9f;margin-top:8px}.check{display:flex;align-items:center;gap:6px;font-size:11px;color:#b8c9bc}.check input{accent-color:#70d69b;margin:0}.warning{color:#e3ba76}
    </style><button class="mini" id="mini" hidden title="Развернуть Aybolit">✚ AYBOLIT <span id="miniStatus">ВЫКЛ</span></button><div class="panel" id="window"><header class="head"><span class="mark">+</span><div><div class="brand">Aybolit</div><div class="sub">v0.1.1 · L2W</div></div><button id="fold" title="Свернуть в кнопку; лечение продолжится" aria-label="Свернуть">×</button></header>
    <div class="body" id="body"><div class="status"><span class="dot" id="dot"></span><span id="status">Ожидаем клиент</span></div>
    <div class="actions"><button class="start" id="toggle">Включить</button></div>
    <label class="check"><input type="checkbox" id="dry">Тест без применения скиллов и зелий</label>
    <div class="section"><div class="section-title">Группа <span id="numMembers"></span></div><div id="party"></div></div>
    <div class="section"><div class="row"><span class="section-title" style="margin-bottom:0">Мана бишопа</span><span class="num" id="mp"></span></div><div class="bar"><div class="fill mp" id="mpbar" style="width:0%"></div></div>
    <div class="quiet" id="potioncd" style="margin-top:5px"></div><div class="warning quiet" id="shotWarning" style="margin-top:5px" hidden></div></div>
    <details><summary class="spell-summary">Используемые заклинания</summary><div class="skills" id="skills" style="margin-top:7px"></div></details>
    <details><summary class="resource-summary">Ресурсы для работы</summary><div class="resources"><div class="resource"><div class="resource-name">Зелья MP</div><strong id="pot">—</strong></div><div class="resource"><div class="resource-name">Spirit Ore</div><strong id="ore">—</strong></div><div class="resource"><div class="resource-name">Blessed Spiritshot <span id="shotGrade"></span></div><strong id="shots">—</strong></div></div><div id="shotStatus" class="quiet" style="margin-top:5px"></div><div class="quiet" style="margin-top:6px">Major Heal: 1 Ore · Group Heal: 4 Ore</div></details><div class="req" id="req">Мин. уровень: 40 · полный набор: 76</div>
    <details><summary>Настройки лечения</summary><div id="settings" class="settings"></div><button class="reset" id="reset">Вернуть стандартные настройки</button></details>
    <details><summary>Журнал действий</summary><div class="log" id="log"></div></details><div class="foot" id="visibility"></div></div></div>`;
  const $=id=>shadow.getElementById(id);
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e;};
  const memberNodes=new Map(), skillNodes=new Map();
  const learnAt={major:56,battle:40,restore:44,group:58,balance:76,bene:66};
  for(const [k,d] of Object.entries(C.SKILLS)){
    const line=el('div','row skill');const text=el('span','spell-name',d.name), req=el('span','learn',learnAt[k]+'+'), state=el('span','off','—');text.append(req);line.append(text,state);$('skills').append(line);skillNodes.set(k,state);
  }
  function updateParty(s){
    const group=s?.group??[];const ids=new Set(group.map(p=>p.id));
    for(const [id,n] of memberNodes)if(!ids.has(id)){n.row.remove();memberNodes.delete(id);}
    for(const p of group){
      let n=memberNodes.get(p.id);
      if(!n){const row=el('div','member');const line=el('div','row');const name=el('span','name');const amount=el('span','num');const dist=el('span','dist');const bar=el('div','bar');const fill=el('div','fill');line.append(name,amount);bar.append(fill);row.append(line,bar,dist);$('party').append(row);n={row,name,amount,fill,dist};memberNodes.set(p.id,n);}
      const hp=C.pct(p.hp,p.maxHp);n.name.textContent=(p.self?'✚ ':'')+p.name;n.amount.textContent=`${Math.round(hp)}% · ${p.hp}/${p.maxHp}`;
      n.fill.style.width=Math.max(0,Math.min(100,hp))+'%';n.fill.className='fill'+(hp<settings.emergency?' low':hp<settings.start?' mid':'');
      n.dist.textContent=p.dead?'Погиб':p.self?'Бишоп':p.distance===null?'Нет координат':`${Math.round(p.distance)} ед.${p.distance>settings.groupRange?' · вне радиуса':''}${controller.active.has(p.id)?' · долечивание':''}`;
    }
    $('numMembers').textContent=group.length?`· ${group.length}`:'';
    if(!group.length)$('party').textContent='Нет данных группы';else for(const child of [...$('party').childNodes])if(child.nodeType===3)child.remove();
  }
  function cd(ms){if(ms===null||ms===undefined)return '—';if(ms<=0)return 'Готов';return ms>=60000?`${Math.floor(Math.ceil(ms/1000)/60)}:${String(Math.ceil(ms/1000)%60).padStart(2,'0')}`:`${(ms/1000).toFixed(1)} с`;}
  let lastLogs='';
  function render(){
    const s=controller.peek();
    $('status').textContent=controller.running?controller.status:s?(controller.status==='Остановлен'?'Готов к запуску':controller.status):'Ожидаем игровой клиент';
    $('dot').classList.toggle('on',controller.running);$('toggle').disabled=!controller.running&&(!s||!C.alive(s.self));$('toggle').textContent=controller.running?'Выключить':'Включить';$('toggle').className=controller.running?'stop':'start';$('toggle').setAttribute('aria-pressed',String(controller.running));$('mini').classList.toggle('on',controller.running);$('miniStatus').textContent=controller.running?(controller.dry?'ТЕСТ':'ВКЛ'):'ВЫКЛ';$('dry').disabled=controller.running;
    updateParty(s);
    $('mp').textContent=s?`${Math.round(C.pct(s.self.mp,s.self.maxMp))}% · ${s.self.mp}/${s.self.maxMp}`:'—';$('mpbar').style.width=s?C.pct(s.self.mp,s.self.maxMp)+'%':'0%';
    $('pot').textContent=s?.potions??'—';$('ore').textContent=s?.ore??'—';$('req').textContent='Мин. уровень: 40 · полный набор: 76'+(Number.isFinite(s?.self.level)?` · текущий: ${s.self.level}`:'');
    $('shotGrade').textContent=s?.shots?.grade??'';
    $('shots').textContent=s?.shots?.count??'—';
    $('shotStatus').textContent=s?Client.shotStatus(s.shots):'';
    $('shotStatus').className=s?.shots?.state==='active'?'ready quiet':'warning quiet';
    $('shotWarning').hidden=!s||s.shots?.state==='active';
    $('shotWarning').textContent=s?Client.shotStatus(s.shots):'';
    $('potioncd').textContent=s?`Зелье: ${cd(s.potionCooldown)} · Каст: ${s.cast>0?(s.cast/1000).toFixed(2)+' с':'свободен'}`:'';
    for(const [k,state] of skillNodes){const d=s?.skills[k];const enabled=settings.skills[k];state.textContent=!enabled?'Выключен':!d?.level?'Не изучен':cd(d.cooldown);state.className=!enabled||!d?.level?'off':d.ready?'ready':'cool';}
    $('visibility').textContent=document.hidden?'Фоновая вкладка: браузер может замедлять таймеры.':'Старт вручную после каждой загрузки страницы.';
    const signature=JSON.stringify(controller.logs);if(signature!==lastLogs){lastLogs=signature;$('log').replaceChildren(...controller.logs.map(l=>el('div','',l.time+' · '+l.line)));}
  }
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(settings));}catch{/* preferences are optional */}}
  const fields=[['start','Major Heal: начало (%)',1,100],['finish','Окончание лечения (%)',1,100],['emergency','Battle Heal: крит. HP (%)',1,100],
    ['restoreDeficit','Restore Life: дефицит HP (%)',30,99],['groupStart','Group Heal: начало (%)',1,100],['groupMin','Group Heal: мин. раненых',2,9],
    ['balanceCritical','Balance Life: крит. HP (%)',1,100],['balanceSafe','Balance Life: безопасный HP (%)',1,100],['beneCritical','Benediction: крит. HP (%)',1,100],['potionMp','Зелье при MP ≤ (%)',1,100],
    ['singleRange','Радиус одиночных хилов',1,600],['groupRange','Радиус массовых хилов',1,740]];
  function apply(next){settings=C.config(next);controller.setConfig(settings);persist();syncFields();}
  const controls=[];
  for(const [k,label,min,max] of fields){const row=el('label','setting');row.append(el('span','label',label));const input=el('input');input.type='number';input.min=min;input.max=max;input.step=1;row.append(input);$('settings').append(row);controls.push({k,input,kind:'number'});input.addEventListener('change',()=>apply({...settings,[k]:input.value}));}
  for(const [k,d] of Object.entries(C.SKILLS)){const row=el('label','setting');row.append(el('span','label',d.name));const input=el('input');input.type='checkbox';row.append(input);$('settings').append(row);controls.push({k,input,kind:'skill'});input.addEventListener('change',()=>apply({...settings,skills:{...settings.skills,[k]:input.checked}}));}
  const potionRow=el('label','setting');potionRow.append(el('span','label','Автоматическое зелье маны'));const potion=el('input');potion.type='checkbox';potionRow.append(potion);$('settings').append(potionRow);controls.push({k:'potion',input:potion,kind:'flag'});potion.addEventListener('change',()=>apply({...settings,potion:potion.checked}));
  function syncFields(){for(const {k,input,kind} of controls){if(kind==='number')input.value=settings[k];else input.checked=kind==='skill'?settings.skills[k]:settings[k];}}
  syncFields();$('reset').addEventListener('click',()=>apply(C.DEFAULTS));$('toggle').addEventListener('click',()=>{if(controller.running)controller.stop();else controller.start($('dry').checked);render();});
  $('fold').addEventListener('click',()=>{$('window').hidden=true;$('mini').hidden=false;});let miniDragged=false;$('mini').addEventListener('click',()=>{if(miniDragged){miniDragged=false;return;}$('mini').hidden=true;$('window').hidden=false;clampWindow();});
  function clampWindow(){const r=host.getBoundingClientRect();if(r.right>innerWidth||r.bottom>innerHeight){host.style.right='auto';host.style.left=Math.max(0,Math.min(innerWidth-host.offsetWidth,r.left))+'px';host.style.top=Math.max(0,Math.min(innerHeight-40,r.top))+'px';}}
  window.addEventListener('resize',clampWindow);const sizeObserver=new ResizeObserver(()=>{if(!$('window').hidden)clampWindow();});sizeObserver.observe($('window'));
  // The panel is movable and does not forward UI keyboard/pointer events to the game.
  const header=shadow.querySelector('.head');let drag=null;
  header.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;const r=host.getBoundingClientRect();drag={dx:e.clientX-r.left,dy:e.clientY-r.top};header.setPointerCapture(e.pointerId);e.preventDefault();});
  header.addEventListener('pointermove',e=>{if(!drag)return;host.style.right='auto';host.style.left=Math.max(0,Math.min(innerWidth-host.offsetWidth,e.clientX-drag.dx))+'px';host.style.top=Math.max(0,Math.min(innerHeight-40,e.clientY-drag.dy))+'px';});
  header.addEventListener('pointerup',()=>drag=null);header.addEventListener('pointercancel',()=>drag=null);
  const mini=$('mini');let miniDrag=null;mini.addEventListener('pointerdown',e=>{miniDragged=false;const r=host.getBoundingClientRect();miniDrag={x:e.clientX,y:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top};mini.setPointerCapture(e.pointerId);});mini.addEventListener('pointermove',e=>{if(!miniDrag)return;if(Math.hypot(e.clientX-miniDrag.x,e.clientY-miniDrag.y)<4&&!miniDragged)return;miniDragged=true;host.style.right='auto';host.style.left=Math.max(0,Math.min(innerWidth-host.offsetWidth,e.clientX-miniDrag.dx))+'px';host.style.top=Math.max(0,Math.min(innerHeight-40,e.clientY-miniDrag.dy))+'px';});mini.addEventListener('pointerup',()=>miniDrag=null);mini.addEventListener('pointercancel',()=>miniDrag=null);
  for(const event of ['keydown','keyup','keypress','mousedown','mouseup','click','dblclick','pointerdown','pointerup','wheel','contextmenu'])shadow.addEventListener(event,e=>e.stopPropagation());
  const uiTimer=setInterval(render,250);
  const dispose=()=>{clearInterval(uiTimer);sizeObserver.disconnect();window.removeEventListener('resize',clampWindow);controller.stop();host.remove();delete window.__BishopHelperPanel;};
  window.__BishopHelperPanel={dispose,controller};
  render();
})();
