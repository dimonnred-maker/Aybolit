/* Aybolit: periodic, data-only update check for unpacked Chrome installations. */
'use strict';
const AY_UPDATE_URL='https://raw.githubusercontent.com/dimonnred-maker/Aybolit/main/manifest.json';
const AY_UPDATE_KEY='aybolitUpdateStatus';
const AY_UPDATE_ALARM='aybolit-update-check';
function versionParts(v){
  if(typeof v!=='string'||!/^\d{1,5}(\.\d{1,5}){0,3}$/.test(v))return null;
  const a=v.split('.').map(Number);
  if(a.some(n=>n>65535))return null;
  return [...a,0,0,0,0].slice(0,4);
}
function newer(remote,local){
  const a=versionParts(remote),b=versionParts(local);
  if(!a||!b)throw Error('Некорректная версия');
  for(let i=0;i<4;i++)if(a[i]!==b[i])return a[i]>b[i];
  return false;
}
async function checkUpdate(local,fetcher=fetch){
  const r=await fetcher(AY_UPDATE_URL,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  const m=await r.json();
  if(m?.name!=='Aybolit'||!versionParts(m.version))throw Error('Некорректный манифест');
  return {local,remote:m.version,available:newer(m.version,local),checkedAt:Date.now()};
}
if(typeof module!=='undefined'&&module.exports)module.exports={newer,checkUpdate,versionParts};
if(typeof chrome!=='undefined'&&chrome.runtime?.id){
  let pending=null;
  function refresh(){
    if(pending)return pending;
    const local=chrome.runtime.getManifest().version;
    pending=(async()=>{
      let result;
      try{result=await checkUpdate(local);}
      catch{result={local,error:true,checkedAt:Date.now()};}
      await chrome.storage.local.set({[AY_UPDATE_KEY]:result});
      return result;
    })().finally(()=>{pending=null;});
    return pending;
  }
  async function schedule(){
    if(!await chrome.alarms.get(AY_UPDATE_ALARM))
      chrome.alarms.create(AY_UPDATE_ALARM,{periodInMinutes:60});
  }
  chrome.runtime.onInstalled.addListener(()=>{schedule().catch(()=>{});refresh().catch(()=>{});});
  chrome.runtime.onStartup.addListener(()=>{schedule().catch(()=>{});refresh().catch(()=>{});});
  chrome.alarms.onAlarm.addListener(a=>{if(a.name===AY_UPDATE_ALARM)refresh().catch(()=>{});});
  chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
    if(sender.id!==chrome.runtime.id||message?.type!=='aybolit-check-update')return;
    refresh().then(sendResponse,()=>sendResponse({error:true}));
    return true;
  });
  schedule().catch(()=>{});
}
