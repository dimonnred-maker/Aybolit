/* Isolated extension UI. It never grants the game page access to extension APIs. */
(()=>{
  'use strict';
  const key='aybolitUpdateStatus';
  const version=chrome.runtime.getManifest().version;
  const download='https://github.com/dimonnred-maker/Aybolit/archive/refs/heads/main.zip';
  let last=null,busy=false,root=null,status=null,link=null,button=null;
  function render(){
    if(!status?.isConnected)return;
    link.hidden=true;
    button.disabled=busy;
    if(busy){status.textContent='Проверяем GitHub…';return;}
    if(!last||last.local!==version){status.textContent='Установлена '+version+' · проверка ещё не выполнена';return;}
    if(last.error){status.textContent='Версия '+version+' · не удалось проверить GitHub';return;}
    if(last.available){status.textContent='Доступна '+last.remote+' (установлена '+version+')';link.hidden=false;}
    else status.textContent='Версия '+version+' · новых обновлений нет';
  }
  async function check(){
    if(busy)return;
    busy=true;render();
    try{last=await chrome.runtime.sendMessage({type:'aybolit-check-update'});}
    catch{last={local:version,error:true};}
    finally{busy=false;render();}
  }
  function mount(){
    const next=document.getElementById('bishop-helper-v01')?.shadowRoot;
    if(!next||root===next||!next.getElementById('body'))return;
    root=next;
    const section=document.createElement('details');
    const summary=document.createElement('summary');summary.textContent='Обновления';
    status=document.createElement('div');status.className='quiet';status.style.margin='7px 0';
    button=document.createElement('button');button.className='reset';button.type='button';button.textContent='Проверить обновления';
    link=document.createElement('a');link.textContent='Скачать новую версию (ZIP)';link.href=download;link.target='_blank';link.rel='noopener noreferrer';link.style.cssText='display:block;color:#9ed7ff;margin-top:8px';link.hidden=true;
    // The existing panel uses display rules; hidden must take priority.
    link.style.setProperty('display','block'); 
    const css=document.createElement('style');css.textContent='[data-aybolit-update] a[hidden]{display:none!important}';
    section.dataset.aybolitUpdate='';section.append(summary,status,button,link,css);
    next.getElementById('body').append(section);
    button.addEventListener('click',check);
    render();
  }
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes[key]){last=changes[key].newValue;render();}});
  chrome.storage.local.get(key).then(r=>{last=r[key];render();if(!last||last.local!==version||Date.now()-last.checkedAt>3600000)check();}).catch(()=>{});
  mount();
  // MAIN and isolated content scripts need not run in a fixed order.
  const observer=new MutationObserver(mount);observer.observe(document.body,{childList:true});
})();
