'use strict';
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {boot,newer,validPackage,manifestUrl,payloadUrl}=require('../loader.js');
const hash=async s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
const pkg=async v=>{const code='/* Aybolit payload '+v+' */\nwindow.test=true;\n';return {name:'Aybolit',format:1,version:v,sha256:await hash(code),code};};
(async()=>{
  const v3=await pkg('0.1.3'),v4=await pkg('0.1.4'),v5=await pkg('0.1.5');
  const scenario=async ({cached=null,remote=v4,fail=false,broken=false,deny=[],cacheFail=false,writeFail=false}={})=>{
    const calls=[],writes=[];
    const result=await boot({installed:'0.1.3',hash,
      readCache:()=>{if(cacheFail)throw Error('storage');return cached;},
      writeCache:p=>{if(writeFail)throw Error('storage');writes.push(p.version);},
      fetchManifest:u=>{assert.equal(u,manifestUrl);calls.push('check');if(fail)throw Error('offline');return remote;},
      fetchPayload:u=>{assert.equal(u,payloadUrl);calls.push('download');return broken?remote.code+'x':remote.code;},
      startRemote:(_c,v)=>{calls.push(v);return !deny.includes(v);},
      startEmbedded:()=>calls.push('embedded')});
    return {result,calls,writes};
  };
  assert(newer('0.1.10','0.1.9'));assert(!newer('0.1.2','0.1.3'));assert(!newer('x','0.1.3'));
  assert(await validPackage(v4,hash));assert(!(await validPackage({...v4,code:v4.code+'x'},hash)));
  let s=await scenario({remote:v3});assert.deepEqual(s.calls,['check','embedded']);
  s=await scenario();assert.deepEqual(s.calls,['check','download','0.1.4']);assert.deepEqual(s.writes,['0.1.4']);
  s=await scenario({cached:v4});assert.deepEqual(s.calls,['check','0.1.4']);
  s=await scenario({cached:v4,remote:v5});assert.equal(s.result.version,'0.1.5');
  s=await scenario({cached:v4,fail:true});assert.equal(s.result.source,'cache');
  s=await scenario({fail:true});assert.equal(s.result.source,'embedded');
  s=await scenario({broken:true});assert.equal(s.result.source,'embedded');
  s=await scenario({cached:v4,remote:v5,broken:true});assert.equal(s.result.version,'0.1.4');
  s=await scenario({cached:v4,remote:v5,deny:['0.1.5']});assert.equal(s.result.version,'0.1.4');assert.deepEqual(s.writes,[]);
  s=await scenario({deny:['0.1.4']});assert.equal(s.result.source,'embedded');
  s=await scenario({cached:{...v4,code:'bad'},fail:true});assert.equal(s.result.source,'embedded');
  s=await scenario({cached:v5,remote:v4});assert.deepEqual(s.calls,['check','0.1.5']);
  s=await scenario({remote:{...v4,name:'Other'}});assert.deepEqual(s.calls,['check','embedded']);
  s=await scenario({cacheFail:true,writeFail:true});assert.equal(s.result.source,'remote');
  // Check the actual built release, not only synthetic version strings.
  const fs=require('node:fs'),path=require('node:path');
  const root=path.resolve(__dirname,'..');
  const release=JSON.parse(fs.readFileSync(path.join(root,'Aybolit.release.json'),'utf8'));
  const code=fs.readFileSync(path.join(root,'Aybolit.payload.js'),'utf8');
  assert.equal(release.version,JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8')).version);
  assert(await validPackage({...release,code},hash));
  const result=await boot({installed:'0.1.31',hash,readCache:()=>null,
    fetchManifest:u=>{assert.equal(u,manifestUrl);return release;},
    fetchPayload:u=>{assert.equal(u,payloadUrl);return code;},
    startRemote:(actual,version)=>{assert.equal(actual,code);assert.equal(version,'0.1.32');return true;},
    writeCache:p=>assert.equal(p.sha256,release.sha256),startEmbedded:()=>assert.fail('unexpected fallback')});
  assert.deepEqual(result,{version:'0.1.32',source:'remote'});
  console.log('PASS actual 0.1.32 payload: SHA-256 and 0.1.31 -> 0.1.32 startup update');
  console.log('PASS 14 startup scenarios: version, check, integrity, cache, offline, rollback, injection and storage failures');
})().catch(e=>{console.error(e);process.exitCode=1;});
