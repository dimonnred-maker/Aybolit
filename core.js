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
    bene:    { id: 1271, name: 'Benediction',         mp: 214, power: 0,    heal: 0,   time: 4381, ore: 0, group: true }
  });
  const DEFAULTS = Object.freeze({ start: 78, startMax:90, finish: 95, finishMax:100, emergency: 50, emergencyMax:65, restoreDeficit: 30,
    groupStart: 78, groupStartMax:90, groupMin: 2, balanceCritical: 30, balanceSafe: 45, beneCritical: 25,
    potionMp: 60, potionMpMax:70, singleRange: 600, groupRange: 740,
    skills: Object.freeze(Object.fromEntries(Object.keys(SKILLS).map(k => [k,true]))), potion: true });
  const RANGE_KEYS=Object.freeze(['start','finish','emergency','groupStart','potionMp']);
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
    normalize('emergency',c.start);
    normalize('potionMp');
    c.groupMin = Math.round(clamp(c.groupMin,2,9));
    c.restoreDeficit = clamp(c.restoreDeficit, 30, 99);
    c.balanceCritical = clamp(c.balanceCritical,1,c.start);
    c.balanceSafe = clamp(c.balanceSafe,c.balanceCritical,100);
    c.beneCritical = clamp(c.beneCritical,1,c.start);
    c.singleRange = clamp(c.singleRange,1,600);
    c.groupRange = clamp(c.groupRange,1,740);
    for (const k of Object.keys(SKILLS)) if (typeof raw.skills?.[k] === 'boolean') c.skills[k] = raw.skills[k];
    if (typeof raw.potion === 'boolean') c.potion = raw.potion;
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
  function updateActive(group, active, c) {
    const next = new Set();
    for (const p of group) {
      if (!alive(p)) continue;
      const h = pct(p.hp,p.maxHp);
      if (h >= c.finish) continue;
      if (active.has(p.id) || h <= c.start) next.add(p.id);
    }
    return next;
  }
  function choose(s, active, c, blocked = new Set(), settling = new Set()) {
    if (!s || !alive(s.self)) return null;
    const group = s.group.filter(alive);
    const hpct = p => pct(p.hp,p.maxHp);
    const deficit = p => Math.max(0,p.maxHp-p.hp);
    const need = p => active.has(p.id) && hpct(p) < c.finish;
    const groupAll = group.filter(p=>inRange(p,c.groupRange));
    const single = group.filter(p=>inRange(p,c.singleRange) && !settling.has(p.id));
    const groupReady = groupAll.every(p=>!settling.has(p.id));
    const groupCare = groupAll.filter(p=>need(p) || hpct(p)<=c.groupStart);
    const massCare = groupAll.filter(p=>hpct(p)<=c.groupStart || (c.groupContinuing===true && need(p)));
    const urgent = p => hpct(p) <= c.emergency;
    const ranked = [...single].sort((a,b)=>hpct(a)-hpct(b) || (b.lossRate||0)-(a.lossRate||0) || Number(b.self)-Number(a.self));
    const candidate = ranked.find(need);
    const data = k => s.skills[k];
    const ready = (k,p) => {
      const d = data(k), def = SKILLS[k];
      return c.skills[k] && d?.ready === true && s.self.mp >= d.mp && s.ore >= def.ore && !blocked.has(k+':*') && (!p || !blocked.has(k+':'+p.id));
    };
    const action = (k,p,reason, targets = []) => ({ type:'heal', key:k, skillId:SKILLS[k].id, targetId:p?.id ?? null,
      reason, affected:p ? [p.id] : targets.map(t=>t.id) });
    const heal = (k,p) => Math.min(deficit(p), data(k)?.heal ?? SKILLS[k].heal);
    const time = k => Math.max(1,data(k)?.time ?? SKILLS[k].time);
    // Benediction has priority over a potion only in a genuine group emergency.
    if (groupReady && groupAll.length >= 2 && groupCare.length >= 2 && groupCare.some(p=>hpct(p)<c.beneCritical) &&
      pct(s.self.mp,s.self.maxMp)<25 && ready('bene'))
      return action('bene',null,'Критическая ситуация в группе, MP < 25%',groupAll);
    // Balance is not a net heal; predict the resulting weighted percentage for every affected member.
    const weakest = [...groupAll].sort((a,b)=>hpct(a)-hpct(b))[0];
    const balanceCoverage = group.every(p=>p.self || (finite(p.distance) && (p.distance<=c.groupRange || p.distance>800)));
    if (groupReady && balanceCoverage && groupAll.length >= 2 && weakest && hpct(weakest)<c.balanceCritical && ready('balance')) {
      const average = pct(groupAll.reduce((n,p)=>n+p.hp,0),groupAll.reduce((n,p)=>n+p.maxHp,0));
      const safe = average >= c.balanceSafe && average-hpct(weakest)>=15 && groupAll.every(p=>{
        const projectedHp = p.maxHp*average/100;
        return projectedHp - (p.lossRate||0)*time('balance')/1000 >= p.maxHp*c.balanceSafe/100;
      });
      if (safe) return action('balance',null,`Выравнивание HP до ≈${Math.round(average)}%`,groupAll);
    }
    // Critical single-target care beats a slow group cast where possible.
    const emergency = ranked.find(p=>need(p)&&urgent(p)&&ready('battle',p));
    if (emergency) return action('battle',emergency,'Критически низкое HP');
    // Group Heal requires at least two wounded/ongoing patients, and a useful aggregate gain.
    if (groupReady && massCare.length>=c.groupMin && ready('group')) {
      const total = massCare.reduce((n,p)=>n+heal('group',p),0);
      const singleBest = candidate ? Math.max(heal('major',candidate),heal('battle',candidate)) : SKILLS.major.heal;
      // Compare useful HP per cast time rather than raw skill power.
      if (total > singleBest && total/time('group') >= singleBest/time('major'))
        return action('group',null,`Массовый хил · ${massCare.length} раненых`,groupAll);
    }
    for (const p of ranked.filter(need)) {
      const restore = Math.min(deficit(p),p.maxHp*0.30);
      const enoughTime = p.hp - (p.lossRate||0)*time('restore')/1000 > p.maxHp*c.emergency/100;
      if (!urgent(p) && deficit(p)>=p.maxHp*c.restoreDeficit/100 && enoughTime && ready('restore',p) &&
          restore >= (data('major')?.heal ?? SKILLS.major.heal)*1.25 &&
          restore/time('restore') >= (data('major')?.heal ?? SKILLS.major.heal)/time('major'))
        return action('restore',p,'Выгодное процентное восстановление');
      if (ready('major',p)) return action('major',p,'Долечивание до целевого HP');
      if (ready('battle',p)) return action('battle',p,'Major Heal недоступен');
      // Restore fallback also works if ore or normal heals are not available.
      if (p.hp-(p.lossRate||0)*time('restore')/1000>p.maxHp*0.1 && deficit(p)>=p.maxHp*c.restoreDeficit/100 && ready('restore',p))
        return action('restore',p,'Обычные хилы недоступны');
    }
    return null;
  }
  function potionNeeded(s,c) {
    return c.potion && alive(s?.self) && s.self.maxMp>0 && pct(s.self.mp,s.self.maxMp)<=c.potionMp &&
      s.potions>0 && s.potionCooldown===0;
  }
  return {ITEMS,SKILLS,DEFAULTS,RANGE_KEYS,config,sampleThreshold,cycleConfig,pct,alive,inRange,updateActive,choose,potionNeeded};
});
