/* Tampermonkey entry; downloaded code runs in the game page, not the GM sandbox. */
(async()=>{
  'use strict';
  const installed='__VERSION__';
  const page=typeof unsafeWindow==='undefined'?window:unsafeWindow;
  if(page.__AybolitBooting||page.__BishopHelperPanel)return;
  page.__AybolitBooting=true;
  const cacheKey='aybolit-last-working-payload-v1';
  const warn=(...args)=>console.warn('[Aybolit]',...args);
  function embedded(window,globalThis,Map,Set){
/*__EMBEDDED_PAYLOAD__*/
  }
  const request=url=>new Promise((resolve,reject)=>{
    const target=url+'?aybolit='+Date.now();
    const timer=setTimeout(()=>reject(new Error('GitHub timeout')),4000);
    const finish=(fn,value)=>{clearTimeout(timer);fn(value);};
    try{
      GM_xmlhttpRequest({method:'GET',url:target,anonymous:true,nocache:true,timeout:3500,
        onload:r=>{
          try{
            if(r.status!==200)throw Error('HTTP '+r.status);
            const u=new URL(r.finalUrl||target),expected=new URL(url);
            if(u.origin!==expected.origin||u.pathname!==expected.pathname)throw Error('Unexpected GitHub redirect');
            if(typeof r.responseText!=='string'||r.responseText.length>1000000)throw Error('Invalid response');
            finish(resolve,r.responseText);
          }catch(e){finish(reject,e);}
        },
        onerror:()=>finish(reject,Error('Network error')),
        ontimeout:()=>finish(reject,Error('GitHub timeout')),
        onabort:()=>finish(reject,Error('Request aborted'))
      });
    }catch(e){finish(reject,e);}
  });
  const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
  async function runPage(code,v){
    const old=page.__BishopHelperPanel;
    let el;
    try{
      el=await GM_addElement('script',{textContent:code+'\n;window.__AybolitRuntimeVersion='+JSON.stringify(v)+';\n'});
      return !!page.__BishopHelperPanel&&page.__BishopHelperPanel!==old&&page.__AybolitRuntimeVersion===v;
    }finally{try{el?.remove();}catch{}}
  }
  async function startEmbedded(){
    try{if(await runPage('('+embedded.toString()+')(window,window,Map,Set);',installed))return;}catch(e){warn('Page injection fallback',e);}
    embedded(page,page,page.Map,page.Set);
    page.__AybolitRuntimeVersion=installed;
  }
  try{
    const result=await AybolitLoader.boot({
      installed,
      readCache:()=>GM_getValue(cacheKey,null),
      writeCache:async p=>{const current=await GM_getValue(cacheKey,null);if(!current||!AybolitLoader.newer(current.version,p.version))await GM_setValue(cacheKey,p);},
      fetchManifest:async url=>JSON.parse(await request(url)),
      fetchPayload:request,hash,startRemote:runPage,startEmbedded,warn
    });
    console.info('[Aybolit] '+result.version+' ('+result.source+')');
  }catch(e){warn('Startup failed',e);}
  finally{delete page.__AybolitBooting;}
})();
