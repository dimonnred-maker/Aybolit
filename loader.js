/* Aybolit startup updater: fixed repository, private cache, page-world payload. */
const AybolitLoader=(()=>{
  'use strict';
  const base='https://raw.githubusercontent.com/dimonnred-maker/Aybolit/main/';
  const manifestUrl=base+'Aybolit.release.json',payloadUrl=base+'Aybolit.payload.js';
  const parts=v=>typeof v==='string'&&/^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/.test(v)?v.split('.').map(Number):null;
  function newer(a,b){const x=parts(a),y=parts(b);if(!x||!y)return false;for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i];}return false;}
  const validMeta=m=>!!m&&m.name==='Aybolit'&&m.format===1&&!!parts(m.version)&&typeof m.sha256==='string'&&/^[a-f0-9]{64}$/.test(m.sha256);
  async function validPackage(p,hash){
    if(!validMeta(p)||typeof p.code!=='string'||p.code.length>1000000||!p.code.startsWith('/* Aybolit payload '+p.version+' */\n'))return false;
    try{return await hash(p.code)===p.sha256;}catch{return false;}
  }
  async function boot(o){
    let cached=null;
    try{const p=await o.readCache();if(p&&newer(p.version,o.installed)&&await validPackage(p,o.hash))cached=p;}catch{}
    let remote=null;
    try{
      const m=await o.fetchManifest(manifestUrl);
      if(validMeta(m)&&newer(m.version,cached?.version||o.installed)){
        const p={...m,code:await o.fetchPayload(payloadUrl)};
        if(await validPackage(p,o.hash))remote=p;
      }
    }catch(e){o.warn?.('Проверка GitHub не удалась',e);}
    for(const p of [remote,cached]){
      if(!p)continue;
      try{
        if(await o.startRemote(p.code,p.version)){
          if(p===remote){try{await o.writeCache(p);}catch(e){o.warn?.('Кэш недоступен',e);}}
          return {version:p.version,source:p===remote?'remote':'cache'};
        }
      }catch(e){o.warn?.('Не удалось запустить обновление',e);}
    }
    await o.startEmbedded();
    return {version:o.installed,source:'embedded'};
  }
  return {newer,validMeta,validPackage,boot,manifestUrl,payloadUrl};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AybolitLoader;
