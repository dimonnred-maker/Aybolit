/* Aybolit v0.1 — local in-game control panel. */
(() => {
  'use strict';
  const C=window.__BishopHelperCore, Client=window.__BishopHelperClient;
  if(!C||!Client||!document.body)return;
  const OLD=window.__BishopHelperPanel;
  if(OLD?.dispose)OLD.dispose();
  const KEY='bishop-helper-v01-settings';
  let settings;
  try {
    const raw=JSON.parse(localStorage.getItem(KEY)||'{}')||{};
    if(raw.thresholds016!==true){
      // Only the five agreed ranges are migrated; all other preferences survive.
      const ranges=Object.fromEntries(C.RANGE_KEYS.filter(k=>k!=='restoreDeficit').flatMap(k=>[[k,C.DEFAULTS[k]],[k+'Max',C.DEFAULTS[k+'Max']]]));
      settings=C.config({...raw,...ranges});
      try{localStorage.setItem(KEY,JSON.stringify({...settings,thresholds014:true,thresholds016:true}));}catch{}
    }else settings=C.config(raw);
  } catch {settings=C.config();}
  const controller=new Client.Controller(new Client.Adapter(),settings);
  const host=document.createElement('div');host.id='bishop-helper-v01';
  Object.assign(host.style,{position:'fixed',top:'78px',right:'18px',zIndex:'2147483600',width:'max-content',maxWidth:'calc(100vw - 8px)'});
  document.body.appendChild(host);
  const shadow=host.attachShadow({mode:'open'});
  shadow.innerHTML=`<style>
    :host{font:13px/1.35 system-ui,Arial,sans-serif;color:#e8ede8;box-sizing:border-box;pointer-events:auto;color-scheme:dark;display:block}
    *{box-sizing:border-box} button,input{font:inherit} button{cursor:pointer;color:inherit} button:disabled{opacity:.45;cursor:default}
    .panel{width:180px;min-width:min(152px,calc(100vw - 12px));max-width:min(188px,calc(100vw - 12px));min-height:140px;max-height:calc(100vh - 26px);background:#121917f5;border:1px solid #385347;border-radius:12px;box-shadow:0 12px 35px #0009;overflow:hidden;resize:both;display:flex;flex-direction:column}.panel[hidden],.mini[hidden]{display:none!important}.mini{display:flex;align-items:center;gap:7px;padding:8px 11px;background:#1a2821;border:1px solid #496651;border-radius:8px;box-shadow:0 4px 16px #0008;font-weight:700;touch-action:none}.mini.on{border-color:#71d99c;color:#71d99c}.req{color:#ff7777;font-size:12px;margin:8px 0 0;font-weight:650}.spell-name{color:#9ed7ff}.resource-name{color:#f3cf70}.reference{font-size:12px;line-height:1.55}.reference p{margin:8px 0 0}.reference ul{margin:3px 0 0;padding-left:17px}
    .head{padding:8px;display:flex;align-items:center;gap:6px;background:#1a2821;cursor:move;user-select:none;touch-action:none}
    .mark{display:grid;place-items:center;width:24px;height:24px;flex:none;border-radius:6px;background:#71d99c;color:#14251c;font-size:23px;font-weight:800;line-height:1}
    .brand{font-weight:750;font-size:15px;letter-spacing:.015em}.sub{color:#93b5a2;font-size:10px}.head button{margin-left:auto;background:#24372c;border:1px solid #3c5547;border-radius:6px;padding:3px 6px;flex:none}
    .body{padding:8px;overflow-wrap:anywhere;overflow:auto;scrollbar-width:thin}.body[hidden],.view[hidden]{display:none}.nav{width:100%;margin-top:10px;padding:7px 8px;text-align:left;background:#223229;border:1px solid #43584a;border-radius:6px;font-weight:650}.settings-reset{margin-top:12px;width:100%}
    .status{display:flex;gap:7px;align-items:center;color:#c3d6c9;font-size:12px;min-height:20px;overflow-wrap:anywhere}.dot{width:8px;height:8px;border-radius:50%;background:#7b8981;flex:none}.dot.on{background:#68db93;box-shadow:0 0 7px #68db9366}
    .actions{display:flex;margin:9px 0}.actions button{width:100%}.actions button{border-radius:7px;padding:8px 6px;font-weight:750;border:1px solid #51685b;background:#2c3b32}.actions .start{background:#70d69b;border-color:#70d69b;color:#10271b}.actions .stop{background:#a54141;border-color:#b85757;color:#fff}
    .quiet{color:#9eaea3;font-size:11px}
    details{border-top:1px solid #324339;margin-top:10px;padding-top:8px}summary{cursor:pointer;color:#cce0d1;font-weight:650;user-select:none}.settings{padding-top:7px;display:grid;gap:6px}.setting{display:flex;justify-content:space-between;align-items:center;gap:7px;min-height:25px;font-size:11px}.setting input[type=number]{width:48px;min-width:0;flex:none;border:1px solid #486052;background:#1a251e;color:#eef6ee;border-radius:4px;padding:4px;text-align:right}.setting input[type=checkbox]{accent-color:#70d69b;width:15px;height:15px;margin:0;flex:none}.setting small{color:#9aac9f}.setting .label{flex:1;min-width:0;overflow-wrap:anywhere}.setting.range{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:4px;justify-items:stretch}.setting.range .label{grid-column:1/-1}.setting.range input[type=number]{width:100%;text-align:center}.setting.range .quiet{text-align:center}.setting.tank{display:grid;grid-template-columns:minmax(0,1fr);gap:4px}.setting.tank input{width:100%;min-width:0;border:1px solid #486052;background:#1a251e;color:#eef6ee;border-radius:4px;padding:4px}.settings{grid-template-columns:minmax(0,1fr)}.reset{max-width:100%;white-space:normal;overflow-wrap:anywhere;font-size:11px;background:#223229;border:1px solid #43584a;border-radius:5px;padding:6px}.log-select{width:100%;min-width:0;margin:6px 0;padding:4px;background:#1a251e;color:#eef6ee;border:1px solid #486052;border-radius:4px;font-size:11px}.foot{font-size:10px;color:#9bad9f;margin-top:8px}.check{display:flex;align-items:center;gap:6px;font-size:11px;color:#b8c9bc}.check input{accent-color:#70d69b;margin:0;flex:none}.warning{color:#e3ba76}
    </style><button class="mini" id="mini" hidden title="Развернуть Aybolit">✚ AYBOLIT <span id="miniStatus">ВЫКЛ</span></button><div class="panel" id="window"><header class="head"><span class="mark">+</span><div><div class="brand">Aybolit</div><div class="sub">v0.1.37 · L2W</div></div><button id="fold" title="Свернуть в кнопку; лечение продолжится" aria-label="Свернуть">×</button></header>
    <div class="body" id="body"><div class="status"><span class="dot" id="dot"></span><span id="status">Ожидаем клиент</span></div>
    <div class="actions"><button class="start" id="toggle">Включить</button></div>
    <div class="warning quiet" id="shotWarning" style="margin-top:5px" hidden></div>
    <div class="view" id="mainView"><details id="reference"><summary>Необходимые требования</summary><div class="reference">
    <p class="spell-name"><strong>Заклинания</strong></p><ul class="spell-name" id="skills"></ul>
    <p class="resource-name"><strong>Ресурсы</strong></p><ul class="resource-name"><li>Превосходное зелье маны</li><li>Spirit Ore</li><li>Blessed Spiritshot</li><li>Einhasad's Holy Water</li></ul>
    <div class="req">Мин. уровень: 40 · навыки по мере изучения</div>
    </div></details>
    <details id="diagnostics"><summary>Диагностика</summary><div id="diagnosticSettings" class="settings"></div><label class="quiet" for="logSession">Последние 10 сессий (+ текущая)</label><select class="log-select" id="logSession" aria-label="Выбрать сессию диагностики"></select><button class="reset" id="downloadLog">Скачать JSON сессии</button> <button class="reset" id="clearLog">Очистить логи</button><div class="quiet" id="logStatus"></div></details>
    <button class="nav" id="openSettings">Настройки</button></div>
    <div class="view" id="settingsView" hidden>
      <button class="nav" id="backMain">← Назад</button>
      <details id="healingSettings"><summary>Лечение</summary><div id="settings" class="settings"></div></details>
      <details id="generalSettings"><summary>Общие настройки</summary>
        <div id="general" class="settings"><label class="check"><input type="checkbox" id="dry">Тест без игровых команд</label></div>
      </details>
      <button class="reset settings-reset" id="clearLogsSettings">Очистить логи</button>
      <button class="reset settings-reset" id="reset">Вернуть стандартные настройки</button>
    </div>
    <div class="foot warning" id="visibility" hidden></div></div></div>`;
  const $=id=>shadow.getElementById(id);
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e;};
  for(const d of Object.values(C.SKILLS))$('skills').append(el('li','',d.name));
  function render(){
    const s=controller.peek();
    if($('diagnostics').open)refreshLogs();
    $('status').textContent=controller.running?controller.status:s?(controller.status==='Остановлен'?'Готов к запуску':controller.status):'Ожидаем игровой клиент';
    $('dot').classList.toggle('on',controller.running);$('toggle').disabled=!controller.running&&(!s||!C.alive(s.self));$('toggle').textContent=controller.running?'Выключить':'Включить';$('toggle').className=controller.running?'stop':'start';$('toggle').setAttribute('aria-pressed',String(controller.running));$('mini').classList.toggle('on',controller.running);$('miniStatus').textContent=controller.running?(controller.dry?'ТЕСТ':'ВКЛ'):'ВЫКЛ';$('dry').disabled=controller.running;
    // Vital signs, resources and cast state are still read by the controller;
    // only actionable warnings are rendered, not a second copy of the game UI.
    const shotWarning=controller.running&&!controller.dry&&s&&s.shots?.state!=='active'&&(s.shots?.state!=='inactive'||controller.shotRequests.has(s.shots.itemId));
    $('shotWarning').hidden=!shotWarning;
    $('shotWarning').textContent=shotWarning?Client.shotStatus(s.shots):'';
    if(tankInput.value!==controller.tankName)tankInput.value=controller.tankName;
    tankInfo.textContent=Client.tankStatus(Client.resolveMainTank(s?.tankRoster,controller.tankName));
    $('visibility').hidden=!document.hidden||!controller.running;
    $('visibility').textContent=document.hidden?'Фоновая вкладка: браузер может замедлять таймеры.':'';
  }
  function persist(){try{localStorage.setItem(KEY,JSON.stringify({...settings,thresholds014:true,thresholds016:true}));}catch{/* preferences are optional */}}
  const ranges=[['start','Major Heal: начало (%)'],['finish','Окончание лечения (%)'],['emergency','Greater Battle Heal: экстренный HP (%)'],['groupStart','Major Group Heal: начало (%)'],['potionMp','Зелье при MP ≤ (%)'],['restoreDeficit','Restore Life: дефицит HP (%)']];
  const fields=[['groupMin','Major Group Heal: мин. раненых',2,9],
    ['balanceCritical','Balance Life: крит. HP (%)',1,100],['balanceSafe','Balance Life: безопасный HP (%)',1,100],['beneCritical','Benediction: крит. HP (%)',1,100],
    ['singleRange','Радиус одиночных хилов',1,600],['groupRange','Радиус массовых хилов',1,740]];
  function apply(next){settings=C.config(next);controller.setConfig(settings);persist();syncFields();}
  const controls=[];
  for(const [k,label] of ranges){
    const row=el('div','setting range');row.append(el('span','label',label));
    for(const [i,key] of [[0,k],[1,k+'Max']]){
      if(i)row.append(el('span','quiet','–'));
      const input=el('input');input.type='number';input.min=k==='restoreDeficit'?30:1;input.max=k==='restoreDeficit'?99:k==='emergency'?40:100;input.step=1;
      input.setAttribute('aria-label',label+(i?' максимум':' минимум'));
      row.append(input);controls.push({k:key,input,kind:'number'});
      input.addEventListener('change',()=>apply({...settings,[key]:input.value}));
    }
    $(k==='potionMp'?'general':'settings').append(row);
  }
  for(const [k,label,min,max] of fields){const row=el('label','setting');row.append(el('span','label',label));const input=el('input');input.type='number';input.min=min;input.max=max;input.step=1;row.append(input);$('settings').append(row);controls.push({k,input,kind:'number'});input.addEventListener('change',()=>apply({...settings,[k]:input.value}));}
  for(const [k,d] of Object.entries(C.SKILLS)){const row=el('label','setting');row.append(el('span','label',k==='mightOfHeaven'?'Might of Heaven (Zaken)':d.name));const input=el('input');input.type='checkbox';row.append(input);$(['cleanse','purify','prayer','celestial','manaBurn','mightOfHeaven','resurrection','massResurrection','noblesse'].includes(k)?'general':'settings').append(row);controls.push({k,input,kind:'skill'});input.addEventListener('change',()=>apply({...settings,skills:{...settings.skills,[k]:input.checked}}));}
  const potionRow=el('label','setting');potionRow.append(el('span','label','Автоматическое зелье маны'));const potion=el('input');potion.type='checkbox';potionRow.append(potion);$('general').append(potionRow);controls.push({k:'potion',input:potion,kind:'flag'});potion.addEventListener('change',()=>apply({...settings,potion:potion.checked}));
  for(const [k,label] of [['healSummons','Лечение саммонов'],['followLeader','Следовать за танком или лидером'],['attackAlert','Сообщать об атаке на бишопа'],['resourceAlert','Сообщать о нехватке ресурсов'],['oathReturn','Возвращаться к месту обета вслед за танком или лидером']]){
    const row=el('label','setting');row.append(el('span','label',label));const input=el('input');input.type='checkbox';row.append(input);
    $('general').append(row);controls.push({k,input,kind:'flag'});input.addEventListener('change',()=>apply({...settings,[k]:input.checked}));
  }
  const tankRow=el('label','setting tank');tankRow.append(el('span','label','Ник основного танка'));
  const tankInput=el('input');tankInput.type='text';tankInput.maxLength=64;tankInput.placeholder='Или номер в чате';tankInput.autocomplete='off';tankInput.setAttribute('aria-label','Ник основного танка');
  tankRow.append(tankInput);$('general').append(tankRow);
  const tankInfo=el('div','quiet');$('general').append(tankInfo);
  tankInput.addEventListener('input',()=>{controller.setTankName(tankInput.value);render();});
  const logRow=el('label','setting');logRow.append(el('span','label','Сохранять диагностический лог'));
  const logCheck=el('input');logCheck.type='checkbox';logRow.append(logCheck);$('diagnosticSettings').append(logRow);
  controls.push({k:'diagnosticLog',input:logCheck,kind:'flag'});logCheck.addEventListener('change',()=>apply({...settings,diagnosticLog:logCheck.checked}));
  let logRevision=-1,logLatest=null,logEntries=[];
  function refreshLogs(force=false){
    const journal=controller.journal;if(!journal)return;
    if(force||logRevision!==journal.revision){
      const selector=$('logSession'),selected=selector.value,previousLatest=logLatest;
      logEntries=journal.list();logLatest=logEntries[0]?.id??null;logRevision=journal.revision;
      selector.replaceChildren();
      for(const meta of logEntries){
        const stamp=new Date(meta.startedAt).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
        const option=el('option','',stamp+(meta.recording?' · запись':meta.partial?' · неполная':!meta.endedAt?' · прервана':''));
        option.value=meta.id;option.title=meta.startedAt;selector.append(option);
      }
      selector.value=selected!==previousLatest&&logEntries.some(x=>x.id===selected)?selected:logLatest??'';
      selector.disabled=!logEntries.length;$('downloadLog').disabled=!logEntries.length;$('clearLog').disabled=!logEntries.length;$('clearLogsSettings').disabled=!logEntries.length;
    }
    $('logStatus').textContent=journal.storageError||logEntries.some(x=>x.storageError)?((journal.storageErrorReason==='quota'||logEntries.some(x=>x.storageErrorReason==='quota'))?'Лимит хранилища исчерпан. ':'Хранилище недоступно. ')+'Часть архива только в памяти. Скачайте до перезагрузки.':`Сохранено: ${logEntries.filter(x=>!x.recording).length} из 10${logEntries.some(x=>x.recording)?" · запись":""}`;
  }
  $('diagnostics').addEventListener('toggle',()=>{if($('diagnostics').open)refreshLogs(true);});
  $('downloadLog').addEventListener('click',()=>{
    refreshLogs();const data=controller.journal.export($('logSession').value||undefined);if(!data){$('logStatus').textContent='Нет записанной сессии';return;}
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=el('a');a.href=url;a.download='Aybolit-session-'+data.startedAt.replace(/[:.]/g,'-')+(data.sequence?'-'+data.sequence:'')+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  function clearLogs(){
    if(!window.confirm('Удалить все сохранённые диагностические сессии?'))return;
    controller.journal.clear();
    if(controller.running&&settings.diagnosticLog)controller.journal.start(settings,controller.character,controller.dry,true);
    refreshLogs(true);
  }
  $('clearLog').addEventListener('click',clearLogs);
  $('clearLogsSettings').addEventListener('click',clearLogs);
  const flushJournal=()=>{if(controller.journal?.active)controller.journal.end('pagehide');};
  window.addEventListener('pagehide',flushJournal);
  function syncFields(){for(const {k,input,kind} of controls){if(kind==='number')input.value=settings[k];else input.checked=kind==='skill'?settings.skills[k]:settings[k];}}
  function showSettings(open){
    $('mainView').hidden=open;$('settingsView').hidden=!open;
    $('healingSettings').open=false;$('generalSettings').open=false;$('diagnostics').open=false;
    if(open){$('reference').open=false;refreshLogs(true);}
  }
  $('openSettings').addEventListener('click',()=>showSettings(true));
  $('backMain').addEventListener('click',()=>showSettings(false));
  for(const [id,other] of [['healingSettings','generalSettings'],['generalSettings','healingSettings']])
    $(id).addEventListener('toggle',()=>{if($(id).open)$(other).open=false;});
  syncFields();$('reset').addEventListener('click',()=>{controller.setTankName('');apply(C.DEFAULTS);render();});$('toggle').addEventListener('click',()=>{if(controller.running)controller.stop();else controller.start($('dry').checked);render();});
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
  const dispose=()=>{clearInterval(uiTimer);sizeObserver.disconnect();window.removeEventListener('resize',clampWindow);window.removeEventListener('pagehide',flushJournal);controller.stop();host.remove();delete window.__BishopHelperPanel;};
  window.__BishopHelperPanel={dispose,controller};
  render();
})();
