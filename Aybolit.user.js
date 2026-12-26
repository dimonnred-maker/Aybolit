// ==UserScript==
// @name         Aybolit
// @namespace    https://github.com/dimonnred-maker/Aybolit
// @version      0.1.38
// @description  Помощник бишопа L2W.io: автохил группы и зелье маны
// @match        https://l2w.io/*
// @match        https://*.l2w.io/*
// @run-at       document-idle
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addElement
// @connect      raw.githubusercontent.com
// @sandbox      JavaScript
// @noframes
// @updateURL    https://raw.githubusercontent.com/dimonnred-maker/Aybolit/main/Aybolit.user.js
// @downloadURL  https://raw.githubusercontent.com/dimonnred-maker/Aybolit/main/Aybolit.user.js
// ==/UserScript==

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
;
/* Tampermonkey entry; downloaded code runs in the game page, not the GM sandbox. */
(async()=>{
  'use strict';
  const installed='0.1.38';
  const page=typeof unsafeWindow==='undefined'?window:unsafeWindow;
  if(page.__AybolitBooting||page.__BishopHelperPanel)return;
  page.__AybolitBooting=true;
  const cacheKey='aybolit-last-working-payload-v1';
  const warn=(...args)=>console.warn('[Aybolit]',...args);
  function embedded(window,globalThis,Map,Set){
/* Aybolit v0.1 — deterministic healing policy; no DOM or game calls. */
(function (root, factory) {
  const api = factory();
  if (typeof window === 'undefined' && typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.__BishopHelperCore = api;
})(globalThis, function () {
  'use strict';
  const ITEMS = Object.freeze({ mana: 9681, ore: 3031, holyWater: 8874 });
  const SKILLS = Object.freeze({
    major:   { id: 1401, name: 'Major Heal',          mp: 80,  power: 946,  heal: 988, time: 3129, ore: 1, group: false },
    battle:  { id: 1218, name: 'Greater Battle Heal', mp: 179, power: 858,  heal: 900, time: 1251, ore: 0, group: false },
    restore: { id: 1258, name: 'Restore Life',        mp: 159, power: 0,    heal: 0,   time: 5007, ore: 0, group: false },
    group:   { id: 1402, name: 'Major Group Heal',    mp: 239, power: 1170, heal: 1212,time: 4381, ore: 4, group: true },
    balance: { id: 1335, name: 'Balance Life',        mp: 123, power: 0,    heal: 0,   time: 3129, ore: 0, group: true },
    bene:    { id: 1271, name: 'Benediction',         mp: 214, power: 0,    heal: 0,   time: 4381, ore: 0, group: true },
    cleanse: {id:1409,name:'Cleanse',mp:58,power:0,heal:0,time:2503,ore:0,water:1},
    purify: {id:1018,name:'Purify',mp:55,power:0,heal:0,time:2503,ore:0},
    vitalize: {id:1020,name:'Vitalize',mp:144,power:780,heal:780,time:3129,ore:0},
    prayer: {id:1307,name:'Prayer',mp:272,power:0,heal:0,time:2503,ore:0,group:true},
    celestial: {id:1418,name:'Celestial Shield',mp:60,power:0,heal:0,time:2503,ore:0,range:400},
    manaBurn: {id:1398,name:'Mana Burn',mp:103,power:0,heal:0,time:2503,ore:0,range:900},
    mightOfHeaven: {id:1028,name:'Might of Heaven',mp:69,power:0,heal:0,time:2503,ore:0,range:400},
    resurrection: {id:1016,name:'Resurrection',mp:239,power:0,heal:0,time:3755,ore:0,range:400},
    noblesse: {id:1323,name:'Noblesse Blessing',mp:69,power:0,heal:0,time:2503,ore:5,range:400},
    massResurrection: {id:1254,name:'Mass Resurrection',mp:442,power:0,heal:0,time:6258,ore:0,range:750,group:true}
  });
  const DEFAULTS = Object.freeze({ start: 78, startMax:90, finish: 95, finishMax:100, emergency: 40, emergencyMax:40, restoreDeficit: 30, restoreDeficitMax:40,
    groupStart: 78, groupStartMax:90, groupMin: 2, balanceCritical: 30, balanceSafe: 45, beneCritical: 25,
    potionMp: 60, potionMpMax:70, singleRange: 600, groupRange: 740,
    skills: Object.freeze(Object.fromEntries(Object.keys(SKILLS).map(k => [k,!['celestial','manaBurn','mightOfHeaven'].includes(k)]))), potion: true, healSummons: true, followLeader: false, attackAlert: false, oathReturn: false, resourceAlert: false, diagnosticLog: false });
  const RANGE_KEYS=Object.freeze(['start','finish','emergency','groupStart','potionMp','restoreDeficit']);
  const finite = Number.isFinite;
  const pct = (hp, max) => max > 0 ? 100 * hp / max : 0;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo,x));
  function config(raw = {}) {
    const c = { ...DEFAULTS, skills: {...DEFAULTS.skills} };
    for (const k of Object.keys(DEFAULTS)) {
      if (typeof DEFAULTS[k] === 'number' && raw[k] !== '' && raw[k] !== null && finite(Number(raw[k]))) c[k] = Number(raw[k]);
    }
    function normalize(k, max=100) {
      const hi=k+'Max';
      const a=clamp(Math.round(c[k]),1,max), b=clamp(Math.round(c[hi]),1,max);
      c[k]=Math.min(a,b);c[hi]=Math.max(a,b);
    }
    normalize('finish');
    normalize('start',c.finish);
    normalize('groupStart',c.finish);
    normalize('emergency',Math.min(40,c.start));
    normalize('potionMp');
    c.groupMin = Math.round(clamp(c.groupMin,2,9));
    c.restoreDeficit = clamp(c.restoreDeficit, 30, 99);
    c.restoreDeficitMax = clamp(c.restoreDeficitMax,30,99);
    normalize('restoreDeficit',99);
    c.balanceCritical = clamp(c.balanceCritical,1,c.start);
    c.balanceSafe = clamp(c.balanceSafe,c.balanceCritical,100);
    c.beneCritical = clamp(c.beneCritical,1,c.start);
    c.singleRange = clamp(c.singleRange,1,600);
    c.groupRange = clamp(c.groupRange,1,740);
    for (const k of Object.keys(SKILLS)) if (typeof raw.skills?.[k] === 'boolean') c.skills[k] = raw.skills[k];
    for(const k of ['potion','healSummons','followLeader','attackAlert','oathReturn','resourceAlert','diagnosticLog'])if(typeof raw[k]==='boolean')c[k]=raw[k];
    return c;
  }
  // Sample inclusive integer boundaries once, then carry them through the whole cycle.
  function sampleThreshold(settings,k,rng=Math.random) {
    const lo=settings[k],hi=settings[k+'Max'];
    return lo===hi?lo:lo+Math.min(hi-lo,Math.max(0,Math.floor(rng()*(hi-lo+1))));
  }
  function cycleConfig(settings,rng=Math.random,previous=null,keys=RANGE_KEYS) {
    const c={...settings,skills:{...settings.skills}};
    for(const k of RANGE_KEYS)c[k]=!previous||keys.includes(k)?sampleThreshold(settings,k,rng):clamp(previous[k],settings[k],settings[k+'Max']);
    return c;
  }
  function alive(p) { return p && !p.dead && finite(p.hp) && finite(p.maxHp) && p.hp > 0 && p.maxHp > 0; }
  function inRange(p, range) { return alive(p) && (p.self || (finite(p.distance) && p.distance <= range)); }
  // Name-only exclusion applies to HP decisions, never to party membership or cures.
  const healEligible = p => !!p && String(p.name??"").toLowerCase() !== "4erebapa";
  function updateActive(group, active, c) {
    group=group.filter(healEligible);
    const next = new Set();
    const mass = c.skills.group && group.filter(p=>inRange(p,c.groupRange)&&pct(p.hp,p.maxHp)<=c.groupStart).length>=c.groupMin;
    for (const p of group) {
      if (!alive(p)) continue;
      const h = pct(p.hp,p.maxHp);
      if (h >= c.finish) continue;
      if (active.has(p.id) || h <= c.start || (mass && inRange(p,c.groupRange) && h<=c.groupStart)) next.add(p.id);
    }
    return next;
  }
  // Emergency is latched per living patient, not per group or cast.
  function updateEmergency(group, previous, c, active) {
    const next = new Set();
    for (const p of group) {
      if (!healEligible(p) || !alive(p) || !active.has(p.id)) continue;
      const h = pct(p.hp,p.maxHp);
      if (h < c.finish && (previous.has(p.id) || h <= Math.min(40,c.emergency))) next.add(p.id);
    }
    return next;
  }
  function restorePlan(s,p,c,urgent){
    const deficit=Math.max(0,p.maxHp-p.hp),heal=Math.min(deficit,p.maxHp*0.30);
    const major=s.skills.major?.heal??SKILLS.major.heal;
    const projected=p.hp-(p.lossRate||0)*Math.max(1,s.skills.restore?.time??SKILLS.restore.time)/1000;
    const blockers=[];
    if(urgent)blockers.push('emergency');
    if(deficit<p.maxHp*c.restoreDeficit/100)blockers.push('deficit');
    if(projected<=p.maxHp*c.emergency/100)blockers.push('forecast');
    if(heal<=major)blockers.push('not-more-than-major');
    return {heal,major,projected,blockers};
  }
  function choose(s, active, c, blocked = new Set(), settling = new Set(), emergencyCare = updateEmergency(s?.group??[],new Set(),c,active)) {
    if (!s || !alive(s.self)) return null;
    const physicalGroup = s.group.filter(alive);
    const group = physicalGroup.filter(healEligible);
    const hpct = p => pct(p.hp,p.maxHp);
    const deficit = p => Math.max(0,p.maxHp-p.hp);
    const need = p => active.has(p.id) && hpct(p) < c.finish;
    const groupAll = group.filter(p=>inRange(p,c.groupRange));
    const single = group.filter(p=>inRange(p,c.singleRange) && !settling.has(p.id));
    const groupReady = groupAll.every(p=>!settling.has(p.id));
    const groupCare = groupAll.filter(p=>need(p) || hpct(p)<=c.groupStart);
    const massCare = groupAll.filter(p=>!settling.has(p.id)&&(hpct(p)<=c.groupStart || (c.groupContinuing===true && need(p))));
    const urgent = p => emergencyCare.has(p.id);
    const time = k => Math.max(1,s.skills[k]?.time ?? SKILLS[k].time);
    const projected = (p,k) => p.hp-(p.lossRate||0)*time(k)/1000;
    const ranked = [...single].sort((a,b)=>hpct(a)-hpct(b) || (b.lossRate||0)-(a.lossRate||0) || Number(b.self)-Number(a.self));
    const data = k => s.skills[k];
    const ready = (k,p) => {
      const d = data(k), def = SKILLS[k];
      return c.skills[k] && d?.ready === true && s.self.mp >= d.mp && s.ore >= def.ore && !blocked.has(k+':*') && (!p || (!blocked.has(k+':'+p.id)&&!blocked.has('target:'+p.id)&&(!p.summon||inRange(p,Math.min(c.singleRange,d.range??Infinity)))));
    };
    const action = (k,p,reason, targets = []) => ({ type:'heal', key:k, skillId:SKILLS[k].id, targetId:p?.id ?? null,
      reason, affected:p ? [p.id] : targets.map(t=>t.id) });

    // Benediction has priority over a potion only in a genuine group emergency.
    if (physicalGroup.filter(p=>inRange(p,c.groupRange)).length >= 2 && groupCare.some(p=>!settling.has(p.id)&&hpct(p)<=c.beneCritical) &&
      pct(s.self.mp,s.self.maxMp)<25 && ready('bene') && groupCare.filter(p=>hpct(p)<=c.beneCritical).every(p=>projected(p,'bene')>0))
      return action('bene',null,'Критическая ситуация в группе, MP < 25%',groupAll);
    // Balance is not a net heal; predict the resulting weighted percentage for every affected member.
    const weakest = [...groupAll].sort((a,b)=>hpct(a)-hpct(b))[0];
    const balanceGroup=physicalGroup.filter(p=>inRange(p,c.groupRange));
    const balanceCoverage = physicalGroup.every(p=>p.self || (finite(p.distance) && (p.distance<=c.groupRange || p.distance>800)));
    if (groupReady && balanceCoverage && balanceGroup.length >= 2 && weakest && hpct(weakest)<=c.balanceCritical && ready('balance')) {
      const average = pct(balanceGroup.reduce((n,p)=>n+p.hp,0),balanceGroup.reduce((n,p)=>n+p.maxHp,0));
      // Keep the configured safe floor for the predicted redistribution. A
      // recent hit alone must not reject a safe redistribution: forecast
      // through the cast against the critical floor, and require a benefit
      // for the weakest member. Unknown coverage still rejects Balance.
      const projected = p => average - (p.lossRate||0)*time('balance')/1000/p.maxHp*100;
      const currentProjected = p => hpct(p) - (p.lossRate||0)*time('balance')/1000/p.maxHp*100;
      const safe = average >= c.balanceSafe && average > hpct(weakest) &&
        projected(weakest)>currentProjected(weakest) &&
        balanceGroup.every(p=>projected(p)>=c.balanceCritical && currentProjected(p)>0);
      if (safe) return action('balance',null,`Выравнивание HP до ≈${Math.round(average)}%`,groupAll);
    }
    // One emergency patient takes precedence over routine group healing.
    // If several are currently below 40%, mass heal may help all of them,
    // unless its cast is predicted to be too slow to save a reachable patient.
    const emergencies = ranked.filter(p=>need(p)&&urgent(p)).sort((a,b)=>
      Number(projected(a,'group')>0)-Number(projected(b,'group')>0)||hpct(a)-hpct(b));
    const emergency = emergencies.find(p=>ready('battle',p));
    const severe = groupAll.filter(p=>need(p)&&!settling.has(p.id)&&hpct(p)<=40);
    if(emergency && (severe.length<2 || projected(emergency,'group')<=0 || !ready('group')))
      return action('battle',emergency,'Экстренное лечение до целевого HP');
    if (massCare.length>=c.groupMin && ready('group'))
      return action('group',null,`Массовый хил · ${massCare.length} раненых`,groupAll);
    const groupOnlyCritical=groupAll.some(p=>need(p)&&!settling.has(p.id)&&!inRange(p,c.singleRange)&&hpct(p)<30);
    if(groupOnlyCritical&&(!emergency||hpct(emergency)>=30)&&ready('group'))
      return action('group',null,'Экстренный массовый хил: цель вне одиночного радиуса',groupAll);
    if (emergency) return action('battle',emergency,'Экстренное лечение до целевого HP');
    if (groupOnlyCritical&&ready('group')) return action('group',null,'Экстренный массовый хил: цель вне одиночного радиуса',groupAll);
    // A critical patient awaiting the HP packet must not lose their turn
    // to ordinary single-target healing. Other urgent/mass actions above
    // remain eligible, and the controller bounds the wait.
    if(groupAll.some(p=>need(p)&&urgent(p)&&settling.has(p.id)&&hpct(p)<=40))return null;
    for (const p of ranked.filter(need)) {
      if (!restorePlan(s,p,c,urgent(p)).blockers.length && inRange(p,Math.min(c.singleRange,data('restore')?.range??Infinity)) && ready('restore',p))
        return action('restore',p,'Выгодное процентное восстановление');
      if (urgent(p) && ready('battle',p)) return action('battle',p,'Критически низкое HP');
      if (ready('major',p)) return action('major',p,'Долечивание до целевого HP');
      // Restore fallback also works if ore or normal heals are not available.
      if (p.hp-(p.lossRate||0)*time('restore')/1000>p.maxHp*0.1 && deficit(p)>=p.maxHp*c.restoreDeficit/100 && inRange(p,Math.min(c.singleRange,data('restore')?.range??Infinity)) && ready('restore',p))
        return action('restore',p,'Обычные хилы недоступны');
    }
    if(groupAll.some(p=>need(p)&&!settling.has(p.id)&&hpct(p)<30)&&ready('group'))return action('group',null,'Экстренный массовый хил: одиночный недоступен',groupAll);
    return null;
  }
  // Summons use the same single-target healing policy, but are never part
  // of the player-only group calculations, including emergency mass heals.
  function summonConfig(c){return {...c,groupContinuing:false,skills:{...c.skills,group:false,balance:false,bene:false}};}
  function chooseSummon(s,active,c,blocked,settling,emergencyCare){
    if(!c.healSummons||!s.summons?.length)return null;
    const a=choose({...s,group:s.summons},active,summonConfig(c),blocked,settling,emergencyCare);
    return a?{...a,summon:true,reason:'Саммон: '+a.reason}:null;
  }
  // Exact whitelist from the original 436 dictionary records, plus live-confirmed effects Curse Fear (1169) and dinosaur Silence (5081).
  const CATEGORIES=Object.freeze({
    silence:Object.freeze([1064,1246,3074,3078,3093,3106,3121,3197,3590,4098,5081,5176]),
    doom:Object.freeze([437,1336,3094,3107,3122,3198,5177]),
    fear:Object.freeze([1169,1376,3090,3103,3118,3194,4108,4689,5092,5173,5203]),
    paralysis:Object.freeze([279,1170,3075,3079,3088,3101,3116,3192,4063,4064,4117,4118,4164,4189,4205,4319,4620,5171]),
    poison:Object.freeze([84,103,129,1095,1167,1168,1209,3024,3040,3041,3061,3062,3091,3104,3119,3195,4035,4036,4052,4082,4148,4182,4198,4243,4320,4582,4606,4649,5086,5174]),
    root:Object.freeze([1201,3086,3099,3114,3190,3577,4047,4186,4197,4202,4219,4315,4483,4488,4581,4657,4658,4659,5023,5114,5116,5169]),
    bleed:Object.freeze([96,223,1237,3005,3020,3021,3052,3053,3054,3055,3092,3105,3120,3196,4088,4149,4188,4204,4579,4596,4597,4598,4615,5175])
  });
  function classify(effect,info){
    if(!effect || !finite(effect.id)||!finite(effect.level))return null;
    // Curse Fear is incorrectly marked as a buff in the live client. Only
    // this particular verified ID overrides the false metadata flag.
    if(info?.isDebuff===false&&effect.id!==1169)return null;
    for(const [k,ids] of Object.entries(CATEGORIES))if(ids.includes(effect.id))return k;
    return null;
  }
  const direct=k=>['silence','doom','fear'].includes(k);
  class Effects {
    constructor(){this.entries=new Map();this.serial=0;this.stabilize=new Set();this.stabilized=new Set();}
    update(group){
      const ids=new Set(group.map(p=>p.id));
      for(const [key,e] of this.entries)if(!ids.has(e.target))this.entries.delete(key);
      for(const p of group){
        if(!Array.isArray(p.effects))continue;
        const seen=new Set();
        for(const x of p.effects){
          if(!CATEGORIES[x.category]?.includes(x.id))continue;
          const key=p.id+':'+x.id+':'+x.level;seen.add(key);
          let e=this.entries.get(key);
          if(!e || (finite(x.duration)&&finite(e.duration)&&x.duration>e.duration+1)){
            e={key,target:p.id,generation:++this.serial,category:x.category,tries:0,cleanse:0,until:0};
            this.entries.set(key,e);
          }
          e.duration=x.duration;
        }
        for(const [key,e] of this.entries)if(e.target===p.id&&!seen.has(key))this.entries.delete(key);
      }
      for(const set of [this.stabilize,this.stabilized])for(const id of set)if(!ids.has(id))set.delete(id);
      for(const p of group){
        const h=pct(p.hp,p.maxHp),has=this.for(p).length>0;
        if(!healEligible(p)||!alive(p)||(Array.isArray(p.effects)&&!has)){this.stabilize.delete(p.id);this.stabilized.delete(p.id);}
        else if(h>=50&&this.stabilize.delete(p.id))this.stabilized.add(p.id);
        else if(h<30&&has){this.stabilize.add(p.id);this.stabilized.delete(p.id);}
      }
    }
    for(p){return Array.isArray(p.effects)?[...this.entries.values()].filter(e=>e.target===p.id):[];}
    complete(a,t){
      for(const ref of a.effectRefs||[]){
        const e=this.entries.get(ref.key);
        if(!e||e.generation!==ref.generation)continue;
        if(a.key==='cleanse')e.cleanse++;
        else e.tries++;
        e.until=t+3000;
      }
    }
  }
  function chooseAction(s,active,c,blocked,settling,effects,t,prayerDue,emergencyCare=updateEmergency(s?.group??[],new Set(),c,active)){
    if(!alive(s?.self))return null;
    if(s.self.magicBlocked||effects.for(s.self).some(e=>direct(e.category)||e.category==='paralysis'))return null;
    const cureRanked=s.group.filter(p=>inRange(p,c.singleRange)).sort((a,b)=>pct(a.hp,a.maxHp)-pct(b.hp,b.maxHp));
    const ranked=cureRanked.filter(p=>!settling.has(p.id));
    const ready=(k,p)=>c.skills[k]&&s.skills[k]?.ready===true&&s.self.mp>=s.skills[k].mp&&s.ore>=SKILLS[k].ore&&(SKILLS[k].water||0)<=(s.holyWater??0)&&!blocked.has(k+':*')&&(!p||(!blocked.has(k+':'+p.id)&&!blocked.has('target:'+p.id)));
    const care=new Set(active);
    for(const id of effects.stabilize)care.add(id);
    const normal=choose(s,care,c,blocked,settling,emergencyCare);
    const critical=p=>healEligible(p)&&(pct(p.hp,p.maxHp)<30||effects.stabilize.has(p.id));
    // Keep critical group actions first; stabilized patients get their cure
    // before ordinary follow-up, including Battle Heal above 50%.
    const target=ranked.find(p=>p.id===normal?.targetId);
    if(normal&&(['bene','balance'].includes(normal.key)||target&&critical(target)||normal.targetId===null&&s.group.some(p=>normal.affected.includes(p.id)&&critical(p))))return normal;
    const eligible=(e,k)=>t>=e.until&&(k==='cleanse'?(e.cleanse===0||e.category==='silence')&&(direct(e.category)||e.tries>=2):!direct(e.category)&&e.tries<2&&(k!=='vitalize'||['poison','bleed'].includes(e.category)));
    const action=(k,p,reason,heal=false)=>({type:heal&&healEligible(p)?'heal':'support',key:k,skillId:SKILLS[k].id,targetId:p?.id??null,reason,affected:heal&&healEligible(p)?[p.id]:[],effectRefs:p?effects.for(p).filter(e=>eligible(e,k)).map(e=>({key:e.key,generation:e.generation})):[]});
    const cure=(cats,keys)=>{
      // A failed/ineffective Cleanse must not keep another silenced member
      // waiting through every subsequent cooldown. Equal attempts retain HP priority.
      const attempts=p=>Math.min(Infinity,...effects.for(p).filter(e=>e.category==='silence'&&eligible(e,'cleanse')).map(e=>e.cleanse));
      const candidates=cats.includes('silence')?[...cureRanked].sort((a,b)=>{const x=attempts(a),y=attempts(b);return x===y?0:x<y?-1:1;}):ranked;
      for(const p of candidates){
        if(critical(p))continue;
        const es=effects.for(p).filter(e=>cats.includes(e.category));
        for(const k of keys)if(inRange(p,Math.min(c.singleRange,s.skills[k]?.range??Infinity))&&ready(k,p)&&es.some(e=>eligible(e,k))&&(k!=='vitalize'||!healEligible(p)||p.maxHp-p.hp>=Math.max(1,(s.skills[k].heal||780)*0.5))){const e=es.find(e=>eligible(e,k));return {...action(k,p,'Снятие '+e.category,k==='vitalize'),debuff:e.category};}
      }
      return null;
    };
    const criticalVital=ranked.find(p=>critical(p)&&ready('vitalize',p));
    if(criticalVital)return action('vitalize',criticalVital,'Стабилизация HP',true);
    const urgentCure=cure(['silence'],['cleanse'])||cure(['paralysis','doom'],['purify','cleanse'])||cure(['fear'],['cleanse']);
    if(urgentCure)return urgentCure;
    const vital=cure(['poison','bleed'],['vitalize']);
    if(vital)return vital;
    if(normal)return normal;
    for(const p of ranked)if(healEligible(p)&&care.has(p.id)&&pct(p.hp,p.maxHp)<c.finish&&ready('vitalize',p))return action('vitalize',p,'Дополнительное восстановление HP',true);
    const cheap=cure(['root','poison','bleed'],['purify','cleanse']);
    if(cheap)return cheap;
    // A freshly completed heal may have no HP packet yet. Never fill that settling
    // window with a buff while the group is still in an active healing cycle.
    // Player healing and cures always get first choice. A critical player
    // waiting for an HP update keeps priority over a summon.
    if(!s.group.some(p=>healEligible(p)&&inRange(p,c.groupRange)&&care.has(p.id)&&emergencyCare.has(p.id)&&settling.has(p.id)&&pct(p.hp,p.maxHp)<=40)){
      const summon=chooseSummon(s,care,c,blocked,settling,emergencyCare);
      if(summon)return summon;
    }
    const injured=s.group.some(p=>healEligible(p)&&inRange(p,c.groupRange)&&((care.has(p.id)&&pct(p.hp,p.maxHp)<c.finish)||pct(p.hp,p.maxHp)<=c.start));
    if(!injured&&!settling.size&&t>=prayerDue&&ready('prayer'))return action('prayer',null,'Обновление Prayer');
    return null;
  }
  function potionNeeded(s,c) {
    return c.potion && alive(s?.self) && s.self.maxMp>0 && pct(s.self.mp,s.self.maxMp)<=c.potionMp &&
      s.potions>0 && s.potionCooldown===0;
  }
  return {ITEMS,SKILLS,DEFAULTS,RANGE_KEYS,config,sampleThreshold,cycleConfig,pct,alive,inRange,healEligible,updateActive,updateEmergency,restorePlan,choose,summonConfig,chooseSummon,potionNeeded,classify,Effects,chooseAction,CATEGORIES};
});
;
/* Aybolit v0.1 — client adapter and non-overlapping action state machine. */
(function (root, factory) {
  const core = typeof window === 'undefined' && typeof module !== 'undefined' && module.exports ? require('./core.js') : root.__BishopHelperCore;
  const api = factory(core);
  if (typeof window === 'undefined' && typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.__BishopHelperClient = api;
})(globalThis, function (C) {
  'use strict';
  const {SKILLS,ITEMS} = C;
  const finite = Number.isFinite;
  const nowDefault = () => performance.now();
  const num = (n, fallback=0) => finite(n) ? n : fallback;
  function itemCount(inv, id) { return [...inv.values()].filter(i=>i.itemId===id && i.count>0).reduce((a,i)=>a+i.count,0); }
  // Interlude crystalType 0..5: NG, D, C, B, A, S.
  const BLESSED_SHOTS=Object.freeze([
    {id:3947,grade:'NG'},{id:3948,grade:'D'},{id:3949,grade:'C'},
    {id:3950,grade:'B'},{id:3951,grade:'A'},{id:3952,grade:'S'}
  ]);
  function blessedShotState(n,strings) {
    const inv=n?.items?.inventory;
    if(!(inv instanceof Map))return {state:'unknown',count:null};
    const equipped=[...inv.values()].filter(i=>i.isEquipped && strings?.itemInfos?.[i.itemId]?.templateClass==='weapon');
    // Right hand is preferred; a two-handed weapon is also a single equipped weapon.
    const weapon=equipped.find(i=>i.bodyPart===128)??(equipped.length===1?equipped[0]:null);
    if(!weapon)return {state:'noWeapon',count:null};
    const info=strings.itemInfos[weapon.itemId];
    const shot=Number.isInteger(info.crystalType)?BLESSED_SHOTS[info.crystalType]:null;
    if(!shot)return {state:'unknown',count:null};
    const count=itemCount(inv,shot.id),need=Number.isInteger(info.spiritshots)&&info.spiritshots>0?info.spiritshots:1;
    const auto=n.items.autoSoulShots instanceof Set?n.items.autoSoulShots.has(shot.id):null;
    const supported=auto!==null&&typeof n.session?.game?.requestAutoSoulShot==='function';
    return {itemId:shot.id,grade:shot.grade,count,need,auto,supported,
      state:count<need?'empty':auto===true?'active':supported?'inactive':'unsupported'};
  }
  function shotStatus(shot){
    if(!shot)return 'Статус магических сосок неизвестен';
    const name=shot.grade?'Blessed Spiritshot '+shot.grade:'Blessed Spiritshot';
    if(shot.state==='active')return name+': авторасход включён';
    if(shot.state==='inactive')return name+': авторасход выключен';
    if(shot.state==='empty')return name+': недостаточно сосок';
    if(shot.state==='noWeapon')return 'Соски: оружие не определено';
    if(shot.state==='unsupported')return name+': управление авторасходом недоступно';
    return 'Соски: грейд оружия не определён';
  }
  function itemCooldown(reuse,id,now) {
    const cd = reuse.get(id);
    if (!cd) return 0;
    if (!finite(cd.remainingSeconds) || !finite(cd.receivedAt)) return null;
    return Math.max(0, cd.remainingSeconds*1000-(now-cd.receivedAt));
  }
  function vitals(p, self, distance, actor) {
    return { id:p.objectId, name:p.name || String(p.objectId), self, distance,
      hp:p.curHp, maxHp:p.maxHp, mp:p.curMp, maxMp:p.maxMp, cp:p.curCp,maxCp:p.maxCp,
      dead: Boolean(p.isAlikeDead || p.isDead || actor?.isDead), classId:p.classId, level:p.level };
  }
  function distance(a,b) {
    if (!a || !b || ![a.x,a.y,a.z,b.x,b.y,b.z].every(finite)) return null;
    return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  }
  const patients=s=>[...s.group,...(s.summons??[])];
  const patient=(s,id)=>s.group.find(p=>p.id===id)??s.summons?.find(p=>p.id===id);
  const SUMMON_PROBE_INTERVAL=4000, SUMMON_PROBE_TIMEOUT=1000, SUMMON_PROBE_SETTLE=250;
  function scanSummons(n,me,diagnostics=false){
    const members=[me,...(n.community?.partyMembers?.values?.()??[])].filter(p=>p?.objectId&&typeof p.name==='string'&&p.name.trim());
    const owners=new Map(members.map(p=>[p.name,p.objectId]));
    const out=[],candidates=[],observed=[];
    for(const [id,a] of n.actors?.objects?.entries?.()??[]){
      if(!a||!(a.isSummon===true||a.npcId>0&&owners.has(a.title)||diagnostics&&a.npcId===14805))continue;
      const reasons=[];
      if(a.isSummon!==true)reasons.push('not-confirmed-summon');
      if(a.isAttackable!==false)reasons.push('attackability-unknown-or-hostile');
      if(a.isRemoved!==false)reasons.push('removed-or-unknown');
      if(a.objectId!==id||!id||members.some(p=>p.objectId===id))reasons.push('invalid-id');
      if(!owners.has(a.title))reasons.push('owner-not-in-party');
      const p=vitals(a,false,distance(n.deps?.render?.player?.position??me,a.position??a.actor?.position),a);
      const hpKnown=finite(p.hp)&&finite(p.maxHp)&&p.maxHp>0&&p.hp>0&&p.hp<=p.maxHp;
      const value={...p,summon:true,owner:a.title,ownerId:owners.get(a.title),npcId:a.npcId,hpKnown:hpKnown&&a.isSummon===true};
      if(!reasons.length){
        // A newly spawned summon can have no HP until the ordinary target
        // action asks the server for its stats. Keep identity independent of HP.
        if(!p.dead)candidates.push(value);
        if(hpKnown||p.dead&&finite(p.hp)&&finite(p.maxHp)&&p.maxHp>0)out.push(value);
      }else if(!p.dead&&a.kind==='npc'&&a.npcId>0&&reasons.length===1&&reasons[0]==='not-confirmed-summon'){
        // Friendly NPC with the exact owner title may only get the summon flag
        // after target info. Probe its identity, never heal until confirmed.
        candidates.push(value);
      }
      if(diagnostics)observed.push({id,name:a.name??null,npcId:a.npcId??null,owner:a.title??null,ownerId:owners.get(a.title)??null,isSummon:a.isSummon??null,isAttackable:a.isAttackable??null,isRemoved:a.isRemoved??null,hp:p.hp??null,maxHp:p.maxHp??null,distance:p.distance,dead:p.dead,hpKnown,reasons});
    }
    return {summons:out,candidates,observed};
  }
  const MANA_BURN_INTERVAL=10000, BURN_RETRY_GRACE=650, BURN_RESULT_WINDOW=3000, MAJOR_REPEAT_GUARD=250;
  const ZAKEN_ID=29022;
  const RAID_IDS=new Set([29001,29006,29014,29019,29066,29067,29068,29020,29025,29022,29028,29045,29046,29047,29054,29095,22215,22216,22217,25333,25334,25335,25336,25337,25338]);
  const ENEMY_SKILLS=new Set(['manaBurn','mightOfHeaven']);
  const AUX=new Set(['celestial',...ENEMY_SKILLS,'resurrection','massResurrection','noblesse']);
  const RES=new Set(['resurrection','massResurrection']);
  function bossInfo(a,strings){
    const npcId=a?.npcId??null,title=strings?.npcTitles?.[npcId]??null;
    const reasons=[];
    if(!a)reasons.push('actor-missing');
    else{
      if(a.isRemoved!==false)reasons.push('removed-or-unknown');
      if(a.isDead!==false)reasons.push('dead-or-unknown');
      if(a.isAttackable!==true)reasons.push('not-attackable-or-unknown');
      if(!Number.isInteger(npcId)||npcId<=0)reasons.push('invalid-npc-id');
      if(!RAID_IDS.has(npcId)&&!['raid boss','рейдовый босс','рейд-босс'].includes(String(title??'').trim().toLowerCase()))reasons.push('not-classified');
    }
    return {objectId:a?.objectId??null,npcId,name:a?.name??null,title,isRemoved:a?.isRemoved??null,isDead:a?.isDead??null,isAttackable:a?.isAttackable??null,reasons,valid:!reasons.length};
  }
  const bossValid=(a,strings)=>bossInfo(a,strings).valid;
  const NOBLESSE_REQUEST_TTL=60000, NOBLESSE_CONFIRM_TTL=10000;
  const OATH_ID=49807, OATH_DELAY=5000, OATH_STOP_WAIT=1800;
  const ATTACK_MESSAGE='===МЕНЯ БЬЮТ===';
  const VERSION='0.1.38';
  const START_MESSAGE='===Бот "Айболит" версия '+VERSION+' активирован===';
  const STOP_MESSAGE='===Бот "Айболит" выключен===';
  const ALERT_INTERVAL=10000, ALERT_MAX_AGE=1000, FOLLOW_STOP_TIMEOUT=30000;
  function inParty(n,id){
    const members=n?.community?.partyMembers;
    return members instanceof Map && [...members.values()].some(p=>p?.objectId>0&&p.objectId!==id);
  }
  const TANK_TEXTURE='L2UI_CH3.PartyWnd.party_styleicon3_3';
  const TANK_MESSAGE='===Обнаружено несколько танков===', TANK_QUESTION='===Кого назначить основным танком? Введите номер===';
  const TANK_CHAT_DELAY=2000, TANK_CHAT_LIMIT=80;
  function tankVote(s,name){
    if(!s?.inParty||!s.tankRoster?.complete||s.tankRoster.tanks.length<2||resolveMainTank(s.tankRoster,name).tank)return null;
    const tanks=[...s.tankRoster.tanks].sort((a,b)=>a.id-b.id);
    const leader=s.network?.community?.partyLeaderId??null;
    const roster=s.network?.community?.partyMembers;
    const members=(roster instanceof Map?[...roster.keys()]:s.group.map(p=>p.id)).sort((a,b)=>a-b);
    const key=JSON.stringify([leader,members,tanks.map(p=>[p.id,p.name])]);
    const lines=[];let line='';
    for(const [i,p] of tanks.entries()){
      const item=(i+1)+'. '+p.name;
      if(line&&(line+' | '+item).length>TANK_CHAT_LIMIT){lines.push(line);line='';}
      line+=(line?' | ':'')+item;
    }
    if(line)lines.push(line);
    return {key,leader,tanks,messages:[TANK_MESSAGE,...lines,TANK_QUESTION],index:0};
  }
  // Read the actual role icon, not the character's name, party position or leader.
  // Unknown/unrendered rows must not turn a partial roster into a single tank.
  function readPartyTanks(n,selfId){
    const unknown={complete:false,tanks:[]};
    try{
      const members=n?.community?.partyMembers;
      if(!(members instanceof Map))return unknown;
      const party=[...members.values()].filter(p=>p?.objectId>0&&p.objectId!==selfId);
      if(!party.length)return {complete:true,tanks:[]};
      const wnd=n.ui?.partyWnd, rows=wnd?.arrMembers;
      if(!Array.isArray(rows)||typeof wnd.rows?.get!=='function')return unknown;
      const tanks=[];let complete=true;
      for(const p of party){
        const row=rows.find(r=>r?.member?.objectId===p.objectId&&r.member.classId===p.classId);
        const extra=row&&wnd.rows.get(row), data=extra?.classIcon?.dataset;
        // The dataset is refreshed even before the texture loads. Ignore stale
        // class IDs when a member changes class or a party row is reused.
        const texture=data?.classId!=null
          ?(String(p.classId)===data.classId?data.texture:null)
          :extra?.classTexture;
        if(typeof texture!=='string'||!texture||!p.name){complete=false;continue;}
        if(texture===TANK_TEXTURE)tanks.push({id:p.objectId,name:p.name});
      }
      const leader=complete&&!tanks.length&&party.find(p=>p.objectId===n.community.partyLeaderId);
      return leader?{complete,tanks,leader:{id:leader.objectId,name:leader.name}}:{complete,tanks};
    }catch{return unknown;}
  }
  function resolveMainTank(roster,nick=''){
    const tanks=roster?.tanks??[];
    if(tanks.length===1&&roster.complete)return {status:'auto',tank:tanks[0]};
    if(tanks.length>=2){
      const name=String(nick).trim().toLowerCase();
      const matches=name?tanks.filter(p=>p.name.toLowerCase()===name):[];
      if(matches.length===1)return {status:'manual',tank:matches[0]};
      return {status:name?'invalid':'ambiguous',tank:null};
    }
    if(roster?.complete&&!tanks.length&&roster.leader?.id>0)return {status:'leader',tank:null,leader:roster.leader};
    return {status:roster?.complete?'none':'unknown',tank:null};
  }
  function supportTarget(choice){return choice.tank??choice.leader;}
  function tankStatus(selection){
    if(selection.leader)return 'Без танка. Лидер: '+selection.leader.name;
    if(selection.tank)return 'Основной танк: '+selection.tank.name;
    return {ambiguous:'Несколько танков — укажи ник',invalid:'Ник не совпадает с танком в группе',none:'Танк не найден',unknown:'Ожидаем данные ролей группы'}[selection.status]??'Ожидаем данные ролей группы';
  }
  function followState(n,me,leaderId){
    const self=n.actors?.objects?.get?.(me.objectId);
    const leader=n.actors?.objects?.get?.(leaderId), member=n.community?.partyMembers?.get?.(leaderId);
    const state=self?.actor?.movementComponent?.actorState;
    const pos=n.deps?.render?.player?.position;
    const teleporting=Boolean(n.movement?.teleportPending||n.movement?.teleportLoading||n.actors?.teleportInfoPending);
    return {leaderId:Number.isInteger(leaderId)&&leaderId>0?leaderId:null,
      generation:n.actors?.teleportGeneration??null,teleporting,
      leaderAvailable:leaderId!==me.objectId&&Boolean(member&&member.curHp>0&&leader?.objectId===leaderId&&leader.isRemoved===false&&!leader.isDead&&leader.actor),
      followingLeader:Boolean(leader?.actor&&state?.desired?.actor===leader.actor),
      desiredActor:state?.desired?.actor??null,locomotion:state?.locomotion===true,
      distance:distance(pos,leader?.actor?.position??leader?.position),
      positionValid:!!pos&&[pos.x,pos.y,pos.z].every(finite)};
  }
  class Adapter {
    constructor(getGame = ()=>globalThis.renderManager?.manGame, now=nowDefault) { this.getGame=getGame; this.now=now; this.systemObservers=new WeakMap(); }
    identity() {
      const game=this.getGame(), network=game?.manNetwork;
      return {game,network,character:network?.actors?.userInfo?.objectId};
    }
    capture(tankName='',bossId=null,collectUnknown=false) {
      const g = this.getGame(), n=g?.manNetwork, u=g?.manGUI, me=n?.actors?.userInfo;
      if (!n?.actors?.inWorld || !me?.objectId || !(n.community?.partyMembers instanceof Map) ||
          !(n.items?.inventory instanceof Map) || !(n.items?.sharedItemReuse instanceof Map) || !(n.items?.skills instanceof Map) ||
          !(u?.knownSkills instanceof Map) || !(u.skillCoolTimes instanceof Map) || !(u.gauges instanceof Map) ||
          typeof u.deps?.clock?.getCurrentTime !== 'function' || typeof n.combat?.useSkill !== 'function' ||
          typeof n.getTargetId !== 'function' || typeof n.requestPartyMemberAction !== 'function' || typeof n.useItem !== 'function') return null;
      if (![me.curHp,me.maxHp,me.curMp,me.maxMp].every(finite) || me.maxHp<=0 || me.maxMp<=0) return null;
      const gameNow=u.deps.clock.getCurrentTime();
      if (!finite(gameNow)) return null;
      const gauge=u.gauges.get(0);
      if (gauge && ![gauge.remaining,gauge.startedAt].every(finite)) return null;
      const cast = gauge ? Math.max(0,gauge.remaining-(gameNow-gauge.startedAt)) : 0;
      const group = [vitals(me,true,0)];
      for (const p of n.community.partyMembers.values()) {
        if (p.objectId===me.objectId || !p.objectId || ![p.curHp,p.maxHp].every(finite) || p.maxHp<=0) continue;
        // PartyPositions can retain old coordinates for seconds, including across teleports.
        // Only a currently present, non-removed world actor is a valid spatial target.
        const actor = n.actors.objects?.get?.(p.objectId);
        const live = actor?.objectId===p.objectId && actor.isRemoved===false;
        const member=vitals(p,false,live?distance(n.deps?.render?.player?.position??me,actor.actor?.position??actor.position):null,live?actor:undefined);
        member.corpse=live&&actor.isDead===true&&p.curHp===0;
        group.push(member);
      }
      const scan=scanSummons(n,me,collectUnknown),summons=scan.summons;
      let strings;
      try { strings=n.ui?.getStrings?.(); } catch { /* game resources may still be loading */ }
      // Status UI is authoritative for effects; unknown data is not an empty list.
      const ui=n.ui, infos=strings?.skillInfos;
      const readEffects=(arr,p)=>{
        if(collectUnknown)p.unrecognizedDebuffs=Array.isArray(arr)?[]:null;
        if(!Array.isArray(arr))return null;
        return arr.flatMap(x=>{
          const info=infos?.[x?.id+':'+x?.level],category=C.classify(x,info);
          if(category)return [{id:x.id,level:x.level,duration:x.duration,category}];
          if(collectUnknown&&info?.isDebuff===true&&finite(x?.id)&&finite(x?.level))
            p.unrecognizedDebuffs.push({id:x.id,level:x.level,name:info.name??null});
          return [];
        });
      };
      const own=ui?.abnormalStatusWnd;
      const ownEffects=Array.isArray(own?.effects)?[...own.effects,...(Array.isArray(own.secondaryEffects)?own.secondaryEffects:[]),...(own.shortEffect?.id?[own.shortEffect]:[])]:null;
      group[0].effects=readEffects(ownEffects,group[0]);
      // These effects are not cure targets, but a disabled bishop must not spam casts.
      group[0].magicBlocked=ownEffects?.some(x=>{
        const i=infos?.[x?.id+':'+x?.level];
        return i?.isDebuff===true&&(/sleep|petrif|medusa|stun|shock|heroic grandeur|сон|окамен|медуз|оглуш/i.test(i.name||''));
      })===true;
      const rows=ui?.partyWnd?.arrMembers;
      for(const p of group.slice(1)){
        const row=Array.isArray(rows)?rows.find(r=>r.member?.objectId===p.id):null;
        const networkEffects=n.community?.partyEffects?.get?.(p.id);
        const fallback=Array.isArray(networkEffects)&&networkEffects.every(x=>finite(x?.id)&&finite(x?.level))?networkEffects:null;
        const raw=Array.isArray(row?.arrEffects)?row.arrEffects:fallback;
        p.effects=readEffects(raw,p);p.celestial=Array.isArray(raw)?raw.some(e=>e.id===1418):null;
        p.noblesse=Array.isArray(raw)&&raw.every(e=>finite(e?.id))?raw.some(e=>e.id===1323):null;
      }
      const skills={};
      for (const [k,d] of Object.entries(SKILLS)) {
        const level = u.knownSkills.get(d.id), learned=n.items.skills.get(d.id);
        if (!level || !learned || learned.isPassive) { skills[k]={level:0,ready:false,cooldown:null,mp:d.mp,heal:d.heal,time:d.time}; continue; }
        const cd = u.skillCoolTimes.get(`${d.id}:${level}`);
        const cooldown = cd ? (finite(cd.endsAt)?Math.max(0,cd.endsAt-gameNow):null) : 0;
        const info=strings?.skillInfos?.[`${d.id}:${level}`];
        const power=Number(info?.description?.match(/\bPower\s+(\d+(?:\.\d+)?)/i)?.[1]);
        const estimatedHeal = power>0 && d.power>0 ? Math.round(power + (d.heal-d.power)) : d.heal;
        // Only a planning estimate. Real cast timing is always read from gauge 0.
        const ratio=me.castSpd>0?532/me.castSpd:1;
        const time=d.time*ratio; // all measured on this client at 532 Cast Speed
        skills[k]={level,ready:cooldown===0,cooldown,mp:finite(info?.mpConsume)&&info.mpConsume>=0?info.mpConsume:d.mp,
          range:k==='massResurrection'?750:finite(info?.range)&&info.range>0?info.range:d.range,heal:estimatedHeal,time,cdStart:cd?.startedAt??null};
      }
      const oathLevel=u.knownSkills.get(OATH_ID), oathLearned=n.items.skills.get(OATH_ID);
      const oathCd=u.skillCoolTimes.get(`${OATH_ID}:${oathLevel}`);
      const oathInfo=strings?.skillInfos?.[`${OATH_ID}:${oathLevel}`];
      const oath={known:!!oathLevel&&!!oathLearned&&!oathLearned.isPassive,
        ready:!oathCd||finite(oathCd.endsAt)&&oathCd.endsAt<=gameNow,
        inCombat:me.isInCombat!==false,mp:finite(oathInfo?.mpConsume)?oathInfo.mpConsume:0};
      const inv=n.items.inventory, pot=[...inv.values()].find(i=>i.itemId===ITEMS.mana && i.count>0);
      const pc=n.items.sharedItemReuse.get(ITEMS.mana);
      const tankRoster=readPartyTanks(n,me.objectId), tankId=supportTarget(resolveMainTank(tankRoster,tankName))?.id;
      const selfActor=n.actors.objects?.get?.(me.objectId);
      const liveSelf=selfActor?.objectId===me.objectId&&selfActor.isRemoved===false;
      const actorHp=liveSelf&&finite(selfActor.curHp)&&finite(selfActor.maxHp)&&selfActor.maxHp>0;
      const damageVitals={hp:actorHp?selfActor.curHp:me.curHp,maxHp:actorHp?selfActor.maxHp:me.maxHp,
        hpSource:actorHp?'actor':'userInfo',cp:me.curCp,maxCp:me.maxCp};
      const nativeIdle=liveSelf&&selfActor.skill===null&&selfActor.pendingSkill===null;
      const nativeBusy=liveSelf&&(selfActor.skill!=null||selfActor.pendingSkill!=null);
      const enemy=n.actors.objects?.get?.(bossId);
      const boss=bossValid(enemy,strings)?{id:enemy.objectId,npcId:enemy.npcId,name:enemy.name,distance:distance(n.deps?.render?.player?.position??me,enemy.actor?.position??enemy.position)}:null;
      return {boss,bossDiagnostic:collectUnknown&&bossId!=null?bossInfo(enemy,strings):null,damageVitals,game:g,network:n, self:group[0],group,summons,summonCandidates:scan.candidates,summonObserved:scan.observed,actorCount:n.actors.objects?.size??null,skills,oath,tankRoster,tankName,inParty:inParty(n,me.objectId),follow:followState(n,me,tankId),cast,castStart:gauge?.startedAt??null,nativeIdle,nativeBusy,gameNow,target:n.getTargetId(),
        castSpd:me.castSpd, shots:blessedShotState(n,strings), ore:itemCount(inv,ITEMS.ore), potions:itemCount(inv,ITEMS.mana), holyWater:itemCount(inv,ITEMS.holyWater),
        potionObjectId:pot?.objectId??null,potionCooldown:itemCooldown(n.items.sharedItemReuse,ITEMS.mana,this.now()),potionReceived:pc?.receivedAt??null};
    }
    select(s,id) { if(s.network.getTargetId()!==id)s.network.requestPartyMemberAction(id,false,false); }
    selectSummon(s,id) {
      // Use the ordinary world-object selection path, not party-member action.
      if(s.network.getTargetId()!==id&&typeof s.network.session?.game?.action==='function'){
        const pos=s.network.deps?.render?.player?.position??s.network.actors.userInfo;
        s.network.session.game.action(id,pos,false);return true;
      }
      return s.network.getTargetId()===id;
    }
    selectEnemy(s,id) {
      if(s.network.getTargetId()!==id)s.network.session.game.action(id,s.network.deps.render.player.position,false);
    }
    observeNoblesseRequests(n,notify,diagnostic=()=>{},onNumber=null){
      const key='exL2wChannelText',routes=['chatSwitch','channelChatWnd'];
      const hooks=new Map(),received=Object.fromEntries(routes.map(r=>[r,0]));
      // One server message can arrive through both UI routes (even as copies).
      // Bound the replay cache; retain it across UI hook refreshes for this session.
      const recent=new Map();
      let active=true,dispatch=null;
      const report=(type,data)=>{try{diagnostic(type,data);}catch{}};
      const restore=h=>{
        h.active=false;
        try{if(h.o[key]===h.wrapper){if(h.own)Object.defineProperty(h.o,key,h.own);else delete h.o[key];}}catch{}
      };
      const refresh=()=>{
        if(!active)return;
        for(const route of routes){
          const o=n?.ui?.[route],old=hooks.get(route);
          if(old&&old.o===o&&o?.[key]===old.wrapper)continue;
          if(old){restore(old);hooks.delete(route);}
          const original=o?.[key];
          if(typeof original!=='function')continue;
          // UI objects may alias each other; don't wrap the same property twice.
          if([...hooks.values()].some(h=>h.o===o&&o[key]===h.wrapper))continue;
          const h={o,own:Object.getOwnPropertyDescriptor(o,key),active:true,wrapper:null};
          h.wrapper=function(...args){
            // Copy primitive fields BEFORE native handling: the client can mutate
            // or consume its message object while rendering/dispatching it.
            let m=null;
            if(active&&h.active)try{
              received[route]++;
              const raw=args[0];
              if(raw?.text==='НОБЛ'||(onNumber&&typeof raw?.text==='string'&&/^[1-9]$/.test(raw.text)))m={kind:raw.kind,channel:raw.channel,backlog:raw.backlog,senderId:raw.senderId,time:raw.time,text:raw.text};
            }catch{}
            const root=dispatch===null;
            if(root)dispatch=new Set();
            try{
              const result=original.apply(this,args);
              if(m&&active&&h.active)try{
                const valid=m.kind===4&&m.channel===0&&m.backlog===false&&Number.isSafeInteger(m.senderId)&&m.senderId>0;
                if(m.text==='НОБЛ')report('receive',{route,...m,valid});
                if(valid){
                  const timed=Number.isSafeInteger(m.time)&&m.time>0;
                  const eventKey=m.senderId+':'+(timed?m.time:'untimed')+':'+m.text;
                  if(dispatch.has(eventKey)||(timed&&recent.has(eventKey))){
                    report('duplicate-route',{route,id:m.senderId,time:m.time??null});
                  }else{
                    dispatch.add(eventKey);
                    if(timed){
                      recent.set(eventKey,true);
                      if(recent.size>512)recent.delete(recent.keys().next().value);
                    }
                    if(m.text==='НОБЛ')notify(m.senderId,route);else onNumber?.(m.senderId,Number(m.text));
                  }
                }
              }catch(e){report('error',{route,stage:'delivery',message:String(e?.message??e).slice(0,200)});}
              return result;
            }finally{if(root)dispatch=null;}
          };
          try{o[key]=h.wrapper;}catch{continue;}
          if(o[key]!==h.wrapper)continue;
          hooks.set(route,h);
        }
        const paths=[...hooks.keys()].sort().join(',');
        if(paths!==refresh.last){refresh.last=paths;report('hook',{paths:[...hooks.keys()]});}
      };
      const cleanup=()=>{active=false;for(const h of hooks.values())restore(h);hooks.clear();};
      cleanup.refresh=refresh;
      cleanup.status=()=>({paths:[...hooks.keys()],received:{...received}});
      refresh();
      return cleanup;
    }
    observeSystemMessages(n,notify){
      const o=n?.community,key='readSystemMessage',original=o?.[key];
      if(typeof original!=='function')return null;
      let shared=this.systemObservers.get(o);
      // One shared observer for Mana Burn and incoming damage; toggling either
      // subscriber cannot detach the other's hook or leave a stale callback.
      if(!shared||o[key]!==shared.wrapper){
        const own=Object.getOwnPropertyDescriptor(o,key),listeners=new Set();
        const wrapper=function(...args){
          const result=original.apply(this,args);
          for(const callback of listeners)try{callback(result);}catch{}
          return result;
        };
        try{o[key]=wrapper;}catch{return null;}
        if(o[key]!==wrapper)return null;
        shared={wrapper,listeners,restore:()=>{if(o[key]===wrapper){if(own)Object.defineProperty(o,key,own);else delete o[key];}}};
        this.systemObservers.set(o,shared);
      }
      shared.listeners.add(notify);
      const cleanup=()=>{
        shared.listeners.delete(notify);
        if(shared.listeners.size)return;
        shared.restore();
        if(this.systemObservers.get(o)===shared)this.systemObservers.delete(o);
      };
      cleanup.active=()=>n.community===o&&o[key]===shared.wrapper&&shared.listeners.has(notify);
      return cleanup;
    }
    observeBurnResults(n,notify){
      return this.observeSystemMessages(n,m=>{if(m?.id===1867)notify(m);});
    }
    cast(s,id) { s.network.combat.useSkill(id); }
    drink(s) { s.network.useItem(s.potionObjectId); }
    startFollow(s,id) {
      // Exactly the two native clicks confirmed in the live client.
      const n=s.network, current=this.identity(), me=n.actors?.userInfo;
      if(current.network!==n||current.character!==s.self.id||!n.actors.inWorld||!me||me.curHp<=0||me.isAlikeDead||me.isDead)return false;
      const f=followState(n,me,supportTarget(resolveMainTank(readPartyTanks(n,me.objectId),s.tankName))?.id);
      if(!inParty(n,me.objectId)||f.teleporting||f.generation!==s.follow.generation||f.leaderId!==id||!f.leaderAvailable||!f.positionValid||f.locomotion||f.desiredActor)return false;
      n.requestPartyMemberAction(id,false,false);
      n.requestPartyMemberAction(id,false,false);
      return true;
    }
    cancelFollow(s,id) {
      const n=s.network, current=this.identity(), me=n.actors?.userInfo;
      if(current.network!==n||current.character!==s.self.id||!n.actors.inWorld||!me||me.curHp<=0||me.isAlikeDead||me.isDead)return false;
      const f=followState(n,me,id);
      if(f.teleporting||f.generation!==s.follow.generation||!f.positionValid)return false;
      const previous=n.actors.objects?.get?.(id)?.actor;
      // Do not interrupt a different manually selected follow or ground movement.
      if(f.desiredActor&&f.desiredActor!==previous||!f.desiredActor&&f.locomotion)return true;
      const p=n.deps.render.player.position, from={x:p.x,y:p.y,z:p.z};
      const g=n.session?.game;
      if(typeof g?.moveBackwardToLocation!=='function')return false;
      // A zero-distance move and Cancel Target do NOT stop server-side Follow.
      g.moveBackwardToLocation({...from,x:from.x+30},from);
      return true;
    }
    observeOwnSkills(n,notify,diagnostic=()=>{}) {
      const combat=n?.combat;
      if(typeof combat?.startServerSkill!=='function'||typeof combat.stopSkill!=='function')return null;
      const clean=[];
      const leaderAction=(id,targetId,source)=>{
        if(!n.actors?.inWorld||!id||id===n.actors.userInfo?.objectId||id!==n.community?.partyLeaderId||
           !n.community.partyMembers?.has(id)||!targetId||targetId===id)return;
        const enemy=n.actors.objects?.get(targetId);
        if(!enemy?.isAttackable||!bossValid(enemy,n.ui?.getStrings?.()))return;
        if(!readPartyTanks(n,n.actors.userInfo.objectId).leader)return;
        notify({type:'leader-action',casterId:id,targetId,source});
      };
      const emit=(type,id,skill,targetId,seconds,transient,castRef)=>{
        const me=n.actors?.userInfo;
        if(!n.actors?.inWorld||!me||me.curHp<=0||me.isDead||me.isAlikeDead)return;
        if(type==='start'&&skill===SKILLS.balance.id&&(id===me.objectId||n.community?.partyMembers?.has(id))&&finite(seconds)&&seconds>=0&&seconds<=60)
          notify({type:'balance',duration:seconds*1000});
        if(type==='start'&&id!==me.objectId&&skill===28&&n.community?.partyMembers?.has(id)){notify({type:'aggro',casterId:id,targetId});return;}
        if(id!==me.objectId){
          if(type==='start'&&skill>0&&skill!==18&&!transient)leaderAction(id,targetId,'skill');
          return;
        }
        if(type==='start'&&(transient||!Object.values(SKILLS).some(d=>d.id===skill)||!finite(seconds)||seconds<0||seconds>60))return;
        notify({type,skill,targetId,duration:seconds*1000,castRef});
      };
      try{
        for(const [key,extract] of [
          ['startServerSkill',a=>emit('start',a[0]?.objectId,a[2],a[1],a[4],a[6],a[0]?.skill)],
          ['stopSkill',(a,before)=>{if(before===null){if(a[0]===n.actors?.userInfo?.objectId)notify({type:'wake'});return;}emit('stop',a[0],before?.id,undefined,undefined,undefined,before);}]
        ]){
          const original=combat[key],own=Object.getOwnPropertyDescriptor(combat,key);
          const wrapper=function(...args){
            const actor=key==='stopSkill'?n.actors?.objects?.get?.(args[0]):undefined;
            const before=actor?.skill??actor?.pendingSkill??(actor?.skill===null&&actor?.pendingSkill===null?null:undefined);
            const ownCast=(key==='stopSkill'?args[0]:args[0]?.objectId)===n.actors?.userInfo?.objectId;
            const entered=ownCast?nowDefault():null;
            const result=original.apply(this,args);
            try{
              if(ownCast)diagnostic('native-hook',{method:key,entered,returned:nowDefault(),skill:key==='stopSkill'?before?.id??null:args[2],before:key==='stopSkill'?(before===null?'idle':before===undefined?'unknown':'active'):null});
              extract(args,before);
            }catch{}return result;
          };
          combat[key]=wrapper;
          if(combat[key]!==wrapper)throw Error('hook unavailable');
          clean.push(()=>{if(combat[key]===wrapper){if(own)Object.defineProperty(combat,key,own);else delete combat[key];}});
        }
      }catch{for(const undo of clean.reverse())try{undo();}catch{}return null;}
      // Native attack events identify the attacker and the actual hit target.
      if(typeof combat.startServerAttack==='function')try{
        const key='startServerAttack',original=combat[key],own=Object.getOwnPropertyDescriptor(combat,key);
        const wrapper=function(...args){
          const result=original.apply(this,args);
          try{leaderAction(args[0]?.objectId,args[1]?.[0]?.targetObjectId,'attack');}catch{}
          return result;
        };
        combat[key]=wrapper;
        if(combat[key]===wrapper)clean.push(()=>{if(combat[key]===wrapper){if(own)Object.defineProperty(combat,key,own);else delete combat[key];}});
      }catch{}
      // The client calls setupGauge for changes to its own cast gauge.
      // Waking is not proof of a cast: the state machine still reads the gauge
      // and matches native skill events before issuing another command.
      const ui=n.ui;
      if(typeof ui?.setupGauge==='function')try{
        const key='setupGauge',original=ui[key],own=Object.getOwnPropertyDescriptor(ui,key);
        const wrapper=function(...args){const result=original.apply(this,args);if(args[0]===0)try{notify({type:'wake'});}catch{}return result;};
        ui[key]=wrapper;
        if(ui[key]===wrapper)clean.push(()=>{if(ui[key]===wrapper){if(own)Object.defineProperty(ui,key,own);else delete ui[key];}});
      }catch{}
      return ()=>{for(const undo of clean.reverse())try{undo();}catch{}};
    }
    observeState(n,notify) {
      // Only local state already observed in the client. Optional hooks are
      // restored exactly, and the 50 ms poll remains the authoritative fallback.
      const clean=[];
      const emit=type=>{try{notify({type});}catch{}};
      const snapshot=()=>{
        const me=n?.actors?.userInfo,actor=n?.actors?.objects?.get?.(me?.objectId);
        return [me?.objectId,me?.curHp,me?.maxHp,me?.curMp,actor?.curHp,actor?.maxHp,
          ...Array.from(n.community?.partyMembers?.values?.()??[],p=>[p.objectId,p.curHp,p.maxHp,p.curMp].join(':')),
          ...scanSummons(n,me).candidates.map(p=>[p.id,p.hp,p.maxHp,p.dead,p.ownerId].join(':'))].join('|');
      };
      let previous=snapshot();
      const changed=()=>{const current=snapshot();if(current!==previous){previous=current;emit('hp');}};
      // Native status events run even when the party window is not redrawn.
      // Compare only after the original method has applied its local state.
      for(const [object,key] of [[n?.community,'onStatusUpdate'],[n?.actors,'onStatusUpdate'],[n?.actors,'onUserInfo'],[n?.ui?.partyWnd,'update']]){
        if(typeof object?.[key]!=='function')continue;
        try{
          const original=object[key],own=Object.getOwnPropertyDescriptor(object,key);
          const wrapper=function(...args){
            const result=original.apply(this,args);
            try{changed();}catch{}
            return result;
          };
          object[key]=wrapper;
          if(object[key]===wrapper)clean.push(()=>{if(object[key]===wrapper){if(own)Object.defineProperty(object,key,own);else delete object[key];}});
        }catch{}
      }
      // Watch only existing configurable writable own data fields. Never
      // replace native accessor descriptors or send a command from a setter.
      const watch=(object,key,type)=>{
        try{
          const d=Object.getOwnPropertyDescriptor(object,key);
          if(!d?.configurable||!d.writable||!Object.hasOwn(d,'value'))return;
          let value=d.value;
          const get=()=>value,set=next=>{const changed=next!==value;value=next;if(changed){try{if(type==='hp')previous=snapshot();emit(type);}catch{}}};
          Object.defineProperty(object,key,{configurable:true,enumerable:d.enumerable,get,set});
          clean.push(()=>{if(Object.getOwnPropertyDescriptor(object,key)?.get===get)Object.defineProperty(object,key,{...d,value});});
        }catch{}
      };
      const me=n?.actors?.userInfo,actor=n?.actors?.objects?.get?.(me?.objectId);
      watch(me,'curHp','hp');
      watch(actor,'selectedId','target');
      return clean.length?()=>{for(const undo of clean.reverse())try{undo();}catch{}}:null;
    }
    observeOath(n,notify) {
      const combat=n?.combat;
      if(typeof combat?.startServerSkill!=='function'||typeof combat.stopSkill!=='function')return null;
      const clean=[];
      const emit=(type,id,skill,duration,stamp)=>{
        const me=n.actors?.userInfo;
        if(!n.actors?.inWorld||!me||me.curHp<=0||me.isDead||me.isAlikeDead||
           id===me.objectId||!n.community?.partyMembers?.has(id))return;
        if(type==='start'&&skill!==OATH_ID)return;
        notify({type,id,skill,duration,stamp,generation:n.actors.teleportGeneration??null});
      };
      try{
        for(const [key,extract] of [
          ['startServerSkill',a=>emit('start',a[0]?.objectId,a[2],a[4],a[7])],
          ['stopSkill',a=>emit('stop',a[0])]
        ]){
          const original=combat[key], own=Object.getOwnPropertyDescriptor(combat,key);
          const wrapper=function(...args){
            const result=original.apply(this,args);
            try{extract(args);}catch{/* Optional observer cannot affect game. */}
            return result;
          };
          combat[key]=wrapper;
          if(combat[key]!==wrapper)throw Error('hook unavailable');
          clean.push(()=>{if(combat[key]===wrapper){if(own)Object.defineProperty(combat,key,own);else delete combat[key];}});
        }
      }catch{for(const undo of clean.reverse())try{undo();}catch{}return null;}
      return ()=>{for(const undo of clean.reverse())try{undo();}catch{}};
    }
    observeHits(n,notify) {
      const confirmed=()=>{
        const id=n.actors?.userId, me=n.actors?.userInfo;
        if(n.actors?.inWorld&&me?.objectId===id&&me.curHp>0&&!me.isDead&&!me.isAlikeDead&&inParty(n,id))notify(id);
      };
      const clean=[];
      const combat=n?.combat, original=combat?.readAttackHit;
      if(typeof original==='function'){
        const own=Object.getOwnPropertyDescriptor(combat,'readAttackHit');
        const wrapper=function(...args){
          // Keep the original result, arguments, this, and error semantics.
          const hit=original.apply(this,args);
          try{if(hit?.targetObjectId===n.actors?.userId&&!hit.isMiss&&finite(hit.damage)&&hit.damage>0)confirmed();}catch{}
          return hit;
        };
        try{
          combat.readAttackHit=wrapper;
          if(combat.readAttackHit===wrapper)clean.push(()=>{
            if(combat.readAttackHit!==wrapper)return;
            if(own)Object.defineProperty(combat,'readAttackHit',own);
            else delete combat.readAttackHit;
          });
        }catch{}
      }
      // ID 36 is the verified incoming-damage event for both skills and
      // regular hits. Ignore resistance, dodges, outgoing damage and malformed values.
      const undo=this.observeSystemMessages(n,m=>{
        const amount=m?.params?.[1];
        if(m?.id===36&&typeof m.params?.[0]==='string'&&m.params[0]&&typeof amount==='string'&&/^\d+$/.test(amount)&&finite(Number(amount))&&Number(amount)>0)confirmed();
      });
      if(undo)clean.push(undo);
      return clean.length?()=>{for(const restore of clean.reverse())try{restore();}catch{}}:null;
    }
    sendAttackAlert(s) { return this.sendPartyAlert(s,ATTACK_MESSAGE); }
    sendPartyAlert(s,message) {
      const n=s.network, current=this.identity(), me=n.actors?.userInfo, g=n.session?.game;
      if(current.network!==n||current.character!==s.self.id||!n.actors?.inWorld||!me||me.curHp<=0||me.isDead||me.isAlikeDead||!inParty(n,me.objectId)||typeof g?.requestL2wChannelSay!=='function')return false;
      g.requestL2wChannelSay(4,message,0);
      return true;
    }
    enableShots(s) {
      // The client shortcut handler calls this exact method with item ID and a boolean.
      // Set true explicitly, never toggle off. No inventory slot or shortcut is required.
      if(s.shots?.state==='inactive'&&s.shots.supported)
        s.network.session.game.requestAutoSoulShot(s.shots.itemId,true);
    }
  }
  const POLL=50, TARGET_TIMEOUT=1800, START_TIMEOUT=2200, FAST_START_TIMEOUT=1200, POTION_TIMEOUT=1800, HP_TIMEOUT=450, EMERGENCY_HP_TIMEOUT=150, RETRY_TIMEOUT=1800, SHOT_RETRY=5000;
  // Per-tab journal, survives F5. No time-based truncation; storage errors are visible
  // and recording continues in memory. No game objects, packets, credentials or chat history.
  // Lossless, independently decodable 64-event chunks. State snapshots share
  // most of their fields; store only changed paths against the prior snapshot.
  // Non-state events and old array chunks retain their original format.
  function journalDiff(before,after,path,changes){
    if(before===after)return;
    if(before&&after&&typeof before==='object'&&typeof after==='object'&&Array.isArray(before)===Array.isArray(after)&&(!Array.isArray(before)||before.length===after.length)){
      for(const k of Object.keys(before))if(!Object.hasOwn(after,k))changes.push([path.concat(k)]);
      for(const k of Object.keys(after))journalDiff(before[k],after[k],path.concat(k),changes);
    }else changes.push([path,after]);
  }
  function appendJournalChunk(cache,events,start){
    if(!cache||cache.start!==start)cache={start,encoded:[],previous:null};
    for(let i=cache.encoded.length;i<events.length;i++){
      const e=events[i];let result=e;
      if(e.type==='state'){
        const changes=[];if(cache.previous)journalDiff(cache.previous,e,[],changes);
        const delta={d:changes};
        if(cache.previous&&JSON.stringify(delta).length<JSON.stringify(e).length)result=delta;
        cache.previous=e;
      }
      cache.encoded.push(JSON.stringify(result));
    }
    return cache;
  }
  function decodeJournalChunk(raw){
    const chunk=JSON.parse(raw||'[]');if(Array.isArray(chunk))return chunk;
    if(chunk?.v!==1||!Array.isArray(chunk.events))throw new Error('unknown journal format');
    let previous=null;
    return chunk.events.map(e=>{
      if(Array.isArray(e.d)){
        if(!previous)throw new Error('missing journal base');
        e.d.forEach(([path])=>{if(!Array.isArray(path)||!path.length||path.some(k=>['__proto__','constructor','prototype'].includes(k)))throw new Error('invalid journal path');});
        const next=JSON.parse(JSON.stringify(previous));
        for(const [path,value] of e.d){
          let parent=next;for(const k of path.slice(0,-1))parent=parent[k];
          if(value===undefined)delete parent[path.at(-1)];else parent[path.at(-1)]=value;
        }
        // Clone before the next patch so no previous export event can be mutated.
        e=next;
      }
      if(e.type==='state')previous=e;
      return e;
    });
  }
  class Journal {
    constructor(storage){
      this.storage=storage;this.encodedChunk=null;this.flushDue=false;this.flushMs=null;this.active=false;this.data=null;this.lastSample=-Infinity;this.lastFingerprint=null;this.lastStateAt=-Infinity;this.persisted=0;this.storageError=false;this.storageErrorReason=null;
      this.id=null;this.sequence=0;this.archive=new Map();this.limit=10;this.revision=0;
    }
    storageFailed(error){
      this.storageError=true;
      this.storageErrorReason=error?.name==='QuotaExceededError'||/quota/i.test(String(error?.message??''))?'quota':'unavailable';
      if(this.data)this.data.storageErrorReason=this.storageErrorReason;
      this.revision++;
    }
    get store(){try{return this.storage??globalThis.sessionStorage;}catch{return null;}}
    get key(){return 'aybolit-diagnostic-v2';}
    get legacyKey(){return 'aybolit-diagnostic-v1';}
    sessionKey(id){return id==='legacy'?this.legacyKey:this.key+':'+id;}
    meta(data){const {events,...meta}=data;return {...meta,count:events.length};}
    readMeta(id){
      try{const meta=JSON.parse(this.store?.getItem(this.sessionKey(id))??'null');
        return meta&&Number.isSafeInteger(meta.count)&&meta.count>=0&&typeof meta.startedAt==='string'?meta:null;
      }catch{return null;}
    }
    list(){
      const entries=new Map();const st=this.store;
      try{if(st){for(let i=0;i<st.length;i++){
        const k=st.key(i);const id=k===this.legacyKey?'legacy':k?.startsWith(this.key+':')?k.slice(this.key.length+1):null;
        if(!id||id.includes(':'))continue;
        const meta=this.readMeta(id);if(meta)entries.set(id,{...meta,id,sequence:meta.sequence??0,recording:false});
      }}}catch{/* In-memory copies remain available. */}
      for(const [id,data] of this.archive)entries.set(id,{...this.meta(data),id,recording:false,storageError:true});
      if(this.data)entries.set(this.id,{...this.meta(this.data),id:this.id,recording:this.active,storageError:this.storageError});
      return [...entries.values()].sort((a,b)=>b.sequence-a.sequence||b.startedAt.localeCompare(a.startedAt));
    }
    remove(id){
      const st=this.store,key=this.sessionKey(id);
      try{if(st){for(let i=st.length-1;i>=0;i--){const k=st.key(i);if(k===key||k?.startsWith(key+':'))st.removeItem(k);}}}catch(e){this.storageFailed(e);}
      this.archive.delete(id);
    }
    prune(){for(const meta of this.list().slice(this.limit))this.remove(meta.id);}
    detach(){
      if(this.active)this.end('interrupted');
      if(this.data&&this.storageError)this.archive.set(this.id,this.data);
      this.encodedChunk=null;this.flushDue=false;this.flushMs=null;this.data=null;this.id=null;this.persisted=0;this.active=false;this.storageError=false;this.storageErrorReason=null;this.revision++;
    }
    clear(){
      const st=this.store;
      this.storageError=false;this.storageErrorReason=null;
      try{if(st){for(let i=st.length-1;i>=0;i--){const k=st.key(i);if(k===this.key||k?.startsWith(this.key+':')||k===this.legacyKey||k?.startsWith(this.legacyKey+':'))st.removeItem(k);}}}catch(e){this.storageFailed(e);}
      this.archive.clear();this.encodedChunk=null;this.flushDue=false;this.flushMs=null;this.data=null;this.id=null;this.persisted=0;this.active=false;this.revision++;
    }
    start(settings,character,dry,partial){
      this.detach();this.sequence=Math.max(this.sequence,...this.list().map(x=>x.sequence??0))+1;
      this.id=String(this.sequence);this.active=true;this.lastSample=-Infinity;this.lastFingerprint=null;this.lastStateAt=-Infinity;
      this.data={schema:1,version:VERSION,sequence:this.sequence,character,dry,startedAt:new Date().toISOString(),partial,endedAt:null,events:[]};
      this.add('start',{settings});this.flush();this.revision++;
    }
    resume(settings,character,dry){
      if(!this.data||this.data.character!==character){this.start(settings,character,dry,true);return;}
      this.active=true;this.data.endedAt=null;this.data.partial=true;this.lastSample=-Infinity;
      this.add('recording-resumed',{settings});this.flush();this.revision++;
    }
    add(type,data={}){
      if(!this.active)return;
      this.data.events.push(JSON.parse(JSON.stringify({time:new Date().toISOString(),type,...data})));
    }
    flush(){
      if(!this.data||this.storageError||this.persisted===this.data.events.length){this.flushDue=false;return;}
      const started=nowDefault();
      try{
        const st=this.store;if(!st)throw new Error('storage unavailable');
        const entries=this.data.events,key=this.sessionKey(this.id);
        // Only rewrite the current unfinished chunk, never the entire session.
        for(let i=Math.floor(this.persisted/64)*64;i<entries.length;i+=64){
          this.encodedChunk=appendJournalChunk(this.encodedChunk,entries.slice(i,i+64),i);
          st.setItem(key+':'+Math.floor(i/64),'{"v":1,"events":['+this.encodedChunk.encoded.join(',')+']}');
        }
        st.setItem(key,JSON.stringify(this.meta(this.data)));
        this.persisted=entries.length;
      }catch(e){
        this.storageFailed(e);
        // Keep the last fully committed count, never claim the unpersisted tail survived F5.
        try{const meta=this.readMeta(this.id);if(meta)this.store.setItem(this.sessionKey(this.id),JSON.stringify({...meta,storageError:true,storageErrorReason:this.storageErrorReason}));}catch{}
      }finally{this.flushMs=nowDefault()-started;this.flushDue=false;}
    }
    recoverQuota(){
      // Only evict archived sessions at the end of recording, never inside a healing tick.
      const st=this.store;if(!st||this.storageErrorReason!=='quota')return;
      const key=this.sessionKey(this.id),snapshot=id=>{
        const prefix=this.sessionKey(id),items=[];
        for(let i=0;i<st.length;i++){const k=st.key(i);if(k===prefix||k?.startsWith(prefix+':'))items.push([k,st.getItem(k)]);}
        return items;
      };
      const quota=e=>e?.name==='QuotaExceededError'||/quota/i.test(String(e?.message??''));
      let original;const evicted=[];
      try{original=snapshot(this.id);}catch(e){this.storageFailed(e);return;}
      const candidates=this.list().filter(m=>m.id!==this.id).reverse();
      let next=0;
      const write=(k,v)=>{
        for(;;){
          try{st.setItem(k,v);return;}catch(e){
            if(!quota(e))throw e;
            let victim,items;
            while(next<candidates.length){
              victim=candidates[next++];items=snapshot(victim.id);
              if(items.length)break;
            }
            if(!items?.length)throw e;
            evicted.push({id:victim.id,items});
            for(const [oldKey] of items)st.removeItem(oldKey);
          }
        }
      };
      try{
        const entries=this.data.events;
        const clean={...this.data};delete clean.storageErrorReason;
        for(let i=0;i<entries.length;i+=64){
          const chunk=appendJournalChunk(null,entries.slice(i,i+64),i);
          write(key+':'+Math.floor(i/64),'{"v":1,"events":['+chunk.encoded.join(',')+']}');
        }
        write(key,JSON.stringify(this.meta(clean)));
        for(const {id} of evicted)this.archive.delete(id);
        delete this.data.storageErrorReason;this.storageError=false;this.storageErrorReason=null;
        this.persisted=entries.length;this.encodedChunk=null;
      }catch(e){
        // If even an empty archive cannot fit this session, restore the previous
        // sessions and keep the new complete journal available in memory.
        try{
          for(const [k] of snapshot(this.id))st.removeItem(k);
          for(const {items} of evicted)for(const [k,v] of items)st.setItem(k,v);
          for(const [k,v] of original)st.setItem(k,v);
        }catch(restoreError){this.storageFailed(restoreError);return;}
        this.storageFailed(e);
      }finally{this.revision++;}
    }
    end(reason){
      if(!this.active)return;
      if(reason==='recording-disabled')this.data.partial=true;
      this.add('end',{reason});this.data.endedAt=new Date().toISOString();this.active=false;this.flush();if(this.storageErrorReason==='quota')this.recoverQuota();this.prune();this.revision++;
    }
    snapshot(s,c,t,choose){
      if(!this.active||t-this.lastSample<1000)return;
      this.lastSample=t;
      const decision=choose(), f=s.follow;
      const state={
        thresholds:c.config,active:[...c.active],emergencyCare:[...c.emergencyCare],settling:[...c.settling.keys()],blocked:[...c.blocked],
        group:s.group.map(p=>({id:p.id,name:p.name,hp:p.hp,maxHp:p.maxHp,mp:p.mp,maxMp:p.maxMp,distance:p.distance,dead:p.dead,corpse:!!p.corpse,celestial:p.celestial??null,noblesse:p.noblesse??null,lossRate:p.lossRate??0,effects:p.effects??null,unrecognizedDebuffs:p.unrecognizedDebuffs??null,magicBlocked:!!p.magicBlocked})),
        summonCandidates:s.summonObserved??[],actorCount:s.actorCount??null,summonProbe:c.summonProbe??null,
        summons:(s.summons??[]).map(p=>({id:p.id,name:p.name,owner:p.owner,ownerId:p.ownerId,npcId:p.npcId,hp:p.hp,maxHp:p.maxHp,distance:p.distance,dead:p.dead,lossRate:p.lossRate??0})),
        skills:Object.fromEntries(Object.entries(s.skills).map(([k,v])=>[k,{level:v.level,ready:v.ready,cooldown:v.cooldown,mp:v.mp,time:v.time,range:v.range??null,heal:v.heal??null}])),
        resources:{ore:s.ore,holyWater:s.holyWater,potions:s.potions,potionCooldown:s.potionCooldown,shots:s.shots},
        target:s.target,cast:s.cast,castStart:s.castStart,nativeIdle:s.nativeIdle??null,nativeBusy:s.nativeBusy??null,gameNow:s.gameNow??null,phase:c.pending?.phase??null,pending:c.pending?.action?.key??null,potionPending:!!c.potionPending,
        noblesse:c.noblesseDiagnostic(s,t,decision),nativeObserver:!!c.skillCleanup,stateObserver:!!c.stateCleanup,nativeCast:!!c.pending?.nativeStart,visibility:globalThis.document?.visibilityState??null,tickGap:c.tickGap??null,
        decision:decision?{key:decision.key,targetId:decision.targetId,reason:decision.reason,affected:decision.affected}:null,
        follow:f?{leaderId:f.leaderId,distance:f.distance,available:f.leaderAvailable,following:f.followingLeader,otherActor:!!f.desiredActor&&!f.followingLeader,moving:f.locomotion,teleporting:f.teleporting,suspended:!!c.followRun?.suspended}:null,
        silence:c.silenceDiagnostic(s,t,decision),restore:c.restoreDiagnostic(s,decision),majorGuardMs:Math.max(0,c.majorReadyAt-t),
        raid:c.raid?{boss:s.boss,shieldWanted:!!c.raid.shieldWanted,depleted:c.raid.depleted,lastBurn:finite(c.raid.lastBurn)?c.raid.lastBurn:null,waitingResult:c.burnWaiting(t),burnBlockers:c.burnBlockers(s,t,decision),mightBlockers:c.mightBlockers(s,decision)}:null,resurrectionWait:[...c.resWait],mainTank:resolveMainTank(s.tankRoster,c.tankName),oath:s.oath,oathPhase:c.oathCast?.phase??c.oathQueue?.phase??null,status:c.status
      };
      const fingerprint=JSON.stringify({...state,tickGap:undefined});
      if(fingerprint!==this.lastFingerprint||t-this.lastStateAt>=15000){this.lastFingerprint=fingerprint;this.lastStateAt=t;this.add('state',{t,...state});}
      this.flushDue=true;
    }
    export(id){
      id=id??this.list()[0]?.id;
      if(!id)return null;
      if(this.data&&id===this.id){if(this.active)this.flush();return {...this.data,recording:this.active,storageError:this.storageError};}
      if(this.archive.has(id))return {...this.archive.get(id),recording:false,storageError:true};
      try{
        const st=this.store,meta=this.readMeta(id);if(!meta)return null;
        const key=this.sessionKey(id),events=[];
        for(let i=0;i<Math.ceil(meta.count/64);i++)events.push(...decodeJournalChunk(st.getItem(key+':'+i)));
        return {...meta,events:events.slice(0,meta.count),recording:false,interrupted:!meta.endedAt,storageError:!!meta.storageError||events.length<meta.count};
      }catch{return null;}
    }
  }
  class Controller {
    constructor(adapter,settings=C.DEFAULTS,now=nowDefault,rng=Math.random) {
      this.adapter=adapter;this.settings=C.config(settings);this.rng=rng;this.config=C.cycleConfig(this.settings,rng);this.now=now;
      this.cycleHadCare=false;this.groupContinuing=false;this.summonProbe=null;this.summonProbeNext=new Map();
      this.effects=new C.Effects();this.prayerDue=0;
      this.running=false;this.dry=false;this.active=new Set();this.emergencyCare=new Set();this.settling=new Map();this.blocked=new Map();this.loss=new Map();
      this.followRun=null;this.followStop=null;this.followStopTimer=null;this.autoTimer=true;
      this.oathCleanup=null;this.oathToken=null;this.oathQueue=null;this.oathCast=null;this.oathSeen=null;
      this.skillCleanup=null;this.skillToken=null;this.stateCleanup=null;this.wakeToken=null;this.lastTick=null;this.tickGap=null;this.tickBusy=false;this.tickWorkMs=null;this.captureMs=null;this.wakeSource=null;
      this.hitCleanup=null;this.hitToken=null;this.hitPending=null;this.lastHit=-Infinity;this.lastAlert=-Infinity;this.dotSample=null;this.balanceUntil=-Infinity;
      this.tankName='';this.tankVote=null;this.tankChatNext=-Infinity;this.tankVoteConfirm=null;this.tankConfirmedId=null;this.tankConfirmNext=-Infinity;
      this.startNoticeSent=false;this.startNoticeNext=-Infinity;this.potionPending=null;
      this.noblesseQueue=new Map();this.noblesseCleanup=null;this.noblesseToken=null;
      this.raid=null;this.raidNoticesPending=[];this.burnTicket=null;this.burnSerial=0;this.burnCleanup=null;this.burnHookNext=-Infinity;this.majorReadyAt=-Infinity;this.resWait=new Map();this.resourceNotices=new Map();this.journal=new Journal();this.pending=null;this.last=null;this.shotRequests=new Map();this.shotNotice='';this.logs=[];this.status='Остановлен';this.timer=null;this.errors=0;
    }
    log(line) { if(this.journal.active)this.journal.add('event',{line}); }
    setConfig(settings) {
      const old=this.settings;this.settings=C.config(settings);
      // Changing an unrelated setting must not select new thresholds mid-cycle.
      this.config=C.cycleConfig(this.settings,this.rng,this.config,[]);
      this.config.groupContinuing=this.groupContinuing;
      if(this.running&&old.diagnosticLog!==this.settings.diagnosticLog){
        if(this.settings.diagnosticLog)this.journal.resume(this.settings,this.character,this.dry);
        else this.journal.end('recording-disabled');
      }
      if(this.journal.active)this.journal.add('settings',{settings:this.settings,thresholds:this.config});
      if(!this.running||this.dry)return;
      if(old.followLeader!==this.settings.followLeader){
        if(this.settings.followLeader){this.clearFollowStop();this.followRun=null;}
        else this.requestFollowStop();
      }
      if(old.attackAlert!==this.settings.attackAlert)this.syncHitHook();
      if(old.oathReturn!==this.settings.oathReturn)this.syncOathHook();
      if(old.skills.noblesse!==this.settings.skills.noblesse)this.syncNoblesseHook();
    }
    setTankName(name){this.tankName=String(name??'').slice(0,64);this.tankVoteConfirm=null;if(this.tankVote&&this.tankName.trim()&&resolveMainTank(this.last?.tankRoster,this.tankName).tank)this.tankVote=null;}
    startNotice(s,t){
      if(this.dry||!s.inParty||this.startNoticeSent||t<this.startNoticeNext)return;
      this.startNoticeNext=t+5000;
      try{if(this.adapter.sendPartyAlert?.(s,START_MESSAGE)){this.startNoticeSent=true;this.log('Чат группы: '+START_MESSAGE);}}
      catch{this.log('Оповещение о старте: чат недоступен');}
    }
    cureNotice(q,s){
      if(q.cureNotified||this.dry||!s.inParty||!['cleanse','purify','vitalize'].includes(q.action.key))return;
      q.cureNotified=true;
      const p=s.group.find(p=>p.id===q.action.targetId);
      if(!p?.name)return;
      const cats=q.action.debuff?[q.action.debuff]:q.action.key==='vitalize'?
        [...new Set((q.action.effectRefs??[]).flatMap(ref=>{const e=this.effects.entries.get(ref.key);return e?.generation===ref.generation&&['poison','bleed'].includes(e.category)?[e]:[];}).map(e=>e.category))]:[];
      if(!cats.length)return;
      const msg='===Снимаю '+cats.map(cat=>cat.toUpperCase()).join(', ')+' с '+p.name+' ('+SKILLS[q.action.key].name.toUpperCase()+')===';
      try{if(this.adapter.sendPartyAlert?.(s,msg))this.log('Чат группы: '+msg);}
      catch{this.log('Оповещение о дебафе: чат недоступен');}
    }
    tankNotice(s,t){
      if(this.dry||!s.inParty){this.tankVote=null;this.tankVoteConfirm=null;return;}
      const choice=resolveMainTank(s.tankRoster,this.tankName);
      const vote=tankVote(s,this.tankName);
      if(!vote)this.tankVote=null;
      else if(this.tankVote?.key!==vote.key){this.tankVote=vote;this.tankConfirmedId=null;}
      if(this.tankVoteConfirm&&choice.tank?.id!==this.tankVoteConfirm)this.tankVoteConfirm=null;
      if(choice.leader){
        if(!this.settings.followLeader||this.tankConfirmedId===-choice.leader.id||t<this.tankConfirmNext)return;
        this.tankConfirmNext=t+5000;
        const message='===Танк отсутствует, следую за '+choice.leader.name+'===';
        try{if(this.adapter.sendPartyAlert?.(s,message)){
          this.tankConfirmedId=-choice.leader.id;this.tankConfirmNext=-Infinity;this.log('Чат группы: '+message);
        }}catch{this.log('Оповещение о лидере: чат недоступен');}
        return;
      }
      if(choice.tank){
        // Use the canonical name from the selected party member, never the typed
        // nickname or a particular character. Transient missing rows do not
        // clear the last announcement, so the same tank is not announced again.
        if(choice.tank.id===this.tankConfirmedId||t<this.tankConfirmNext||this.tankVoteConfirm&&t<this.tankChatNext)return;
        this.tankConfirmNext=t+5000;
        const message=(this.tankVoteConfirm?'===Основной танк: ':'===Танк определен: ')+choice.tank.name+'===';
        try{
          if(this.adapter.sendPartyAlert?.(s,message)){
            this.tankConfirmedId=choice.tank.id;this.tankConfirmNext=-Infinity;this.tankVoteConfirm=null;this.log('Чат группы: '+message);
          }
        }catch{this.log('Оповещение о танке: чат недоступен');}
        return;
      }
      const q=this.tankVote;
      if(!q||q.index>=q.messages.length||t<this.tankChatNext)return;
      const message=q.messages[q.index];
      this.tankChatNext=t+5000; // retry failed sends without flooding
      if(this.actionNotice(s,message)){q.index++;this.tankChatNext=t+TANK_CHAT_DELAY;}
    }
    acceptTankNumber(id,number){
      const q=this.tankVote;
      if(!this.running||this.dry||!q||q.index!==q.messages.length)return;
      const s=this.capture(), live=tankVote(s,this.tankName);
      if(!s||s.game!==this.game||s.network!==this.network||s.self.id!==this.character||!C.alive(s.self)||!live||live.key!==q.key)return;
      if(id!==live.leader||!s.group.some(p=>p.id===id)||!Number.isInteger(number)||number<1||number>q.tanks.length)return;
      const p=q.tanks[number-1];
      if(resolveMainTank(s.tankRoster,p.name).tank?.id!==p.id)return;
      this.tankName=p.name;this.tankVote=null;this.tankVoteConfirm=p.id;this.tankConfirmedId=null;this.tankConfirmNext=-Infinity;
      this.log('Основной танк выбран в чате: '+p.name);this.queueWake();
    }
    nextHealthCycle(){
      this.config=C.cycleConfig(this.settings,this.rng,this.config,C.RANGE_KEYS.filter(k=>k!=='potionMp'));
      this.cycleHadCare=false;this.groupContinuing=false;this.config.groupContinuing=false;
    }
    refreshActive(s){
      const playerActive=C.updateActive(s.group,this.active,this.config);
      const summonActive=this.config.healSummons?C.updateActive(s.summons??[],this.active,C.summonConfig(this.config)):new Set();
      this.active=new Set([...playerActive,...summonActive]);
      this.emergencyCare=C.updateEmergency(patients(s),this.emergencyCare,this.config,this.active);
      if(this.active.size)this.cycleHadCare=true;
    }
    capture(){
      const s=this.adapter.capture(this.tankName,this.raid?.bossId,this.journal.active);
      if(!s)return s;
      if(this.staleGauge!==null&&this.staleGauge!==undefined){
        if(s.castStart!==this.staleGauge||s.cast===0)this.staleGauge=null;
        else if(s.nativeIdle===true)s.cast=0;
      }
      return s;
    }
    start(dry=false,autoTimer=true) {
      if (this.running) return true;
      this.staleGauge=null;
      let s;
      try { s=this.capture(); } catch(e) { this.status='Ошибка чтения клиента';this.log(String(e));return false; }
      if (!s || !C.alive(s.self)) { this.status='Войди живым персонажем в игру';return false; }
      if (!Object.values(s.skills).some(d=>d.level>0)) { this.status='Лечащие скиллы не найдены';return false; }
      if(this.settings.followLeader||dry)this.clearFollowStop();
      else {clearInterval(this.followStopTimer);this.followStopTimer=null;}
      this.followRun=null;this.autoTimer=autoTimer;
      this.config=C.cycleConfig(this.settings,this.rng);this.cycleHadCare=false;this.groupContinuing=false;
      this.effects=new C.Effects();this.prayerDue=0;this.running=true;this.dry=dry;this.game=s.game;this.network=s.network;this.character=s.self.id;this.active=new Set();this.emergencyCare.clear();this.loss.clear();this.blocked.clear();this.settling.clear();this.pending=null;this.errors=0;this.last=s;this.logs=[];this.shotRequests.clear();this.shotNotice='';this.summonProbe=null;this.summonProbeNext.clear();
      this.tankVote=null;this.tankChatNext=-Infinity;this.tankVoteConfirm=null;this.tankConfirmedId=null;this.tankConfirmNext=-Infinity;
      this.startNoticeSent=false;this.startNoticeNext=-Infinity;this.potionPending=null;
      this.raid=null;this.raidNoticesPending=[];this.burnTicket=null;this.burnSerial=0;this.majorReadyAt=-Infinity;this.balanceUntil=-Infinity;this.resWait.clear();this.resourceNotices.clear();this.journal.detach();
      if(this.settings.diagnosticLog)this.journal.start(this.settings,this.character,dry,false);
      this.log(dry?'Симуляция: команды не отправляются':'Лечение включено');
      this.status=dry?'Симуляция':'Активен';
      this.lastTick=null;this.tickGap=null;this.tickBusy=false;this.tickWorkMs=null;this.captureMs=null;this.wakeSource=null;this.syncSkillHook();this.syncStateHook();this.syncHitHook();this.syncOathHook();this.syncBurnHook();this.syncNoblesseHook();
      if(autoTimer){
        this.timer=setInterval(()=>this.tick(),POLL);
        this.resumeWake=()=>this.queueWake();
        globalThis.document?.addEventListener?.('visibilitychange',this.resumeWake);
        globalThis.document?.addEventListener?.('resume',this.resumeWake);
        globalThis.addEventListener?.('pageshow',this.resumeWake);
      }
      return true;
    }
    stop(reason='Остановлен') {
      const wasRunning=this.running;
      clearInterval(this.timer);this.timer=null;this.running=false;this.tankName='';this.tankVote=null;this.tankVoteConfirm=null;this.tankChatNext=-Infinity;this.tankConfirmedId=null;this.tankConfirmNext=-Infinity;
      globalThis.document?.removeEventListener?.('visibilitychange',this.resumeWake);globalThis.document?.removeEventListener?.('resume',this.resumeWake);globalThis.removeEventListener?.('pageshow',this.resumeWake);this.resumeWake=null;
      this.detachNoblesseHook();this.detachBurnHook();this.detachHitHook();this.detachOathHook();this.detachSkillHook();this.detachStateHook();this.oathCast=null;
      if(wasRunning&&!this.dry)try{
        const s=this.capture();
        if(s&&s.network===this.network&&s.game===this.game&&s.self.id===this.character&&s.inParty&&this.adapter.sendPartyAlert?.(s,STOP_MESSAGE))this.log('Чат группы: '+STOP_MESSAGE);
      }catch{this.log('Оповещение об остановке: чат недоступен');}
      if(wasRunning&&!this.dry)this.requestFollowStop();
      this.pending=null;this.summonProbe=null;this.summonProbeNext.clear();this.potionPending=null;this.settling.clear();this.active.clear();this.emergencyCare.clear();this.blocked.clear();this.status=reason;this.log(reason);if(wasRunning)this.journal.end(reason);
      if(this.followStop&&this.autoTimer&&!this.followStopTimer)this.followStopTimer=setInterval(()=>this.drainFollowStop(),POLL);
    }
    queueWake(source='event'){
      const token=this.wakeToken;
      if(!this.autoTimer||!this.running||!token||token.queued)return;
      token.queued=true;const queuedAt=this.now();
      queueMicrotask(()=>{token.queued=false;if(this.running&&this.wakeToken===token){this.wakeLag=this.now()-queuedAt;this.tick(source);}});
    }
    syncStateHook(){
      this.detachStateHook();
      const token={};this.wakeToken=token;
      if(this.dry||typeof this.adapter.observeState!=='function')return;
      try{this.stateCleanup=this.adapter.observeState(this.network,e=>{
        if(this.wakeToken!==token||!this.running)return;
        // A missing STOP must not suppress all HP wakes while a cast is pending.
        if(e.type==='target'&&this.pending?.phase!=='target')return;
        this.queueWake(e.type);
      });}catch{this.stateCleanup=null;}
    }
    detachStateHook(){
      this.wakeToken=null;try{this.stateCleanup?.();}catch{}this.stateCleanup=null;
    }
    detachSkillHook(){
      this.skillToken=null;try{this.skillCleanup?.();}catch{}this.skillCleanup=null;
    }
    syncSkillHook(){
      this.detachSkillHook();
      if(this.dry||typeof this.adapter.observeOwnSkills!=='function')return;
      const token={};this.skillToken=token;
      try{this.skillCleanup=this.adapter.observeOwnSkills(this.network,e=>{
        if(!this.running||this.skillToken!==token)return;
        if(e.type==='aggro'||e.type==='leader-action'){this.queueWake('combat');this.onAggro(e);return;}
        if(e.type==='balance'){this.balanceUntil=Math.max(this.balanceUntil,this.now()+e.duration+1500);return;}
        const q=this.pending;if(e.type==='wake'){this.queueWake('gauge');return;}
        const rejected=reason=>{if(this.journal.active)this.journal.add('native-cast-filter',{event:e.type,skill:e.skill??null,reason,phase:q?.phase??null});this.queueWake('native-'+e.type);};
        if(e.type==='start'&&e.skill===1398&&(!q||q.action.key!=='manaBurn'||q.action.targetId!==e.targetId||!['start','casting'].includes(q.phase))){
          // A real own cast may arrive after the request timeout (or be manual).
          // Its result still belongs to the tracked boss if the target matches.
          this.trackBurnStart(e,this.now(),false);this.queueWake();return;
        }
        if(!q||!['start','casting'].includes(q.phase))return rejected('no-matching-pending');
        const t=this.now();
        if(e.type==='start'){
          if(q.nativeStart||e.skill!==q.action.skillId||q.action.targetId!==null&&e.targetId!==q.action.targetId)return rejected('start-mismatch-or-duplicate');
          q.nativeStart={at:t,duration:e.duration,castRef:e.castRef};
          if(q.action.key==='manaBurn')this.trackBurnStart(e,t,true);
        }else if(e.type==='stop'){
          if(!q.nativeStart||q.nativeStop!==undefined||e.skill!==undefined&&e.skill!==q.action.skillId||e.castRef&&q.nativeStart.castRef&&e.castRef!==q.nativeStart.castRef)return rejected('stop-mismatch-or-duplicate');
          q.nativeStop=t;
        }else return;
        if(this.journal.active)this.journal.add('native-cast',{event:e.type,key:q.action.key,skillId:q.action.skillId,targetId:q.action.targetId,duration:e.type==='start'?e.duration:null});
        // React to the actual client's completed event, outside the game's own call stack.
        this.queueWake('native-'+e.type);
      },(type,data)=>{if(this.skillToken===token&&this.journal.active)this.journal.add(type,data);});}catch{this.skillCleanup=null;}
      if(!this.skillCleanup)this.skillToken=null;
    }
    trackBurnStart(e,t,matched){
      const r=this.config.skills.manaBurn&&this.raid?.bossId===e.targetId&&this.raid.npcId!==ZAKEN_ID?this.raid:null;
      if(r){
        r.lastBurn=t;r.started=true;
        // A delayed but real cast invalidates the earlier lack-of-start backoff.
        if(!matched)this.blocked.delete('manaBurn:'+e.targetId);
      }
      // A server message has no cast or target ID. Keep independent bounded
      // tickets, never extend the life of earlier missing replies on retry.
      this.expireBurnTickets(t);
      const tickets=this.burnTicket??[];
      const ambiguous=tickets.some(q=>q.ambiguous||q.targetId!==e.targetId||q.raid!==r);
      if(ambiguous)for(const q of tickets)q.ambiguous=true;
      const ticket={id:++this.burnSerial,raid:r,targetId:e.targetId,at:t,
        retryAt:t+e.duration+BURN_RETRY_GRACE,until:t+e.duration+BURN_RESULT_WINDOW,ambiguous,timedOut:false};
      tickets.push(ticket);this.burnTicket=tickets;
      if(this.journal.active)this.journal.add('mana-burn-start',{castId:ticket.id,targetId:e.targetId,tracked:!!r,matched,ambiguous});
    }
    expireBurnTickets(t){
      if(!this.burnTicket)return;
      this.burnTicket=this.burnTicket.filter(q=>{
        if(t>=q.retryAt&&!q.timedOut){
          q.timedOut=true;
          if(this.journal.active)this.journal.add('mana-burn-result-timeout',{castId:q.id,provisional:true,bossId:q.raid?.bossId??null,targetId:q.targetId,elapsedMs:t-q.at});
        }
        if(t<q.until)return true;
        if(this.journal.active)this.journal.add('mana-burn-result-expired',{castId:q.id,targetId:q.targetId,reason:'no-correlated-result'});
        return false;
      });
      if(!this.burnTicket.length)this.burnTicket=null;
    }
    burnWaiting(t){
      return (this.burnTicket??[]).some(q=>t<q.until&&(q.ambiguous||q.raid!==this.raid||!q.raid||t<q.retryAt));
    }
    detachBurnHook(){try{this.burnCleanup?.();}catch{}this.burnCleanup=null;this.burnTicket=null;}
    syncBurnHook(preserve=false){
      const tickets=preserve?this.burnTicket:null;
      this.detachBurnHook();this.burnTicket=tickets;this.burnHookNext=this.now()+1000;
      if(this.dry||!this.adapter.observeBurnResults)return;
      try{this.burnCleanup=this.adapter.observeBurnResults(this.network,m=>{
        const t=this.now(),value=m.params?.[0];
        const amount=typeof value==='number'||typeof value==='string'&&/^\d+$/.test(value)?Number(value):NaN;
        this.expireBurnTickets(t);
        const tickets=this.burnTicket??[],ticket=tickets[0];
        const candidates=tickets.map(q=>q.id),valid=Number.isSafeInteger(amount)&&amount>=0;
        const reason=!ticket?'no-cast':!valid?'invalid-amount':ticket.ambiguous?'ambiguous':!ticket.raid||ticket.raid!==this.raid?'different-target':null;
        // Only well-formed replies consume a slot. FIFO is bookkeeping, not
        // proof of which cast succeeded. Any cross-target overlap is quarantined.
        if(ticket&&valid){tickets.shift();if(!tickets.length)this.burnTicket=null;}
        if(reason){
          if(this.journal.active)this.journal.add('mana-burn-result-ignored',{reason,castId:ticket?.id??null,targetId:ticket?.targetId??null});
          return;
        }
        if(amount===0)ticket.raid.depleted=true;
        if(this.journal.active)this.journal.add('mana-burn-result',{bossId:ticket.raid.bossId,amount,castId:ticket.id,candidateIds:candidates,correlation:candidates.length>1?'same-target-window':'single-window',late:candidates.length===1?t>=ticket.retryAt:null});
        this.queueWake();
      });}catch{}
    }
    onAggro(e){
      if(!this.config.skills.celestial&&!this.config.skills.manaBurn&&!this.config.skills.mightOfHeaven)return;
      const s=this.adapter.capture(this.tankName,e.targetId,this.journal.active);
      const choice=resolveMainTank(s?.tankRoster,this.tankName);
      const tank=supportTarget(choice);
      if(!tank||tank.id===s.self.id||(e.type==='leader-action'&&!choice.leader))return;
      const accepted=!!s&&s.network===this.network&&tank?.id===e.casterId&&s.boss?.id===e.targetId&&C.alive(s.group.find(p=>p.id===tank.id));
      if(this.journal.active)this.journal.add('raid-aggro',{role:choice.status,source:e.source??'aggro',casterId:e.casterId,targetId:e.targetId,tankId:tank?.id??null,boss:s?.boss??null,bossDiagnostic:s?.bossDiagnostic??null,accepted:!!accepted});
      if(!accepted)return;
      const fallback=!!choice.leader;
      if(this.raid?.bossId!==s.boss.id||this.raid.tankId!==tank.id||this.raid.npcId!==s.boss.npcId||this.raid.fallback!==fallback){
        this.retainRaidNotices();
        this.raid={fallback,bossId:s.boss.id,npcId:s.boss.npcId,tankId:tank.id,lastBurn:-Infinity,started:false,depleted:false};
      }
      const p=s.group.find(p=>p.id===tank.id);
      if(this.config.skills.celestial&&s.skills.celestial?.ready&&p.celestial===false&&this.pending?.action.key!=='celestial'&&this.now()>=(this.raid.shieldSent??-Infinity)+10000)this.raid.shieldWanted=true;
      this.queueWake();
    }
    detachNoblesseHook(){
      this.noblesseToken=null;for(const id of this.noblesseQueue.keys())this.noblesseRemove(id,'hook-detached');
      try{this.noblesseCleanup?.();}catch{}this.noblesseCleanup=null;
    }
    syncNoblesseHook(){
      this.detachNoblesseHook();
      if(!this.running||this.dry||!this.adapter.observeNoblesseRequests)return;
      const token={};this.noblesseToken=token;
      const diag=(type,data)=>{if(this.noblesseToken===token)this.journal.add('noblesse-'+type,data);};
      try{this.noblesseCleanup=this.adapter.observeNoblesseRequests(this.network,(id,route)=>{
        const reject=reason=>diag('reject',{id,route,reason});
        if(!this.running||this.dry||!this.config.skills.noblesse||this.noblesseToken!==token)return;
        if(id===this.character)return reject('self');
        if(this.noblesseQueue.has(id))return reject('duplicate');
        const s=this.capture();
        if(!s||s.game!==this.game||s.network!==this.network||s.self.id!==this.character)return reject('client-unavailable-or-changed');
        if(!s.inParty||!C.alive(s.self))return reject('no-party-or-dead-bishop');
        const p=s.group.find(p=>p.id===id&&!p.self);
        if(!p)return reject('not-in-party');
        if(!C.alive(p))return reject('dead-member');
        if(p.noblesse===true){
          reject('already-buffed');
          this.actionNotice(s,'==='+p.name+', у тебя уже есть NOBLESSE BLESSING===');
          return;
        }
        this.noblesseQueue.set(id,{phase:'queued',until:this.now()+NOBLESSE_REQUEST_TTL});
        diag('queue',{id,name:p.name,phase:'queued',route,distance:p.distance,effect:p.noblesse??null});
        this.log('Запрос НОБЛ: '+p.name);this.queueWake();
      },diag,(id,number)=>{if(this.noblesseToken===token)this.acceptTankNumber(id,number);});}catch(e){diag('error',{stage:'subscription',message:String(e?.message??e).slice(0,200)});this.noblesseToken=null;}
    }
    noblesseRemove(id,reason){
      const q=this.noblesseQueue.get(id);
      if(!q)return;
      this.noblesseQueue.delete(id);
      this.journal.add('noblesse-queue',{id,phase:q.phase,outcome:reason});
    }
    updateNoblesse(s,t){
      for(const [id,q] of this.noblesseQueue){
        const p=s.group.find(p=>p.id===id&&!p.self);
        if(!s.inParty||!p){this.noblesseRemove(id,'left-party');continue;}
        if(!C.alive(p)){this.noblesseRemove(id,'dead-member');continue;}
        if(!this.config.skills.noblesse){this.noblesseRemove(id,'disabled');continue;}
        if(t>=q.until){this.noblesseRemove(id,q.phase==='confirm'?'effect-timeout':'request-expired');continue;}
        if(p.noblesse!==true)continue;
        if(q.phase==='casting')continue; // wait for correlated completed cast
        this.noblesseRemove(id,q.phase==='confirm'?'effect-confirmed':'already-buffed');
        if(q.phase==='confirm')this.actionNotice(s,'===Накладываю NOBLESSE BLESSING на '+p.name+'===');
      }
    }
    noblesseDiagnostic(s,t,decision){
      return {
        observer:this.noblesseCleanup?.status?.()??null,
        queue:[...this.noblesseQueue].map(([id,q])=>{
          const p=s.group.find(p=>p.id===id),d=s.skills.noblesse;
          const blockers=[];
          if(q.phase==='queued'){
            if(!d?.level)blockers.push('skill-unknown');
            if(!d?.ready)blockers.push('cooldown');
            if(s.self.mp<Math.max(69,d?.mp??0))blockers.push('mp');
            if(s.ore<5)blockers.push('ore');
            if(p?.noblesse!==false)blockers.push('effect-unknown-or-present');
            if(!C.inRange(p,Math.min(400,d?.range??400)))blockers.push('distance-or-life');
            if(this.blocked.has('noblesse:'+id)||this.blocked.has('target:'+id))blockers.push('backoff');
            if(decision&&decision.key!=='noblesse')blockers.push('priority:'+decision.key);
            if(s.cast>0||this.pending)blockers.push('busy');
            if(!decision&&!blockers.length)blockers.push('waiting-priority-or-state');
          }
          return {id,phase:q.phase,remainingMs:finite(q.until)?Math.max(0,Math.ceil(q.until-t)):null,blockers};
        })
      };
    }
    noblesseTarget(s,p){
      return s.inParty===true&&p&&!p.self&&p.noblesse===false&&C.inRange(p,Math.min(400,s.skills.noblesse?.range??400));
    }
    updateAux(s,t){
      this.updateNoblesse(s,t);
      if(this.running&&!this.dry&&this.config.skills.manaBurn&&t>=this.burnHookNext&&(!this.burnCleanup||this.burnCleanup.active?.()===false)){
        this.syncBurnHook(true);
        if(this.journal.active)this.journal.add('mana-burn-hook-refresh',{available:!!this.burnCleanup});
      }
      this.expireBurnTickets(t);
      for(const [id,until] of this.resWait){const p=s.group.find(p=>p.id===id);if(!p||C.alive(p)||t>=until)this.resWait.delete(id);}
      if(this.raid){
        const choice=resolveMainTank(s.tankRoster,this.tankName);
        if(!s.boss||s.boss.id!==this.raid.bossId||s.boss.npcId!==this.raid.npcId||
           supportTarget(choice)?.id!==this.raid.tankId||!!choice.leader!==!!this.raid.fallback){
          this.retainRaidNotices();this.raid=null;
        }
      }
    }
    actionNotice(s,msg){
      if(this.dry||!s.inParty)return false;
      try{if(this.adapter.sendPartyAlert?.(s,msg)){this.log('Чат группы: '+msg);return true;}}catch{}
      return false;
    }
    restoreDiagnostic(s,decision){
      return patients(s).filter(p=>(!p.summon||this.config.healSummons)&&C.alive(p)&&C.pct(p.hp,p.maxHp)<this.config.finish&&
        (this.active.has(p.id)||C.pct(p.hp,p.maxHp)<=this.config.start)).map(p=>{
        const k=s.skills.restore,plan=C.restorePlan(s,p,this.config,this.emergencyCare.has(p.id)),blockers=[...plan.blockers];
        if(!C.healEligible(p))blockers.push('heal-excluded');
        if(!C.inRange(p,Math.min(this.config.singleRange,k?.range??Infinity)))blockers.push('distance');
        if(!this.config.skills.restore||!k?.level)blockers.push('disabled-or-unknown');
        if(!k?.ready)blockers.push('cooldown');
        if(s.self.mp<(k?.mp??0))blockers.push('mp');
        if(this.settling.has(p.id))blockers.push('settling');
        if(this.blocked.has('restore:*')||this.blocked.has('restore:'+p.id)||this.blocked.has('target:'+p.id))blockers.push('backoff');
        if(decision&&(decision.key!=='restore'||decision.targetId!==p.id))blockers.push('priority:'+decision.key);
        if(this.pending||s.cast>0)blockers.push('busy');
        return {id:p.id,...plan,blockers};
      });
    }
    silenceDiagnostic(s,t,decision){
      return s.group.flatMap(p=>{
        const effects=this.effects.for(p).filter(e=>e.category==='silence');
        if(!effects.length)return [];
        const k=s.skills.cleanse,blockers=[];
        if(!this.config.skills.cleanse||!k?.level)blockers.push('disabled-or-unknown');
        if(!k?.ready)blockers.push('cooldown');
        if(s.self.mp<(k?.mp??0))blockers.push('mp');
        if(s.holyWater<1)blockers.push('holy-water');
        if(!C.inRange(p,Math.min(this.config.singleRange,k?.range??Infinity)))blockers.push('distance-or-life');
        if(p.self||s.self.magicBlocked||this.effects.for(s.self).some(e=>['silence','doom','fear','paralysis'].includes(e.category)))blockers.push('magic-blocked');
        if(C.healEligible(p)&&(C.pct(p.hp,p.maxHp)<30||this.effects.stabilize.has(p.id)))blockers.push('stabilizing');
        if(this.blocked.has('cleanse:*')||this.blocked.has('cleanse:'+p.id)||this.blocked.has('target:'+p.id)||effects.every(e=>t<e.until))blockers.push('backoff');
        if(decision&&(decision.key!=='cleanse'||decision.targetId!==p.id))blockers.push('priority:'+decision.key);
        if(s.cast>0||this.pending)blockers.push('busy');
        return [{id:p.id,attempts:effects.map(e=>e.cleanse),blockers}];
      });
    }
    burnBlockers(s,t,decision){
      const r=this.raid,k=s.skills.manaBurn,why=[];
      if(!r)return ['no-raid'];
      if(r.npcId===ZAKEN_ID||s.boss?.npcId===ZAKEN_ID)return ['zaken-excluded'];
      if(!this.config.skills.manaBurn)why.push('disabled');
      if(!this.burnCleanup)why.push('result-hook-unavailable');
      if(!k?.level||!k.ready)why.push('not-ready');
      if(s.self.mp<(k?.mp??0))why.push('mp');
      if(!finite(s.boss?.distance)||s.boss.distance>(k?.range??SKILLS.manaBurn.range))why.push('range');
      if(this.blocked.has('manaBurn:'+r.bossId)||this.blocked.has('target:'+r.bossId))why.push('backoff');
      if(this.burnWaiting(t))why.push('waiting-result');
      if(r.depleted&&t-r.lastBurn<MANA_BURN_INTERVAL)why.push('maintenance-interval');
      if(decision&&decision.key!=='manaBurn')why.push('priority:'+decision.key);
      if(this.hasReachableCare(s))why.push('healing-cycle');
      if(s.cast>0||this.pending)why.push('cast-or-selection');
      if(s.self.magicBlocked||this.effects.for(s.self).some(e=>['silence','doom','fear','paralysis'].includes(e.category)))why.push('magic-blocked');
      return why;
    }
    mightBlockers(s,decision){
      const r=this.raid,k=s.skills.mightOfHeaven,why=[];
      if(!r||r.npcId!==ZAKEN_ID)return ['not-zaken'];
      if(!this.config.skills.mightOfHeaven)why.push('disabled');
      if(!k?.level||!k.ready)why.push('not-ready');
      if(s.self.mp<(k?.mp??0))why.push('mp');
      if(s.boss?.id!==r.bossId||s.boss?.npcId!==ZAKEN_ID||!finite(s.boss.distance)||s.boss.distance>(k?.range??SKILLS.mightOfHeaven.range))why.push('target-or-range');
      if(this.blocked.has('mightOfHeaven:'+r.bossId)||this.blocked.has('target:'+r.bossId))why.push('backoff');
      if(!C.alive(s.group.find(p=>p.id===r.tankId)))why.push('support-target-not-alive');
      if(decision&&decision.key!=='mightOfHeaven')why.push('priority:'+decision.key);
      if(this.hasReachableCare(s))why.push('healing-cycle');
      if(s.cast>0||this.pending)why.push('cast-or-selection');
      if(s.self.magicBlocked||this.effects.for(s.self).some(e=>['silence','doom','fear','paralysis'].includes(e.category)))why.push('magic-blocked');
      return why;
    }
    retainRaidNotices(){
      const r=this.raid;
      if(r&&(r.started&&!r.startNotified||r.depleted&&!r.zeroNotified)){
        this.raidNoticesPending.push({raid:r,until:this.now()+10000});
        this.raidNoticesPending=this.raidNoticesPending.slice(-8);
      }
    }
    raidNotices(s){
      const t=this.now();
      const send=r=>{
        if(r.started&&!r.startNotified&&t>=(r.startNoticeNext??-Infinity)){
          r.startNoticeNext=t+1000;r.startNotified=this.actionNotice(s,'===Жгу ману===');
        }
        if(r.depleted&&r.startNotified&&!r.zeroNotified&&t>=(r.zeroNoticeNext??-Infinity)){
          r.zeroNoticeNext=t+1000;r.zeroNotified=this.actionNotice(s,'===Мана сожжена===');
        }
        return (!r.started||r.startNotified)&&(!r.depleted||r.zeroNotified);
      };
      this.raidNoticesPending=this.raidNoticesPending.filter(q=>t<q.until&&!send(q.raid));
      if(this.raid)send(this.raid);
    }
    hasReachableCare(s){
      const range=this.config.skills.group?Math.max(this.config.singleRange,this.config.groupRange):this.config.singleRange;
      return this.settling.size>0||s.group.some(p=>C.healEligible(p)&&C.inRange(p,range)&&C.pct(p.hp,p.maxHp)<this.config.finish&&
        (this.active.has(p.id)||this.effects.stabilize.has(p.id)||C.pct(p.hp,p.maxHp)<=this.config.start))||
        this.config.healSummons&&(s.summons??[]).some(p=>C.healEligible(p)&&C.inRange(p,this.config.singleRange)&&C.pct(p.hp,p.maxHp)<this.config.finish&&(this.active.has(p.id)||C.pct(p.hp,p.maxHp)<=this.config.start));
    }
    choose(s,t){
      const normal=C.chooseAction(s,this.active,this.config,new Set(this.blocked.keys()),new Set(this.settling.keys()),this.effects,t,this.prayerDue,this.emergencyCare);
      if(normal&&normal.key!=='prayer')return normal;
      if(s.self.magicBlocked||this.effects.for(s.self).some(e=>['silence','doom','fear','paralysis'].includes(e.category)))return null;
      if(this.hasReachableCare(s))return normal;
      // Preserve the conservative resurrection/Noblesse rule for remote
      // injured members; only raid support may proceed without a reachable heal.
      const remoteCare=s.group.some(p=>C.healEligible(p)&&C.alive(p)&&C.pct(p.hp,p.maxHp)<this.config.finish&&
        (this.active.has(p.id)||this.effects.stabilize.has(p.id)||C.pct(p.hp,p.maxHp)<=this.config.start));
      if(remoteCare&&!this.raid)return normal;
      const ready=(k,id)=>this.config.skills[k]&&s.skills[k]?.ready===true&&s.self.mp>=s.skills[k].mp&&!this.blocked.has(k+':'+(id??'*'))&&(id==null||!this.blocked.has('target:'+id));
      const range=k=>s.skills[k]?.range??SKILLS[k].range;
      const action=(key,targetId,affected=[])=>({key,skillId:SKILLS[key].id,type:'support',targetId,affected,reason:SKILLS[key].name});
      const tankId=resolveMainTank(s.tankRoster,this.tankName).tank?.id;
      const corpses=s.group.filter(p=>!p.self&&p.corpse===true&&p.hp===0&&finite(p.distance)&&!this.resWait.has(p.id)).sort((a,b)=>(b.id===tankId)-(a.id===tankId)||a.distance-b.distance);
      const mass=corpses.filter(p=>p.distance<=750);
      if(!remoteCare&&mass.length>=3&&ready('massResurrection',null))return action('massResurrection',null,mass.map(p=>p.id));
      const dead=corpses.find(p=>p.distance<=range('resurrection')&&ready('resurrection',p.id));
      if(!remoteCare&&dead)return action('resurrection',dead.id,[dead.id]);
      const r=this.raid,tank=s.group.find(p=>p.id===r?.tankId);
      if(r&&s.boss?.id===r.bossId&&C.alive(tank)){
        if(!remoteCare&&r.shieldWanted&&tank.celestial===false&&ready('celestial',tank.id)&&C.inRange(tank,range('celestial')))return action('celestial',tank.id);
      }
      if(normal)return normal;
      // Only a live, explicitly requested and unbuffed member is eligible.
      if(!remoteCare&&s.skills.noblesse?.level>0&&s.ore>=5&&s.self.mp>=69){
        for(const [id,q] of this.noblesseQueue){
          const p=s.group.find(p=>p.id===id&&!p.self);
          if(q.phase==='queued'&&t<q.until&&ready('noblesse',id)&&this.noblesseTarget(s,p))return action('noblesse',id);
        }
      }
      if(r&&s.boss?.id===r.bossId&&s.boss.npcId===r.npcId&&C.alive(tank)){
        // Zaken has a dedicated damage skill. Never fall back to Mana Burn,
        // even with the new skill disabled, unknown or temporarily unavailable.
        if(r.npcId===ZAKEN_ID){
          if(s.skills.mightOfHeaven?.level>0&&ready('mightOfHeaven',r.bossId)&&finite(s.boss.distance)&&s.boss.distance<=range('mightOfHeaven'))return action('mightOfHeaven',r.bossId);
        }else if(this.burnCleanup&&ready('manaBurn',r.bossId)&&!this.burnWaiting(t)&&finite(s.boss.distance)&&s.boss.distance<=range('manaBurn')&&(!r.depleted||t-r.lastBurn>=MANA_BURN_INTERVAL))return action('manaBurn',r.bossId);
      }
      return normal;
    }
    summonProbeCandidates(s){
      return (s.summonCandidates??[]).filter(p=>!p.dead&&finite(p.distance)&&p.distance<=this.config.singleRange);
    }
    trackSummonProbes(s,t){
      const ids=new Set((s.summonCandidates??[]).map(p=>p.id));
      for(const id of this.summonProbeNext.keys())if(!ids.has(id))this.summonProbeNext.delete(id);
      // A selected summon is already subscribed to target vitals; don't
      // click it again. Defer the next refresh after switching away.
      if(ids.has(s.target))this.summonProbeNext.set(s.target,t+SUMMON_PROBE_INTERVAL);
      if(!this.config.healSummons){this.summonProbe=null;this.summonProbeNext.clear();}
    }
    maybeProbeSummon(s,t,a){
      const q=this.summonProbe;
      const candidates=this.summonProbeCandidates(s);
      // Never delay an actual heal, buff, cure or resurrection. Probing is
      // allowed in gaps, before optional raid attacks, not over a cast.
      const canProbe=this.config.healSummons&&['major','battle','restore'].some(k=>this.config.skills[k]&&s.skills[k]?.level>0)&&!s.self.magicBlocked&&!this.effects.for(s.self).some(e=>['silence','doom','fear','paralysis'].includes(e.category))&&!this.hasReachableCare(s)&&(!a||ENEMY_SKILLS.has(a.key))&&typeof this.adapter.selectSummon==='function';
      if(q){
        const p=candidates.find(p=>p.id===q.id);
        if(p?.hpKnown&&s.target===q.id&&!q.hadHp){
          this.summonProbe=null;
          this.journal.add('summon-probe-result',{id:q.id,outcome:'confirmed',hp:p.hp,maxHp:p.maxHp});
        }else if(!canProbe||!p||t>=q.until){
          this.summonProbe=null;
          this.journal.add('summon-probe-result',{id:q.id,outcome:!p?'unavailable':!canProbe?'preempted':'timeout',hpKnown:p?.hpKnown??false});
        }else if(s.target===q.id){
          if(q.confirmedAt==null)q.confirmedAt=t;
          if(p.hpKnown&&(!q.hadHp||t-q.confirmedAt>=SUMMON_PROBE_SETTLE)){
            this.summonProbe=null;
            this.journal.add('summon-probe-result',{id:q.id,outcome:'confirmed',hp:p.hp,maxHp:p.maxHp});
            // Recompute on next normal decision; no extra target click.
          }else {this.status='Саммон: ожидание HP';return true;}
        }else if(q.confirmedAt==null){this.status='Саммон: выбор цели';return true;}
        else this.summonProbe=null;
      }
      if(!canProbe)return false;
      const p=candidates.filter(p=>s.target!==p.id&&t>=(this.summonProbeNext.get(p.id)??-Infinity))
        .sort((a,b)=>Number(a.hpKnown)-Number(b.hpKnown)||(this.summonProbeNext.get(a.id)??-Infinity)-(this.summonProbeNext.get(b.id)??-Infinity))[0];
      if(!p)return false;
      this.summonProbeNext.set(p.id,t+SUMMON_PROBE_INTERVAL);
      this.summonProbe={id:p.id,hadHp:p.hpKnown,confirmedAt:null,until:t+SUMMON_PROBE_TIMEOUT};
      this.journal.add('summon-probe',{id:p.id,owner:p.owner,hpKnown:p.hpKnown});
      try{if(this.adapter.selectSummon(s,p.id)===false){this.summonProbe=null;return false;}}catch{this.summonProbe=null;return false;}
      this.status='Саммон: запрос HP';return true;
    }
    selectAction(s,a){if(a.summon)this.adapter.selectSummon?.(s,a.targetId);else if(ENEMY_SKILLS.has(a.key))this.adapter.selectEnemy(s,a.targetId);else this.adapter.select(s,a.targetId);}
    validTarget(s,a){
      if(ENEMY_SKILLS.has(a.key))return s.boss?.id===a.targetId&&this.raid?.bossId===a.targetId&&s.boss.npcId===this.raid.npcId&&
        (a.key==='mightOfHeaven'?s.boss.npcId===ZAKEN_ID:s.boss.npcId!==ZAKEN_ID)&&finite(s.boss.distance)&&s.boss.distance<=(s.skills[a.key]?.range??SKILLS[a.key].range);
      if(a.summon){
        const p=s.summons?.find(p=>p.id===a.targetId);
        return this.config.healSummons&&['major','battle','restore'].includes(a.key)&&C.healEligible(p)&&C.inRange(p,Math.min(this.config.singleRange,s.skills[a.key]?.range??Infinity));
      }
      const p=s.group.find(p=>p.id===a.targetId);
      if(a.key==='noblesse')return this.noblesseQueue.get(a.targetId)?.phase==='queued'&&this.noblesseTarget(s,p);
      if(a.type==='heal'&&!C.healEligible(p))return false;
      if(a.key==='resurrection')return p?.corpse===true&&p.hp===0&&finite(p.distance)&&p.distance<=(s.skills.resurrection?.range??400);
      return C.inRange(p,a.key==='celestial'?(s.skills.celestial?.range??400):['cleanse','purify','vitalize'].includes(a.key)?Math.min(this.config.singleRange,s.skills[a.key]?.range??Infinity):this.config.singleRange);
    }
    resNotice(q,s){
      if(!RES.has(q.action.key)||q.resNotified)return;
      q.resNotified=true;
      const names=q.action.affected.map(id=>s.group.find(p=>p.id===id)?.name).filter(Boolean);
      if(names.length)this.actionNotice(s,'===Воскрешаю '+names.join(', ')+'===');
    }
    detachOathHook(){
      this.oathToken=null;this.oathQueue=null;this.oathSeen=null;
      try{this.oathCleanup?.();}catch{}
      this.oathCleanup=null;
    }
    syncOathHook(){
      this.detachOathHook();
      if(!this.running||this.dry||!this.settings.oathReturn||typeof this.adapter.observeOath!=='function')return;
      const token={};this.oathToken=token;
      try{
        this.oathCleanup=this.adapter.observeOath(this.network,e=>{
          if(this.oathToken!==token||!this.running||this.dry||!this.settings.oathReturn)return;
          const t=this.now();
          if(e.type==='stop'){
            if(this.oathQueue?.id===e.id)this.oathQueue=null;
            return;
          }
          if(e.type!=='start'||e.skill!==OATH_ID||e.id===this.character||this.oathCast)return;
          // Use the same selection as Follow, including the no-tank fallback.
          const f=this.capture()?.follow;
          if(!f?.leaderAvailable||f.leaderId!==e.id||f.teleporting||f.generation!==e.generation)return;
          if(this.oathSeen?.id===e.id&&this.oathSeen.generation===e.generation&&
             (e.stamp!=null?this.oathSeen.stamp===e.stamp:t-this.oathSeen.at<OATH_DELAY))return;
          if(!finite(e.duration)||e.duration*1000<=OATH_DELAY)return;
          this.oathSeen={id:e.id,generation:e.generation,stamp:e.stamp,at:t};
          this.oathQueue={id:e.id,generation:e.generation,due:t+OATH_DELAY,until:t+e.duration*1000,phase:'waiting'};
        });
      }catch{this.oathCleanup=null;}
      if(!this.oathCleanup){this.oathToken=null;this.log('Обет: наблюдение недоступно');}
    }
    oathDue(s,t){
      const q=this.oathQueue,f=s.follow;
      if(!q)return false;
      if(!this.settings.oathReturn||!s.inParty||!f||f.teleporting||f.generation!==q.generation||
         f.leaderId!==q.id||!f.leaderAvailable||t>=q.until){this.oathQueue=null;return false;}
      return t>=q.due;
    }
    processOath(s,t){
      if(!this.oathDue(s,t))return false;
      const q=this.oathQueue,f=s.follow;
      const skip=reason=>{this.oathQueue=null;this.log('Обет: '+reason);return false;};
      if(!s.oath?.known||!s.oath.ready||s.oath.inCombat||s.self.mp<s.oath.mp||s.self.magicBlocked||
         this.effects.for(s.self).some(e=>['silence','doom','fear','paralysis'].includes(e.category)))return skip('умение недоступно');
      if(!f.positionValid)return skip('позиция недоступна');
      if(q.phase==='stopping'){
        if(t>=q.stopUntil)return skip('Follow не остановлен');
        if(f.locomotion||f.desiredActor||t<q.stopAfter){this.status='Обет: ждём остановку Follow';return true;}
      }else if(f.followingLeader||this.followRun?.owned&&this.followRun.id===q.id||this.followStop?.id===q.id){
        if(f.desiredActor&&!f.followingLeader||!f.desiredActor&&f.locomotion)return skip('ручное движение');
        if(!this.adapter.cancelFollow?.(s,q.id))return skip('не удалось остановить Follow');
        this.clearFollowStop();
        if(this.followRun){this.followRun.owned=false;this.followRun.suspended=true;}
        q.phase='stopping';q.stopUntil=t+OATH_STOP_WAIT;q.stopAfter=t+250;
        this.status='Обет: останавливаем Follow';return true;
      }else if(f.locomotion||f.desiredActor)return skip('персонаж движется');
      // Consume before sending; neither rejection nor a later leader STOP retries.
      this.oathQueue=null;
      if(this.followRun){this.followRun.owned=false;this.followRun.suspended=true;}
      this.clearFollowStop();
      this.oathCast={phase:'start',generation:f.generation,gaugeBefore:s.castStart,until:t+START_TIMEOUT};
      this.adapter.cast(s,OATH_ID);this.status='Обет: запрос каста';this.log(this.status);return true;
    }
    handleOathCast(s,t){
      const q=this.oathCast;if(!q)return false;
      if(s.follow?.teleporting||s.follow?.generation!==q.generation){this.oathCast=null;this.status='Обет: загрузка';return true;}
      if(q.phase==='start'){
        if(s.cast>0&&s.castStart!==q.gaugeBefore){q.phase='casting';q.until=t+Math.max(30000,s.cast+5000);}
        else if(t>=q.until){this.oathCast=null;this.log('Обет: каст не подтверждён');return false;}
      }else if(q.phase==='casting'){
        if(s.cast===0){q.phase='settle';q.until=t+500;}
        else if(t>=q.until){this.stop('Остановлен: индикатор обета завис');return true;}
      }else if(t>=q.until){this.oathCast=null;return false;}
      this.status='Обет: каст';return true;
    }
    detachHitHook(){
      this.hitToken=null;
      try{this.hitCleanup?.();}catch{/* optional hook cleanup */}
      this.hitCleanup=null;this.hitPending=null;this.lastHit=-Infinity;this.lastAlert=-Infinity;this.dotSample=null;
    }
    syncHitHook(){
      this.detachHitHook();
      if(!this.running||this.dry||!this.settings.attackAlert||typeof this.adapter.observeHits!=='function')return;
      const token={};this.hitToken=token;
      try{
        this.hitCleanup=this.adapter.observeHits(this.network,id=>{
          if(this.hitToken!==token||!this.running||this.dry||!this.settings.attackAlert||id!==this.character)return;
          const t=this.now();
          this.recordHit(t,'direct');
        });
      }catch{this.hitCleanup=null;}
      if(!this.hitCleanup){this.hitToken=null;this.log('Оповещение: обработчики прямого урона недоступны');}
    }
    recordHit(t,source){
      if(source==='direct'||this.hitPending===null||this.hitSource!=='direct'||t-this.hitPending>ALERT_MAX_AGE)this.hitSource=source;
      this.lastHit=t;this.hitPending=t;
    }
    observePeriodicDamage(s,t){
      if(this.dry||!this.settings.attackAlert||!s.inParty||!C.alive(s.self)||s.follow?.teleporting){this.dotSample=null;return;}
      const p=s.self, v=s.damageVitals??p;
      const dots=Array.isArray(p.effects)?p.effects.filter(e=>['poison','bleed'].includes(e.category)).map(e=>e.id+':'+e.level):[];
      const current={hp:v.hp,maxHp:v.maxHp,cp:v.cp,maxCp:v.maxCp,hpSource:v.hpSource,dots,generation:s.follow?.generation,t};
      const previous=this.dotSample;this.dotSample=current;
      // Only a new HP/CP decrease with a confirmed ongoing Poison/Bleed
      // effect. Reset on zone changes, observation gaps and unknown effects.
      if(!previous||t-previous.t>ALERT_MAX_AGE||previous.generation!==current.generation||!dots.some(id=>previous.dots.includes(id)))return;
      // Balance Life transfers HP without damage. Suppress only the inferred
      // periodic event, never an explicit positive hit or system event.
      const balance=this.pending?.action?.key==='balance'&&this.pending.phase!=='target';
      if(balance||t<this.balanceUntil||this.settling.get(p.id)?.balance)return;
      const fell=(k,max)=>finite(current[k])&&finite(previous[k])&&finite(current[max])&&current[max]>0&&current[max]===previous[max]&&current[k]>=0&&current[k]<previous[k];
      if((current.hpSource===previous.hpSource&&fell('hp','maxHp'))||fell('cp','maxCp'))this.recordHit(t,'poison-or-bleed');
    }
    flushHit(s,t){
      if(!this.settings.attackAlert||!s.inParty){this.hitPending=null;this.lastHit=-Infinity;this.lastAlert=-Infinity;return;}
      if(t-this.lastHit>=ALERT_INTERVAL)this.lastHit=-Infinity;
      if(this.hitPending===null)return;
      const hit=this.hitPending;this.hitPending=null;
      if(t-hit>ALERT_MAX_AGE||t-this.lastAlert<ALERT_INTERVAL)return;
      // Rate-limit attempts as well as successful sends; a chat error never
      // stalls the spell queue. No message is sent without a fresh hit.
      this.lastAlert=t;
      if(this.journal.active)this.journal.add('attack-alert',{source:this.hitSource});
      try{if(this.adapter.sendAttackAlert?.(s))this.log('Чат группы: '+ATTACK_MESSAGE);}catch{this.log('Оповещение: чат недоступен');}
    }
    clearFollowStop(){
      clearInterval(this.followStopTimer);this.followStopTimer=null;this.followStop=null;
    }
    requestFollowStop(immediate=true){
      const r=this.followRun;this.followRun=null;
      if(!r?.owned||this.dry)return;
      const t=this.now();
      this.followStop={game:this.game,network:this.network,character:this.character,id:r.id,generation:r.generation,
        notBefore:this.pending?.nativeStart?Math.max(t,this.pending.nativeStart.at+this.pending.nativeStart.duration):this.pending?.phase==='start'?this.pending.until:Math.max(t,this.pending?.expectedEnd??t),until:t+FOLLOW_STOP_TIMEOUT};
      if(immediate)this.drainFollowStop();
    }
    drainFollowStop(snapshot){
      const q=this.followStop;if(!q)return;
      let s;try{s=snapshot??this.capture();}catch{this.clearFollowStop();return;}
      const t=this.now();
      // Never send a movement command in a different character/zone or while
      // loading. A pending stop is deliberately not restored after teleport.
      if(!s||s.game!==q.game||s.network!==q.network||s.self.id!==q.character||!C.alive(s.self)||!s.follow||
         s.follow.teleporting||s.follow.generation!==q.generation){this.clearFollowStop();return;}
      if(t>=q.until){this.clearFollowStop();this.log('Follow: остановка не подтверждена; остановись вручную');return;}
      if(s.cast>0||t<q.notBefore||this.running&&(this.pending||this.oathCast))return;
      this.clearFollowStop();
      try{
        if(this.adapter.cancelFollow?.(s,q.id)){this.log('Follow: остановка');return true;}
        else this.log('Follow: остановись вручную');
      }catch{this.log('Follow: остановись вручную');}
    }
    observeFollow(s){
      if(!this.settings.followLeader||this.dry||!s.follow)return;
      const f=s.follow;
      if(!this.followRun)this.followRun={id:null,generation:f.generation,owned:false,requested:false,suspended:false};
      const r=this.followRun;
      if(r.suspended)return;
      if(f.teleporting||r.generation!==f.generation){
        r.suspended=true;r.owned=false;this.clearFollowStop();this.log('Follow: приостановлен (телепорт)');return;
      }
      if(r.id!==null&&(!s.inParty||f.leaderId!==r.id)){
        this.requestFollowStop(false);
        this.followRun={id:null,generation:r.generation,owned:false,requested:false,suspended:false};
        this.log('Follow: цель изменилась');return;
      }
      if(r.id===null&&s.inParty&&f.leaderId!==s.self.id&&f.leaderId>0)r.id=f.leaderId;
    }
    maybeFollow(s){
      const r=this.followRun,f=s.follow,t=this.now();
      if(!this.settings.followLeader||!r||r.suspended||this.followStop||!s.inParty||!f?.leaderAvailable||
         f.leaderId!==r.id||r.id===s.self.id||f.teleporting||f.generation!==r.generation||!f.positionValid||!finite(f.distance)||
         this.pending||s.cast>0||s.self.magicBlocked||this.effects.for(s.self).some(e=>['paralysis','fear'].includes(e.category)))return false;
      if(f.followingLeader){
        r.owned=true;
        if(f.distance<=300&&t>=(r.nextStop??0)){
          r.nextStop=t+1800;r.nextAttempt=t+1800;
          try{if(this.adapter.cancelFollow?.(s,r.id)){r.owned=false;this.log('Follow: остановка на дистанции 300');return true;}}catch{this.log('Follow: остановка не подтверждена');}
        }
        return false;
      }
      // Respect manual movement and any manually selected other actor until idle.
      if(f.locomotion||f.desiredActor||f.distance<=350||t<(r.nextAttempt??0))return false;
      r.nextAttempt=t+1800;
      try{
        if(this.adapter.startFollow?.(s,r.id)){r.owned=true;this.log('Follow: за основным танком');return true;}
      }catch{this.log('Follow: команда не отправлена');}
      return false;
    }
    resourceAlerts(s,t){
      if(!this.settings.resourceAlert||this.dry||!s.inParty)return;
      const c=this.config, known=k=>c.skills[k]&&s.skills[k]?.level>0;
      const need=p=>C.healEligible(p)&&C.alive(p)&&(this.active.has(p.id)||C.pct(p.hp,p.maxHp)<=c.start);
      const mass=s.group.filter(p=>C.healEligible(p)&&C.inRange(p,c.groupRange)&&(C.pct(p.hp,p.maxHp)<=c.groupStart||c.groupContinuing&&need(p)));
      const alerts=[];
      if(known('group')&&mass.length>=c.groupMin&&s.ore<4||known('major')&&s.ore<1&&patients(s).some(p=>(!p.summon||c.healSummons)&&C.inRange(p,c.singleRange)&&need(p)))alerts.push(['ore','Spirit Ore']);
      if(known('noblesse')&&s.ore<5&&[...this.noblesseQueue].some(([id,q])=>q.phase==='queued'&&this.noblesseTarget(s,s.group.find(p=>p.id===id))))alerts.push(['ore','Spirit Ore']);
      if(known('cleanse')&&s.holyWater<1&&s.group.some(p=>C.inRange(p,c.singleRange)&&this.effects.for(p).some(e=>['silence','doom','fear'].includes(e.category)||e.tries>=2)))alerts.push(['water',"Einhasad's Holy Water"]);
      if(c.potion&&s.potions===0&&C.pct(s.self.mp,s.self.maxMp)<=c.potionMp)alerts.push(['mana','зелий маны']);
      if(s.shots?.state==='empty')alerts.push(['shots:'+s.shots.itemId,'Blessed Spiritshot ('+s.shots.grade+'-GRADE)']);
      for(const [key,name] of alerts){
        if(t<(this.resourceNotices.get(key)??-Infinity))continue;
        this.resourceNotices.set(key,t+60000);
        const msg='===Не хватает '+name+'===';
        try{if(this.adapter.sendPartyAlert?.(s,msg))this.log('Чат группы: '+msg);}catch{this.log('Оповещение: чат недоступен');}
      }
    }
    fail(action,reason) {
      this.log(reason); const t=this.now();
      if(action?.key==='noblesse'&&this.noblesseQueue.get(action.targetId)?.phase==='casting')this.noblesseRemove(action.targetId,'cast-failed');
      if(this.journal.active&&this.pending?.requestedAt!==undefined)this.journal.add('cast-result',{key:action.key,targetId:action.targetId,outcome:'unconfirmed-or-interrupted',elapsedMs:t-this.pending.requestedAt,reason});
      if(this.pending?.phase==='target'&&action?.targetId!=null&&!AUX.has(action.key))this.blocked.set('target:'+action.targetId,t+RETRY_TIMEOUT);this.pending=null; if(action?.type!=='support')this.errors++;
      if (action?.type==='heal'||action?.type==='support') this.blocked.set(action.key+':'+(action.targetId??'*'),t+(action.type==='support'?5000:RETRY_TIMEOUT));
      else this.blocked.set('potion',t+RETRY_TIMEOUT);
      this.status=reason;
      // Individual failed requests are backed off; other patients remain eligible.
    }
    updateLoss(s,t) {
      const present=new Set(patients(s).map(p=>p.id));
      for(const id of this.loss.keys())if(!present.has(id))this.loss.delete(id);
      for(const p of patients(s)) {
        let v=this.loss.get(p.id);
        if(!v)v={hp:p.hp,at:t,rate:0,rateAt:t};
        v.rate*=Math.exp(-Math.max(0,t-v.rateAt)/3000);v.rateAt=t;
        if(p.hp!==v.hp) {
          if(p.hp<v.hp && !this.settling.get(p.id)?.balance)v.rate=Math.max(v.rate,(v.hp-p.hp)*1000/Math.max(750,t-v.at));
          v.hp=p.hp;v.at=t;
        }
        p.lossRate=v.rate;this.loss.set(p.id,v);
      }
    }
    tick(source='poll') {
      if(!this.running||this.tickBusy)return;
      this.tickBusy=true;this.wakeSource=source;const started=nowDefault();
      try { this.step(); } catch(e) { if(this.journal.active)this.journal.add('error',{name:String(e?.name??'Error'),message:String(e?.message??e).replace(/https?:\/\/[^\s]+/g,'[url]').slice(0,500)});this.stop('Остановлен: ошибка клиента'); }
      finally{this.tickWorkMs=nowDefault()-started;try{if(this.journal.flushDue)this.journal.flush();}finally{this.tickBusy=false;}}
    }
    step() {
      const t=this.now(), captureStart=nowDefault(), s=this.capture();
      this.captureMs=nowDefault()-captureStart;
      this.tickGap=this.lastTick===null?null:t-this.lastTick;this.lastTick=t;
      if(this.journal.active&&this.tickGap>=1000)this.journal.add('tick-delay',{gapMs:this.tickGap,previousWorkMs:this.tickWorkMs,previousFlushMs:this.journal.flushMs,captureMs:this.captureMs,source:this.wakeSource,wakeLagMs:this.wakeSource==='poll'?null:this.wakeLag??null,visibility:globalThis.document?.visibilityState??null});
      if(!s){
        const id=this.adapter.identity?.();
        if(id && id.game===this.game && id.network===this.network && id.character===this.character){
          // Same character is temporarily unavailable (e.g. loading a new zone).
          this.pending=null;this.summonProbe=null;this.summonProbeNext.clear();this.tankVote=null;this.tankVoteConfirm=null;for(const id of this.noblesseQueue.keys())this.noblesseRemove(id,'zone-loading');this.raid=null;this.raidNoticesPending=[];this.burnTicket=null;this.majorReadyAt=-Infinity;this.potionPending=null;this.settling.clear();this.loss.clear();this.emergencyCare.clear();this.hitPending=null;this.dotSample=null;this.oathQueue=null;this.oathCast=null;
          if(this.followRun){this.followRun.suspended=true;this.followRun.owned=false;}
          this.clearFollowStop();this.status='Ожидаем загрузку клиента';
          return;
        }
        this.stop('Остановлен: клиент или персонаж сменился');return;
      }
      if(s.game!==this.game || s.network!==this.network || s.self.id!==this.character) { this.stop('Остановлен: клиент или персонаж сменился');return; }
      this.last=s;
      this.noblesseCleanup?.refresh?.();
      if(!C.alive(s.self)){this.stop('Остановлен: бишоп погиб');return;}
      this.updateLoss(s,t);this.trackSummonProbes(s,t);
      for(const [k,until] of this.blocked)if(t>=until)this.blocked.delete(k);
      this.refreshActive(s);this.effects.update(s.group);
      // A completed gauge can precede the HP packet. Suppress only affected patients;
      // other injured characters are still eligible immediately.
      for(const [id,q] of this.settling){
        const p=patient(s,id);
        if(p?.summon&&this.config.healSummons&&t>=q.until&&p.hp===q.hp&&q.summonSkill){
          this.blocked.set(q.summonSkill+':'+id,t+RETRY_TIMEOUT);
          this.log('Саммон: нет изменения HP после ' + SKILLS[q.summonSkill].name);
        }
        if(C.healEligible(p)&&C.alive(p) && q.balance && p.hp<q.hp && C.pct(p.hp,p.maxHp)<this.config.finish)this.active.add(id);
        if(!C.healEligible(p)||!C.alive(p) || p.summon&&!this.config.healSummons || t>=q.until || (!q.balance && p.hp>=p.maxHp*this.config.finish/100) || Math.abs(p.hp-q.hp)>=q.minChange)
          this.settling.delete(id);
      }
      // Do not reselect thresholds until every active patient is done and the last
      // heal has settled. Keep the chosen thresholds while waiting for an injured target.
      if(this.cycleHadCare && !this.active.size && !this.pending && !this.settling.size){
        this.nextHealthCycle();
        this.refreshActive(s);
      }
      this.updateAux(s,t);const choose=()=>this.choose(s,t);
      if(this.journal.active)this.journal.snapshot(s,this,t,choose);
      if(this.dry){
        const a=choose();this.status=a?`Симуляция: ${SKILLS[a.key].name} — ${patient(s,a.targetId)?.name??a.reason}`:
          C.potionNeeded(s,this.config)?'Симуляция: зелье маны':'Симуляция: ожидание';return;
      }
      this.startNotice(s,t);this.observePeriodicDamage(s,t);this.flushHit(s,t);this.observeFollow(s);this.resourceAlerts(s,t);this.tankNotice(s,t);this.raidNotices(s);
      if(this.handleOathCast(s,t))return;
      const oathDue=this.oathDue(s,t);
      if(oathDue&&this.pending?.phase==='target')this.pending=null;
      const q=this.pending;
      // Prime on startup/idle, even while the party is healthy. During an acknowledged
      // cast do not send unrelated commands. Auto shots never block a heal.
      this.maintainShots(s,t,!oathDue&&s.cast===0&&(!q||q.phase==='target'));
      if(this.potionPending){
        const p=this.potionPending;
        if(s.potions<p.count || (s.potionReceived!==null && s.potionReceived!==p.received)){
          this.potionPending=null;this.config.potionMp=C.sampleThreshold(this.settings,'potionMp',this.rng);this.log('Зелье маны подтверждено');
        }else if(t>=p.until){
          this.potionPending=null;this.blocked.set('potion',t+RETRY_TIMEOUT);this.log('Зелье: нет подтверждения');
        }
      }
      if(q?.phase==='target'){
        if(!this.validTarget(s,q.action)){
          this.pending=null; // Target vanished or moved during selection.
        }else if(s.target===q.action.targetId){
          this.pending=null;const a=choose();
          if(a && a.targetId===s.target && s.cast===0){this.sendHeal(s,a,t);return;}
          // Situation changed while waiting; recompute, not a stale queued cast.
        }else if(t>=q.until)this.fail(q.action,'Цель не подтвердилась');
        else {const urgent=choose();const patient=s.group.find(p=>p.id===urgent?.targetId);
          if((q.action.summon&&(!urgent||!urgent.summon||urgent.targetId!==q.action.targetId))||(AUX.has(q.action.key)&&(!urgent||urgent.key!==q.action.key||urgent.targetId!==q.action.targetId))||urgent&&(urgent.key==='cleanse'&&urgent.debuff==='silence'&&urgent.targetId!==q.action.targetId&&!(q.action.key==='cleanse'&&q.action.debuff==='silence'&&this.effects.for(s.group.find(p=>p.id===q.action.targetId)??{}).some(e=>e.category==='silence'))||urgent.targetId===null||urgent.targetId!==q.action.targetId&&patient&&C.pct(patient.hp,patient.maxHp)<=40)){this.pending=null;this.log('Пересмотр цели: срочное действие');}
          else {this.status='Выбор цели';return;}}
      } else if(q?.phase==='start'){
        if(q.nativeStart){
          this.beginNativeCast(q,s,t);
          if(this.nativeCastBusy(s,q,t))return;
          this.completeNativeCast(s,q,t);
        } else if(s.cast>0 && s.castStart!==q.gaugeBefore){if(q.action.key==='group'){this.groupContinuing=true;this.config.groupContinuing=true;}q.phase='casting';this.cureNotice(q,s);this.resNotice(q,s);this.log('Каст начат: '+SKILLS[q.action.key].name);q.expectedEnd=t+s.cast;q.until=t+Math.max(30000,s.cast+5000);q.baseline=this.baseline(s,q.action);this.status=`Каст: ${SKILLS[q.action.key].name}`;return;}
        else {const state=s.skills[q.action.key];
        // In a throttled tab a complete short cast may have happened between ticks.
        if(s.cast===0 && state?.cdStart!=null && state?.cdStart!==q.cdBefore && !AUX.has(q.action.key)&&!['cleanse','purify','vitalize','prayer'].includes(q.action.key)){this.finish(s,q,t);}
        else if(t>=q.until){this.fail(q.action,`Нет начала каста: ${SKILLS[q.action.key].name}`);}
        else {this.status=`Ожидаем начало: ${SKILLS[q.action.key].name}`;return;}}
      } else if(q?.phase==='casting'){
        if(q.nativeStart){
          if(this.nativeCastBusy(s,q,t))return;
          this.completeNativeCast(s,q,t);
        }
        else if(s.cast>0){
          if(t>=q.until){this.status='Ожидаем актуальный индикатор каста';return;}
          q.baseline=this.baseline(s,q.action);this.status=`Каст: ${SKILLS[q.action.key].name}`;return;}
        else if((AUX.has(q.action.key)||['cleanse','purify','vitalize','prayer'].includes(q.action.key))&&t+150<q.expectedEnd)
          this.fail(q.action,'Каст прерван: '+SKILLS[q.action.key].name);
        else this.finish(s,q,t);
      }
      if(!this.running)return;
      if(s.cast>0){this.status='Идёт текущий каст';return;}
      if(this.processOath(s,t))return;
      // An explicit stop takes effect at the first cast-safe boundary.
      if(this.followStop&&this.drainFollowStop(s))return;
      const a=choose();
      // Never spend a potion before a selected Benediction in an emergency.
      if(a?.key!=='bene' && C.potionNeeded(s,this.config) && !this.potionPending && !this.blocked.has('potion') && s.potionObjectId){
        this.potionPending={count:s.potions,received:s.potionReceived,until:t+POTION_TIMEOUT};
        try{this.adapter.drink(s);this.log('Запрос: Превосходное зелье маны');}
        catch{this.potionPending=null;this.blocked.set('potion',t+RETRY_TIMEOUT);this.log('Зелье: запрос не отправлен');}
        // Item reuse/inventory acknowledgement is tracked separately. A usable
        // heal must not wait for that packet (sendHeal rechecks the live gauge).
      }
      if(this.maybeProbeSummon(s,t,a))return;
      if(!a){if(this.maybeFollow(s)){this.status='Follow: за основным танком';return;}
        this.status=s.self.magicBlocked||this.effects.for(s.self).some(e=>['silence','doom','fear','paralysis'].includes(e.category))?'Магия недоступна: дебаф':this.settling.size?'Уточняем результат лечения':this.active.size?'Ожидание доступного хила':'Группа здорова';return;}
      if(a.targetId!==null && s.target!==a.targetId){
        this.pending={phase:'target',action:a,until:t+TARGET_TIMEOUT};this.log('Выбор цели: '+a.targetId);this.selectAction(s,a);this.status='Выбор цели';return;
      }
      this.sendHeal(s,a,t);
    }
    maintainShots(s,t,maySend=true){
      const shot=s.shots;
      if(!shot||this.dry)return;
      const notice=String(shot.itemId??'')+':'+shot.state;
      if(notice!==this.shotNotice){
        this.shotNotice=notice;
        this.log(shotStatus(shot));
      }
      if(shot.state==='active'){
        this.shotRequests.delete(shot.itemId);
        return;
      }
      if(!maySend||s.cast!==0||shot.state!=='inactive'||!shot.supported||typeof this.adapter.enableShots!=='function')return;
      if(t<(this.shotRequests.get(shot.itemId)??-Infinity))return;
      this.shotRequests.set(shot.itemId,t+SHOT_RETRY);
      try {
        this.adapter.enableShots(s);
        this.log('Запрос: авторасход Blessed Spiritshot '+shot.grade);
      } catch(e) {
        this.log('Соски: запрос не отправлен; лечение продолжается');
      }
    }
    baseline(s,a){return new Map(patients(s).filter(p=>a.affected.includes(p.id)).map(p=>[p.id,p.hp]));}
    sendHeal(s,a,t){
      // Re-read positions and the entire healing decision immediately before sending.
      const fresh=this.capture();
      if(!fresh || fresh.game!==this.game || fresh.network!==this.network || fresh.self.id!==this.character || !C.alive(fresh.self))return;
      // The actor skill object can outlive a cast; it is diagnostic only.
      if(fresh.cast!==0)return;
      for(const p of patients(fresh))p.lossRate=this.loss.get(p.id)?.rate??p.lossRate??0;
      this.refreshActive(fresh);
      this.effects.update(fresh.group);
      this.updateAux(fresh,t);const current=this.choose(fresh,t);
      if(!current)return;
      if(current.key!==a.key||current.targetId!==a.targetId){
        if(this.journal.active)this.journal.add('decision-recheck',{previous:a.key,previousTarget:a.targetId,key:current.key,targetId:current.targetId});
      }
      s=fresh;a=current;
      if(a.targetId!==null&&s.target!==a.targetId){
        this.pending={phase:'target',action:a,until:t+TARGET_TIMEOUT};this.selectAction(s,a);this.status='Выбор цели';return;
      }
      if(a.key==='major'&&t<this.majorReadyAt){this.status='Major Heal: ожидание готовности';return;}
      this.maintainShots(s,t);
      for(const id of a.affected){const p=patient(s,id);if(C.healEligible(p)&&C.alive(p)&&C.pct(p.hp,p.maxHp)<this.config.finish&&(this.active.has(id)||C.pct(p.hp,p.maxHp)<=this.config.groupStart||a.key==='balance'||a.key==='bene'))this.active.add(id);}
      if(this.active.size)this.cycleHadCare=true;
      this.pending={phase:'start',action:a,requestedAt:t,until:t+(this.skillCleanup?FAST_START_TIMEOUT:START_TIMEOUT),gaugeBefore:s.castStart,cdBefore:s.skills[a.key].cdStart,baseline:this.baseline(s,a)};
      if(a.key==='celestial'&&this.raid){this.raid.shieldWanted=false;this.raid.shieldSent=t;}
      if(a.key==='noblesse'){const q=this.noblesseQueue.get(a.targetId);q.phase='casting';q.until=Infinity;this.journal.add('noblesse-queue',{id:a.targetId,phase:'casting'});}
      this.adapter.cast(s,a.skillId);
      const target=patient(s,a.targetId);
      this.log(`${SKILLS[a.key].name}${target?' → '+target.name:' · '+a.reason}`);
      if(this.journal.active)this.journal.add('cast-request',{skillId:a.skillId,key:a.key,targetId:a.targetId,affected:a.affected,reason:a.reason});
      this.status=`Запрос: ${SKILLS[a.key].name}`;
    }
    beginNativeCast(q,s,t){
      this.cureNotice(q,s);this.resNotice(q,s);
      if(q.action.key==='group'){this.groupContinuing=true;this.config.groupContinuing=true;}
      q.phase='casting';q.expectedEnd=q.nativeStart.at+q.nativeStart.duration;
      if(s.cast>0){if(s.castStart!==q.gaugeBefore)q.gaugeStarted=s.castStart;q.baseline=this.baseline(s,q.action);}
      q.until=t+Math.max(30000,s.cast+5000);this.status=`Каст: ${SKILLS[q.action.key].name}`;
      this.log('Каст начат (событие клиента): '+SKILLS[q.action.key].name);
    }
    nativeCastBusy(s,q,t){
      if(s.cast>0){
        if(q.gaugeStarted===undefined&&s.castStart!==q.gaugeBefore)q.gaugeStarted=s.castStart;
        // A stale gauge alone cannot block a confirmed spell forever. Only
        // ignore the exact correlated gauge when the live own actor is idle.
        if(t>=q.expectedEnd+150&&s.nativeIdle===true&&q.gaugeStarted!=null&&s.castStart===q.gaugeStarted){
          this.staleGauge=s.castStart;s.cast=0;
          if(this.journal.active)this.journal.add('cast-gauge-stale',{key:q.action.key,targetId:q.action.targetId});
        }else{
          if(t>=q.until)this.status='Ожидаем актуальный индикатор каста';
          else this.status=`Каст: ${SKILLS[q.action.key].name}`;
          return true;
        }
      }
      if(q.nativeStop===undefined&&t<q.expectedEnd)return true;
      return false;
    }
    completeNativeCast(s,q,t){
      if(q.nativeStop!==undefined&&q.nativeStop+150<q.nativeStart.at+q.nativeStart.duration){
        this.fail(q.action,'Каст прерван: '+SKILLS[q.action.key].name);return;
      }
      this.finish(s,q,t);
    }
    finish(s,q,t){
      if(q.action.key==='group'){this.groupContinuing=true;this.config.groupContinuing=true;}
      this.pending=null;this.errors=0;
      if(q.action.key==='major')this.majorReadyAt=t+MAJOR_REPEAT_GUARD;
      this.effects.complete(q.action,t);
      if(q.action.key==='noblesse'){
        const request=this.noblesseQueue.get(q.action.targetId);
        if(request?.phase==='casting'){request.phase='confirm';request.until=t+NOBLESSE_CONFIRM_TTL;this.journal.add('noblesse-queue',{id:q.action.targetId,phase:'confirm'});this.updateNoblesse(s,t);}
      }
      if(q.action.key==='prayer')this.prayerDue=t+19*60*1000;
      if(q.action.key==='balance')this.balanceUntil=Math.max(this.balanceUntil,t+1500);
      if(RES.has(q.action.key))for(const id of q.action.affected){const p=s.group.find(p=>p.id===id);if(p&&!C.alive(p))this.resWait.set(id,t+60000);}
      for(const [id,hp] of (AUX.has(q.action.key)?[]:q.baseline)){
        const p=patient(s,id);if(!C.healEligible(p)||!C.alive(p)||p.summon&&!this.config.healSummons)continue;
        const estimated=q.action.key==='restore'?p.maxHp*0.3:q.action.key==='balance'||q.action.key==='bene'?p.maxHp*0.2:(s.skills[q.action.key]?.heal||500);
        const minChange=Math.max(50,Math.min(estimated*0.15,Math.abs(p.maxHp-hp)*0.45));
        const balance=q.action.key==='balance';
        if(balance && p.hp<hp && C.pct(p.hp,p.maxHp)<this.config.finish)this.active.add(id);
        if(Math.abs(p.hp-hp)<minChange && (balance || C.pct(p.hp,p.maxHp)<this.config.finish))
          this.settling.set(id,{hp,until:t+(this.emergencyCare.has(id)&&C.pct(p.hp,p.maxHp)<=40?EMERGENCY_HP_TIMEOUT:HP_TIMEOUT),minChange,balance,...(p.summon?{summonSkill:q.action.key}:{})});
      }
      this.log(`${SKILLS[q.action.key].name}: индикатор завершён`);
      if(this.journal.active)this.journal.add('cast-result',{key:q.action.key,targetId:q.action.targetId,outcome:'cast-indicator-ended',elapsedMs:t-(q.requestedAt??t),expectedEnd:q.expectedEnd??null,nativeStop:q.nativeStop??null,observedEnd:t,cast:s.cast,nativeIdle:s.nativeIdle??null,native:!!q.nativeStart});
    }
    peek(){try{return this.capture();}catch{return null;}}
  }
  return {Adapter,Controller,Journal,bossInfo,itemCount,itemCooldown,distance,blessedShotState,shotStatus,readPartyTanks,resolveMainTank,tankStatus,POLL};
});
;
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
    </style><button class="mini" id="mini" hidden title="Развернуть Aybolit">✚ AYBOLIT <span id="miniStatus">ВЫКЛ</span></button><div class="panel" id="window"><header class="head"><span class="mark">+</span><div><div class="brand">Aybolit</div><div class="sub">v0.1.38 · L2W</div></div><button id="fold" title="Свернуть в кнопку; лечение продолжится" aria-label="Свернуть">×</button></header>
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
