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
  class Adapter {
    constructor(getGame = ()=>globalThis.renderManager?.manGame, now=nowDefault) { this.getGame=getGame; this.now=now; }
    identity() {
      const game=this.getGame(), network=game?.manNetwork;
      return {game,network,character:network?.actors?.userInfo?.objectId};
    }
    capture() {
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
        group.push(vitals(p,false,live?distance(me,actor.position):null,live?actor:undefined));
      }
      let strings;
      try { strings=n.ui?.getStrings?.(); } catch { /* game resources may still be loading */ }
      // Status UI is authoritative for effects; unknown data is not an empty list.
      const ui=n.ui, infos=strings?.skillInfos;
      const readEffects=arr=>Array.isArray(arr)&&infos?arr.flatMap(x=>{
        const category=C.classify(x,infos[x?.id+':'+x?.level]);
        return category?[{id:x.id,level:x.level,duration:x.duration,category}]:[];
      }):null;
      const own=ui?.abnormalStatusWnd;
      const ownEffects=Array.isArray(own?.effects)?[...own.effects,...(Array.isArray(own.secondaryEffects)?own.secondaryEffects:[]),...(own.shortEffect?.id?[own.shortEffect]:[])]:null;
      group[0].effects=readEffects(ownEffects);
      // These effects are not cure targets, but a disabled bishop must not spam casts.
      group[0].magicBlocked=ownEffects?.some(x=>{
        const i=infos?.[x?.id+':'+x?.level];
        return i?.isDebuff===true&&(/sleep|petrif|medusa|stun|shock|heroic grandeur|сон|окамен|медуз|оглуш/i.test(i.name||''));
      })===true;
      const rows=ui?.partyWnd?.arrMembers;
      for(const p of group.slice(1))p.effects=readEffects(Array.isArray(rows)?rows.find(r=>r.member?.objectId===p.id)?.arrEffects:null);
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
          heal:estimatedHeal,time,cdStart:cd?.startedAt??null};
      }
      const inv=n.items.inventory, pot=[...inv.values()].find(i=>i.itemId===ITEMS.mana && i.count>0);
      const pc=n.items.sharedItemReuse.get(ITEMS.mana);
      return {game:g,network:n, self:group[0],group,skills,cast,castStart:gauge?.startedAt??null,target:n.getTargetId(),
        castSpd:me.castSpd, shots:blessedShotState(n,strings), ore:itemCount(inv,ITEMS.ore), potions:itemCount(inv,ITEMS.mana), holyWater:itemCount(inv,ITEMS.holyWater),
        potionObjectId:pot?.objectId??null,potionCooldown:itemCooldown(n.items.sharedItemReuse,ITEMS.mana,this.now()),potionReceived:pc?.receivedAt??null};
    }
    select(s,id) { s.network.requestPartyMemberAction(id,false,false); }
    cast(s,id) { s.network.combat.useSkill(id); }
    drink(s) { s.network.useItem(s.potionObjectId); }
    enableShots(s) {
      // The client shortcut handler calls this exact method with item ID and a boolean.
      // Set true explicitly, never toggle off. No inventory slot or shortcut is required.
      if(s.shots?.state==='inactive'&&s.shots.supported)
        s.network.session.game.requestAutoSoulShot(s.shots.itemId,true);
    }
  }
  const POLL=50, TARGET_TIMEOUT=1800, START_TIMEOUT=2200, POTION_TIMEOUT=1800, HP_TIMEOUT=450, RETRY_TIMEOUT=1800, SHOT_RETRY=5000;
  class Controller {
    constructor(adapter,settings=C.DEFAULTS,now=nowDefault,rng=Math.random) {
      this.adapter=adapter;this.settings=C.config(settings);this.rng=rng;this.config=C.cycleConfig(this.settings,rng);this.now=now;
      this.cycleHadCare=false;this.groupContinuing=false;
      this.effects=new C.Effects();this.prayerDue=0;
      this.running=false;this.dry=false;this.active=new Set();this.settling=new Map();this.blocked=new Map();this.loss=new Map();
      this.pending=null;this.last=null;this.shotRequests=new Map();this.shotNotice='';this.logs=[];this.status='Остановлен';this.timer=null;this.errors=0;
    }
    log(line) { this.logs.unshift({time:new Date().toLocaleTimeString('ru-RU'),line}); if(this.logs.length>35)this.logs.length=35; }
    setConfig(settings) {
      this.settings=C.config(settings);
      // Changing an unrelated setting must not select new thresholds mid-cycle.
      this.config=C.cycleConfig(this.settings,this.rng,this.config,[]);
      this.config.groupContinuing=this.groupContinuing;
    }
    nextHealthCycle(){
      this.config=C.cycleConfig(this.settings,this.rng,this.config,C.RANGE_KEYS.filter(k=>k!=='potionMp'));
      this.cycleHadCare=false;this.groupContinuing=false;this.config.groupContinuing=false;
    }
    refreshActive(s){
      this.active=C.updateActive(s.group,this.active,this.config);
      if(this.active.size)this.cycleHadCare=true;
    }
    start(dry=false,autoTimer=true) {
      if (this.running) return true;
      let s;
      try { s=this.adapter.capture(); } catch(e) { this.status='Ошибка чтения клиента';this.log(String(e));return false; }
      if (!s || !C.alive(s.self)) { this.status='Войди живым персонажем в игру';return false; }
      if (!Object.values(s.skills).some(d=>d.level>0)) { this.status='Лечащие скиллы не найдены';return false; }
      this.config=C.cycleConfig(this.settings,this.rng);this.cycleHadCare=false;this.groupContinuing=false;
      this.effects=new C.Effects();this.prayerDue=0;this.running=true;this.dry=dry;this.game=s.game;this.network=s.network;this.character=s.self.id;this.active=new Set();this.loss.clear();this.blocked.clear();this.settling.clear();this.pending=null;this.errors=0;this.last=s;this.shotRequests.clear();this.shotNotice='';
      this.log(dry?'Симуляция: команды не отправляются':'Лечение включено');
      this.status=dry?'Симуляция':'Активен';
      if(autoTimer)this.timer=setInterval(()=>this.tick(),POLL);
      return true;
    }
    stop(reason='Остановлен') {
      clearInterval(this.timer);this.timer=null;this.running=false;this.pending=null;this.settling.clear();this.active.clear();this.blocked.clear();this.status=reason;this.log(reason);
    }
    fail(action,reason) {
      this.log(reason); const t=this.now(); this.pending=null; if(action?.type!=='support')this.errors++;
      if (action?.type==='heal'||action?.type==='support') this.blocked.set(action.key+':'+(action.targetId??'*'),t+(action.type==='support'?5000:RETRY_TIMEOUT));
      else this.blocked.set('potion',t+RETRY_TIMEOUT);
      this.status=reason;
      if(this.errors>=5)this.stop('Остановлен: 5 неподтверждённых действий подряд');
    }
    updateLoss(s,t) {
      const present=new Set(s.group.map(p=>p.id));
      for(const id of this.loss.keys())if(!present.has(id))this.loss.delete(id);
      for(const p of s.group) {
        let v=this.loss.get(p.id);
        if(!v)v={hp:p.hp,at:t,rate:0,rateAt:t};
        v.rate*=Math.exp(-Math.max(0,t-v.rateAt)/3000);v.rateAt=t;
        if(p.hp!==v.hp) {
          if(p.hp<v.hp && !this.settling.has(p.id))v.rate=Math.max(v.rate,(v.hp-p.hp)*1000/Math.max(750,t-v.at));
          v.hp=p.hp;v.at=t;
        }
        p.lossRate=v.rate;this.loss.set(p.id,v);
      }
    }
    tick() {
      if(!this.running)return;
      try { this.step(); } catch(e) { this.stop('Остановлен: ошибка клиента');this.log(String(e?.message??e)); }
    }
    step() {
      const t=this.now(), s=this.adapter.capture();
      if(!s){
        const id=this.adapter.identity?.();
        if(id && id.game===this.game && id.network===this.network && id.character===this.character){
          // Same character is temporarily unavailable (e.g. loading a new zone).
          this.pending=null;this.settling.clear();this.loss.clear();this.status='Ожидаем загрузку клиента';
          return;
        }
        this.stop('Остановлен: клиент или персонаж сменился');return;
      }
      if(s.game!==this.game || s.network!==this.network || s.self.id!==this.character) { this.stop('Остановлен: клиент или персонаж сменился');return; }
      this.last=s;
      if(!C.alive(s.self)){this.stop('Остановлен: бишоп погиб');return;}
      this.updateLoss(s,t);
      for(const [k,until] of this.blocked)if(t>=until)this.blocked.delete(k);
      this.refreshActive(s);this.effects.update(s.group);
      // A completed gauge can precede the HP packet. Suppress only affected patients;
      // other injured characters are still eligible immediately.
      for(const [id,q] of this.settling){
        const p=s.group.find(x=>x.id===id);
        if(C.alive(p) && q.balance && p.hp<q.hp && C.pct(p.hp,p.maxHp)<this.config.finish)this.active.add(id);
        if(!C.alive(p) || t>=q.until || (!q.balance && p.hp>=p.maxHp*this.config.finish/100) || Math.abs(p.hp-q.hp)>=q.minChange)
          this.settling.delete(id);
      }
      // Do not reselect thresholds until every active patient is done and the last
      // heal has settled. Keep the chosen thresholds while waiting for an injured target.
      if(this.cycleHadCare && !this.active.size && !this.pending && !this.settling.size){
        this.nextHealthCycle();
        this.refreshActive(s);
      }
      const choose=()=>C.chooseAction(s,this.active,this.config,new Set(this.blocked.keys()),new Set(this.settling.keys()),this.effects,t,this.prayerDue);
      if(this.dry){
        const a=choose();this.status=a?`Симуляция: ${SKILLS[a.key].name} — ${s.group.find(p=>p.id===a.targetId)?.name??a.reason}`:
          C.potionNeeded(s,this.config)?'Симуляция: зелье маны':'Симуляция: ожидание';return;
      }
      const q=this.pending;
      // Prime on startup/idle, even while the party is healthy. During an acknowledged
      // cast do not send unrelated commands. Auto shots never block a heal.
      this.maintainShots(s,t,s.cast===0&&(!q||q.phase==='target'));
      if(q?.phase==='potion'){
        if(s.potions<q.count || (s.potionReceived!==null && s.potionReceived!==q.received)) {
          this.pending=null;this.errors=0;this.config.potionMp=C.sampleThreshold(this.settings,'potionMp',this.rng);this.log('Зелье маны подтверждено');
        }else if(t>=q.until)this.fail(q.action,'Зелье: нет подтверждения');
        else {this.status='Ожидаем подтверждение зелья';return;}
      } else if(q?.phase==='target'){
        if(!C.inRange(s.group.find(p=>p.id===q.action.targetId),this.config.singleRange)){
          this.pending=null; // Target vanished or moved during selection.
        }else if(s.target===q.action.targetId){
          this.pending=null;const a=choose();
          if(a && a.targetId===s.target && s.cast===0){this.sendHeal(s,a,t);return;}
          // Situation changed while waiting; recompute, not a stale queued cast.
        }else if(t>=q.until)this.fail(q.action,'Цель не подтвердилась');
        else {this.status='Выбор цели';return;}
      } else if(q?.phase==='start'){
        if(s.cast>0 && s.castStart!==q.gaugeBefore){if(q.action.key==='group'){this.groupContinuing=true;this.config.groupContinuing=true;}q.phase='casting';q.expectedEnd=t+s.cast;q.until=t+Math.max(30000,s.cast+5000);q.baseline=this.baseline(s,q.action);this.status=`Каст: ${SKILLS[q.action.key].name}`;return;}
        const state=s.skills[q.action.key];
        // In a throttled tab a complete short cast may have happened between ticks.
        if(s.cast===0 && state?.cdStart!=null && state?.cdStart!==q.cdBefore && !['cleanse','purify','vitalize','prayer'].includes(q.action.key)){this.finish(s,q,t);}
        else if(t>=q.until)this.fail(q.action,`Нет начала каста: ${SKILLS[q.action.key].name}`);
        else {this.status=`Ожидаем начало: ${SKILLS[q.action.key].name}`;return;}
      } else if(q?.phase==='casting'){
        if(s.cast>0){if(t>=q.until){this.stop('Остановлен: индикатор каста завис');return;}
          q.expectedEnd=Math.max(q.expectedEnd,t+s.cast);q.baseline=this.baseline(s,q.action);this.status=`Каст: ${SKILLS[q.action.key].name}`;return;}
        if(['cleanse','purify','vitalize','prayer'].includes(q.action.key)&&t+150<q.expectedEnd)
          this.fail(q.action,'Каст прерван: '+SKILLS[q.action.key].name);
        else this.finish(s,q,t);
      }
      if(!this.running)return;
      if(s.cast>0){this.status='Идёт текущий каст';return;}
      const a=choose();
      // Never spend a potion before a selected Benediction in an emergency.
      if(a?.key!=='bene' && C.potionNeeded(s,this.config) && !this.blocked.has('potion') && s.potionObjectId){
        this.pending={phase:'potion',action:{type:'potion'},count:s.potions,received:s.potionReceived,until:t+POTION_TIMEOUT};
        this.adapter.drink(s);this.log('Запрос: Превосходное зелье маны');this.status='Используем зелье маны';return;
      }
      if(!a){this.status=s.self.magicBlocked||this.effects.for(s.self).some(e=>['silence','doom','fear','paralysis'].includes(e.category))?'Магия недоступна: дебаф':this.settling.size?'Уточняем результат лечения':this.active.size?'Ожидание доступного хила':'Группа здорова';return;}
      if(a.targetId!==null && s.target!==a.targetId){
        this.pending={phase:'target',action:a,until:t+TARGET_TIMEOUT};this.adapter.select(s,a.targetId);this.status='Выбор цели';return;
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
    baseline(s,a){return new Map(s.group.filter(p=>a.affected.includes(p.id)).map(p=>[p.id,p.hp]));}
    sendHeal(s,a,t){
      // Re-read positions and the entire healing decision immediately before sending.
      const fresh=this.adapter.capture();
      if(!fresh || fresh.game!==this.game || fresh.network!==this.network || fresh.self.id!==this.character || !C.alive(fresh.self))return;
      if(fresh.cast!==0 || !fresh.skills[a.key]?.ready || (a.targetId!==null&&fresh.target!==a.targetId))return;
      for(const p of fresh.group)p.lossRate=this.loss.get(p.id)?.rate??p.lossRate??0;
      this.refreshActive(fresh);
      this.effects.update(fresh.group);
      const current=C.chooseAction(fresh,this.active,this.config,new Set(this.blocked.keys()),new Set(this.settling.keys()),this.effects,t,this.prayerDue);
      if(!current || current.key!==a.key || current.targetId!==a.targetId)return;
      s=fresh;a=current;
      this.maintainShots(s,t);
      for(const id of a.affected){const p=s.group.find(p=>p.id===id);if(C.alive(p)&&C.pct(p.hp,p.maxHp)<this.config.finish&&(this.active.has(id)||C.pct(p.hp,p.maxHp)<=this.config.groupStart||a.key==='balance'||a.key==='bene'))this.active.add(id);}
      if(this.active.size)this.cycleHadCare=true;
      this.pending={phase:'start',action:a,until:t+START_TIMEOUT,gaugeBefore:s.castStart,cdBefore:s.skills[a.key].cdStart,baseline:this.baseline(s,a)};
      this.adapter.cast(s,a.skillId);
      const target=s.group.find(p=>p.id===a.targetId);
      this.log(`${SKILLS[a.key].name}${target?' → '+target.name:' · '+a.reason}`);
      this.status=`Запрос: ${SKILLS[a.key].name}`;
    }
    finish(s,q,t){
      if(q.action.key==='group'){this.groupContinuing=true;this.config.groupContinuing=true;}
      this.pending=null;this.errors=0;
      this.effects.complete(q.action,t);
      if(q.action.key==='prayer')this.prayerDue=t+19*60*1000;
      for(const [id,hp] of q.baseline){
        const p=s.group.find(p=>p.id===id);if(!C.alive(p))continue;
        const estimated=q.action.key==='restore'?p.maxHp*0.3:q.action.key==='balance'||q.action.key==='bene'?p.maxHp*0.2:(s.skills[q.action.key]?.heal||500);
        const minChange=Math.max(50,Math.min(estimated*0.15,Math.abs(p.maxHp-hp)*0.45));
        const balance=q.action.key==='balance';
        if(balance && p.hp<hp && C.pct(p.hp,p.maxHp)<this.config.finish)this.active.add(id);
        if(Math.abs(p.hp-hp)<minChange && (balance || C.pct(p.hp,p.maxHp)<this.config.finish))
          this.settling.set(id,{hp,until:t+HP_TIMEOUT,minChange,balance});
      }
      this.log(`${SKILLS[q.action.key].name}: индикатор завершён`);
    }
    peek(){try{return this.adapter.capture();}catch{return null;}}
  }
  return {Adapter,Controller,itemCount,itemCooldown,distance,blessedShotState,shotStatus,POLL};
});
