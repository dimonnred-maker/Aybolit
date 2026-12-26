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
