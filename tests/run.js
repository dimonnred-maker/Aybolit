'use strict';
const assert=require('node:assert/strict');
const C=require('../core.js');
const {Adapter,Controller,itemCooldown,distance,blessedShotState,shotStatus}=require('../client.js');
const conf=C.config({start:80,startMax:80,finish:95,finishMax:95,emergency:40,emergencyMax:40,groupStart:80,groupStartMax:80,potionMp:60,potionMpMax:60,restoreDeficit:30,restoreDeficitMax:30});
let passed=0;
function test(name,fn){try{fn();console.log('PASS',name);passed++;}catch(e){console.error('FAIL',name,e);process.exitCode=1;}}
function person(id,hp,maxHp=5000,extra={}){return {id,name:'Player '+id,hp,maxHp,mp:4000,maxMp:4000,distance:id===1?0:100,self:id===1,dead:false,...extra};}
function snapshot(group=[person(1,5000),person(2,5000)],extra={}){
  const skills=Object.fromEntries(Object.entries(C.SKILLS).map(([k,v])=>[k,{level:1,ready:!['prayer','cleanse','purify','vitalize'].includes(k),cooldown:0,mp:v.mp,heal:v.heal,time:v.time,cdStart:null}]));
  return {self:group[0],group,skills,ore:300,potions:10,holyWater:30,cast:0,castStart:null,target:2,game:{},network:{},potionCooldown:0,potionObjectId:44,potionReceived:null,...extra};
}
function decide(s,active=new Set(),c=conf){const a=C.updateActive(s.group,active,c);return C.choose(s,a,c);}
function fake(initial,settings=conf,rng=Math.random){let t=0,s=initial;const requests=[];const a={capture:()=>s,select:(_s,id)=>requests.push(['target',id]),cast:(_s,id)=>requests.push(['cast',id]),drink:()=>requests.push(['potion']),enableShots:(s)=>requests.push(['autoShot',s.shots.itemId,true])};const ctrl=new Controller(a,settings,()=>t,rng);return {ctrl,requests,s,a,advance(ms){t+=ms;},step(ms=50){t+=ms;ctrl.tick();},replace(group){s.group=group;s.self=group[0];},now:()=>t};}

test('No healing above 80% prior to activation',()=>assert.equal(decide(snapshot([person(1,5000),person(2,4001)])),null));
test('Start at or below 80%, keep healing through 89%, stop at 95%',()=>{
 let a=C.updateActive([person(1,5000),person(2,4000)],new Set(),conf);assert(a.has(2));
 let s=snapshot([person(1,5000),person(2,4450)]);assert.equal(decide(s,a).key,'major');
 a=C.updateActive([person(1,5000),person(2,4750)],a,conf);assert(!a.has(2));assert.equal(decide(snapshot([person(1,5000),person(2,4750)]),a),null);
});
test('Single urgent patient gets quick heal',()=>{let s=snapshot([person(1,5000),person(2,1700)]);assert.equal(decide(s).key,'battle');});
test('Heals self if most injured',()=>{let s=snapshot([person(1,3000),person(2,5000)]);assert.equal(decide(s).targetId,1);});
test('Major group on two wounded patients',()=>{let s=snapshot([person(1,4000),person(2,4000)]);assert.equal(decide(s).key,'group');});
test('Mass healing includes bishop and ignores out-of-range members',()=>{let s=snapshot([person(1,4000),person(2,4000,5000,{distance:741}),person(3,4000,5000,{distance:730})]);let a=decide(s);assert.equal(a.key,'group');assert.deepEqual(a.affected,[1,3]);});
test('Restore advantageous for large HP tank',()=>{let s=snapshot([person(1,5000),person(2,8100,12000)]);assert.equal(decide(s).key,'restore');});
test('0.1.28 Restore wins with greater total HP even if lower HP per second and less than 25% extra',()=>{
 const s=snapshot([person(1,5000),person(2,2400,3700)]);
 assert(1110<988*1.25);assert(1110/s.skills.restore.time<988/s.skills.major.time);
 assert.equal(decide(s).key,'restore');
});
test('0.1.28 Restore on tank with high estimated Major Heal, and equal heal favors Major',()=>{
 const s=snapshot([person(1,5000),person(2,6315,10311)]);
 s.skills.major.heal=2700;assert.equal(decide(s).key,'restore');
 s.skills.major.heal=10311*0.3;assert.equal(decide(s).key,'major');
});
test('0.1.28 Restore still honors sampled deficit, group and emergency priority, and MP',()=>{
 const s=snapshot([person(1,5000),person(2,6500,10000)]);
 assert.equal(decide(s,new Set(),C.config({...conf,restoreDeficit:40,restoreDeficitMax:40})).key,'major');
 s.self.mp=100;assert.equal(decide(s).key,'major');s.self.mp=4000;
 s.group.push(person(3,3500));assert.equal(decide(s).key,'group');
 s.group.pop();s.group[1].hp=3900;assert.equal(decide(s).key,'battle');
});
test('Restore not preferred if cooling down',()=>{let s=snapshot([person(1,5000),person(2,8100,12000)]);s.skills.restore.ready=false;assert.equal(decide(s).key,'major');});
test('Restore not chosen if projected damage dangerous',()=>{let s=snapshot([person(1,5000),person(2,8100,12000,{lossRate:1000})]);assert.equal(decide(s).key,'major');});
test('Weighted Balance Life only when safe',()=>{let s=snapshot([person(1,5000),person(2,1000)]);assert.equal(decide(s).key,'balance');s=snapshot([person(1,2000),person(2,500)]);assert.equal(decide(s).key,'group');});
test('Benediction in group emergency at low MP, not at exactly 25%',()=>{let s=snapshot([person(1,2000,5000,{mp:500,maxMp:4000}),person(2,1000)]);assert.equal(decide(s).key,'bene');s.self.mp=1000;assert.notEqual(decide(s).key,'bene');});
test('No ore does not activate routine Battle Heal; emergency can still use it',()=>{let s=snapshot([person(1,5000),person(2,3500)],{ore:0});assert.equal(decide(s).key,'restore');s.group[1].hp=1900;assert.equal(decide(s).key,'battle');});
test('Never heal corpses or unknown coordinates',()=>{let s=snapshot([person(1,5000),person(2,0),person(3,1000,5000,{distance:null})]);assert.equal(decide(s),null);});
test('Single-target range limit 600',()=>{let s=snapshot([person(1,5000),person(2,3000,5000,{distance:601})]);assert.equal(decide(s),null);s.group[1].distance=600;assert.equal(decide(s).targetId,2);});
test('Potion at 60% inclusive, not during reuse or if empty',()=>{let s=snapshot([person(1,5000,5000,{mp:2400,maxMp:4000})]);assert(C.potionNeeded(s,conf));s.potionCooldown=10;assert(!C.potionNeeded(s,conf));s.potionCooldown=0;s.self.mp=2401;assert(!C.potionNeeded(s,conf));s.self.mp=2400;s.potions=0;assert(!C.potionNeeded(s,conf));});
test('Item reuse based on receivedAt, old record expires',()=>{let m=new Map([[9681,{remainingSeconds:20,receivedAt:1000}]]);assert.equal(itemCooldown(m,9681,11000),10000);assert.equal(itemCooldown(m,9681,21000),0);assert.equal(distance({x:0,y:0,z:0},{x:600,y:0,z:0}),600);});
test('No cast before target confirmation; single request per phase',()=>{let f=fake(snapshot([person(1,5000),person(2,3600)],{target:0}));assert(f.ctrl.start(false,false));f.step();f.step();assert.deepEqual(f.requests,[['target',2]]);f.s.target=2;f.step();f.step();assert.deepEqual(f.requests,[['target',2],['cast',1401]]);});
test('End of gauge immediately enables another injured target without fixed delay',()=>{let f=fake(snapshot([person(1,5000),person(2,3600),person(3,5000)]));f.ctrl.start(false,false);f.step();f.s.cast=3000;f.s.castStart=100;f.step();f.s.group[2].hp=1600;f.step();assert.equal(f.requests.length,1);f.s.cast=0;f.step();assert.deepEqual(f.requests,[['cast',1401],['target',3]]);});
test('Lagging health update does not trigger redundant cast',()=>{let f=fake(snapshot([person(1,5000),person(2,3900)]));f.ctrl.start(false,false);f.step();f.s.cast=3000;f.s.castStart=100;f.step();f.s.cast=0;f.step();assert.equal(f.requests.length,1);f.s.group[1].hp=4888;f.step();assert.equal(f.requests.length,1);assert(!f.ctrl.active.has(2));});
test('Continues after HP update above 80 but below 95',()=>{let f=fake(snapshot([person(1,5000),person(2,3600)]));f.ctrl.start(false,false);f.step();f.s.cast=3000;f.s.castStart=100;f.step();f.s.cast=0;f.step();f.s.group[1].hp=4188;f.step();assert.deepEqual(f.requests,[['cast',1401]]);f.step(199);assert.equal(f.requests.length,1);f.step(1);assert.deepEqual(f.requests,[['cast',1401],['cast',1401]]);});
test('Potion request once, no spam before confirmation',()=>{let f=fake(snapshot([person(1,5000,5000,{mp:2000})]));f.ctrl.start(false,false);f.step();f.step();f.step();assert.deepEqual(f.requests,[['potion']]);f.s.potions=9;f.s.potionCooldown=20000;f.s.potionReceived=200;f.step();assert.equal(f.requests.length,1);});
test('No potion during an ongoing cast; stop on death',()=>{let f=fake(snapshot([person(1,5000,5000,{mp:2000})],{cast:1000}));f.ctrl.start(false,false);f.step();assert.equal(f.requests.length,0);f.s.self.hp=0;f.step();assert(!f.ctrl.running);});
test('Dry run never sends game actions',()=>{let f=fake(snapshot([person(1,5000,5000,{mp:2000}),person(2,3000)]));f.ctrl.start(true,false);f.step();assert.equal(f.requests.length,0);assert.match(f.ctrl.status,/Симуляция/);});
test('Stop prevents subsequent requests',()=>{let f=fake(snapshot([person(1,5000),person(2,3000)]));f.ctrl.start(false,false);f.ctrl.stop();f.step();assert.equal(f.requests.length,0);});
test('Client change stops automation safely',()=>{let f=fake(snapshot());f.ctrl.start(false,false);f.s.game={};f.step();assert(!f.ctrl.running);});
test('Client adapter reads live maps, real IDs, cooldown and item data',()=>{
 const me={objectId:10,name:'Other Bishop',curHp:3570,maxHp:3570,curMp:1800,maxMp:3762,x:0,y:0,z:0,castSpd:532};
 const g={manNetwork:{actors:{userInfo:me,inWorld:true,objects:new Map([[20,{objectId:20,isRemoved:false,position:{x:300,y:0,z:0}}]])},community:{partyMembers:new Map([[20,{objectId:20,name:'Tank',curHp:3000,maxHp:6000,curMp:500,maxMp:1000}]]),partyPositions:new Map([[20,{x:9000,y:0,z:0}]])},items:{inventory:new Map([[99,{itemId:9681,objectId:99,count:7}],[100,{itemId:3031,count:50}]]),sharedItemReuse:new Map([[9681,{remainingSeconds:20,receivedAt:1000}]]),skills:new Map([[1401,{id:1401,level:11,isPassive:false}]])},combat:{useSkill(){}},getTargetId:()=>20,requestPartyMemberAction(){},useItem(){},ui:{getStrings:()=>({skillInfos:{'1401:11':{mpConsume:80,description:'Power 946.'}}})}},manGUI:{knownSkills:new Map([[1401,11]]),skillCoolTimes:new Map([['1401:11',{endsAt:3000,startedAt:1000}]]),gauges:new Map([[0,{remaining:3000,startedAt:1000}]]),deps:{clock:{getCurrentTime:()=>2000}}}};
 const s=new Adapter(()=>g,()=>11000).capture();assert.equal(s.self.name,'Other Bishop');assert.equal(s.group[1].distance,300);assert.equal(s.skills.major.cooldown,1000);assert.equal(s.cast,2000);assert.equal(s.potionCooldown,10000);assert.equal(s.potionObjectId,99);assert.equal(s.ore,50);assert(!s.skills.battle.ready);
 g.manNetwork.ui.getStrings=()=>({skillInfos:{'1064:1':{name:'Silence',isDebuff:true},'4117:6':{name:'Paralysis',isDebuff:true},'1069:42':{name:'Sleep',isDebuff:true}}});
 g.manNetwork.ui.abnormalStatusWnd={effects:[{id:1069,level:42,duration:20}],secondaryEffects:[]};
 g.manNetwork.ui.partyWnd={buffMode:0,areEffectsVisible:false,arrMembers:[{member:{objectId:20},arrEffects:[{id:4117,level:6,duration:21},{id:1064,level:1,duration:5}]}]};
 let snap=new Adapter(()=>g,()=>11000).capture();
 assert.deepEqual(snap.group[1].effects,[{id:4117,level:6,duration:21,category:'paralysis'},{id:1064,level:1,duration:5,category:'silence'}]);
 assert(snap.self.magicBlocked);assert.deepEqual(snap.self.effects,[]);
 g.manNetwork.ui.partyWnd.arrMembers=[];snap=new Adapter(()=>g,()=>11000).capture();assert.equal(snap.group[1].effects,null);
});
function shotFixture(grade=4,count=100,auto=[],need=1){
 const id=3947+grade;
 const n={items:{inventory:new Map([[10,{itemId:5643,isEquipped:true,bodyPart:128,count:1}],[11,{itemId:id,count}],[12,{itemId:3951===id?3952:3951,count:999}]]),autoSoulShots:new Set(auto)},session:{game:{requestAutoSoulShot(){}}}};
 const strings={itemInfos:{5643:{templateClass:'weapon',crystalType:grade,spiritshots:need}}};
 return {n,strings};
}
function inactiveShot(extra={}){return {itemId:3951,grade:'A',count:100,need:1,supported:true,auto:false,state:'inactive',...extra};}
test('Blessed Spiritshot grade selection: NG D C B A S; ignore other stock',()=>{
 for(let grade=0;grade<6;grade++){
  const {n,strings}=shotFixture(grade);
  const s=blessedShotState(n,strings);
  assert.equal(s.itemId,3947+grade);assert.equal(s.grade,['NG','D','C','B','A','S'][grade]);assert.equal(s.count,100);assert.equal(s.state,'inactive');
 }
});
test('Auto-shot state matches exact native item ID; no shortcut needed',()=>{
 const {n,strings}=shotFixture(4,300,[3951]);
 assert.equal(blessedShotState(n,strings).state,'active');
 n.items.autoSoulShots=new Set([3952]);assert.equal(blessedShotState(n,strings).state,'inactive');
 const calls=[];n.session.game.requestAutoSoulShot=(...args)=>calls.push(args);
 const a=new Adapter();a.enableShots({network:n,shots:blessedShotState(n,strings)});
 assert.deepEqual(calls,[[3951,true]]);
 n.items.autoSoulShots.add(3951);a.enableShots({network:n,shots:blessedShotState(n,strings)});assert.equal(calls.length,1);
});
test('No shots, insufficient stock, unsupported grade and missing client API are safe',()=>{
 const {n,strings}=shotFixture(4,1,[3951],2);
 assert.equal(blessedShotState(n,strings).state,'empty');
 assert.match(shotStatus(blessedShotState(n,strings)),/недостаточно/);
 strings.itemInfos[5643].crystalType=6;assert.equal(blessedShotState(n,strings).state,'unknown');
 strings.itemInfos[5643].crystalType=4;n.items.inventory.get(11).count=50;
 n.items.autoSoulShots.clear();delete n.session.game.requestAutoSoulShot;
 assert.equal(blessedShotState(n,strings).state,'unsupported');
 n.items.inventory.get(10).isEquipped=false;assert.equal(blessedShotState(n,strings).state,'noWeapon');
});
test('Auto-shot request on healthy startup; no spam, confirmed state and re-enable',()=>{
 const f=fake(snapshot(undefined,{shots:inactiveShot()}));f.ctrl.start(false,false);f.step();f.step();f.step();
 assert.deepEqual(f.requests,[['autoShot',3951,true]]);
 f.s.shots={...f.s.shots,state:'active',auto:true};f.step();f.step();assert.equal(f.requests.length,1);
 f.s.shots=inactiveShot();f.step();assert.equal(f.requests.length,2);
});
test('Unconfirmed auto-shot retries only after 5 seconds',()=>{
 const f=fake(snapshot(undefined,{shots:inactiveShot()}));f.ctrl.start(false,false);f.step();f.step(4999);assert.equal(f.requests.length,1);f.step(1);assert.equal(f.requests.length,2);
});
test('Auto-shot request precedes urgent heal without fixed wait',()=>{
 const f=fake(snapshot([person(1,5000),person(2,3600)],{shots:inactiveShot()}));f.ctrl.start(false,false);f.step();
 assert.deepEqual(f.requests,[['autoShot',3951,true],['cast',1401]]);
});
test('Empty shots never block healing; dry run never requests auto-shot',()=>{
 const f=fake(snapshot([person(1,5000),person(2,3600)],{shots:inactiveShot({count:0,state:'empty'})}));f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['cast',1401]]);
 const d=fake(snapshot(undefined,{shots:inactiveShot()}));d.ctrl.start(true,false);d.step();assert.deepEqual(d.requests,[]);
});
test('Current cast defers enabling auto-shot, then new weapon grade selects new ID',()=>{
 const f=fake(snapshot(undefined,{shots:inactiveShot(),cast:500}));f.ctrl.start(false,false);f.step();assert.equal(f.requests.length,0);f.s.cast=0;f.step();assert.deepEqual(f.requests,[['autoShot',3951,true]]);
 f.s.shots=inactiveShot({grade:'S',itemId:3952});f.step();assert.deepEqual(f.requests,[['autoShot',3951,true],['autoShot',3952,true]]);
 f.ctrl.stop();f.step();assert.equal(f.requests.length,2);
});
test('Major at exactly 80%, battle at exactly 40%, safe Restore just above 40%',()=>{
  assert.equal(decide(snapshot([person(1,5000),person(2,4000)])).key,'major');
  assert.equal(decide(snapshot([person(1,5000),person(2,2000)])).key,'battle');
  assert.equal(decide(snapshot([person(1,5000),person(2,2001)])).key,'restore');
});
test('Group at exactly 80% for two, not one, mass beats noncritical singles',()=>{
  assert.equal(decide(snapshot([person(1,4000),person(2,4000)])).key,'group');
  assert.equal(decide(snapshot([person(1,4001),person(2,4000)])).key,'major');
  assert.equal(decide(snapshot([person(1,4000),person(2,3250)])).key,'group');
});
// Synthetic movement and teleport fixture; no real client or network commands.
function liveFixture(){
 const me={objectId:10,name:'Bishop',curHp:5000,maxHp:5000,curMp:4000,maxMp:4000,x:0,y:0,z:0,castSpd:532};
 const member={objectId:20,name:'Tank',curHp:3500,maxHp:5000};
 const actor={objectId:20,isRemoved:false,position:{x:100,y:0,z:0}};
 const requests=[];let target=20,t=0;
 const n={actors:{userInfo:me,inWorld:true,objects:new Map([[20,actor]])},community:{partyMembers:new Map([[20,member]]),partyPositions:new Map([[20,{x:100,y:0,z:0}]])},items:{inventory:new Map([[1,{itemId:3031,count:300}]]),sharedItemReuse:new Map(),skills:new Map([[1401,{level:11,isPassive:false}]])},combat:{useSkill:id=>requests.push(['cast',id])},getTargetId:()=>target,requestPartyMemberAction:id=>requests.push(['target',id]),useItem(){}};
 const g={manNetwork:n,manGUI:{knownSkills:new Map([[1401,11]]),skillCoolTimes:new Map(),gauges:new Map(),deps:{clock:{getCurrentTime:()=>t}}}};
 const adapter=new Adapter(()=>g,()=>t),ctrl=new Controller(adapter,conf,()=>t);
 return {me,member,actor,n,g,adapter,ctrl,requests,step(ms=50){t+=ms;ctrl.tick();},target(id){target=id;}};
}
test('Live distance changes each capture, never uses stale party coordinates',()=>{
 const f=liveFixture(), d=()=>f.adapter.capture().group[1].distance;
 assert.equal(d(),100);f.actor.position.x=1000;assert.equal(d(),1000);
 f.actor.position.x=200;assert.equal(d(),200);f.me.x=50;assert.equal(d(),150);
 delete f.n.community.partyPositions;assert.equal(d(),150);
});
test('Unknown, removed, wrong-ID and invalid actors cannot be spatial targets',()=>{
 const f=liveFixture(),d=()=>f.adapter.capture().group[1].distance;
 f.actor.isRemoved=true;assert.equal(d(),null);f.actor.isRemoved=false;
 f.actor.objectId=99;assert.equal(d(),null);f.actor.objectId=20;
 f.actor.position.z=NaN;assert.equal(d(),null);f.actor.position.z=0;
 f.n.actors.objects.delete(20);assert.equal(d(),null);
 assert.equal(f.adapter.capture().group.length,2);
});
test('Member alone teleports and returns; no cast until live actor reappears',()=>{
 const f=liveFixture();f.n.actors.objects.delete(20);f.ctrl.start(false,false);f.step();
 assert.deepEqual(f.requests,[]);f.n.actors.objects.set(20,f.actor);f.step();
 assert.deepEqual(f.requests,[['cast',1401]]);
});
test('Bishop teleports alone, same session temporarily unloads, resumes after return',()=>{
 const f=liveFixture();f.ctrl.start(false,false);f.n.actors.inWorld=false;
 f.n.actors.objects.delete(20);f.step();assert(f.ctrl.running);assert.deepEqual(f.requests,[]);
 f.me.x=100000;f.n.actors.inWorld=true;f.step();assert.deepEqual(f.requests,[]);
 f.me.x=0;f.n.actors.objects.set(20,f.actor);f.step();assert.deepEqual(f.requests,[['cast',1401]]);
});
test('Both teleport to same city: matching stale party coordinates never authorize a cast',()=>{
 const f=liveFixture();f.ctrl.start(false,false);f.n.actors.objects.delete(20);
 f.me.x=100000;f.n.community.partyPositions.get(20).x=100000;f.step();assert.deepEqual(f.requests,[]);
 f.actor.position.x=100100;f.n.actors.objects.set(20,f.actor);f.step();assert.deepEqual(f.requests,[['cast',1401]]);
});
test('Both teleport to different cities, no phantom heal; self still eligible',()=>{
 const f=liveFixture();f.ctrl.start(false,false);f.n.actors.objects.delete(20);
 f.me.x=100000;f.n.community.partyPositions.get(20).x=-100000;f.step();assert.deepEqual(f.requests,[]);
 f.me.curHp=3500;f.target(10);f.step();assert.deepEqual(f.requests,[['cast',1401]]);
});
test('Pending target disappears before confirmation; return resumes without failure',()=>{
 const f=liveFixture();f.target(0);f.ctrl.start(false,false);f.step();
 assert.deepEqual(f.requests,[['target',20]]);f.n.actors.objects.delete(20);f.target(20);f.step();
 assert.equal(f.ctrl.pending,null);assert.equal(f.ctrl.errors,0);assert.equal(f.requests.length,1);
 f.n.actors.objects.set(20,f.actor);f.step();assert.deepEqual(f.requests,[['target',20],['cast',1401]]);
});
test('Recheck rejects target that moves between decision and sending a heal',()=>{
 const f=liveFixture();f.ctrl.start(false,false);const capture=f.adapter.capture.bind(f.adapter);let reads=0;
 f.adapter.capture=()=>{if(++reads===2)f.actor.position.x=900;return capture();};
 f.step();assert.deepEqual(f.requests,[]);f.actor.position.x=100;f.step();assert.deepEqual(f.requests,[['cast',1401]]);
});
test('Recheck rejects group heal when a patient disappears between decision and send',()=>{
 const s=snapshot([person(1,4000),person(2,4000)]),f=fake(s);f.ctrl.start(false,false);let reads=0;
 f.ctrl.adapter.capture=()=>{if(++reads===2)s.group[1].distance=null;return s;};
 f.step();assert.deepEqual(f.requests,[['target',1]]);
});
test('Unknown party member blocks unsafe Balance Life prediction',()=>{
 const a=decide(snapshot([person(1,5000),person(2,1000),person(3,5000,5000,{distance:null})]));
 assert.equal(a.key,'battle');
});
test('Changed character or network cannot auto-resume after loading',()=>{
 const f=liveFixture();f.ctrl.start(false,false);f.n.actors.inWorld=false;f.step();assert(f.ctrl.running);
 f.me.objectId=99;f.step();assert(!f.ctrl.running);
 const g=liveFixture();g.ctrl.start(false,false);g.g.manNetwork={...g.n};g.step();assert(!g.ctrl.running);
});
test('0.1.18 default ranges and inclusive endpoint sampling',()=>{
 const c=C.config(),pairs={start:[78,90],groupStart:[78,90],emergency:[40,40],finish:[95,100],potionMp:[60,70]};
 for(const [k,[lo,hi]] of Object.entries(pairs)){
   assert.equal(c[k],lo);assert.equal(c[k+'Max'],hi);
   assert.equal(C.sampleThreshold(c,k,()=>0),lo);
   assert.equal(C.sampleThreshold(c,k,()=>0.999999),hi);
   assert.equal(C.sampleThreshold(c,k,()=>0.5),lo+Math.floor((hi-lo+1)/2));
 }
});
test('Invalid and reversed ranges normalize and preserve threshold ordering',()=>{
 const c=C.config({start:99,startMax:91,finish:95,finishMax:102,emergency:100,emergencyMax:70,potionMp:-2,potionMpMax:999});
 assert.deepEqual([c.start,c.startMax],[91,95]);assert.deepEqual([c.finish,c.finishMax],[95,100]);
 assert.deepEqual([c.emergency,c.emergencyMax],[40,40]);assert.deepEqual([c.potionMp,c.potionMpMax],[1,100]);
});
test('Equal endpoints yield exactly fixed thresholds',()=>{
 const c=C.cycleConfig(conf,()=>{throw Error('fixed thresholds must not sample')});
 for(const k of C.RANGE_KEYS)assert.equal(c[k],conf[k]);
});
test('Health threshold stays stable from idle through selection/cast/settling until all patients heal',()=>{
 let r=0, draws=0;const f=fake(snapshot([person(1,5000),person(2,4500)],{target:0}),C.DEFAULTS,()=>{draws++;return r;});
 f.ctrl.start(false,false);const initial=draws;assert.equal(f.ctrl.config.start,78);r=.9999;
 for(let i=0;i<5;i++)f.step();assert.equal(draws,initial);assert.deepEqual(f.requests,[]);
 f.s.group[1].hp=3800;f.step();assert.deepEqual(f.requests,[['target',2]]);
 f.s.target=2;f.step();assert.deepEqual(f.requests,[['target',2],['cast',1401]]);
 f.s.cast=3000;f.s.castStart=100;f.step();f.s.cast=0;f.step();assert.equal(draws,initial);
 f.s.group[1].hp=4700;f.step();assert.equal(f.ctrl.config.finish,95);
 f.s.cast=3000;f.s.castStart=200;f.step();f.s.cast=0;f.s.group[1].hp=5000;f.step();f.step();
 assert.equal(f.ctrl.config.start,90);assert.equal(f.ctrl.config.finish,100);assert.equal(f.ctrl.config.potionMp,60);assert.equal(draws,initial+4);
});
test('Mana threshold changes only on confirmed potion, not failed request or other heal cycle',()=>{
 let r=0;const f=fake(snapshot([person(1,5000,5000,{mp:2300})]),C.DEFAULTS,()=>r);
 f.ctrl.start(false,false);r=.9999;f.step();assert.equal(f.ctrl.config.potionMp,60);
 f.step(1801);assert.equal(f.ctrl.config.potionMp,60);f.step(1801);assert.equal(f.ctrl.config.potionMp,60);
 f.s.potions=9;f.s.potionCooldown=20000;f.s.potionReceived=1;f.step();assert.equal(f.ctrl.config.potionMp,70);
 assert.equal(f.ctrl.config.start,78);
});
test('Independent mass threshold starts group heal only at chosen threshold; ongoing group may finish',()=>{
 const c={...conf,start:90,groupStart:78,groupContinuing:false};
 const s=snapshot([person(1,4250),person(2,4250)]);
 assert.equal(decide(s,new Set(),c).key,'major');
 s.self.hp=3900;s.group[1].hp=3900;assert.equal(decide(s,new Set(),c).key,'group');
 s.self.hp=4250;s.group[1].hp=4250;c.groupContinuing=true;
 assert.equal(decide(s,new Set([1,2]),c).key,'group');
});
test('Emergency lower/upper thresholds and actual 100 percent finish',()=>{
 for(const r of [0,.99999]){
   const c=C.cycleConfig(C.config(),()=>r);const hp=c.emergency*50;
   assert.equal(decide(snapshot([person(1,5000),person(2,hp)]),new Set(),c).key,'battle');
   assert.notEqual(decide(snapshot([person(1,5000),person(2,hp+1)]),new Set(),c).key,'battle');
 }
 const c=C.cycleConfig(C.config(),()=>.99999);
 assert(C.updateActive([person(2,4999)],new Set([2]),c).has(2));
 assert(!C.updateActive([person(2,5000)],new Set([2]),c).has(2));
});
test('Non-range setting edit does not resample active thresholds',()=>{
 let r=0,draws=0;const f=fake(snapshot(),C.DEFAULTS,()=>{draws++;return r;});
 f.ctrl.start(false,false);const baseline=draws;r=.99;
 f.ctrl.setConfig({...f.ctrl.settings,singleRange:500});
 assert.equal(f.ctrl.config.singleRange,500);assert.equal(f.ctrl.config.start,78);assert.equal(draws,baseline);
 f.ctrl.setConfig({...f.ctrl.settings,start:85,startMax:85});assert.equal(f.ctrl.config.start,85);
});
test('Group start at its exact threshold activates both patients even above individual start',()=>{
 const settings=C.config({...conf,start:78,startMax:78,groupStart:80,groupStartMax:80});
 const f=fake(snapshot([person(1,4000),person(2,4000)]),settings);
 f.ctrl.start(false,false);f.step();
 assert.deepEqual(f.requests,[['cast',1402]]);
 assert(f.ctrl.active.has(1));assert(f.ctrl.active.has(2));
 f.s.cast=3000;f.s.castStart=100;f.step();assert(f.ctrl.config.groupContinuing);
});
const rawDebuffs=require('./fixtures/debuffs.json');
const whitelist=require('./fixtures/debuff-whitelist.json');
const effect=(id,category,duration=20)=>({id,level:1,category,duration});
const support=(s,...keys)=>{for(const k of keys)s.skills[k].ready=true;return s;};
const policy=(s,tracker=new C.Effects(),t=0,active=new Set(),c=conf)=>{
 tracker.update(s.group);const care=C.updateActive(s.group,active,c);tracker.testEmergency=C.updateEmergency(s.group,tracker.testEmergency??new Set(),c,care);return C.chooseAction(s,care,c,new Set(),new Set(),tracker,t,Infinity,tracker.testEmergency);
};
test('All 436 original dictionary rows, 124 whitelist IDs including live Curse Fear and dinosaur Silence, every exclusion',()=>{
 assert.equal(rawDebuffs.length,436);assert.equal(new Set(rawDebuffs.map(x=>x.id)).size,436);
 const expected=new Map(Object.entries(whitelist).flatMap(([k,ids])=>ids.map(id=>[id,k.toLowerCase()])));
 assert.equal(expected.size,124);assert.equal(C.classify({id:1169,level:8},{isDebuff:false}),'fear');
 for(const x of rawDebuffs){assert.equal(C.classify({id:x.id,level:1},{...x,isDebuff:true}),expected.get(x.id)??null,x.name);}
 assert.deepEqual(Object.fromEntries(Object.entries(C.CATEGORIES).map(([k,ids])=>[k,[...ids]])),Object.fromEntries(Object.entries(whitelist).map(([k,v])=>[k.toLowerCase(),v])));
 assert.equal(C.classify({id:1064,level:1},{isDebuff:false}),null);
 for(const id of [1069,367,1042,3016,3070,3571,4131,4215,1375,4482,5145])assert(!expected.has(id));
});
test('Silence priority over ordinary heal; equal priority lowest HP; critical heal precedes cure',()=>{
 const s=support(snapshot([person(1,5000),person(2,4500,5000,{effects:[effect(1064,'silence')]}),person(3,4000,5000,{effects:[effect(5176,'silence')]})]),'cleanse');
 assert.equal(policy(s).targetId,3);assert.equal(policy(s).key,'cleanse');
 s.group.push(person(4,1000));assert.equal(policy(s).key,'balance');
});
test('Stabilize <30 through 50, then cure before Battle Heal, then finish; repeat if HP falls again',()=>{
 const s=support(snapshot([person(1,5000),person(2,1200,5000,{effects:[effect(4117,'paralysis')]})]),'purify','cleanse');
 s.skills.balance.ready=false;const tracker=new C.Effects();
 assert.equal(policy(s,tracker).key,'battle');
 s.group[1].hp=2000;assert.equal(policy(s,tracker).key,'battle');
 s.group[1].hp=2500;assert.equal(policy(s,tracker).key,'purify');
 s.group[1].hp=1000;assert.equal(policy(s,tracker).key,'battle');
 s.group[1].hp=2700;assert.equal(policy(s,tracker).key,'purify');
 s.group[1].effects=[];assert.equal(policy(s,tracker).key,'battle');
 s.group[1].hp=4600;assert.equal(policy(s,tracker,0,new Set([2])).key,'battle');
});
test('Two combined Purify/Vitalize attempts then one Cleanse; timers, renewal, independent targets',()=>{
 const s=support(snapshot([person(1,5000),person(2,4500,5000,{effects:[effect(4035,'poison')]})]),'purify','vitalize','cleanse');
 const tracker=new C.Effects();let a=policy(s,tracker,0);assert.equal(a.key,'vitalize');tracker.complete(a,3000);
 assert.equal(policy(s,tracker,3001),null);
 s.group[1].hp=5000;s.group[1].effects[0].duration=18;
 a=policy(s,tracker,6000);assert.equal(a.key,'purify');tracker.complete(a,8500);
 assert.equal(policy(s,tracker,9000),null);
 a=policy(s,tracker,11500);assert.equal(a.key,'cleanse');tracker.complete(a,14000);
 assert.equal(policy(s,tracker,20000),null);
 s.group.push(person(3,5000,5000,{effects:[effect(4035,'poison')]}));
 assert.equal(policy(s,tracker,20000).targetId,3);
 s.group.pop();s.group[1].effects[0].duration=25;assert.equal(policy(s,tracker,20001).key,'purify');
 s.group[1].effects=[];assert.equal(policy(s,tracker,20002),null);
 s.group[1].effects=[effect(4035,'poison')];assert.equal(policy(s,tracker,20003).key,'purify');
});
test('Direct Cleanse once, no retry after failure; unknown effect state is not removal',()=>{
 const s=support(snapshot([person(1,5000),person(2,5000,5000,{effects:[effect(1336,'doom')]})]),'cleanse');
 const tracker=new C.Effects();const a=policy(s,tracker);assert.equal(a.key,'cleanse');tracker.complete(a,2500);
 s.group[1].effects=null;assert.equal(policy(s,tracker,5000),null);
 s.group[1].effects=[effect(1336,'doom',17)];assert.equal(policy(s,tracker,9000),null);
 s.group[1].effects=[];policy(s,tracker,10000);
 s.group[1].effects=[effect(1336,'doom',20)];assert.equal(policy(s,tracker,11000).key,'cleanse');
});
test('No Vitalize for paralysis, continue ordinary healing if no cure, respect water MP range and dead targets',()=>{
 const s=support(snapshot([person(1,5000),person(2,5000,5000,{effects:[effect(4117,'paralysis')]})]),'vitalize','cleanse');
 assert.equal(policy(s),null);
 s.group[1].effects=[effect(1064,'silence')];s.holyWater=0;s.group[1].hp=3900;assert.equal(policy(s).key,'major');
 s.holyWater=1;s.group[1].hp=5000;s.self.mp=57;assert.equal(policy(s),null);
 s.self.mp=4000;s.group[1].distance=601;assert.equal(policy(s),null);
 s.group[1].distance=100;s.group[1].hp=0;assert.equal(policy(s),null);
});
test('Own blocking debuff prevents all spells, including Prayer; own poison can be purified',()=>{
 const s=support(snapshot([person(1,5000,5000,{effects:[effect(1064,'silence')]}),person(2,1000)]),'cleanse','purify','prayer');
 assert.equal(policy(s),null);
 s.self.effects=[];s.self.magicBlocked=true;assert.equal(policy(s),null);
 s.self.magicBlocked=false;s.group[1].hp=5000;s.self.effects=[effect(4035,'poison')];assert.equal(policy(s).targetId,1);
});
test('Prayer immediate on enable, only after completed gauge, repeat at 19 minutes regardless of existing buff',()=>{
 const f=fake(support(snapshot(),'prayer'));f.ctrl.start(false,false);f.step();
 assert.deepEqual(f.requests,[['cast',1307]]);
 f.s.cast=2500;f.s.castStart=100;f.step();f.s.cast=0;f.step(2500);
 assert.equal(f.ctrl.prayerDue,f.now()+1140000);assert.equal(f.requests.length,1);
 f.step(1139999);assert.equal(f.requests.length,1);f.step(1);assert.deepEqual(f.requests,[['cast',1307],['cast',1307]]);
});
test('Interrupted Prayer never schedules 19 minute delay; no cooldown-only success',()=>{
 const f=fake(support(snapshot(),'prayer'));f.ctrl.start(false,false);f.step();
 f.s.skills.prayer.cdStart=10;f.step(100);assert.equal(f.ctrl.prayerDue,0);assert.equal(f.ctrl.pending.phase,'start');
 f.s.cast=2500;f.s.castStart=100;f.step();f.s.cast=0;f.step(100);
 assert.equal(f.ctrl.prayerDue,0);assert.equal(f.requests.length,1);f.step(5000);assert.equal(f.requests.length,2);
});
test('Cure uses same target confirmation and gauge; no second action until cast ends; late removal accepted',()=>{
 const s=support(snapshot([person(1,5000),person(2,5000,5000,{effects:[effect(4117,'paralysis')]})],{target:0}),'purify');
 const f=fake(s);f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['target',2]]);
 s.target=2;f.step();assert.deepEqual(f.requests,[['target',2],['cast',1018]]);
 s.cast=2500;s.castStart=100;f.step();s.cast=0;f.step(2500);
 assert.equal(f.ctrl.effects.for(s.group[1])[0].tries,1);
 f.step(2500);assert.equal(f.requests.length,2);s.group[1].effects=[];f.step(500);assert.equal(f.requests.length,2);
});
test('Vitalize as useful HP heal remains available after removal attempts exhausted',()=>{
 const s=support(snapshot([person(1,5000),person(2,3500,5000,{effects:[effect(4035,'poison')]})]),'vitalize');
 for(const k of ['major','battle','restore','group','balance','bene'])s.skills[k].ready=false;
 const tracker=new C.Effects();tracker.update(s.group);const e=tracker.for(s.group[1])[0];e.tries=2;e.cleanse=1;
 const a=policy(s,tracker);assert.equal(a.key,'vitalize');assert.equal(a.type,'heal');assert.deepEqual(a.effectRefs,[]);
});
test('Restore Life 30–40 inclusive selection and prior custom settings preserved',()=>{
 const c=C.config({start:81,startMax:89,groupMin:3});assert.equal(c.restoreDeficit,30);assert.equal(c.restoreDeficitMax,40);
 assert.equal(C.sampleThreshold(c,'restoreDeficit',()=>0),30);assert.equal(C.sampleThreshold(c,'restoreDeficit',()=>.9999),40);
 assert.equal(c.start,81);assert.equal(c.startMax,89);assert.equal(c.groupMin,3);
});
const followSnapshot=(extra={})=>snapshot(undefined,{inParty:true,follow:{leaderId:2,generation:1,leaderAvailable:true,distance:450,followingLeader:false,desiredActor:null,locomotion:false,teleporting:false,positionValid:true},...extra});
function supportFake(s,settings={}){
  let t=0,hit=null;
  const calls=[];
  const opts=C.config({...conf,...settings});
  const a={capture:()=>s,identity:()=>({game:s.game,network:s.network,character:s.self.id}),
    select:(_,id)=>calls.push(['target',id]),cast:(_,id)=>calls.push(['cast',id]),
    drink:()=>calls.push(['potion']),startFollow:(_,id)=>{calls.push(['follow',id]);return true;},
    cancelFollow:(_,id)=>{calls.push(['stopFollow',id]);return true;},
    observeHits:(_,fn)=>{calls.push(['hook']);hit=fn;return ()=>{calls.push(['unhook']);hit=null;};},
    sendAttackAlert:()=>{calls.push(['chat',4,'===МЕНЯ БЬЮТ===',0]);return true;}};
  const ctrl=new Controller(a,opts,()=>t,()=>0);
  return {s,a,ctrl,calls,step(ms=50){t+=ms;ctrl.tick();},hit(id=s.self.id){hit?.(id);},advance(ms){t+=ms;},now:()=>t};
}
test('0.1.8 optional features are off by default and persisted strictly as booleans',()=>{
 assert.equal(C.config().followLeader,false);assert.equal(C.config().attackAlert,false);
 const c=C.config({followLeader:true,attackAlert:true,start:81,startMax:89,groupMin:3});
 assert.equal(c.followLeader,true);assert.equal(c.attackAlert,true);assert.equal(c.start,81);assert.equal(c.groupMin,3);
 assert.equal(C.config({followLeader:'true',attackAlert:1}).followLeader,false);assert.equal(C.config({attackAlert:1}).attackAlert,false);
});
test('Follow resumes after manual movement and healing, stops at 300, restarts above 350',()=>{
 const f=supportFake(followSnapshot(),{followLeader:true});f.ctrl.start(false,false);f.step();
 assert.deepEqual(f.calls,[['follow',2]]);
 f.s.follow.followingLeader=true;f.step();f.s.follow.followingLeader=false;f.s.follow.locomotion=true;f.step(10000);
 assert.equal(f.calls.length,1);
 f.s.follow.locomotion=false;f.step();assert.deepEqual(f.calls.at(-1),['follow',2]);
 f.s.group[1].hp=3600;f.step();assert.deepEqual(f.calls.at(-1),['cast',1401]);
 f.s.cast=3000;f.s.castStart=100;f.step();f.s.cast=0;f.s.group[1].hp=5000;f.step(3000);assert.deepEqual(f.calls.at(-1),['follow',2]);
 f.s.follow.followingLeader=true;f.s.follow.distance=300;f.step();assert.deepEqual(f.calls.at(-1),['stopFollow',2]);
 f.s.follow.followingLeader=false;f.s.follow.distance=350;const count=f.calls.length;f.step(2000);assert.equal(f.calls.length,count);
 f.s.follow.distance=351;f.step();assert.deepEqual(f.calls.at(-1),['follow',2]);
 f.ctrl.stop();assert.deepEqual(f.calls.at(-1),['stopFollow',2]);
});
test('Follow defers to Prayer, healing and healing cast; native movement is not stopped during spells',()=>{
 const f=supportFake(followSnapshot(),{followLeader:true});
 f.s.skills.prayer.ready=true;f.ctrl.start(false,false);f.step();assert.deepEqual(f.calls,[['cast',1307]]);
 f.s.cast=2500;f.s.castStart=100;f.step();f.step();assert.equal(f.calls.length,1);
 f.s.cast=0;f.step(2500);assert.deepEqual(f.calls,[['cast',1307],['follow',2]]);
});
test('Follow off, dry run, outside party, self leader, invisible leader and teleport loading have no start commands',()=>{
 for(const [extra,patch,dry,enabled] of [
   [{}, {},false,false],[{}, {},true,true],[{inParty:false},{},false,true],
   [{},{leaderId:1},false,true],[{},{leaderAvailable:false},false,true],[{},{teleporting:true},false,true]
 ]){
   const f=supportFake(followSnapshot(extra),{followLeader:enabled,attackAlert:true});Object.assign(f.s.follow,patch);
   f.ctrl.start(dry,false);f.step();assert(!f.calls.some(x=>x[0]==='follow'));if(dry)assert.deepEqual(f.calls,[]);
   f.ctrl.stop();
 }
});
test('Selected tank change stops old Follow and starts the next selected tank',()=>{
 const f=supportFake(followSnapshot(),{followLeader:true});f.ctrl.start(false,false);f.step();
 f.s.follow.leaderId=3;f.step();
 assert.deepEqual(f.calls,[['follow',2],['stopFollow',2]]);
 f.step();assert.deepEqual(f.calls,[['follow',2],['stopFollow',2],['follow',3]]);
});
test('Teleport generation invalidates Follow ownership; no automatic recovery or movement after teleport',()=>{
 const f=supportFake(followSnapshot(),{followLeader:true});f.ctrl.start(false,false);f.step();
 f.s.follow.generation=2;f.s.follow.teleporting=true;f.step();f.s.follow.teleporting=false;f.step(10000);
 f.ctrl.stop();assert.deepEqual(f.calls,[['follow',2]]);
});
test('Follow disable while a spell is casting stops only after gauge clears, exactly once',()=>{
 const f=supportFake(followSnapshot(),{followLeader:true});f.ctrl.start(false,false);f.step();
 f.s.cast=2190;f.ctrl.setConfig({...f.ctrl.settings,followLeader:false});
 f.step();assert.deepEqual(f.calls,[['follow',2]]);
 f.s.cast=0;f.step(2190);f.step();assert.deepEqual(f.calls,[['follow',2],['stopFollow',2]]);
});
test('Stopping Aybolit mid-cast queues one cancellation; no commands until safe cast boundary',()=>{
 const f=supportFake(followSnapshot(),{followLeader:true});f.ctrl.start(false,false);f.step();
 f.s.cast=2190;f.ctrl.stop();assert(f.ctrl.followStop);assert.deepEqual(f.calls,[['follow',2]]);
 f.ctrl.drainFollowStop();assert.equal(f.calls.length,1);f.advance(2200);f.s.cast=0;f.ctrl.drainFollowStop();f.ctrl.drainFollowStop();
 assert.deepEqual(f.calls,[['follow',2],['stopFollow',2]]);
});
test('Deferred cancellation does not move a new character, new zone or dead bishop',()=>{
 for(const change of [
  s=>s.network={},s=>s.follow.generation=2,s=>s.self.hp=0,s=>s.follow.teleporting=true
 ]){
  const f=supportFake(followSnapshot(),{followLeader:true});f.ctrl.start(false,false);f.step();
  f.s.cast=2190;f.ctrl.stop();change(f.s);f.advance(2200);f.s.cast=0;f.ctrl.drainFollowStop();
  assert.deepEqual(f.calls,[['follow',2]]);assert.equal(f.ctrl.followStop,null);
 }
});
test('Existing native follow is adopted without redundant clicks and stopped on explicit disable',()=>{
 const s=followSnapshot();s.follow.followingLeader=true;
 const f=supportFake(s,{followLeader:true});f.ctrl.start(false,false);f.step();
 assert.equal(f.calls.length,0);f.ctrl.setConfig({...f.ctrl.settings,followLeader:false});
 assert.deepEqual(f.calls,[['stopFollow',2]]);
});
test('Physical hit alert immediate, rate-limited to 10 seconds, no timer-only repeat, fresh attack after quiet',()=>{
 const f=supportFake(followSnapshot(),{attackAlert:true});f.ctrl.start(false,false);assert.deepEqual(f.calls,[['hook']]);
 f.hit();f.step();assert.deepEqual(f.calls.at(-1),['chat',4,'===МЕНЯ БЬЮТ===',0]);
 f.hit();f.step(500);f.hit();f.step(9499); // stale queued event is dropped
 assert.equal(f.calls.filter(x=>x[0]==='chat').length,1);
 f.hit();f.step(1);assert.equal(f.calls.filter(x=>x[0]==='chat').length,2);
 f.step(15000);assert.equal(f.calls.filter(x=>x[0]==='chat').length,2);
 f.hit();f.step();assert.equal(f.calls.filter(x=>x[0]==='chat').length,3);
 f.ctrl.stop();assert.deepEqual(f.calls.at(-1),['unhook']);f.hit();f.step();assert.equal(f.calls.filter(x=>x[0]==='chat').length,3);
});
test('Alert while casting; no alert for other target, solo, stale hit, death or dry run',()=>{
 const f=supportFake(followSnapshot(),{attackAlert:true});f.ctrl.start(false,false);
 f.hit(2);f.step();assert.equal(f.calls.length,1);
 f.hit();f.s.cast=2500;f.step();assert.equal(f.calls.at(-1)[0],'chat');
 f.s.inParty=false;f.hit();f.step(10001);assert.equal(f.calls.filter(x=>x[0]==='chat').length,1);
 f.s.inParty=true;f.hit();f.s.self.hp=0;f.step();assert(!f.ctrl.running);assert.equal(f.calls.at(-1)[0],'unhook');
 const dry=supportFake(followSnapshot(),{attackAlert:true});dry.ctrl.start(true,false);dry.hit();dry.step();assert.deepEqual(dry.calls,[]);
});
test('Attack hook toggles cleanly, chat exception never stops healing, stale callback invalidated',()=>{
 const f=supportFake(followSnapshot(),{attackAlert:false});let callback;
 f.a.observeHits=(_,fn)=>{callback=fn;return ()=>f.calls.push(['unhook']);};
 f.a.sendAttackAlert=()=>{throw Error('chat unavailable');};
 f.ctrl.start(false,false);f.ctrl.setConfig({...f.ctrl.settings,attackAlert:true});callback(1);
 f.s.group[1].hp=3600;f.step();assert(f.ctrl.running);assert.deepEqual(f.calls,[['cast',1401]]);
 f.ctrl.setConfig({...f.ctrl.settings,attackAlert:false});callback(1);assert.equal(f.ctrl.hitPending,null);f.ctrl.stop();
});
test('Real adapter: exact native Follow pair and 30-unit cancellation, valid identity and live actors',()=>{
 const calls=[],leaderActor={},ownActor={movementComponent:{actorState:{desired:{actor:null},locomotion:false}}};
 const me={objectId:1,curHp:100,curMp:100,maxHp:100,maxMp:100};
 const n={actors:{inWorld:true,userInfo:me,userId:1,teleportGeneration:1,objects:new Map([[1,{actor:ownActor}],[2,{objectId:2,isRemoved:false,actor:leaderActor}]])},
 community:{partyLeaderId:3,partyMembers:new Map([[2,{objectId:2,curHp:100,name:'Tank',classId:99}]])},ui:{partyWnd:{arrMembers:[],rows:new Map()}},deps:{render:{player:{position:{x:10,y:20,z:30}}}},
 requestPartyMemberAction:(...args)=>calls.push(['action',...args]),session:{game:{moveBackwardToLocation:(...args)=>calls.push(['move',...args]),requestL2wChannelSay:(...args)=>calls.push(['chat',...args])}}};
 const row={member:n.community.partyMembers.get(2)};n.ui.partyWnd.arrMembers.push(row);
 n.ui.partyWnd.rows.set(row,{classTexture:'L2UI_CH3.PartyWnd.party_styleicon3_3'});
 const game={manNetwork:n},a=new Adapter(()=>game);
 const s={network:n,game,self:{id:1},follow:{generation:1}};
 assert(a.startFollow(s,2));assert.deepEqual(calls,[['action',2,false,false],['action',2,false,false]]);
 assert(a.cancelFollow(s,2));assert.deepEqual(calls.at(-1),['move',{x:40,y:20,z:30},{x:10,y:20,z:30}]);
 assert(a.sendAttackAlert(s));assert.deepEqual(calls.at(-1),['chat',4,'===МЕНЯ БЬЮТ===',0]);
 n.actors.teleportGeneration=2;assert(!a.startFollow(s,2));assert(!a.cancelFollow(s,2));
 n.community.partyMembers.clear();assert(!a.sendAttackAlert(s));
});
test('Real hit hook: original this/result/error preserved, misses, zero, solo and other victims ignored, prototype restored',()=>{
 let seen=[],called=0;
 const proto={readAttackHit(arg){assert.equal(this,combat);called++;if(arg==='error')throw Error('native');return arg;}};
 const combat=Object.create(proto),n={combat,actors:{inWorld:true,userId:1,userInfo:{objectId:1,curHp:100}},community:{partyMembers:new Map([[2,{objectId:2}]])}};
 const a=new Adapter(),restore=a.observeHits(n,id=>seen.push(id));
 const valid={targetObjectId:1,damage:88,isMiss:false};assert.equal(combat.readAttackHit(valid),valid);
 for(const hit of [{targetObjectId:2,damage:88,isMiss:false},{targetObjectId:1,damage:0,isMiss:false},{targetObjectId:1,damage:99,isMiss:true}])combat.readAttackHit(hit);
 n.community.partyMembers.clear();combat.readAttackHit(valid);assert.throws(()=>combat.readAttackHit('error'),/native/);
 assert.equal(called,6);assert.deepEqual(seen,[1]);restore();assert.equal(Object.hasOwn(combat,'readAttackHit'),false);assert.equal(combat.readAttackHit,proto.readAttackHit);
});
const oathEvent=(extra={})=>({type:'start',id:2,skill:49807,duration:20,stamp:42,generation:1,...extra});
function oathFake(extra={},settings={}){
 const f=supportFake(followSnapshot({oath:{known:true,ready:true,inCombat:false,mp:0},...extra}),{oathReturn:true,...settings});
 let cb;
 f.a.observeOath=(_,fn)=>{cb=fn;return ()=>{cb=null;};};
 f.event=e=>cb?.(e??oathEvent());
 return f;
}
test('Oath opt-in defaults off, strictly boolean and preserves settings',()=>{
 assert.equal(C.config().oathReturn,false);
 assert.equal(C.config({oathReturn:'true'}).oathReturn,false);
 assert.equal(C.config({oathReturn:true,start:81,followLeader:true}).oathReturn,true);
 assert.equal(C.config({oathReturn:true,start:81}).start,81);
});
test('Oath triggers once at 5000ms, duplicate start does not restart timer or request again',()=>{
 const f=oathFake();f.ctrl.start(false,false);f.event();f.step(4999);assert.deepEqual(f.calls,[]);
 f.event();f.step(1);assert.deepEqual(f.calls,[['cast',49807]]);
 f.event();f.step(2201);f.event();f.step(5000);assert.equal(f.calls.length,1);
});
test('Oath early STOP cancels, new distinct start can trigger',()=>{
 const f=oathFake();f.ctrl.start(false,false);f.event();f.step(4999);f.event({type:'stop',id:2});
 f.step(5000);assert.deepEqual(f.calls,[]);f.event(oathEvent({stamp:43}));f.step(5000);assert.deepEqual(f.calls,[['cast',49807]]);
});
test('Oath waits for current heal and does not issue another heal at due time',()=>{
 const f=oathFake();f.s.group[1].hp=3600;f.ctrl.start(false,false);f.step();assert.deepEqual(f.calls,[['cast',1401]]);
 f.s.cast=8000;f.s.castStart=100;f.event();f.step(5000);assert.equal(f.calls.length,1);
 f.s.cast=0;f.step(3000);assert.deepEqual(f.calls,[['cast',1401],['cast',49807]]);
});
test('Oath cancels Follow once, waits for actual stop and blocks all new casts until finish',()=>{
 const f=oathFake({}, {followLeader:true});f.ctrl.start(false,false);f.step();
 f.s.follow.followingLeader=true;f.s.follow.desiredActor={};f.s.follow.locomotion=true;
 f.event();f.step(5000);assert.deepEqual(f.calls,[['follow',2],['stopFollow',2]]);
 f.step(300);assert.equal(f.calls.length,2);
 Object.assign(f.s.follow,{followingLeader:false,desiredActor:null,locomotion:false});f.step();
 assert.deepEqual(f.calls.at(-1),['cast',49807]);f.event({type:'stop',id:2});f.s.group[1].hp=3600;
 f.step(100);assert.equal(f.calls.length,3);f.s.cast=20000;f.s.castStart=12;f.step();f.step(10000);assert.equal(f.calls.length,3);
 f.s.cast=0;f.step();f.step(499);assert.equal(f.calls.length,3);f.step(1);assert.deepEqual(f.calls.at(-1),['cast',1401]);
});
test('Oath skip if Follow stop not confirmed; no repeat or unsafe cast',()=>{
 const f=oathFake({}, {followLeader:true});f.ctrl.start(false,false);f.step();
 f.s.follow.followingLeader=true;f.s.follow.locomotion=true;f.s.follow.desiredActor={};f.event();f.step(5000);f.step(1800);f.step(5000);
 assert.deepEqual(f.calls,[['follow',2],['stopFollow',2]]);
});
test('Oath skip for cooldown, unknown skill, combat, mana, movement; no delayed retry',()=>{
 for(const patch of [{ready:false},{known:false},{inCombat:true},{mp:5000}]){
  const f=oathFake();Object.assign(f.s.oath,patch);f.ctrl.start(false,false);f.event();f.step(5000);
  Object.assign(f.s.oath,{known:true,ready:true,inCombat:false,mp:0});f.step(5000);assert.deepEqual(f.calls,[]);
 }
 const f=oathFake();f.s.follow.locomotion=true;f.ctrl.start(false,false);f.event();f.step(5000);assert.deepEqual(f.calls,[]);
});
test('Oath ignores dry, off, nonleader, other skill, changed party and teleport generation',()=>{
 for(const [extra,settings,dry,event,mutate] of [
  [{},{oathReturn:false},false,oathEvent(),()=>{}],
  [{},{},true,oathEvent(),()=>{}],
  [{},{},false,oathEvent({id:3}),()=>{}],
  [{},{},false,oathEvent({skill:49806}),()=>{}],
  [{},{},false,oathEvent(),s=>s.inParty=false],
  [{},{},false,oathEvent(),s=>s.follow.generation++],
  [{},{},false,oathEvent(),s=>s.follow.leaderId=3],
  [{},{},false,oathEvent(),s=>s.follow.teleporting=true]
 ]){
  const f=oathFake(extra,settings);f.ctrl.start(dry,false);f.event(event);mutate(f.s);f.step(5000);assert.deepEqual(f.calls,[]);
 }
});
test('Oath toggle off cancels pending, but never interrupts own already started cast',()=>{
 const f=oathFake();f.ctrl.start(false,false);f.event();f.ctrl.setConfig({...f.ctrl.settings,oathReturn:false});f.step(5000);assert.equal(f.calls.length,0);
 f.ctrl.setConfig({...f.ctrl.settings,oathReturn:true});f.event();f.step(5000);assert.equal(f.calls.length,1);
 f.ctrl.setConfig({...f.ctrl.settings,oathReturn:false});f.s.group[1].hp=3500;f.step(100);assert.equal(f.calls.length,1);
 f.ctrl.stop();f.step(10000);assert.equal(f.calls.length,1);
});
test('Real Oath observer only accepts party members and exact skill, preserves original semantics',()=>{
 const seen=[],calls=[];
 const proto={startServerSkill(...args){assert.equal(this,combat);calls.push(args);return 123;},stopSkill(id){assert.equal(this,combat);calls.push(id);return 456;}};
 const combat=Object.create(proto),n={combat,actors:{inWorld:true,userInfo:{objectId:1,curHp:100},teleportGeneration:1},community:{partyLeaderId:2,partyMembers:new Map([[2,{}]])}};
 const restore=new Adapter().observeOath(n,e=>seen.push(e));assert.equal(typeof restore,'function');
 assert.equal(combat.startServerSkill({objectId:2},2,49807,10,20,{},false,42),123);
 combat.startServerSkill({objectId:2},2,49806,10,20,{},false,43);
 combat.startServerSkill({objectId:1},1,49807,10,20,{},false,44);
 assert.equal(combat.stopSkill(2),456);combat.stopSkill(1);assert.equal(seen.length,2);
 assert.deepEqual(seen[0],oathEvent());assert.equal(seen[1].type,'stop');restore();
 assert(!Object.hasOwn(combat,'startServerSkill'));assert(!Object.hasOwn(combat,'stopSkill'));assert.equal(calls.length,5);
});
test('Major Group Heal beats ordinary Battle Heal for multiple hurt members',()=>{
 const s=snapshot([person(1,5000),person(2,3000),person(3,3950)]);
 assert.equal(decide(s).skillId,1402);
 s.group[1].hp=1000;s.skills.balance.ready=false;assert.equal(decide(s).skillId,1218);
 s.group[2].hp=1900;assert.equal(decide(s).skillId,1402);
 s.skills.group.ready=false;assert.equal(decide(s).skillId,1218);
 s.skills.battle.ready=false;assert.equal(decide(s).skillId,1401);
});
test('Silence known ID survives dictionary omission; cure before noncritical battle',()=>{
 assert.equal(C.classify({id:1064,level:99},undefined),'silence');
 const s=support(snapshot([person(1,5000),person(2,3000,5000,{effects:[effect(1064,'silence')]})]),'cleanse');
 assert.equal(policy(s).key,'cleanse');
 const tracker=new C.Effects();tracker.update(s.group);const a=policy(s,tracker);tracker.complete(a,0);
 assert.notEqual(policy(s,tracker,1000)?.key,'cleanse');assert.equal(policy(s,tracker,4000).key,'cleanse');
});
test('Resource alerts independent, party only, repeat no faster than 60 seconds',()=>{
 const s=followSnapshot({ore:3,holyWater:0,potions:0,shots:{state:'empty',grade:'S',itemId:3952}});
 s.group[0].hp=3900;s.group[0].mp=2000;s.group[1].hp=3900;s.group[1].effects=[effect(1064,'silence')];
 const f=supportFake(s,{resourceAlert:true});f.a.sendPartyAlert=(_,msg)=>{if(msg.startsWith('===Не хватает '))f.calls.push(['resource',msg]);return true;};
 f.ctrl.start(false,false);f.step();assert.equal(f.calls.filter(x=>x[0]==='resource').length,4);
 f.step(500);assert.equal(f.calls.filter(x=>x[0]==='resource').length,4);
 f.step(60000);assert.equal(f.calls.filter(x=>x[0]==='resource').length,8);
 s.inParty=false;f.step(60000);assert.equal(f.calls.filter(x=>x[0]==='resource').length,8);
});
test('Diagnostic journal opt-in, complete session, chunks, reload, immutable snapshots, no recording after stop',()=>{
 const {Journal}=require('../client.js');const m=new Map();const st={get length(){return m.size;},key:i=>[...m.keys()][i],setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k)??null,removeItem:k=>m.delete(k)};
 const j=new Journal(st);j.add('not-recorded');assert.equal(m.size,0);
 j.start(conf,1,false,false);const obj={x:1};j.add('test',obj);obj.x=2;
 for(let i=0;i<150;i++)j.add('event',{i});j.end('off');const before=m.size;j.add('off');
 const data=new Journal(st).export();assert.equal(data.events.length,153);assert.equal(data.events[1].x,1);assert.equal(data.events.at(-1).reason,'off');assert.equal(m.size,before);
 j.clear();assert.equal(new Journal(st).export(),null);
 const f=fake(snapshot(),{...conf,diagnosticLog:false});f.ctrl.journal=new Journal(st);f.ctrl.start(false,false);f.step();f.ctrl.stop();assert.equal(m.size,0);
 f.ctrl.setConfig({...conf,diagnosticLog:true});f.ctrl.start(false,false);f.step();f.s.group[1].hp=4900;f.step(1000);f.ctrl.stop();assert.equal(f.ctrl.journal.export().events.filter(e=>e.type==='state').length,2);
});
const journalStore=(max=Infinity)=>{
 const m=new Map();return {m,max,get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,removeItem:k=>m.delete(k),setItem(k,v){const size=[...m].reduce((n,[key,val])=>n+(key===k?0:key.length+val.length),0)+k.length+v.length;if(size>this.max)throw new Error('quota');m.set(k,v);}};
};
test('Journal archive retains newest ten sessions, selects earlier session, reloads, removes only eleventh',()=>{
 const {Journal}=require('../client.js'),st=journalStore();let j=new Journal(st);
 for(let i=1;i<=12;i++){
  j.start(conf,1,false,false);j.add('test',{i});j.end('off');
  if(i===6)j=new Journal(st);
 }
 assert.deepEqual(j.list().map(x=>x.sequence),[12,11,10,9,8,7,6,5,4,3]);
 for(const row of j.list())assert.equal(j.export(row.id).events[1].i,row.sequence);
 assert.equal(j.export().events[1].i,12);assert.equal(j.export('2'),null);
 assert(![...st.m.keys()].some(k=>k===j.key+':2'||k.startsWith(j.key+':2:')));
 const restored=new Journal(st);assert.deepEqual(restored.list().map(x=>x.id),j.list().map(x=>x.id));
 restored.clear();assert.equal(restored.list().length,0);assert.equal(st.length,0);
});
test('Journal preserves legacy 0.1.14 log and interrupted current session across reload and restart',()=>{
 const {Journal}=require('../client.js'),st=journalStore();
 st.setItem('aybolit-diagnostic-v1',JSON.stringify({version:'0.1.14',character:1,startedAt:'2026-12-20T10:00:00Z',endedAt:'2026-12-20T10:01:00Z',count:1}));
 st.setItem('aybolit-diagnostic-v1:0',JSON.stringify([{type:'end',reason:'old'}]));
 let j=new Journal(st);assert.equal(j.export().events[0].reason,'old');
 j.start(conf,1,false,false);j.add('raid',{hp:100});j.flush();const id=j.id;
 j=new Journal(st);assert.equal(j.export(id).interrupted,true);j.start(conf,1,false,false);j.end('new');
 assert.equal(j.list().length,3);assert.equal(j.export(id).events[1].hp,100);assert.equal(j.export('legacy').version,'0.1.14');
});
test('Journal quota fallback preserves complete prior sessions in memory and exports by id',()=>{
 const {Journal}=require('../client.js'),st=journalStore(3000),j=new Journal(st);
 for(let i=1;i<=11;i++){j.start(conf,1,false,false);j.add('long',{i,body:'x'.repeat(5000)});j.end('off');}
 assert.equal(j.list().length,10);assert.equal(j.export('1'),null);
 for(const row of j.list()){const log=j.export(row.id);assert.equal(log.events[1].i,row.sequence);assert.equal(log.events.at(-1).reason,'off');assert.equal(log.storageError,true);}
});
test('Quota at shutdown evicts only oldest necessary archive and persists complete new session',()=>{
 const {Journal}=require('../client.js'),st=journalStore(),j=new Journal(st);
 st.setItem('unrelated-game-setting','keep');
 for(let i=1;i<=3;i++){j.start(conf,1,false,false);j.add('test',{i,body:'x'.repeat(2000)});j.end('off');}
 j.start(conf,1,false,false);
 const size=()=>[...st.m].reduce((n,[k,v])=>n+k.length+v.length,0);
 st.max=size()+300;
 j.add('test',{i:4,body:'z'.repeat(1500)});j.flush();
 assert.equal(j.storageErrorReason,'quota');assert.equal(new Journal(st).export('1').events[1].i,1);
 j.end('off');assert.equal(j.storageError,false);
 const restored=new Journal(st);assert.deepEqual(restored.list().map(x=>x.sequence),[4,3,2]);
 assert.deepEqual(restored.export('4').events,j.export().events);
 assert.equal(restored.export('4').storageError,false);
 assert.equal(restored.export('4').events.at(-1).reason,'off');
 assert.equal(st.getItem('unrelated-game-setting'),'keep');
 restored.clear();assert.deepEqual([...st.m],[['unrelated-game-setting','keep']]);
});
test('Full ten-session archive retains oldest until new session ends',()=>{
 const {Journal}=require('../client.js'),st=journalStore(),j=new Journal(st);
 for(let i=1;i<=10;i++){j.start(conf,1,false,false);j.add('test',{i});j.end('off');}
 j.start(conf,1,false,false);assert.equal(j.export('1').events[1].i,1);
 j.add('test',{i:11});j.end('off');
 assert.deepEqual(new Journal(st).list().map(x=>x.sequence),[11,10,9,8,7,6,5,4,3,2]);
});
test('Oversized new session rolls back evictions and keeps previous logs on reload',()=>{
 const {Journal}=require('../client.js'),st=journalStore(),j=new Journal(st);
 for(let i=1;i<=2;i++){j.start(conf,1,false,false);j.add('test',{i,body:'x'.repeat(1000)});j.end('off');}
 j.start(conf,1,false,false);st.max=[...st.m].reduce((n,[k,v])=>n+k.length+v.length,0)+300;
 j.add('large',{body:'q'.repeat(st.max*2)});j.end('off');
 assert.equal(j.storageErrorReason,'quota');assert.equal(j.export().events.at(-1).reason,'off');
 const restored=new Journal(st);for(let i=1;i<=2;i++)assert.equal(restored.export(String(i)).events[1].i,i);
 assert.equal(j.export().events[1].body.length,st.max*2);
});
test('Controller restart with logging off preserves archive; toggle within run resumes same session',()=>{
 const {Journal}=require('../client.js'),st=journalStore(),f=fake(snapshot(),{...conf,diagnosticLog:true});f.ctrl.journal=new Journal(st);
 f.ctrl.start(false,false);f.step();f.ctrl.stop();const id=f.ctrl.journal.list()[0].id;
 f.ctrl.setConfig({...conf,diagnosticLog:false});const size=st.length;
 f.ctrl.start(false,false);f.step();f.ctrl.stop();assert.equal(st.length,size);assert.equal(f.ctrl.journal.export(id).events.at(-1).type,'end');
 f.ctrl.start(false,false);f.ctrl.setConfig({...conf,diagnosticLog:true});f.step();const id2=f.ctrl.journal.id;
 f.ctrl.setConfig({...conf,diagnosticLog:false});f.ctrl.setConfig({...conf,diagnosticLog:true});f.step(1000);f.ctrl.stop();
 assert.notEqual(id,id2);assert.equal(f.ctrl.journal.list().length,2);assert.equal(f.ctrl.journal.export(id2).partial,true);assert.equal(f.ctrl.journal.export(id2).events.filter(x=>x.type==='recording-resumed').length,1);
});
const {readPartyTanks,resolveMainTank,tankStatus}=require('../client.js');
const tankTexture='L2UI_CH3.PartyWnd.party_styleicon3_3';
function tankFixture(roles){
 const members=roles.map(([id,classId,name,texture])=>({objectId:id,classId,name,texture}));
 const rows=members.map(member=>({member:{...member}}));
 const n={community:{partyMembers:new Map(members.map(p=>[p.objectId,p]))},
   ui:{partyWnd:{arrMembers:rows,rows:new Map(rows.map((r,i)=>[r,{classTexture:members[i].texture,classIcon:{dataset:{classId:String(r.member.classId),texture:members[i].texture}}}]))}}};
 return {n,rows};
}
test('Tank recognition uses exact blue shield and accepts different tank classes',()=>{
 const {n}=tankFixture([[2,99,'DRCrafter',tankTexture],[3,90,'OtherTank',tankTexture],[4,88,'NotTank','L2UI_CH3.PartyWnd.party_styleicon3_4']]);
 const roster=readPartyTanks(n,1);
 assert.deepEqual(roster,{complete:true,tanks:[{id:2,name:'DRCrafter'},{id:3,name:'OtherTank'}]});
 assert.deepEqual(resolveMainTank(roster,' drcrafter '),{status:'manual',tank:{id:2,name:'DRCrafter'}});
 assert.equal(resolveMainTank(roster,'NotTank').status,'invalid');
 assert.equal(resolveMainTank(roster).status,'ambiguous');
 assert.match(tankStatus(resolveMainTank(roster)),/Несколько танков/);
});
test('One tank auto-selected; no tanks or no party yields no selection',()=>{
 const {n}=tankFixture([[2,99,'Tank',tankTexture],[3,88,'DD','other']]);
 assert.equal(resolveMainTank(readPartyTanks(n,1),'WrongName').tank.id,2);
 n.community.partyMembers.delete(2);
 assert.equal(resolveMainTank(readPartyTanks(n,1)).status,'none');
 n.community.partyMembers.clear();
 assert.equal(resolveMainTank(readPartyTanks(n,1)).status,'none');
});
test('Stale rows, missing textures and invisible role data never guess a single tank',()=>{
 const {n,rows}=tankFixture([[2,99,'Tank',tankTexture],[3,88,'DD','other']]);
 const wnd=n.ui.partyWnd;
 wnd.rows.get(rows[1]).classIcon.dataset.classId='99';
 assert.equal(resolveMainTank(readPartyTanks(n,1)).status,'unknown');
 wnd.rows.get(rows[1]).classIcon.dataset.classId='88';
 wnd.rows.get(rows[1]).classIcon.dataset.texture='';
 assert.equal(resolveMainTank(readPartyTanks(n,1)).status,'unknown');
 wnd.rows.get(rows[1]).classIcon.dataset.texture='other';
 wnd.rows.get(rows[1]).classTexture=tankTexture; // stale cached icon
 assert.equal(resolveMainTank(readPartyTanks(n,1)).tank.id,2);
 n.community.partyMembers.get(2).classId=100;
 assert.equal(resolveMainTank(readPartyTanks(n,1)).status,'unknown');
 delete n.ui.partyWnd;
 assert.equal(resolveMainTank(readPartyTanks(n,1)).status,'unknown');
});
test('Tank candidate removal and name mismatch invalidate manual selection',()=>{
 const {n}=tankFixture([[2,99,'Tank',tankTexture],[3,90,'OtherTank',tankTexture],[4,89,'ThirdTank',tankTexture]]);
 assert.equal(resolveMainTank(readPartyTanks(n,1),'OtherTank').tank.id,3);
 n.community.partyMembers.delete(3);
 assert.equal(resolveMainTank(readPartyTanks(n,1),'OtherTank').status,'invalid');
 assert.equal(resolveMainTank(readPartyTanks(n,1),'Tank').tank.id,2);
});
test('Multiple tanks notice sequence once per roster, no healing interference',()=>{
 const roster={complete:true,tanks:[{id:2,name:'Tank'},{id:3,name:'OtherTank'}]};
 const f=fake(snapshot([person(1,5000),person(2,3600)],{inParty:true,tankRoster:roster}));
 const notices=[];f.ctrl.adapter.sendPartyAlert=(_,msg)=>{if(!msg.startsWith('===Бот '))notices.push(msg);return true;};
 f.ctrl.start(false,false);f.step();
 assert.deepEqual(notices,['===Обнаружено несколько танков===']);
 assert.deepEqual(f.requests,[['cast',1401]]);
 f.step(2000);f.step(2000);f.step(60000);assert.equal(notices.length,3);
 f.ctrl.setTankName('Tank');f.step();assert.deepEqual(notices,['===Обнаружено несколько танков===','1. Tank | 2. OtherTank','===Кого назначить основным танком? Введите номер===','===Танк определен: Tank===']);
 f.ctrl.stop();assert.equal(f.ctrl.tankName,'');
 f.ctrl.start(false,false);f.step();assert.equal(notices.length,5);
});
test('Valid nick before startup, dry run and incomplete roster',()=>{
 const roster={complete:true,tanks:[{id:2,name:'Tank'},{id:3,name:'OtherTank'}]};
 const f=fake(snapshot(undefined,{inParty:true,tankRoster:roster}));
 const notices=[];f.ctrl.adapter.sendPartyAlert=(_,msg)=>{if(!msg.startsWith('===Бот '))notices.push(msg);return true;};
 f.ctrl.setTankName(' tank ');f.ctrl.start(false,false);f.step();assert.equal(f.ctrl.tankName,' tank ');assert.deepEqual(notices,['===Танк определен: Tank===']);
 f.ctrl.stop();f.ctrl.start(true,false);f.step();assert.equal(notices.length,1);
 f.ctrl.stop();f.ctrl.start(false,false);f.s.inParty=false;f.step();assert.equal(notices.length,1);
 f.s.inParty=true;f.s.tankRoster={complete:false,tanks:[roster.tanks[0]]};f.step();assert.equal(notices.length,1);
 f.s.tankRoster={complete:true,tanks:[roster.tanks[0]]};f.step();assert.deepEqual(notices,['===Танк определен: Tank===','===Танк определен: Tank===']);
 f.s.tankRoster=roster;f.step();assert.equal(notices[2],'===Обнаружено несколько танков===');
});
test('Unavailable chat retries safely and an automatic stop resets the session nickname',()=>{
 const f=fake(snapshot(undefined,{inParty:true,tankRoster:{complete:true,tanks:[{id:2,name:'A'},{id:3,name:'B'}]}}));
 let calls=0;f.ctrl.adapter.sendPartyAlert=(_,msg)=>msg.startsWith('===Бот ')||++calls>1;
 f.ctrl.setTankName('Wrong');f.ctrl.start(false,false);f.step();f.step(4999);assert.equal(calls,1);
 f.step(1);f.step(2000);assert.equal(calls,3);
 f.s.self.hp=0;f.step();assert.equal(f.ctrl.tankName,'');assert(!f.ctrl.running);
});
test('Tank confirmation uses canonical nickname, announces changes and ignores temporary missing data',()=>{
 const first={id:20,name:'КаменнаяСтена'},second={id:21,name:'IronGuard'};
 const f=fake(snapshot(undefined,{inParty:true,tankRoster:{complete:true,tanks:[first]}}));
 const notices=[];f.ctrl.adapter.sendPartyAlert=(_,msg)=>{if(!msg.startsWith('===Бот '))notices.push(msg);return true;};
 f.ctrl.start(false,false);f.step();assert.deepEqual(notices,['===Танк определен: КаменнаяСтена===']);
 f.step(60000);assert.equal(notices.length,1);
 f.s.tankRoster={complete:false,tanks:[]};f.step();
 f.s.tankRoster={complete:true,tanks:[first]};f.step();assert.equal(notices.length,1);
 f.s.tankRoster={complete:true,tanks:[first,second]};f.ctrl.setTankName(' ironguard ');f.step();
 assert.deepEqual(notices,['===Танк определен: КаменнаяСтена===','===Танк определен: IronGuard===']);
 f.step(60000);assert.equal(notices.length,2);
 f.ctrl.setTankName('КаменнаяСтена');f.step();assert.equal(notices[2],'===Танк определен: КаменнаяСтена===');
 f.ctrl.stop();f.step();assert.equal(notices.length,3);
});
test('Tank confirmation retries failed chat, never repeats a successful send request',()=>{
 const f=fake(snapshot(undefined,{inParty:true,tankRoster:{complete:true,tanks:[{id:7,name:'Shield'}]}}));
 const attempts=[];f.ctrl.adapter.sendPartyAlert=(_,msg)=>{if(msg.startsWith('===Бот '))return true;attempts.push(msg);return attempts.length>1;};
 f.ctrl.start(false,false);f.step();f.step(4999);assert.equal(attempts.length,1);
 f.step(1);f.step(60000);assert.deepEqual(attempts,['===Танк определен: Shield===','===Танк определен: Shield===']);
});
function fastCastFixture(hp=1800){
 const s=snapshot([person(1,5000),person(2,hp)]),f=fake(s);let notify;
 f.a.observeOwnSkills=(_,fn)=>{notify=fn;return ()=>{notify=null;};};
 f.emit=e=>notify?.(e);f.ctrl.start(false,false);f.step();return f;
}
test('Native acknowledgement of a short Battle Heal entirely between two one-second polls',()=>{
 const f=fastCastFixture();assert.deepEqual(f.requests,[['cast',1218]]);
 f.advance(100);f.emit({type:'start',skill:1218,targetId:2,duration:600});
 f.advance(600);f.emit({type:'stop'});f.s.group[1].hp=3650;
 f.step(300);assert.deepEqual(f.requests,[['cast',1218],['cast',1218]]);assert(!f.ctrl.blocked.has('battle:*'));
});
test('Native start without a gauge waits for cast duration instead of sending overlapping heal',()=>{
 const f=fastCastFixture();f.emit({type:'start',skill:1218,targetId:2,duration:600});
 f.step(300);assert.equal(f.requests.length,1);assert.equal(f.ctrl.pending.phase,'casting');
 f.s.group[1].hp=3750;f.step(301);assert.deepEqual(f.requests,[['cast',1218],['cast',1218]]);
});
test('A genuinely unacknowledged Battle Heal falls back swiftly and backs off only its target',()=>{
 const f=fastCastFixture();f.step(1199);assert.equal(f.requests.length,1);f.step(1);
 assert.deepEqual(f.requests,[['cast',1218],['cast',1401]]);assert(f.ctrl.blocked.has('battle:2'));assert(!f.ctrl.blocked.has('battle:*'));
});
test('Only the matching native spell and target acknowledge a request; early native stop is not success',()=>{
 const f=fastCastFixture();f.emit({type:'start',skill:1401,targetId:2,duration:600});f.emit({type:'start',skill:1218,targetId:3,duration:600});
 assert(!f.ctrl.pending.nativeStart);f.emit({type:'start',skill:1218,targetId:2,duration:600});f.step(100);f.emit({type:'stop'});f.step(50);
 assert(f.ctrl.blocked.has('battle:2'));assert.deepEqual(f.requests,[['cast',1218],['cast',1401]]);
 f.ctrl.stop();assert.equal(f.ctrl.skillCleanup,null);
});
test('Native observation preserves game methods, ignores other characters, handles oath hook nesting',()=>{
 const seen=[],oath=[],calls=[];const proto={startServerSkill(...args){assert.equal(this,combat);calls.push(args);return 123;},stopSkill(id){assert.equal(this,combat);calls.push(id);return 456;}};
 const combat=Object.create(proto),n={combat,actors:{inWorld:true,userInfo:{objectId:1,curHp:100},teleportGeneration:1},community:{partyLeaderId:2,partyMembers:new Map([[2,{}]])}};
 const a=new Adapter(),restore=a.observeOwnSkills(n,e=>seen.push(e)),restoreOath=a.observeOath(n,e=>oath.push(e));
 assert.equal(combat.startServerSkill({objectId:1},3,1218,33,.6,{},false,42),123);
 combat.startServerSkill({objectId:2},3,1218,33,.6,{},false,42);combat.startServerSkill({objectId:1},3,1218,33,.6,{},true,42);
 combat.startServerSkill({objectId:2},2,49807,10,20,{},false,42);assert.equal(combat.stopSkill(1),456);combat.stopSkill(2);
 assert.deepEqual(seen.map(e=>e.type),['start','stop']);assert.equal(seen[0].duration,600);assert.equal(seen[0].targetId,3);assert.equal(oath.length,2);
 restoreOath();restore();assert(!Object.hasOwn(combat,'startServerSkill'));assert(!Object.hasOwn(combat,'stopSkill'));assert.equal(calls.length,6);
});
test('Prayer never fills the post-heal HP settling window or overtakes ongoing care',()=>{
 const s=snapshot([person(1,5000),person(2,2500)]);s.skills.prayer.ready=true;
 const effects=new C.Effects(),care=new Set([2]);
 assert.equal(C.chooseAction(s,care,conf,new Set(),new Set([2]),effects,0,0),null);
 s.group[1].hp=5000;assert.equal(C.chooseAction(s,new Set(),conf,new Set(),new Set(),effects,0,0).key,'prayer');
});
test('Emergency group heal reaches critical ally at 652 before routine single heal',()=>{
 const s=snapshot([person(1,5000),person(2,3500),person(3,1000,5000,{distance:652})]);s.skills.balance.ready=false;
 const c={...conf,groupMin:3};const a=decide(s,new Set(),c);assert.equal(a.key,'group');assert(a.affected.includes(3));
});

test('Startup chat once per session, on joining party, never in dry run or solo',()=>{
 const f=fake(snapshot(undefined,{inParty:false}));const messages=[];
 f.a.sendPartyAlert=(_,msg)=>{messages.push(msg);return true;};
 f.ctrl.start(false,false);f.step();assert.deepEqual(messages,[]);
 f.s.inParty=true;f.step();f.step(10000);assert.deepEqual(messages,['===Бот "Айболит" версия 0.1.38 активирован===']);
 f.ctrl.stop();f.ctrl.stop();assert.equal(messages.at(-1),'===Бот "Айболит" выключен===');assert.equal(messages.length,2);
 f.ctrl.start(true,false);f.step();assert.equal(messages.length,2);
 f.ctrl.stop();f.ctrl.start(false,false);f.step();assert.equal(messages.length,3);
});
test('Cure messages use selected category and canonical nickname, only at confirmed start',()=>{
 for(const [k,id,cat,spell] of [['cleanse',1064,'silence','CLEANSE'],['cleanse',1169,'fear','CLEANSE'],['cleanse',1336,'doom','CLEANSE'],['purify',4117,'paralysis','PURIFY'],['purify',1170,'paralysis','PURIFY'],['purify',1168,'poison','PURIFY'],['purify',96,'bleed','PURIFY'],['purify',1201,'root','PURIFY']]){
  const s=support(snapshot([person(1,5000),person(2,5000,5000,{name:'Raider',effects:[effect(id,cat)]})],{inParty:true}),k);
  const f=fake(s),messages=[];let notify;
  f.a.observeOwnSkills=(_,fn)=>{notify=fn;return ()=>{};};
  f.a.sendPartyAlert=(_,msg)=>{if(msg.startsWith('===Снимаю '))messages.push(msg);return true;};
  f.ctrl.start(false,false);f.step();
  assert.deepEqual(f.requests,[['cast',C.SKILLS[k].id]]);assert.deepEqual(messages,[]);
  notify({type:'start',skill:C.SKILLS[k].id,targetId:2,duration:600});f.step(100);f.step(100);
  assert.deepEqual(messages,[`===Снимаю ${cat.toUpperCase()} с Raider (${spell})===`]);
  notify({type:'stop'});f.step(600);assert.equal(messages.length,1);
 }
});
test('Cure message from gauge fallback and no announcement on failed cast',()=>{
 const f=fake(support(snapshot([person(1,5000),person(2,5000,5000,{name:'Other',effects:[effect(1064,'silence')]})],{inParty:true}),'cleanse'));
 const messages=[];f.a.sendPartyAlert=(_,msg)=>{if(msg.startsWith('===Снимаю '))messages.push(msg);return true;};
 f.ctrl.start(false,false);f.step();assert.equal(messages.length,0);
 f.s.cast=500;f.s.castStart=100;f.step();f.step();assert.deepEqual(messages,['===Снимаю SILENCE с Other (CLEANSE)===']);
 const g=fake(support(snapshot([person(1,5000),person(2,5000,5000,{effects:[effect(1064,'silence')]})],{inParty:true}),'cleanse'));
 g.a.sendPartyAlert=()=>{throw Error('chat unavailable');};g.ctrl.start(false,false);g.step();g.step(2500);assert(g.ctrl.running);
});
test('Potion confirmation is independent of healing and does not delay a critical cast',()=>{
 const f=fake(snapshot([person(1,5000,5000,{mp:2000}),person(2,1800)]));f.ctrl.start(false,false);f.step();
 assert.deepEqual(f.requests,[['potion'],['cast',1218]]);
 assert(f.ctrl.potionPending);assert.equal(f.ctrl.pending.action.key,'battle');
 f.s.cast=500;f.s.castStart=100;f.step();f.s.potions=9;f.s.potionCooldown=20000;f.s.potionReceived=1;f.step();assert(!f.ctrl.potionPending);
 assert.equal(f.requests.filter(x=>x[0]==='potion').length,1);
 f.s.cast=0;f.s.group[1].hp=3800;f.step();assert.deepEqual(f.requests.at(-1),['cast',1218]);
});
test('Benediction may save one critical member of a party at low MP, not at high MP',()=>{
 const s=snapshot([person(1,5000,5000,{mp:500,maxMp:4000}),person(2,1200)]);
 assert.equal(decide(s).key,'bene');s.self.mp=3500;assert.equal(decide(s).key,'balance');
});
test('Balance accepts a safe redistribution despite ongoing damage, rejects unsafe forecast',()=>{
 const s=snapshot([person(1,3500),person(2,1500,5000,{lossRate:250})]);
 assert.equal(decide(s).key,'balance');s.group[1].lossRate=1000;assert.equal(decide(s).key,'battle');
});
test('Battle Heal unavailable for one target is still eligible on another',()=>{
 const s=snapshot([person(1,5000),person(2,3000),person(3,3500)]);s.skills.group.ready=false;
 assert.equal(C.choose(s,new Set([2,3]),conf,new Set(['battle:2','target:2'])).targetId,3);
 s.group[2].hp=1900;assert.equal(C.choose(s,new Set([2,3]),conf,new Set(['battle:2','target:2'])).key,'battle');
});
test('Gauge updates wake observer, preserve return value and restore original method',()=>{
 const seen=[],combat={startServerSkill(){},stopSkill(){}},ui={setupGauge(){return 42;}},
 n={combat,ui,actors:{inWorld:true,userInfo:{objectId:1,curHp:100}}};
 const original=ui.setupGauge,cleanup=new Adapter().observeOwnSkills(n,e=>seen.push(e));
 assert.equal(ui.setupGauge(0,0,0),42);ui.setupGauge(1,0,0);assert.deepEqual(seen,[{type:'wake'}]);cleanup();assert.equal(ui.setupGauge,original);
});
test('At 40% one severe patient gets Battle Heal ahead of mass; two severe get Group Heal',()=>{
 const s=snapshot([person(1,5000),person(2,2000),person(3,3500)]);
 assert.equal(decide(s).key,'battle');s.group[1].hp=2001;assert.equal(decide(s).key,'group');
 s.group[1].hp=2000;s.group[2].hp=2000;assert.equal(decide(s).key,'group');
});
test('Repeated confirmed Battle Heal on a patient still under 40% has no artificial gap',()=>{
 const f=fastCastFixture(1700);f.s.skills.balance.ready=false;
 assert.deepEqual(f.requests,[['cast',1218]]);
 f.advance(100);f.emit({type:'start',skill:1218,targetId:2,duration:500});f.step(50);
 f.advance(450);f.emit({type:'stop'});f.s.group[1].hp=1950;f.step(1);
 assert.deepEqual(f.requests,[['cast',1218],['cast',1218]]);
 assert(!f.ctrl.blocked.has('battle:2'));
});
test('Emergency is per patient, repeats through 95%, ends at threshold, and cannot leak into a later injury',()=>{
 const f=fastCastFixture(1700);
 let count=0;
 for(const hp of [2900,3900,4700,4750]){
   f.emit({type:'start',skill:1218,targetId:2,duration:500});
   f.advance(500);f.emit({type:'stop'});f.s.group[1].hp=hp;f.step(1);
   if(hp<4750){assert(f.ctrl.emergencyCare.has(2));assert.equal(f.requests.at(-1)[1],1218);}
   count++;
 }
 assert.equal(f.requests.filter(x=>x[1]===1218).length,count);
 assert(!f.ctrl.emergencyCare.has(2));assert(!f.ctrl.active.has(2));
 f.s.group[1].hp=3900;f.step();assert.equal(f.requests.at(-1)[1],1401);
});
test('Emergency patient without HP update retries after short bounded wait, never overlaps an acknowledged cast',()=>{
 const f=fastCastFixture(1700);
 f.emit({type:'start',skill:1218,targetId:2,duration:500});f.step(100);assert.equal(f.requests.length,1);
 f.advance(400);f.emit({type:'stop'});f.step(1);assert.equal(f.requests.length,1);
 f.step(149);assert.equal(f.requests.length,1);f.step(1);assert.equal(f.requests.length,2);
});
test('Emergency latch is cleared on death, departure or finish; not shared among group members',()=>{
 const s=[person(1,5000),person(2,1700),person(3,3500)];
 let active=C.updateActive(s,new Set(),conf),e=C.updateEmergency(s,new Set(),conf,active);
 assert.deepEqual([...e],[2]);s[1].hp=4500;e=C.updateEmergency(s,e,conf,active);assert.deepEqual([...e],[2]);
 s[1].dead=true;e=C.updateEmergency(s,e,conf,active);assert.equal(e.size,0);
 s[1].dead=false;s[1].hp=1500;e=C.updateEmergency(s,e,conf,active);assert(e.has(2));
 e=C.updateEmergency(s.filter(p=>p.id!==2),e,conf,active);assert.equal(e.size,0);
});
test('Forecast avoids group and Balance if too slow for a critical patient',()=>{
 const s=snapshot([person(1,5000),person(2,1400,5000,{lossRate:600}),person(3,1800)]);
 assert.equal(decide(s).key,'battle');
 s.group[1].lossRate=0;assert.equal(decide(s).key,'balance');
});
test('Optional state hooks wake only on changed local values, preserve native methods and restore latest property values',()=>{
 const seen=[],party={objectId:2,curHp:100,maxHp:100,curMp:100},me={objectId:1,curHp:90},actor={selectedId:0};
 const wnd={update(){return 42;}};const original=wnd.update;
 const n={ui:{partyWnd:wnd},actors:{userInfo:me,objects:new Map([[1,actor]])},community:{partyMembers:new Map([[2,party]])}};
 const cleanup=new Adapter().observeState(n,e=>seen.push(e.type));
 wnd.update();assert.equal(seen.length,0);party.curHp=80;assert.equal(wnd.update(),42);wnd.update();
 me.curHp=80;me.curHp=80;actor.selectedId=2;assert.deepEqual(seen,['hp','hp','target']);
 cleanup();assert.equal(wnd.update,original);assert.equal(me.curHp,80);assert.equal(actor.selectedId,2);
 assert.equal(Object.getOwnPropertyDescriptor(actor,'selectedId').value,2);me.curHp=70;assert.equal(seen.length,3);
});
test('State observer is optional, read-only field untouched, stop removes handlers',()=>{
 const seen=[],me=Object.freeze({objectId:1,curHp:90}),n={actors:{userInfo:me}};
 assert.equal(new Adapter().observeState(n,e=>seen.push(e)),null);
 const f=fake(snapshot());let notify,cleaned=0;
 f.a.observeState=(_,fn)=>{notify=fn;return ()=>cleaned++;};
 f.ctrl.start(false,false);notify({type:'hp'});f.ctrl.stop();notify({type:'target'});assert.equal(cleaned,1);
});
test('A matching native cast can finish without STOP; a stale correlated gauge is ignored only with live idle evidence',()=>{
 const f=fastCastFixture(1700);
 f.emit({type:'start',skill:1218,targetId:2,duration:600});
 f.s.cast=600;f.s.castStart=100;f.s.nativeIdle=false;f.step(50);
 f.step(1000);assert.equal(f.requests.length,1);
 f.s.nativeIdle=true;f.s.group[1].hp=2900;f.step(1);
 assert.deepEqual(f.requests,[['cast',1218],['cast',1218]]);
});
test('Native cast unrelated gauge and busy actor are never bypassed; late stop reference ignored',()=>{
 const f=fastCastFixture(1700),ref={id:1218};
 f.emit({type:'start',skill:1218,targetId:2,duration:600,castRef:ref});
 f.emit({type:'stop',skill:1218,castRef:{id:1218}});assert.equal(f.ctrl.pending.nativeStop,undefined);
 f.s.cast=2000;f.s.castStart=100;f.s.nativeIdle=false;f.step(50);
 f.s.castStart=101;f.s.nativeIdle=true;f.step(31000);
 assert.equal(f.requests.length,1);assert(f.ctrl.running);
 f.s.cast=0;f.s.group[1].hp=2900;f.step();assert.equal(f.requests.length,2);
});
test('Critical settling patient does not lose turn to ordinary single heal',()=>{
 const f=fastCastFixture(1700);f.s.group.push(person(3,3500));f.s.skills.group.ready=false;
 f.emit({type:'start',skill:1218,targetId:2,duration:500});f.step(100);
 f.advance(400);f.emit({type:'stop'});f.step(1);assert.equal(f.requests.length,1);
 f.step(150);assert.deepEqual(f.requests,[['cast',1218],['cast',1218]]);
});
test('No selected tank means no following or oath, ordinary healing remains active',()=>{
 const f=oathFake({}, {followLeader:true});f.s.follow.leaderId=null;f.s.follow.leaderAvailable=false;
 f.ctrl.start(false,false);f.event();f.step(5000);assert.deepEqual(f.calls,[]);
 f.s.group[1].hp=3500;f.step();assert.deepEqual(f.calls,[['cast',1401]]);
});
test('Oath follows selected tank, not party leader',()=>{
 const f=oathFake();f.s.follow.leaderId=3;f.ctrl.start(false,false);f.event();f.step(5000);assert.deepEqual(f.calls,[]);
 f.event(oathEvent({id:3,stamp:43}));f.step(5000);assert.deepEqual(f.calls,[['cast',49807]]);
});
// v0.1.20 — auxiliary actions share the native cast lock.
function auxFake(group,extra={},settings={}){
 const s=snapshot(group,{inParty:true,tankRoster:{complete:true,tanks:[{id:2,name:'Tank'}]},...extra});
 const f=fake(s,C.config({...conf,skills:{...conf.skills,...settings}}));
 let native,result;const messages=[];
 f.a.observeOwnSkills=(_,fn)=>{native=fn;return ()=>{};};
 f.a.observeBurnResults=(_,fn)=>{result=fn;return ()=>{};};
 f.a.selectEnemy=(_,id)=>f.requests.push(['enemy',id]);
 f.a.sendPartyAlert=(_,msg)=>{messages.push(msg);return true;};
 f.ctrl.start(false,false);
 return {...f,messages,event:e=>native(e),result:v=>result({id:1867,params:[String(v)]}),begin:(skill,targetId,duration=800)=>native({type:'start',skill,targetId,duration}),aggro:(casterId=2,targetId=99)=>native({type:'aggro',casterId,targetId})};
}
const corpse=(id,distance=100)=>person(id,0,5000,{dead:true,corpse:true,distance,name:'Dead'+id});
const raidGroup=()=>[person(1,5000),person(2,5000,5000,{celestial:false,name:'Tank'})];
const boss={id:99,npcId:25001,distance:250,name:'Boss'};
test('Resurrection needs a visible corpse in range; 1–2 single, 3+ mass, 750 inclusive',()=>{
 const f=auxFake([person(1,5000),corpse(2,400),corpse(3,750),corpse(4,751)]);
 f.step();assert.deepEqual(f.requests,[['cast',1016]]);
 const g=auxFake([person(1,5000),corpse(2,400),corpse(3,750),corpse(4,750),corpse(5,751)]);
 g.step();assert.deepEqual(g.requests,[['cast',1254]]);assert.deepEqual(g.ctrl.pending.action.affected,[2,3,4]);
 const h=auxFake([person(1,5000),corpse(2,401),person(3,0,5000,{dead:true})]);h.step();assert.deepEqual(h.requests,[]);
});
test('Resurrection never sacrifices healing, even when heal is unavailable; started res is locked',()=>{
 const f=auxFake([person(1,5000),corpse(2),person(3,1000)]);
 f.step();assert.notEqual(f.ctrl.pending.action.key,'resurrection');
 const g=auxFake([person(1,5000),corpse(2),person(3,5000)]);g.step();g.begin(1016,2,1200);g.s.group[2].hp=1000;g.step(500);
 assert.deepEqual(g.requests,[['cast',1016]]);g.step(750);assert.notEqual(g.ctrl.pending?.action.key,'resurrection');
 assert.equal(g.messages.filter(x=>x.startsWith('===Воскрешаю')).length,1);
 const h=auxFake([person(1,5000),corpse(2),person(3,1000,5000,{distance:5000})]);h.step();assert(!h.requests.some(r=>r[1]===1016));
});
test('Res offer deduplicated until observed revival, new death is announced again',()=>{
 const f=auxFake([person(1,5000),corpse(2)]);f.step();f.begin(1016,2);f.step(900);f.step(10000);assert.equal(f.requests.length,1);
 f.s.group[1]=person(2,5000);f.step();f.s.group[1]=corpse(2);f.step();assert.equal(f.requests.length,2);
 f.begin(1016,2);f.step(900);assert.equal(f.messages.filter(x=>x==='===Воскрешаю Dead2===').length,2);
});
const noTank=()=>({complete:true,tanks:[],leader:{id:2,name:'Dan'}});
test('Leader fallback requires complete roster, no tanks and another party member',()=>{
 const {n,rows}=tankFixture([[2,88,'Dan','sword']]);
 n.community.partyLeaderId=2;
 assert.deepEqual(readPartyTanks(n,1),noTank());
 assert.equal(resolveMainTank(noTank()).status,'leader');
 for(const id of [1,0,9]){n.community.partyLeaderId=id;assert(!readPartyTanks(n,1).leader);}
 n.community.partyLeaderId=2;rows.length=0;assert.equal(resolveMainTank(readPartyTanks(n,1)).status,'unknown');
});
test('Native leader attacks and targeted skills only for supported bosses, hooks removed',()=>{
 const {n}=tankFixture([[2,88,'Dan','sword']]);n.community.partyLeaderId=2;
 n.ui.getStrings=()=>({npcTitles:{25001:'Raid Boss',25002:'Raid Fighter'}});
 n.actors={inWorld:true,userInfo:{objectId:1,curHp:100},objects:new Map()};
 for(const [id,npcId] of [[99,25001],[98,25002],[97,22215],[96,20200]])n.actors.objects.set(id,{objectId:id,npcId,isDead:false,isRemoved:false,isAttackable:true});
 const attack=()=>42; n.combat={startServerAttack:attack,startServerSkill(){},stopSkill(){}};
 const seen=[],clean=new Adapter().observeOwnSkills(n,e=>seen.push(e));
 const hit=(id,targetObjectId)=>n.combat.startServerAttack({objectId:id},[{targetObjectId}]);
 hit(3,99);hit(2,98);hit(2,96);assert.equal(seen.length,0);
 assert.equal(hit(2,99),42);n.combat.startServerSkill({objectId:2},97,123,1,.5);
 assert.deepEqual(seen.map(e=>[e.type,e.targetId,e.source]),[['leader-action',99,'attack'],['leader-action',97,'skill']]);
 n.community.partyLeaderId=1;hit(2,99);assert.equal(seen.length,2);
 clean();assert.equal(n.combat.startServerAttack,attack);
});
test('Leader combat shields leader and burns same enemy, no duplicate on repeated attack',()=>{
 const f=auxFake(raidGroup(),{boss,tankRoster:noTank()},{celestial:true,manaBurn:true});
 const act={type:'leader-action',casterId:2,targetId:99};
 f.step();f.event({...act,casterId:3});f.step();assert.deepEqual(f.requests,[]);
 f.event(act);f.step();f.event(act);f.step();assert.deepEqual(f.requests,[['cast',1418]]);
 f.begin(1418,2);f.s.group[1].celestial=true;f.step(850);assert.deepEqual(f.requests.at(-1),['enemy',99]);
 f.s.target=99;f.step();assert.deepEqual(f.requests.at(-1),['cast',1398]);
 f.s.tankRoster={complete:true,tanks:[{id:2,name:'Dan'}]};f.step();assert.equal(f.ctrl.raid,null);
 f.event(act);assert.equal(f.ctrl.raid,null);
});
test('Leader Mana Burn works during shield cooldown and yields to healing',()=>{
 const f=auxFake(raidGroup(),{boss,tankRoster:noTank(),target:99},{celestial:true,manaBurn:true});
 f.s.skills.celestial.ready=false;f.event({type:'leader-action',casterId:2,targetId:99});f.step();
 assert.deepEqual(f.requests,[['cast',1398]]);
 const h=auxFake(raidGroup(),{boss,tankRoster:noTank()},{celestial:true,manaBurn:true});
 h.s.group[1].hp=1900;h.event({type:'leader-action',casterId:2,targetId:99});h.step();
 assert.deepEqual(h.requests,[['cast',1218]]);
});
test('Leader notice once with Follow enabled; no false tank announcement',()=>{
 const f=auxFake(raidGroup(),{tankRoster:noTank()});f.ctrl.setConfig({...f.ctrl.settings,followLeader:true});
 f.step();f.step(6000);assert.deepEqual(f.messages.filter(m=>m.includes('Танк')),['===Танк отсутствует, следую за Dan===']);
});
test('Only selected tank aggro starts raid; shield first; native burn zero starts 10s timer',()=>{
 const f=auxFake(raidGroup(),{boss},{celestial:true,manaBurn:true});
 f.aggro(3);f.step();assert.deepEqual(f.requests,[]);
 f.aggro();f.step();assert.deepEqual(f.requests,[['cast',1418]]);
 f.begin(1418,2);f.s.group[1].celestial=true;f.s.skills.celestial.ready=false;f.step(850);assert.deepEqual(f.requests.at(-1),['enemy',99]);
 f.s.target=99;f.step();assert.deepEqual(f.requests.at(-1),['cast',1398]);f.begin(1398,99);
 f.result(0);f.step(850);assert(f.ctrl.raid.depleted);assert.deepEqual(f.messages.filter(x=>/Жгу ману|Мана сожжена/.test(x)),['===Жгу ману===','===Мана сожжена===']);
 const count=f.requests.length;f.aggro();f.step(9149);assert.equal(f.requests.length,count);
 f.step(1);assert.equal(f.requests.length,count+1);assert.deepEqual(f.requests.at(-1),['cast',1398]);f.begin(1398,99);f.result(100);f.step(1000);assert(f.ctrl.raid.depleted);
 const second=f.requests.length;f.step(8999);assert.equal(f.requests.length,second);f.step(1);assert.equal(f.requests.length,second+1);
 assert.equal(f.messages.filter(x=>x==='===Мана сожжена===').length,1);
});
test('Mana Burn runs without shield, prioritizes any heal, ignores unrelated zeros',()=>{
 const f=auxFake(raidGroup(),{boss,target:99},{celestial:true,manaBurn:true});
 f.s.skills.celestial.ready=false;f.aggro();f.result(0);f.step();assert(!f.ctrl.raid.depleted);assert.deepEqual(f.requests,[['cast',1398]]);
 f.begin(1398,99);f.result(123);f.s.group[1].hp=3500;f.step(900);assert.deepEqual(f.requests.at(-1),['target',2]);
 f.s.target=2;f.step();assert.equal(f.ctrl.pending.action.type,'heal');
});
test('Mana Burn late real start on same boss recovers timeout, unrelated target cannot confirm zero',()=>{
 const f=auxFake(raidGroup(),{boss,target:99},{manaBurn:true});
 f.aggro();f.step();f.step(1250);assert(f.ctrl.blocked.has('manaBurn:99'));
 f.begin(1398,100);f.result(0);assert(!f.ctrl.raid.depleted);
 f.begin(1398,99);assert(!f.ctrl.blocked.has('manaBurn:99'));f.result(0);assert(f.ctrl.raid.depleted);
 const count=f.requests.length;f.step(9999);assert.equal(f.requests.length,count);
 f.step(1);assert.equal(f.requests.length,count+1);
});
test('Overlapping uncorrelated Mana Burn messages cannot falsely mark the current boss empty',()=>{
 const f=auxFake(raidGroup(),{boss,target:99},{manaBurn:true});
 f.aggro();f.step();f.begin(1398,99);f.begin(1398,100);f.result(0);assert(!f.ctrl.raid.depleted);
 f.result(0);assert(!f.ctrl.raid.depleted);f.step(4000);assert(!f.ctrl.raid.depleted);
});
test('Mana Burn diagnostics identify distance, missing result and preserve actual zero requirement',()=>{
 const f=auxFake(raidGroup(),{boss:{...boss,distance:950},target:99},{manaBurn:true});
 f.aggro();f.step();assert.deepEqual(f.requests,[]);assert(f.ctrl.burnBlockers(f.s,f.now(),null).includes('range'));
 f.s.boss.distance=200;f.step();f.begin(1398,99);f.step(900);
 assert(f.ctrl.burnBlockers(f.s,f.now(),null).includes('waiting-result'));
 f.step(3000);assert(!f.ctrl.raid.depleted);assert.deepEqual(f.requests,[['cast',1398],['cast',1398]]);
});
test('Old boss zero does not deplete new boss; wait for old result before another cast',()=>{
 const f=auxFake(raidGroup(),{boss,target:99},{manaBurn:true});
 f.aggro();f.step();f.begin(1398,99);f.s.boss={...boss,id:100};f.aggro(2,100);f.result(0);assert(!f.ctrl.raid.depleted);f.step(900);assert.deepEqual(f.requests.at(-1),['enemy',100]);
});
test('Auxiliary target confirmation yields to an ordinary heal and mass res is not cast for two',()=>{
 const f=auxFake([person(1,5000),corpse(2),person(3,5000)],{target:0});f.step();assert.deepEqual(f.requests,[['target',2]]);
 f.s.group[2].hp=3500;f.step();assert.deepEqual(f.requests.at(-1),['target',3]);
});
test('Native observers preserve original arguments and results, reject Aura of Hate and restore hooks',()=>{
 const me={objectId:1,curHp:100},tank={objectId:2},native=[],system=[];
 const combat={startServerSkill(...a){return a[2];},stopSkill(){return 42;}};
 const community={partyMembers:new Map([[2,tank]]),readSystemMessage(x){return x;}};
 const n={actors:{inWorld:true,userInfo:me,objects:new Map()},community,combat};
 const a=new Adapter(),original=combat.startServerSkill,reader=community.readSystemMessage;
 const clean=a.observeOwnSkills(n,e=>native.push(e)),undo=a.observeBurnResults(n,e=>system.push(e));
 assert.equal(combat.startServerSkill(tank,99,18,1,.5),18);assert.equal(native.length,0);
 assert.equal(combat.startServerSkill(tank,99,28,1,.5),28);assert.deepEqual(native,[{type:'aggro',casterId:2,targetId:99}]);
 const msg={id:1867,params:['0']};assert.equal(community.readSystemMessage(msg),msg);assert.deepEqual(system,[msg]);
 community.readSystemMessage({id:936});assert.equal(system.length,1);undo();clean();assert.equal(combat.startServerSkill,original);assert.equal(community.readSystemMessage,reader);
});
// v0.1.21: all new inputs are local test fixtures, no real game actions.
test('New Root whitelist: two Purify attempts then Cleanse; not Vitalize; excludes undead/ambiguous holds',()=>{
 const s=support(snapshot([person(1,5000),person(2,5000,5000,{effects:[effect(1201,'root')]})]),'purify','vitalize','cleanse');
 const e=new C.Effects();
 for(const t of [0,3001]){const a=policy(s,e,t);assert.equal(a.key,'purify');e.complete(a,t);}
 assert.equal(policy(s,e,6002).key,'cleanse');
 for(const id of [1042,5137,2234,3584,4515])assert.equal(C.classify({id,level:1}),null);
 assert.equal(C.classify({id:1201,level:1},{isDebuff:true}),'root');
});
test('Vitalize announces Poison/Bleed only for an actual cure, not a pure heal',()=>{
 for(const cat of ['poison','bleed']){
  const id=cat==='poison'?1168:96, s=support(snapshot([person(1,5000),person(2,4500,5000,{name:'Завхоз',effects:[effect(id,cat)]})],{inParty:true}),'vitalize');
  const f=fake(s),messages=[];let notify;
  f.a.observeOwnSkills=(_,fn)=>{notify=fn;return ()=>{};};
  f.a.sendPartyAlert=(_,msg)=>{if(msg.startsWith('===Снимаю '))messages.push(msg);return true;};
  f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['cast',1020]]);
  notify({type:'start',skill:1020,targetId:2,duration:600});f.step();f.step();
  assert.deepEqual(messages,[`===Снимаю ${cat.toUpperCase()} с Завхоз (VITALIZE)===`]);
 }
 const s=support(snapshot([person(1,5000),person(2,3900)],{inParty:true}),'vitalize');
 s.skills.major.ready=false;s.skills.restore.ready=false;
 const f=fake(s);let notify;const messages=[];
 f.a.observeOwnSkills=(_,fn)=>{notify=fn;return ()=>{};};f.a.sendPartyAlert=(_,m)=>{if(m.startsWith('===Снимаю'))messages.push(m);return true;};
 f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['cast',1020]]);
 notify({type:'start',skill:1020,targetId:2,duration:600});f.step();assert.deepEqual(messages,[]);
});
test('Local system damage 36: positive incoming only; Mana Burn observer shares and survives hook toggling',()=>{
 for(const burnFirst of [true,false]){
  const me={objectId:1,curHp:100},hits=[],burn=[];
  const proto={readSystemMessage(x){assert.equal(this,community);if(x==='error')throw Error('native');return x;}};
  const community=Object.assign(Object.create(proto),{partyMembers:new Map([[2,{objectId:2}]])});
  const combat={readAttackHit:x=>x},n={actors:{inWorld:true,userInfo:me,userId:1},community,combat};
  const a=new Adapter();let undo,h;
  if(burnFirst){undo=a.observeBurnResults(n,m=>burn.push(m));h=a.observeHits(n,id=>hits.push(id));}
  else {h=a.observeHits(n,id=>hits.push(id));undo=a.observeBurnResults(n,m=>burn.push(m));}
  const msg={id:36,params:['Necro','883']};assert.equal(community.readSystemMessage(msg),msg);
  for(const x of [{id:36,params:['Necro','0']},{id:36,params:['Necro','-1']},{id:36,params:['Necro','no']},{id:36,params:['Necro']},{id:36,params:['','1']},{id:159,params:['Necro','1']},{id:157,params:['Necro','1']},{id:110,params:['Bleed']},{id:92,params:['Bleed']},{id:35,params:['883']}])community.readSystemMessage(x);
  assert.deepEqual(hits,[1]);assert.throws(()=>community.readSystemMessage('error'),/native/);
  const mana={id:1867,params:['0']};community.readSystemMessage(mana);assert.deepEqual(burn,[mana]);
  combat.readAttackHit({targetObjectId:1,damage:100,isMiss:false});assert.deepEqual(hits,[1,1]);
  if(burnFirst){h();community.readSystemMessage(mana);community.readSystemMessage(msg);assert.equal(burn.length,2);assert.equal(hits.length,2);undo();}
  else{undo();community.readSystemMessage(mana);community.readSystemMessage(msg);assert.equal(burn.length,1);assert.equal(hits.length,3);h();}
  assert.equal(community.readSystemMessage,proto.readSystemMessage);assert(!Object.hasOwn(community,'readSystemMessage'));
 }
});
test('Direct physical and system alerts share a 10 s cooldown; Balance does not mask direct damage',()=>{
 const f=supportFake(followSnapshot(),{attackAlert:true});f.ctrl.start(false,false);
 f.ctrl.balanceUntil=20000;f.hit();f.hit();f.step();assert.equal(f.calls.filter(x=>x[0]==='chat').length,1);
 f.hit();f.step(100);assert.equal(f.calls.filter(x=>x[0]==='chat').length,1);
 f.step(10000);f.hit();f.step();assert.equal(f.calls.filter(x=>x[0]==='chat').length,2);
});
test('Poison/Bleed HP and CP loss: one shared alert; no repeat for effect presence or ordinary HP loss',()=>{
 for(const cat of ['poison','bleed']){
  const f=supportFake(followSnapshot(),{attackAlert:true});
  f.s.self.cp=100;f.s.self.maxCp=100;f.s.self.effects=[];
  f.ctrl.start(false,false);f.step();
  const count=()=>f.calls.filter(x=>x[0]==='chat').length;
  f.s.self.hp-=1;f.step();assert.equal(count(),0);
  f.s.self.effects=[effect(cat==='bleed'?96:1168,cat)];f.step();assert.equal(count(),0);
  f.s.self.cp-=1;f.step();assert.equal(count(),1);
  f.s.self.hp-=1;f.step();assert.equal(count(),1);
  f.step(10000);f.step();assert.equal(count(),1);
  f.s.self.hp-=1;f.step();assert.equal(count(),2);
  f.step(10000);f.s.self.effects=[];f.s.self.hp-=1;f.step();assert.equal(count(),2);
 }
});
test('DoT inference ignores Balance (own and observed party cast), max changes, teleport and unknown/gapped samples',()=>{
 const f=supportFake(followSnapshot(),{attackAlert:true});let native;
 f.a.observeOwnSkills=(_,fn)=>{native=fn;return ()=>{};};
 f.s.self.effects=[effect(96,'bleed')];f.s.self.cp=100;f.s.self.maxCp=100;
 f.ctrl.start(false,false);f.step();
 const count=()=>f.calls.filter(x=>x[0]==='chat').length;
 native({type:'balance',duration:800});f.s.self.hp-=1;f.step();assert.equal(count(),0);
 f.step(2300);f.step();f.s.self.hp-=1;f.s.self.maxHp-=1;f.step();assert.equal(count(),0);
 f.s.self.cp=50;f.s.self.maxCp=50;f.step();assert.equal(count(),0);
 f.ctrl.pending={phase:'casting',action:{key:'balance',affected:[1,2]},expectedEnd:1e6,until:1e6,baseline:new Map()};f.s.cast=500;f.s.self.hp-=1;f.step();assert.equal(count(),0);
 f.ctrl.pending=null;f.s.cast=0;f.s.follow.generation++;f.s.self.hp-=1;f.step();assert.equal(count(),0);
 f.s.self.effects=null;f.s.self.hp-=1;f.step();assert.equal(count(),0);
 f.s.self.effects=[effect(96,'bleed')];f.s.self.hp-=1;f.step();assert.equal(count(),0);
 f.s.self.hp-=1;f.step(5000);assert.equal(count(),0);
 f.s.self.hp-=1;f.step();assert.equal(count(),1);
});
test('Adapter reads current own actor HP for DoT without changing the existing healing snapshot',()=>{
 const f=liveFixture();f.me.curCp=80;f.me.maxCp=100;
 f.n.actors.objects.set(10,{objectId:10,isRemoved:false,curHp:4800,maxHp:5000});
 let s=f.adapter.capture();assert.deepEqual(s.damageVitals,{hp:4800,maxHp:5000,hpSource:'actor',cp:80,maxCp:100});
 assert.equal(s.self.hp,5000);
 f.n.actors.objects.get(10).isRemoved=true;assert.equal(f.adapter.capture().damageVitals.hp,5000);
});
test('Native Balance cast is recognized for party or self, not unrelated players',()=>{
 const me={objectId:1,curHp:100},tank={objectId:2},native=[];
 const n={actors:{inWorld:true,userInfo:me,objects:new Map()},community:{partyMembers:new Map([[2,tank]])},combat:{startServerSkill(...a){return a[2];},stopSkill(){}}};
 const a=new Adapter(),clean=a.observeOwnSkills(n,e=>native.push(e));
 n.combat.startServerSkill(tank,2,1335,1,.8);assert.deepEqual(native,[{type:'balance',duration:800}]);
 n.combat.startServerSkill({objectId:3},3,1335,1,.8);assert.equal(native.length,1);
 n.combat.startServerSkill(me,1,1335,1,.8);assert.equal(native[1].type,'balance');assert.equal(native[2].type,'start');clean();
});
// v0.1.22 — use the actual chat hook and controller with a local client fixture.
function noblesseFixture(){
 const f=liveFixture(),messages=[],native=[];
 f.member.curHp=5000;
 const row={member:f.member,arrEffects:[]};
 const sw={exL2wChannelText(m){native.push(m);return 'native result';}};
 const original=sw.exL2wChannelText;
 f.n.ui={chatSwitch:sw,partyWnd:{arrMembers:[row]},getStrings:()=>({skillInfos:{'1323:1':{mpConsume:69,range:400},'1064:1':{name:'Silence',isDebuff:true}}})};
 f.n.items.skills.set(1323,{level:1,isPassive:false});f.g.manGUI.knownSkills.set(1323,1);
 f.adapter.sendPartyAlert=(_,msg)=>{messages.push(msg);return true;};
 const message=(extra={})=>sw.exL2wChannelText({kind:4,channel:0,backlog:false,senderId:20,senderName:'untrusted',text:'НОБЛ',...extra});
 const notices=()=>messages.filter(m=>m.includes('NOBLESSE'));
 return {...f,row,sw,original,native,message,notices};
}
test('Noblesse exact Cyrillic party command; native return preserved; self and outsider ignored',()=>{
 const f=noblesseFixture();f.ctrl.start(false,false);
 for(const extra of [{text:'нобл'},{text:'NOBL'},{text:'НОБЛ '},{text:' НОБЛ'},{text:'дай НОБЛ'},{text:'НОБЛ!'},{kind:5},{channel:1},{backlog:true},{backlog:undefined},{senderId:10},{senderId:999},{senderId:'20'}])
   assert.equal(f.message(extra),'native result');
 assert.equal(f.ctrl.noblesseQueue.size,0);f.step();assert.deepEqual(f.requests,[]);
 assert.equal(f.message(),'native result');f.message();assert.equal(f.ctrl.noblesseQueue.size,1);
 f.target(0);f.step();assert.deepEqual(f.requests,[['target',20]]);f.step();assert.equal(f.requests.length,1);
 f.target(20);f.step();assert.deepEqual(f.requests,[['target',20],['cast',1323]]);
 assert.equal(f.native.length,15);f.ctrl.stop();assert.equal(f.sw.exL2wChannelText,f.original);
});
test('Noblesse waits for effect after completed cast, announces canonical nick exactly once, then allows fresh request after loss',()=>{
 const f=noblesseFixture();f.ctrl.start(false,false);f.message();f.step();
 f.g.manGUI.gauges.set(0,{startedAt:50,remaining:800});f.step();f.message();
 assert.deepEqual(f.notices(),[]);f.g.manGUI.gauges.clear();f.step(800);
 assert.deepEqual(f.notices(),[]);f.step();assert.deepEqual(f.requests,[['cast',1323]]);
 f.row.arrEffects=[{id:1323,level:1}];f.step();f.message();f.step();
 assert.deepEqual(f.notices(),['===Накладываю NOBLESSE BLESSING на Tank===','===Tank, у тебя уже есть NOBLESSE BLESSING===']);assert.equal(f.requests.length,1);
 f.row.arrEffects=[];f.message();f.step();assert.deepEqual(f.requests,[['cast',1323],['cast',1323]]);
});
test('Noblesse checks live distance, life, skill, cooldown, MP, ore and unknown effect',()=>{
 const f=noblesseFixture();f.ctrl.start(false,false);f.actor.position.x=401;f.message();f.step();assert.equal(f.requests.length,0);
 f.actor.position.x=400;f.n.items.inventory.get(1).count=4;f.step();assert.equal(f.requests.length,0);
 f.n.items.inventory.get(1).count=5;f.me.curMp=68;f.step();assert.equal(f.requests.length,0);
 f.me.curMp=69;f.g.manGUI.knownSkills.delete(1323);f.step();assert.equal(f.requests.length,0);
 f.g.manGUI.knownSkills.set(1323,1);f.g.manGUI.skillCoolTimes.set('1323:1',{endsAt:10000});f.step();assert.equal(f.requests.length,0);
 f.g.manGUI.skillCoolTimes.clear();f.row.arrEffects=null;f.step();assert.equal(f.requests.length,0);
 f.row.arrEffects=[{}];f.step();assert.equal(f.requests.length,0);
 f.row.arrEffects=[];f.actor.isRemoved=true;f.step();assert.equal(f.requests.length,0);
 f.actor.isRemoved=false;f.step();assert.deepEqual(f.requests,[['cast',1323]]);
});
test('Noblesse rejects dead or already buffed, drops requests on departure and expiry',()=>{
 const f=noblesseFixture();f.ctrl.start(false,false);f.member.curHp=0;f.message();assert.equal(f.ctrl.noblesseQueue.size,0);
 f.member.curHp=5000;f.row.arrEffects=[{id:1323}];f.message();assert.equal(f.ctrl.noblesseQueue.size,0);
 f.row.arrEffects=[];f.message();f.n.community.partyMembers.clear();f.step();assert.equal(f.ctrl.noblesseQueue.size,0);
 f.n.community.partyMembers.set(20,f.member);f.actor.position.x=1000;f.message();f.step(60000);
 assert.equal(f.ctrl.noblesseQueue.size,0);f.actor.position.x=100;f.step();assert.equal(f.requests.length,0);
});
test('Noblesse yields to healing even when heal unavailable, and to Cleanse',()=>{
 const f=noblesseFixture();f.ctrl.start(false,false);f.message();f.member.curHp=3500;f.step();assert.deepEqual(f.requests,[['cast',1401]]);
 const g=noblesseFixture();g.ctrl.start(false,false);g.message();g.member.curHp=3500;g.n.items.skills.delete(1401);g.step();assert.equal(g.requests.length,0);
 const h=noblesseFixture();h.n.items.skills.set(1409,{level:1});h.g.manGUI.knownSkills.set(1409,1);
 h.n.items.inventory.set(2,{itemId:8874,count:10});h.row.arrEffects=[{id:1064,level:1}];h.ctrl.start(false,false);h.message();h.step();assert.deepEqual(h.requests,[['cast',1409]]);
});
test('Live dinosaur Silence 5081 level 4 selects Cleanse, and unknown debuffs are diagnostic only',()=>{
 const f=noblesseFixture();f.n.items.skills.set(1409,{level:1});f.g.manGUI.knownSkills.set(1409,1);
 f.n.items.inventory.set(2,{itemId:8874,count:10});
 f.n.ui.getStrings=()=>({skillInfos:{'5081:4':{name:'Silence',isDebuff:true},'9999:1':{name:'Unknown curse',isDebuff:true},'1307:3':{name:'Prayer',isDebuff:false}}});
 f.row.arrEffects=[{id:5081,level:4,duration:20},{id:9999,level:1},{id:1307,level:3}];
 assert.deepEqual(f.adapter.capture().group[1].effects,[{id:5081,level:4,duration:20,category:'silence'}]);
 assert.equal(f.adapter.capture().group[1].unrecognizedDebuffs,undefined);
 assert.deepEqual(f.adapter.capture('',null,true).group[1].unrecognizedDebuffs,[{id:9999,level:1,name:'Unknown curse'}]);
 f.ctrl.journal=new (require('../client.js').Journal)(journalStore());f.ctrl.setConfig({...conf,diagnosticLog:true});
 f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['cast',1409]]);
 assert.deepEqual(f.ctrl.journal.export().events.find(e=>e.type==='state').group[1].unrecognizedDebuffs,[{id:9999,level:1,name:'Unknown curse'}]);
});
test('Noblesse selection is re-evaluated for sudden injury and no speculative cast',()=>{
 const f=noblesseFixture();f.target(0);f.ctrl.start(false,false);f.message();f.step();f.me.curHp=3500;f.step();
 assert.deepEqual(f.requests,[['target',20],['target',10]]);f.target(10);f.step();assert.deepEqual(f.requests,[['target',20],['target',10],['cast',1401]]);
});
test('Noblesse multiple unique requests, skips out-of-range head and protects in-flight request',()=>{
 const f=noblesseFixture();const other={...f.member,objectId:30,name:'Second'};
 f.n.community.partyMembers.set(30,other);f.n.actors.objects.set(30,{objectId:30,isRemoved:false,position:{x:200,y:0,z:0}});
 const row={member:other,arrEffects:[]};f.n.ui.partyWnd.arrMembers.push(row);
 f.actor.position.x=401;f.ctrl.start(false,false);f.message();f.message({senderId:30});f.message({senderId:30});
 f.step();assert.equal(f.ctrl.noblesseQueue.size,2);assert.deepEqual(f.requests,[['target',30]]);
 f.target(30);f.step();f.message({senderId:30});assert.deepEqual(f.requests,[['target',30],['cast',1323]]);
 f.g.manGUI.gauges.set(0,{startedAt:100,remaining:800});f.step();row.arrEffects=[{id:1323}];f.g.manGUI.gauges.clear();f.actor.position.x=100;f.step(800);
 assert.deepEqual(f.notices(),['===Накладываю NOBLESSE BLESSING на Second===']);assert.deepEqual(f.requests.at(-1),['target',20]);
});
test('Noblesse without effect confirmation does not announce or auto-repeat; disabled ignores Noblesse while chat selection hook remains; dry run never subscribes',()=>{
 const f=noblesseFixture();f.ctrl.start(false,false);f.message();f.step();
 f.g.manGUI.gauges.set(0,{startedAt:50,remaining:800});f.step();f.g.manGUI.gauges.clear();f.step(800);f.step(10001);
 assert.deepEqual(f.notices(),[]);assert.deepEqual(f.requests,[['cast',1323]]);assert.equal(f.ctrl.noblesseQueue.size,0);
 f.message();assert.equal(f.ctrl.noblesseQueue.size,1);f.ctrl.setConfig({...conf,skills:{...conf.skills,noblesse:false}});
 assert.notEqual(f.sw.exL2wChannelText,f.original);assert.equal(f.ctrl.noblesseQueue.size,0);f.message();f.step();assert.equal(f.requests.length,1);
 f.ctrl.stop();f.ctrl.setConfig(conf);f.ctrl.start(true,false);f.message();f.step();assert.equal(f.requests.length,1);assert.equal(f.sw.exL2wChannelText,f.original);
});
test('Noblesse interrupted or unacknowledged cast does not announce and cannot replay a stale request',()=>{
 const f=noblesseFixture();f.ctrl.start(false,false);f.message();f.step();f.step(10000);assert.equal(f.ctrl.noblesseQueue.size,0);
 f.row.arrEffects=[{id:1323}];f.step();assert.deepEqual(f.notices(),[]);assert.deepEqual(f.requests,[['cast',1323]]);
 const g=noblesseFixture();g.ctrl.start(false,false);g.message();g.step();g.g.manGUI.gauges.set(0,{startedAt:50,remaining:1000});g.step();
 g.g.manGUI.gauges.clear();g.step(100);assert.equal(g.ctrl.noblesseQueue.size,0);assert.deepEqual(g.notices(),[]);
});
test('Noblesse correlated native start, confirmation before completion and no false notice',()=>{
 const f=noblesseFixture();let native;
 f.adapter.observeOwnSkills=(_,fn)=>{native=fn;return ()=>{};};
 f.ctrl.start(false,false);f.message();f.step();native({type:'start',skill:1323,targetId:20,duration:800});
 f.row.arrEffects=[{id:1323,level:1}];f.step(100);assert.deepEqual(f.notices(),[]);
 f.step(700);assert.deepEqual(f.notices(),['===Накладываю NOBLESSE BLESSING на Tank===']);f.step();assert.equal(f.notices().length,1);
});
// 0.1.23 regressions: native consumption, late UI, cached dispatcher, and diagnostics.
test('Noblesse captures packet before native mutation (0.1.22 lost this request)',()=>{
 const f=noblesseFixture();
 f.sw.exL2wChannelText=m=>{m.text='';m.kind=0;delete m.senderId;return 'native result';};
 f.ctrl.start(false,false);assert.equal(f.message(),'native result');assert.equal(f.ctrl.noblesseQueue.size,1);
 f.step();assert.deepEqual(f.requests,[['cast',1323]]);
});
test('Noblesse fallback route sees party chat when native dispatcher cached original switch method',()=>{
 const f=noblesseFixture(),wnd={exL2wChannelText(m){return m.text;}};
 f.n.ui.channelChatWnd=wnd;
 f.sw.exL2wChannelText=m=>wnd.exL2wChannelText(m);
 const cached=f.sw.exL2wChannelText;
 f.ctrl.start(false,false);
 const packet={kind:4,channel:0,backlog:false,senderId:20,text:'НОБЛ'};
 assert.equal(cached(packet),'НОБЛ');assert.equal(f.ctrl.noblesseQueue.size,1);
 f.message();assert.equal(f.ctrl.noblesseQueue.size,1);
 f.step();assert.deepEqual(f.requests,[['cast',1323]]);
 f.ctrl.stop();assert.equal(wnd.exL2wChannelText(packet),'НОБЛ');
});
test('Noblesse subscribes after missing chat UI and restores replaced handlers without losing queued request',()=>{
 const f=noblesseFixture();delete f.n.ui.chatSwitch;
 f.ctrl.start(false,false);f.step();
 f.n.ui.chatSwitch=f.sw;f.step();f.message();
 assert.equal(f.ctrl.noblesseQueue.size,1);
 const replaced={exL2wChannelText(){return 'new';}},original=replaced.exL2wChannelText;
 f.n.ui.chatSwitch=replaced;
 f.step();assert.deepEqual(f.requests,[['cast',1323]]);
 assert.equal(f.sw.exL2wChannelText,f.original);
 assert.notEqual(replaced.exL2wChannelText,original);
 f.ctrl.stop();assert.equal(replaced.exL2wChannelText,original);
});
test('Noblesse does not accept a wrong channel or stale backlog through fallback, nor record ordinary chat text',()=>{
 const f=noblesseFixture(),wnd={exL2wChannelText(){return 42;}};
 f.n.ui.channelChatWnd=wnd;
 f.ctrl.journal=new (require('../client.js').Journal)(journalStore());
 f.ctrl.setConfig({...conf,diagnosticLog:true});f.ctrl.start(false,false);
 for(const extra of [{kind:5},{backlog:true},{channel:1},{text:'private ordinary message'}]){
   assert.equal(wnd.exL2wChannelText({kind:4,channel:0,backlog:false,senderId:20,text:'НОБЛ',...extra}),42);
 }
 assert.equal(f.ctrl.noblesseQueue.size,0);
 f.step();f.ctrl.stop();
 const events=f.ctrl.journal.export().events;
 assert.equal(events.filter(e=>e.type==='noblesse-receive'&&!e.valid).length,3);
 assert(!JSON.stringify(events).includes('private ordinary message'));
});
test('Noblesse journal records hook, exact command, rejects, queue blockers and confirmation',()=>{
 const f=noblesseFixture();
 f.ctrl.journal=new (require('../client.js').Journal)(journalStore());
 f.ctrl.setConfig({...conf,diagnosticLog:true});f.ctrl.start(false,false);
 f.message({senderId:999});f.actor.position.x=401;
 f.message();f.message();f.step(1000);
 f.actor.position.x=100;f.step(1000);
 f.g.manGUI.gauges.set(0,{startedAt:2000,remaining:800});f.step(100);
 f.g.manGUI.gauges.clear();f.step(800);
 f.row.arrEffects=[{id:1323}];f.step();f.ctrl.stop();
 const events=f.ctrl.journal.export().events;
 assert(events.some(e=>e.type==='noblesse-hook'&&e.paths.includes('chatSwitch')));
 assert(events.some(e=>e.type==='noblesse-receive'&&e.valid));
 assert(events.some(e=>e.type==='noblesse-reject'&&e.reason==='not-in-party'));
 assert(events.some(e=>e.type==='noblesse-reject'&&e.reason==='duplicate'));
 assert(events.some(e=>e.type==='state'&&e.noblesse.queue.some(q=>q.blockers.includes('distance-or-life'))));
 assert(events.some(e=>e.type==='noblesse-queue'&&e.phase==='casting'));
 assert(events.some(e=>e.type==='noblesse-queue'&&e.phase==='confirm'));
 assert(events.some(e=>e.type==='noblesse-queue'&&e.outcome==='effect-confirmed'));
 assert.deepEqual(f.notices(),['===Накладываю NOBLESSE BLESSING на Tank===']);
});
// 0.1.24 — acknowledge an existing confirmed buff once per actual request.
test('Noblesse already buffed: canonical nickname, no cast or queue even without resources or range',()=>{
 const f=noblesseFixture();f.row.arrEffects=[{id:1323}];f.actor.position.x=900;
 f.n.items.inventory.get(1).count=0;f.me.curMp=1;f.target(0);f.ctrl.start(false,false);
 f.message({time:100});f.step();
 assert.deepEqual(f.notices(),['===Tank, у тебя уже есть NOBLESSE BLESSING===']);
 assert.equal(f.ctrl.noblesseQueue.size,0);assert(!f.requests.some(r=>r[0]==='target'||r[0]==='cast'));
});
test('Noblesse nested dual hook copies and repeated timestamp get only one response; fresh requests remain independent',()=>{
 const f=noblesseFixture();f.row.arrEffects=[{id:1323}];
 const wnd={exL2wChannelText(m){return m.text;}};f.n.ui.channelChatWnd=wnd;
 f.sw.exL2wChannelText=m=>wnd.exL2wChannelText({...m});
 f.ctrl.journal=new (require('../client.js').Journal)(journalStore());
 f.ctrl.setConfig({...conf,diagnosticLog:true});f.ctrl.start(false,false);
 const packet={kind:4,channel:0,backlog:false,senderId:20,text:'НОБЛ',time:100};
 assert.equal(f.sw.exL2wChannelText(packet),'НОБЛ');wnd.exL2wChannelText({...packet});
 assert.equal(f.notices().length,1);f.message({time:101});
 assert.equal(f.notices().length,2);f.step();assert.deepEqual(f.requests,[]);
 f.ctrl.stop();assert(f.ctrl.journal.export().events.some(e=>e.type==='noblesse-duplicate-route'));
});
test('Noblesse nested untimed deliveries deduplicate within a dispatch, not across fresh requests',()=>{
 const f=noblesseFixture();f.row.arrEffects=[{id:1323}];
 const wnd={exL2wChannelText(m){return m.text;}};f.n.ui.channelChatWnd=wnd;
 f.sw.exL2wChannelText=m=>wnd.exL2wChannelText({...m});
 f.ctrl.start(false,false);f.message();assert.equal(f.notices().length,1);
 f.message();assert.equal(f.notices().length,2);
});
test('Noblesse equal timestamps from different party members are independent; invalid requests remain silent',()=>{
 const f=noblesseFixture();f.row.arrEffects=[{id:1323}];
 const other={...f.member,objectId:30,name:'Завхоз'};f.n.community.partyMembers.set(30,other);
 f.n.actors.objects.set(30,{objectId:30,isRemoved:false,position:{x:200,y:0,z:0}});
 f.n.ui.partyWnd.arrMembers.push({member:other,arrEffects:[{id:1323}]});
 f.ctrl.start(false,false);
 for(const extra of [{kind:5},{channel:1},{backlog:true},{text:'дай НОБЛ'},{text:'нобл'},{text:'NOBL'},{senderId:10},{senderId:999}])f.message({time:100,...extra});
 assert.deepEqual(f.notices(),[]);f.message({time:100});f.message({time:100,senderId:30});
 assert.deepEqual(f.notices(),['===Tank, у тебя уже есть NOBLESSE BLESSING===','===Завхоз, у тебя уже есть NOBLESSE BLESSING===']);
 f.ctrl.stop();f.message({time:101});assert.equal(f.notices().length,2);
});
test('Noblesse duplicate cache survives chat UI replacement and native exceptions reset dispatch',()=>{
 const f=noblesseFixture();f.row.arrEffects=[{id:1323}];
 f.sw.exL2wChannelText=m=>{if(m.fail)throw new Error('native fail');return 'ok';};
 f.ctrl.start(false,false);assert.throws(()=>f.message({time:100,fail:true}),/native fail/);
 assert.equal(f.notices().length,0);f.message({time:100});assert.equal(f.notices().length,1);
 const replaced={exL2wChannelText(){return 'new';}};f.n.ui.chatSwitch=replaced;f.step();
 const packet={kind:4,channel:0,backlog:false,senderId:20,text:'НОБЛ',time:100};
 assert.equal(replaced.exL2wChannelText(packet),'new');assert.equal(f.notices().length,1);
 replaced.exL2wChannelText({...packet,time:101});assert.equal(f.notices().length,2);
});
test('0.1.27 Mana Burn retries 650ms after expected cast end, late same-boss result is valid',()=>{
 const f=auxFake(raidGroup(),{boss,target:99},{manaBurn:true});
 f.aggro();f.step();f.begin(1398,99);f.step(800);
 assert.equal(f.requests.length,1);f.step(649);assert.equal(f.requests.length,1);
 f.step(1);assert.equal(f.requests.length,2);f.begin(1398,99);
 f.result(150);assert(!f.ctrl.raid.depleted);f.result(0);assert(f.ctrl.raid.depleted);
 f.step(800);assert.equal(f.requests.length,2);f.step(9199);assert.equal(f.requests.length,2);f.step(1);assert.equal(f.requests.length,3);
});
test('0.1.27 no result or malformed result never implies depleted; cross-boss quarantine',()=>{
 const f=auxFake(raidGroup(),{boss,target:99},{manaBurn:true});
 f.aggro();f.step();f.begin(1398,99);f.result('resisted');f.result('');f.result(-1);f.step(1450);
 assert.equal(f.requests.length,2);assert(!f.ctrl.raid.depleted);f.begin(1398,99);
 f.s.boss={...boss,id:100};f.aggro(2,100);f.step(800);assert.equal(f.requests.length,2);
 f.result(0);assert(!f.ctrl.raid.depleted);f.result(0);f.step();assert.deepEqual(f.requests.at(-1),['enemy',100]);
});
test('0.1.27 raid messages retry on failed send independently and succeed only once',()=>{
 const f=auxFake(raidGroup(),{boss,target:99},{manaBurn:true}),attempts=[],sent=[];
 f.a.sendPartyAlert=(_,msg)=>{if(!/Жгу ману|Мана сожжена/.test(msg))return true;attempts.push(msg);
  if(attempts.filter(x=>x===msg).length===1)return false;sent.push(msg);return true;};
 f.aggro();f.step();f.begin(1398,99);f.result(0);f.step(800);assert.deepEqual(sent,[]);
 f.step(999);assert.deepEqual(sent,[]);f.step(1);assert.deepEqual(sent,['===Жгу ману===']);
 f.step(1000);f.step(1000);assert.deepEqual(sent,['===Жгу ману===','===Мана сожжена===']);
});
test('0.1.27 Silence after cooldown skips unreachable player, even if accessible patient HP is settling',()=>{
 const s=support(snapshot([person(1,5000),person(2,3600,5000,{distance:601,effects:[effect(1064,'silence')]}),person(3,4000,5000,{effects:[effect(5081,'silence')]}),person(4,4500,5000,{effects:[effect(1064,'silence')]})]),'cleanse');
 const f=fake(s);f.ctrl.start(false,false);s.skills.cleanse.ready=false;f.ctrl.effects.update(s.group);
 assert.notEqual(f.ctrl.choose(s,0)?.key,'cleanse');s.skills.cleanse.ready=true;
 f.ctrl.settling.set(3,{hp:4000,until:500,minChange:50});
 const first=f.ctrl.choose(s,1);assert.equal(first.key,'cleanse');assert.equal(first.targetId,3);
 f.ctrl.effects.complete(first,1);s.skills.cleanse.ready=false;assert.notEqual(f.ctrl.choose(s,4000)?.key,'cleanse');
 s.skills.cleanse.ready=true;assert.equal(f.ctrl.choose(s,4001).targetId,4);
 s.group[3].effects=[];f.ctrl.effects.update(s.group);assert.equal(f.ctrl.choose(s,4002).targetId,3);
 s.group[1].distance=100;assert.equal(f.ctrl.choose(s,4003).targetId,2);
});
test('0.1.27 stale ordinary target selection yields to available Silence on another member',()=>{
 const s=snapshot([person(1,5000),person(2,3500),person(3,5000)],{target:0});const f=fake(s);f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['target',2]]);
 s.group[2].effects=[effect(5081,'silence')];s.skills.cleanse.ready=true;f.step();assert.deepEqual(f.requests.at(-1),['target',3]);s.target=3;f.step();assert.deepEqual(f.requests.at(-1),['cast',1409]);
});
test('0.1.27 Major guard never delays emergency Battle Heal after a completed Major',()=>{
 const f=fake(snapshot([person(1,5000),person(2,3600)]));f.ctrl.start(false,false);f.step();
 f.s.cast=800;f.s.castStart=100;f.step();f.s.cast=0;f.s.group[1].hp=1900;f.step();
 assert.deepEqual(f.requests,[['cast',1401],['cast',1218]]);
});
test('0.1.27 journal stores lossless state deltas, old chunks and full quota fallback',()=>{
 const {Journal}=require('../client.js'),st=journalStore(),j=new Journal(st);j.start(conf,1,false,false);
 for(let i=0;i<145;i++)j.add('state',{i,group:[{id:2,hp:5000-i,optional:i%2?null:undefined}],skills:{major:{ready:true,range:600}},stable:'x'.repeat(800)});
 j.end('off');const original=j.export(),reloaded=new Journal(st).export();assert.deepEqual(reloaded.events,original.events);
 const chars=[...st.m].reduce((n,[k,v])=>n+k.length+v.length,0);assert(chars<JSON.stringify(original.events).length/2);
 const limited=journalStore(3000),k=new Journal(limited);k.start(conf,1,false,false);k.add('long',{body:'x'.repeat(8000)});k.end('off');
 assert.equal(k.export().storageErrorReason,'quota');const old=k.id;k.start(conf,1,false,false);assert.equal(k.export(old).events[1].body.length,8000);assert.equal(k.export(old).storageError,true);
});
test('0.1.27 reinstalls replaced system reader without losing an outstanding Mana Burn result',()=>{
 const f=auxFake(raidGroup(),{boss,target:99},{manaBurn:true});
 let active=true,receive,attachments=0;
 f.a.observeBurnResults=(_,fn)=>{attachments++;receive=fn;const undo=()=>{};undo.active=()=>active;return undo;};
 f.ctrl.syncBurnHook();f.aggro();f.step();f.begin(1398,99);active=false;f.step(1000);
 assert.equal(attachments,2);assert(f.ctrl.burnTicket);receive({id:1867,params:[0]});assert(f.ctrl.raid.depleted);
});
test('0.1.27 Mana Burn notification survives target change before regular step',()=>{
 const f=auxFake(raidGroup(),{boss,target:99},{manaBurn:true});f.aggro();f.step();f.begin(1398,99);f.result(0);
 f.s.boss={...boss,id:100};f.aggro(2,100);assert(!f.messages.includes('===Жгу ману==='));
 f.step(900);assert.equal(f.messages.filter(x=>x==='===Жгу ману===').length,1);assert.equal(f.messages.filter(x=>x==='===Мана сожжена===').length,1);
});
// v0.1.30: only exact Zaken may receive Might of Heaven, never automatic Mana Burn.
const zaken={id:99,npcId:29022,distance:250,name:'Zaken'};
test('Zaken: default-off Might; Mana Burn excluded even if Might is off or unavailable',()=>{
 assert.equal(C.config({skills:{manaBurn:true}}).skills.mightOfHeaven,false);
 for(const state of ['off','unknown','cooldown','mp','range']){
  const f=auxFake(raidGroup(),{boss:{...zaken},target:99},{manaBurn:true,mightOfHeaven:state!=='off'});
  if(state==='unknown')f.s.skills.mightOfHeaven.level=0;
  if(state==='cooldown')f.s.skills.mightOfHeaven.ready=false;
  if(state==='mp'){f.s.skills.manaBurn.mp=1;f.s.self.mp=68;f.s.potions=0;}
  if(state==='range')f.s.boss.distance=401;
  f.aggro();f.step();assert.deepEqual(f.requests,[],state);
  assert.deepEqual(f.ctrl.burnBlockers(f.s,f.now(),null),['zaken-excluded']);
 }
});
test('Zaken: enemy selection, confirmation and repeated native casts without overlap or mana notices',()=>{
 const f=auxFake(raidGroup(),{boss:{...zaken},target:2},{mightOfHeaven:true,manaBurn:true});
 f.aggro(3);f.step();assert.deepEqual(f.requests,[]);
 f.aggro();f.step();assert.deepEqual(f.requests,[['enemy',99]]);
 f.step(200);assert.equal(f.requests.length,1);
 f.s.target=99;f.step();assert.deepEqual(f.requests.at(-1),['cast',1028]);
 f.begin(1028,99,550);f.step(100);assert.equal(f.requests.length,2);
 f.aggro();f.step(449);assert.equal(f.requests.length,2);
 f.step(1);assert.deepEqual(f.requests,[['enemy',99],['cast',1028],['cast',1028]]);
 assert(!f.messages.some(x=>/Жгу ману|Мана сожжена/.test(x)));
 assert(!f.ctrl.raid.depleted);
});
test('Zaken: celestial is first when ready, Might works independently with no burn result hook',()=>{
 const f=auxFake(raidGroup(),{boss:{...zaken},target:2},{celestial:true,mightOfHeaven:true});
 f.ctrl.detachBurnHook();
 f.aggro();f.step();assert.deepEqual(f.requests,[['cast',1418]]);
 f.begin(1418,2);f.s.group[1].celestial=true;f.s.skills.celestial.ready=false;
 f.step(850);assert.deepEqual(f.requests.at(-1),['enemy',99]);
 f.s.target=99;f.step();assert.deepEqual(f.requests.at(-1),['cast',1028]);
});
test('Zaken: no tank leader combat triggers Might, ordinary bosses retain Mana Burn, adds never get Might',()=>{
 const f=auxFake(raidGroup(),{boss:{...zaken},tankRoster:noTank(),target:99},{mightOfHeaven:true});
 f.event({type:'leader-action',casterId:2,targetId:99});f.step();assert.deepEqual(f.requests,[['cast',1028]]);
 for(const npcId of [25001,22215,29001,25259,25484]){
  const g=auxFake(raidGroup(),{boss:{...boss,npcId},target:99},{mightOfHeaven:true,manaBurn:true});
  g.aggro();g.step();assert.deepEqual(g.requests,[['cast',1398]]);
 }
});
test('Zaken: ordinary healing and Cleanse take precedence over attack during target selection',()=>{
 const f=auxFake(raidGroup(),{boss:{...zaken},target:2},{mightOfHeaven:true,manaBurn:true});
 f.aggro();f.step();assert.deepEqual(f.requests,[['enemy',99]]);
 f.s.group[1].hp=1700;f.step();assert.deepEqual(f.requests.at(-1),['cast',1218]);
 const g=auxFake(raidGroup(),{boss:{...zaken},target:99},{mightOfHeaven:true});
 g.s.skills.cleanse.ready=true;g.s.group[1].effects=[{id:1064,level:8,category:'silence',duration:20}];
 g.aggro();g.step();assert.deepEqual(g.requests,[['target',2]]);
 g.s.target=2;g.step();assert.deepEqual(g.requests.at(-1),['cast',1409]);
});
test('Zaken: range and MP from current skill, invalidated target on switch, no stale attack',()=>{
 const f=auxFake(raidGroup(),{boss:{...zaken,distance:450},target:99},{mightOfHeaven:true,manaBurn:true});
 f.s.skills.mightOfHeaven.range=450;f.s.skills.mightOfHeaven.mp=88;f.s.self.mp=87;f.s.potions=0;
 f.aggro();f.step();assert.deepEqual(f.requests,[]);
 f.s.self.mp=88;f.step();assert.deepEqual(f.requests,[['cast',1028]]);
 const g=auxFake(raidGroup(),{boss:{...zaken},target:2},{mightOfHeaven:true,manaBurn:true});
 g.aggro();g.step();g.s.boss={...boss,id:100};g.aggro(2,100);g.s.target=99;g.step();
 assert.deepEqual(g.requests,[['enemy',99],['enemy',100]]);
 g.s.target=100;g.step();assert.deepEqual(g.requests.at(-1),['cast',1398]);
 const h=auxFake(raidGroup(),{boss:{...zaken},target:2},{mightOfHeaven:true,manaBurn:true});
 h.aggro();h.step();h.s.boss=null;h.s.target=99;h.step();assert.deepEqual(h.requests,[['enemy',99]]);
});
test('Zaken: manually cast Mana Burn does not trigger automated burn notices; previous boss can switch to Zaken with Might disabled',()=>{
 const f=auxFake(raidGroup(),{boss:{...zaken},target:99},{mightOfHeaven:true,manaBurn:true});
 f.aggro();f.begin(1398,99);f.result(0);assert(!f.ctrl.raid.started&&!f.ctrl.raid.depleted);
 f.step();assert(!f.messages.some(x=>/Жгу ману|Мана сожжена/.test(x)));
 const g=auxFake(raidGroup(),{boss,target:99},{manaBurn:true});
 g.aggro();g.s.boss={...zaken,id:100};g.aggro(2,100);g.step();assert.deepEqual(g.requests,[]);
 assert.equal(g.ctrl.raid.npcId,29022);
});
test('Zaken: real adapter reads skill level, MP, range, cooldown and dispatches native selection/cast to exact NPC',()=>{
 const f=liveFixture(),n=f.n,u=f.g.manGUI;
 f.member.curHp=5000;f.member.classId=99;
 const row={member:f.member,arrEffects:[]},infos={'1028:19':{name:'Might of Heaven',mpConsume:69,range:400}};
 n.ui={getStrings:()=>({skillInfos:infos,npcTitles:{25259:'Raid Boss'}}),partyWnd:{arrMembers:[row],rows:new Map([[row,{classTexture:'L2UI_CH3.PartyWnd.party_styleicon3_3'}]])}};
 n.items.skills.set(1028,{id:1028,level:19,isPassive:false});u.knownSkills.set(1028,19);
 const enemy={objectId:99,npcId:29022,name:'Zaken',position:{x:400,y:0,z:0},isRemoved:false,isAttackable:true,isDead:false};
 n.actors.objects.set(99,enemy);
 n.deps={render:{player:{position:{x:0,y:0,z:0}}}};
 n.session={game:{action:(id,pos,shift)=>{assert.equal(shift,false);f.requests.push(['enemy',id]);}}};
 n.combat.startServerSkill=()=>{};n.combat.stopSkill=()=>{};
 let s=f.adapter.capture('',99);assert.equal(s.boss.npcId,29022);assert.equal(s.boss.distance,400);assert.equal(s.skills.mightOfHeaven.level,19);
 assert.equal(s.skills.mightOfHeaven.mp,69);assert.equal(s.skills.mightOfHeaven.range,400);
 u.skillCoolTimes.set('1028:19',{endsAt:5000,startedAt:0});assert(!f.adapter.capture('',99).skills.mightOfHeaven.ready);
 u.skillCoolTimes.clear();f.ctrl.setConfig({...conf,skills:{...conf.skills,mightOfHeaven:true,manaBurn:true}});
 assert(f.ctrl.start(false,false));n.combat.startServerSkill(f.actor,99,28,49,.573);f.step();assert.deepEqual(f.requests,[['enemy',99]]);
 f.target(99);f.step();assert.deepEqual(f.requests.at(-1),['cast',1028]);
 n.combat.startServerSkill({objectId:10},99,1028,19,.55);enemy.isDead=true;f.step(550);
 assert.equal(f.adapter.capture('',99).boss,null);assert.equal(f.requests.length,2);
});
test('Zaken: resurrection and Prayer retain priority; disabled attack creates no new request',()=>{
 const f=auxFake([...raidGroup(),corpse(3)],{boss:{...zaken},target:3},{mightOfHeaven:true});
 f.aggro();f.step();assert.deepEqual(f.requests,[['cast',1016]]);
 const g=auxFake(raidGroup(),{boss:{...zaken},target:99},{mightOfHeaven:true});
 g.s.skills.prayer.ready=true;g.ctrl.prayerDue=0;g.aggro();g.step();assert.deepEqual(g.requests,[['cast',1307]]);
 const h=auxFake(raidGroup(),{boss:{...zaken},target:2},{mightOfHeaven:true,manaBurn:true});
 h.aggro();h.step();h.ctrl.setConfig({...h.ctrl.settings,skills:{...h.ctrl.settings.skills,mightOfHeaven:false}});
 h.s.target=99;h.step();assert.deepEqual(h.requests,[['enemy',99]]);
});
// v0.1.31 — actual party chat hook, deterministic mock clock.
function voteFixture(){
 const f=noblesseFixture(),other={...f.member,objectId:30,name:'Second',classId:90};
 f.member.classId=99;
 const row2={member:other,arrEffects:[]};
 f.n.community.partyMembers.set(30,other);f.n.community.partyLeaderId=20;
 f.n.ui.partyWnd.arrMembers.push(row2);
 f.n.ui.partyWnd.rows=new Map([[f.row,{classTexture:tankTexture}],[row2,{classTexture:tankTexture}]]);
 f.n.actors.objects.set(30,{objectId:30,isRemoved:false,position:{x:200,y:0,z:0}});
 const log=[];f.adapter.sendPartyAlert=(_,msg)=>{if(!msg.startsWith('===Бот '))log.push(msg);return true;};
 const number=(text='2',extra={})=>f.message({text,...extra});
 return {...f,other,row2,log,number};
}
test('Tank chat: exact three messages 2 seconds apart; leader only, confirmation delayed, nickname populated',()=>{
 const f=voteFixture();f.ctrl.start(false,false);f.step();
 assert.deepEqual(f.log,['===Обнаружено несколько танков===']);f.number();assert.equal(f.ctrl.tankName,'');
 f.step(1999);assert.equal(f.log.length,1);f.step(1);assert.equal(f.log[1],'1. Tank | 2. Second');
 f.step(1999);assert.equal(f.log.length,2);f.step(1);assert.equal(f.log[2],'===Кого назначить основным танком? Введите номер===');
 for(const [text,extra] of [['2',{senderId:30}],['2',{kind:5}],['2',{backlog:true}],['2',{channel:1}],[' 2',{}],['2 ',{}],['02',{}],['3',{}],['0',{}],['2!',{}]])f.number(text,extra);
 assert.equal(f.ctrl.tankName,'');
 assert.equal(f.number('2'),'native result');assert.equal(f.ctrl.tankName,'Second');
 f.number('1');assert.equal(f.ctrl.tankName,'Second');f.step(1999);assert.equal(f.log.length,3);f.step(1);
 assert.equal(f.log[3],'===Основной танк: Second===');f.step(60000);assert.equal(f.log.length,4);
 f.ctrl.stop();assert.equal(f.ctrl.tankName,'');assert.equal(f.sw.exL2wChannelText,f.original);
});
test('Tank chat: changing leader or roster cancels stale numbers and restarts spaced prompt; manual valid entry cancels queue',()=>{
 const f=voteFixture();f.ctrl.start(false,false);f.step();f.step(2000);f.step(2000);
 f.n.community.partyLeaderId=30;f.number('2',{senderId:30});assert.equal(f.ctrl.tankName,'');
 f.step(1999);assert.equal(f.log.length,3);f.step(1);assert.equal(f.log[3],'===Обнаружено несколько танков===');
 f.n.community.partyMembers.delete(30);f.step(100);assert.equal(f.log.at(-1),'===Танк определен: Tank===');
 f.n.community.partyLeaderId=20;f.n.community.partyMembers.set(30,f.other);f.step(2000);
 f.ctrl.setTankName('Second');f.step();const count=f.log.length;f.step(10000);assert.equal(f.log.length,count);
 assert.equal(f.ctrl.tankName,'Second');f.ctrl.stop();f.step(10000);assert.equal(f.log.length,count);
});
test('Tank chat: roster ordering stays stable, selection works without Noblesse and does not delay healing',()=>{
 const f=voteFixture();f.ctrl.setConfig({...conf,skills:{...conf.skills,noblesse:false}});
 f.member.curHp=3500;f.ctrl.start(false,false);f.step();
 assert.deepEqual(f.requests,[['cast',1401]]);
 f.n.ui.partyWnd.arrMembers.reverse();f.step(2000);f.step(2000);
 assert.equal(f.log[1],'1. Tank | 2. Second');
 f.number('1');assert.equal(f.ctrl.tankName,'Tank');
 f.message();assert.equal(f.ctrl.noblesseQueue.size,0);
});
test('Tank chat: long lists split without truncating names and stop cancels remaining messages',()=>{
 const f=voteFixture();f.member.name='A'.repeat(60);f.other.name='Б'.repeat(60);
 f.ctrl.start(false,false);f.step();f.step(2000);assert.equal(f.log[1],'1. '+f.member.name);
 f.step(2000);assert.equal(f.log[2],'2. '+f.other.name);
 f.ctrl.stop();f.step(2000);assert.equal(f.log.length,3);
});
test('Tank chat: old choice rejected immediately on changed membership or incomplete roles',()=>{
 const f=voteFixture();f.ctrl.start(false,false);f.step();f.step(2000);f.step(2000);
 const extra={...f.member,objectId:40,name:'Third',classId:99};
 f.n.community.partyMembers.set(40,extra);f.number('2');assert.equal(f.ctrl.tankName,'');
 f.step();f.n.community.partyMembers.delete(40);f.step(2000);assert.equal(f.log.at(-1),'===Обнаружено несколько танков===');
 f.step(2000);f.step(2000);f.n.ui.partyWnd.rows.delete(f.row2);f.number('2');assert.equal(f.ctrl.tankName,'');
});
// v0.1.32: replay critical states and exercise bounded correlation.
test('Restore diagnostics reproduce Mos group priority and Dan unsafe forecast; safe tank receives Restore',()=>{
 const c=C.config({...conf,restoreDeficit:35,restoreDeficitMax:35});
 const tank=person(2,8619,14626,{lossRate:707.26}),dan=person(3,3500,5668);
 const s=snapshot([person(1,4820,4820),tank,dan]);s.skills.restore.time=2282.54;
 assert.equal(decide(s,new Set(),c).key,'group');
 s.group.pop();assert.equal(decide(s,new Set(),c).key,'restore');
 tank.distance=500;s.skills.restore.range=400;assert.equal(decide(s,new Set(),c).key,'major');
 const d=snapshot([person(1,4820,4820),person(3,2737,5668,{lossRate:424.77})]);d.skills.restore.time=2282.54;
 assert(C.restorePlan(d,d.group[1],c,false).blockers.includes('forecast'));
 assert.equal(decide(d,new Set(),c).key,'major');
 const f=fake(d,c);f.ctrl.start(false,false);f.ctrl.refreshActive(d);
 const diag=f.ctrl.restoreDiagnostic(d,f.ctrl.choose(d,0));assert(diag[0].blockers.includes('forecast'));assert(diag[0].blockers.includes('priority:major'));
});
test('Native status update wakes HP without party redraw, handles replaced self and restores methods',()=>{
 const seen=[],party={objectId:2,curHp:100,maxHp:100,curMp:100};
 const actors={userInfo:{objectId:1,curHp:100},onUserInfo(next){this.userInfo=next;return 7;}};
 const community={partyMembers:new Map([[2,party]]),onStatusUpdate(hp){party.curHp=hp;return 42;}};
 const a=new Adapter(),original=community.onStatusUpdate,origUser=actors.onUserInfo;
 const cleanup=a.observeState({actors,community},e=>seen.push(e.type));
 assert.equal(community.onStatusUpdate(80),42);community.onStatusUpdate(80);
 assert.equal(actors.onUserInfo({objectId:1,curHp:70}),7);
 assert.deepEqual(seen,['hp','hp']);cleanup();
 assert.equal(community.onStatusUpdate,original);assert.equal(actors.onUserInfo,origUser);community.onStatusUpdate(60);assert.equal(seen.length,2);
});
test('Health wake coalesces burst, synchronous reentrant tick cannot double cast; stale callback after stop ignored',()=>{
 const f=fake(snapshot()),queue=[],original=globalThis.queueMicrotask;let notify;
 f.a.observeState=(_,fn)=>{notify=fn;return ()=>{};};
 globalThis.queueMicrotask=fn=>queue.push(fn);
 try{
  f.ctrl.start(false,false);f.ctrl.autoTimer=true;
  f.s.group[1].hp=3600;
  f.a.cast=(_,id)=>{f.requests.push(['cast',id]);f.ctrl.tick('reentrant');};
  notify({type:'hp'});notify({type:'hp'});assert.equal(queue.length,1);queue.shift()();
  assert.deepEqual(f.requests,[['cast',1401]]);assert.equal(f.ctrl.wakeSource,'hp');
  notify({type:'hp'});assert.equal(queue.length,1);queue.shift()();assert.equal(f.requests.length,1);
  f.ctrl.queueWake();f.ctrl.autoTimer=false;f.ctrl.stop();queue.shift()();assert.equal(f.requests.length,1);
 }finally{globalThis.queueMicrotask=original;f.ctrl.stop();}
});
test('Unreachable injury does not block boss Mana Burn; reachable injury still preempts it',()=>{
 const f=auxFake([...raidGroup(),person(3,1000,5000,{distance:null})],{boss,target:99},{manaBurn:true});
 f.aggro();f.step();assert.deepEqual(f.requests,[['cast',1398]]);
 f.begin(1398,99);f.result(100);f.s.group[2].distance=100;f.step(900);
 assert.deepEqual(f.requests.at(-1),['cast',1335]);assert.equal(f.ctrl.pending.action.type,'heal');
});
test('Mana Burn missing replies have independent expiry and bounded queue under sustained retries',()=>{
 const f=auxFake(raidGroup(),{boss,target:99},{manaBurn:true});
 f.ctrl.journal=new (require('../client.js').Journal)(journalStore());f.ctrl.journal.start(conf,1,false,false);
 f.aggro();f.step();f.begin(1398,99);
 for(let i=0;i<20;i++){f.step(1450);f.begin(1398,99);assert(f.ctrl.burnTicket.length<=3);}
 assert(!f.ctrl.raid.depleted);
 const events=f.ctrl.journal.export().events;
 const expired=events.filter(e=>e.type==='mana-burn-result-expired');
 assert(expired.length>=16);assert.equal(new Set(expired.map(e=>e.castId)).size,expired.length);
 f.result(0);assert(f.ctrl.raid.depleted);
 const result=f.ctrl.journal.export().events.filter(e=>e.type==='mana-burn-result').at(-1);
 assert.equal(result.correlation,'same-target-window');assert.equal(result.late,null);
});
test('Journal persists incrementally after actions, maintains exact state deltas and measures delayed tick',()=>{
 const f=fake(snapshot([person(1,5000),person(2,3500)]),{...conf,diagnosticLog:true}),st=journalStore();
 const {Journal}=require('../client.js');f.ctrl.journal=new Journal(st);f.ctrl.start(false,false);
 f.a.cast=(_,id)=>{assert(f.ctrl.journal.flushDue);assert(!new Journal(st).export().events.some(e=>e.type==='state'));f.requests.push(['cast',id]);};
 f.step();assert(new Journal(st).export().events.some(e=>e.type==='cast-request'));
 f.step(5000);const data=f.ctrl.journal.export();assert(data.events.some(e=>e.type==='tick-delay'&&e.gapMs===5000&&e.previousFlushMs>=0));
 f.ctrl.stop();assert.deepEqual(new Journal(st).export().events,f.ctrl.journal.export().events);
 const j=new Journal(journalStore());j.start(conf,1,false,false);
 for(let i=0;i<150;i++){j.add('state',{i,group:[{id:2,hp:5000-i}],stable:'a'.repeat(800)});j.flush();}
 j.end('off');assert.deepEqual(new Journal(j.store).export().events,j.export().events);
});
// v0.1.33: keep excluded member in the roster for non-heal support.
test('Excluded name cannot activate emergency, group, balance, restore or normal healing',()=>{
 const x=person(2,100,5000,{name:'4ErEBAPA'}),s=snapshot([person(1,5000),x]);
 s.self.mp=500;assert.deepEqual([...C.updateActive(s.group,new Set([2]),conf)],[]);
 assert.deepEqual([...C.updateEmergency(s.group,new Set([2]),conf,new Set([2]))],[]);
 assert.equal(C.choose(s,new Set([2]),conf),null);
 s.self.mp=4000;s.group.push(person(3,3500));assert.equal(decide(s).targetId,3);
 s.group.push(person(4,3500));const a=decide(s);assert.equal(a.key,'group');assert(!a.affected.includes(2));
 x.name='4erebapa';assert(!C.healEligible(x));x.name='4ErEBAPA2';assert(C.healEligible(x));
});
test('Excluded name still receives critical Silence cure without HP stabilization',()=>{
 const x=person(2,50,5000,{name:'4ErEBAPA',effects:[{id:1064,level:8,category:'silence'}]});
 const s=snapshot([person(1,5000),x]);s.skills.cleanse.ready=true;s.skills.vitalize.ready=true;
 const e=new C.Effects();e.update(s.group);assert(!e.stabilize.has(2));
 const a=C.chooseAction(s,new Set([2]),conf,new Set(),new Set(),e,0,Infinity);
 assert.equal(a.key,'cleanse');assert.equal(a.targetId,2);
 x.effects=[{id:1168,level:6,category:'poison'}];e.update(s.group);
 const v=C.chooseAction(s,new Set(),conf,new Set(),new Set(),e,0,Infinity);
 assert.equal(v.key,'vitalize');assert.equal(v.type,'support');assert.deepEqual(v.affected,[]);
});
test('Excluded member can be resurrected and does not block other resurrection while wounded',()=>{
 const x=person(2,0,5000,{name:'4ErEBAPA',dead:true,corpse:true});
 const s=snapshot([person(1,5000),x]),f=fake(s);
 f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['cast',1016]]);
 const y=person(3,0,5000,{dead:true,corpse:true});
 const f2=fake(snapshot([person(1,5000),person(2,100,5000,{name:'4ErEBAPA'}),y],{target:3}));
 f2.ctrl.start(false,false);f2.step();assert.deepEqual(f2.requests,[['cast',1016]]);
});
test('Anakazel all six NPC IDs recognized with special title; minions, removed/dead/nonattackable rejected',()=>{
 const {bossInfo}=require('../client.js'),f=liveFixture();
 f.n.ui={getStrings:()=>({npcTitles:{25338:"Invaders' Leader",25339:'Raid Fighter',25001:' Рейдовый босс '}})};
 const actor={objectId:99,npcId:25333,name:'Anakazel',isDead:false,isRemoved:false,isAttackable:true,position:{x:200,y:0,z:0}};
 f.n.actors.objects.set(99,actor);
 for(let id=25333;id<=25338;id++){actor.npcId=id;const s=f.adapter.capture('',99,true);assert.equal(s.boss.npcId,id);assert(s.bossDiagnostic.valid);}
 actor.npcId=25339;let s=f.adapter.capture('',99,true);assert.equal(s.boss,null);assert(s.bossDiagnostic.reasons.includes('not-classified'));
 actor.npcId=25338;for(const key of ['isDead','isRemoved','isAttackable']){actor[key]=!actor[key];assert.equal(f.adapter.capture('',99,true).boss,null);actor[key]=!actor[key];}
 actor.npcId=25001;assert(f.adapter.capture('',99,true).boss);
 assert(bossInfo(null,{}).reasons.includes('actor-missing'));
});
test('Anakazel shield then Mana Burn through normal raid priority, zero keeps maintenance interval',()=>{
 const f=auxFake(raidGroup(),{boss:{...boss,npcId:25338,name:'Anakazel'},target:2},{celestial:true,manaBurn:true});
 f.aggro();f.step();assert.deepEqual(f.requests,[['cast',1418]]);
 f.begin(1418,2);f.s.group[1].celestial=true;f.step(850);assert.deepEqual(f.requests.at(-1),['enemy',99]);
 f.s.target=99;f.step();assert.deepEqual(f.requests.at(-1),['cast',1398]);
 f.begin(1398,99);f.result(0);assert(f.ctrl.raid.depleted);
 f.step(900);assert.equal(f.requests.filter(x=>x[0]==='cast'&&x[1]===1398).length,1);
});
test('HP and rejected aggro wakes recover pending without background poll; active gauge never duplicates',()=>{
 const f=fake(snapshot([person(1,5000),person(2,1700)]),conf),queue=[],orig=globalThis.queueMicrotask;let state,native;
 f.a.observeState=(_,fn)=>{state=fn;return ()=>{};};f.a.observeOwnSkills=(_,fn)=>{native=fn;return ()=>{};};
 globalThis.queueMicrotask=fn=>queue.push(fn);
 try{
  f.ctrl.start(false,false);f.ctrl.autoTimer=true;f.step();
  native({type:'start',skill:1218,targetId:2,duration:600});queue.shift()();
  f.s.nativeBusy=true;f.s.cast=600;f.s.castStart=100;f.advance(60000);state({type:'hp'});queue.shift()();assert.equal(f.requests.length,1);assert(f.ctrl.pending);
  f.s.cast=0;f.s.nativeBusy=true;f.s.nativeIdle=false;f.s.group[1].hp=3000;
  native({type:'aggro',casterId:2,targetId:99});assert.equal(queue.length,1);queue.shift()();
  assert.equal(f.requests.length,2);assert.equal(f.ctrl.wakeSource,'combat');
 }finally{f.ctrl.autoTimer=false;f.ctrl.stop();globalThis.queueMicrotask=orig;}
});
test('Stale native skill flag with zero gauge cannot block initial or next heal',()=>{
 const f=liveFixture(),self={objectId:10,isRemoved:false,skill:{id:1401},pendingSkill:null};
 f.n.actors.objects.set(10,self);assert.equal(f.adapter.capture().nativeBusy,true);assert.equal(f.adapter.capture().cast,0);
 f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['cast',1401]]);
 f.ctrl.stop();
 const q=fastCastFixture(1700);q.emit({type:'start',skill:1218,targetId:2,duration:600});
 q.s.nativeBusy=true;q.s.nativeIdle=false;q.step(50);assert.equal(q.requests.length,1);
 q.s.group[1].hp=3000;q.step(600);assert.equal(q.requests.length,2);
});

function pantherFixture(){
 const f=liveFixture(),pet={objectId:30,npcId:14805,name:'Dark Panther',title:'Tank',isSummon:true,isAttackable:false,isRemoved:false,isDead:false,curHp:2642,maxHp:4727,curMp:0,maxMp:0,position:{x:120,y:0,z:0}};
 f.member.curHp=5000;
 f.n.actors.objects.set(30,pet);
 f.n.deps={render:{player:{position:{x:0,y:0,z:0}}}};
 f.n.session={game:{action:(id,pos,shift)=>f.requests.push(['world-target',id,shift])}};
 return {...f,pet};
}
test('Summons captured separately using exact owner, live HP and distance; foreign/hostile/removed NPC excluded',()=>{
 const f=pantherFixture(),snap=()=>f.adapter.capture();
 for(const [id,patch] of [[31,{title:'Other'}],[32,{isSummon:false}],[33,{isAttackable:true}],[34,{isRemoved:true}],[35,{objectId:99}]])f.n.actors.objects.set(id,{...f.pet,objectId:id,...patch});
 let s=snap();assert.deepEqual(s.group.map(p=>p.id),[10,20]);assert.deepEqual(s.summons.map(p=>[p.id,p.ownerId,p.hp,p.distance]),[[30,20,2642,120]]);
 f.pet.curHp=1500;assert.equal(snap().summons[0].hp,1500);
 f.n.community.partyMembers.delete(20);assert.equal(snap().summons.length,0);
});
test('Summon selects world target exactly once, waits for target confirmation and heals',()=>{
 const f=pantherFixture();f.ctrl.start(false,false);f.step();f.step();assert.deepEqual(f.requests,[['world-target',30,false]]);
 f.target(30);f.step();assert.deepEqual(f.requests,[['world-target',30,false],['cast',1401]]);
});
test('Summon never casts after despawn, hostile change, leaving group or disabling option during selection',()=>{
 for(const change of [f=>f.n.actors.objects.delete(30),f=>f.pet.isAttackable=true,f=>f.n.community.partyMembers.delete(20),f=>f.ctrl.setConfig({...conf,healSummons:false}),f=>f.pet.position.x=1000,f=>f.pet.isDead=true]){
  const f=pantherFixture();f.ctrl.start(false,false);f.step();change(f);f.target(30);f.step();assert.deepEqual(f.requests,[['world-target',30,false]]);
 }
});
test('Summon healing default on, persisted false respected, no mass or player-only support effects',()=>{
 assert.equal(C.config().healSummons,true);assert.equal(C.config({healSummons:false}).healSummons,false);
 const f=pantherFixture();f.ctrl.setConfig({...conf,healSummons:false});f.ctrl.start(false,false);f.step();assert.equal(f.requests.length,0);
 const s=snapshot([person(1,5000),person(2,5000)],{summons:[person(30,1000,5000,{summon:true}),person(31,1300,5000,{summon:true})]});
 const a=C.chooseSummon(s,new Set([30,31]),conf,new Set(),new Set(),new Set([30,31]));assert.equal(a.key,'battle');assert.deepEqual(a.affected,[30]);
 s.summons[0].hp=2600;s.summons[1].hp=5000;assert.equal(C.chooseSummon(s,new Set([30]),conf,new Set(),new Set(),new Set()).key,'restore');
 s.skills.restore.ready=false;assert.equal(C.chooseSummon(s,new Set([30]),conf,new Set(),new Set(),new Set()).key,'major');
 s.skills.major.range=50;assert.equal(C.chooseSummon(s,new Set([30]),conf,new Set(),new Set(),new Set()),null);
});
test('Injured player has priority even if summon is critical and target selection pending',()=>{
 const f=pantherFixture();f.pet.curHp=500;f.ctrl.start(false,false);f.step();f.member.curHp=3700;f.step();assert.deepEqual(f.requests,[['world-target',30,false],['cast',1401]]);
 const s=snapshot([person(1,4000),person(2,4000)],{summons:[person(30,1000,5000,{summon:true})]});
 const a=C.chooseAction(s,new Set([1,2,30]),conf,new Set(),new Set(),new C.Effects(),0,Infinity,new Set([30]));
 assert.equal(a.key,'group');assert.deepEqual(a.affected,[1,2]);
});
test('Summon heals to finish, settles on own HP, re-prioritizes players and discovers re-summon',()=>{
 const f=pantherFixture();f.target(30);f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['cast',1401]]);
 f.g.manGUI.gauges.set(0,{startedAt:50,remaining:100});f.step();f.step(100);assert(f.ctrl.settling.has(30));assert.equal(f.requests.length,1);
 f.pet.curHp=4200;f.step(300);assert.equal(f.requests.length,2);assert(f.ctrl.active.has(30));
 f.g.manGUI.gauges.clear();f.pet.curHp=4727;f.ctrl.pending=null;f.step();assert(!f.ctrl.active.has(30));
 f.n.actors.objects.delete(30);f.n.actors.objects.set(35,{...f.pet,objectId:35,curHp:2000});f.step();assert.deepEqual(f.requests.at(-1),['world-target',35,false]);
});
test('Summon HP observer sees native status update and unsubscribes; journal separates summons',()=>{
 const f=pantherFixture(),events=[];f.n.actors.onStatusUpdate=(hp)=>{f.pet.curHp=hp;return 42;};
 const undo=f.adapter.observeState(f.n,e=>events.push(e.type));
 assert.equal(f.n.actors.onStatusUpdate(1900),42);assert.deepEqual(events,['hp']);undo();f.n.actors.onStatusUpdate(1700);assert.deepEqual(events,['hp']);
 f.ctrl.setConfig({...conf,diagnosticLog:true});f.ctrl.start(true,false);f.step();
 const state=f.ctrl.journal.export().events.find(e=>e.type==='state');assert.equal(state.summons[0].owner,'Tank');assert.equal(state.summons[0].hp,1700);assert.equal(state.group.some(p=>p.id===30),false);assert.equal(f.requests.length,0);
});
test('Summon unchanged HP after confirmed cast causes bounded per-skill backoff',()=>{
 const f=pantherFixture();f.target(30);f.ctrl.start(false,false);f.step();
 f.g.manGUI.gauges.set(0,{startedAt:50,remaining:100});f.step();f.step(100);
 assert(f.ctrl.settling.has(30));const until=f.ctrl.settling.get(30).until;
 f.step(until-200);assert(f.ctrl.blocked.has('major:30'));assert.equal(f.requests.length,1);
});
test('0.1.38 summon without target HP is selected automatically, then healed only after actual HP arrives',()=>{
 const f=pantherFixture();f.pet.curHp=undefined;f.pet.maxHp=undefined;
 let s=f.adapter.capture('',null,true);assert.equal(s.summons.length,0);assert.equal(s.summonCandidates[0].hpKnown,false);
 f.ctrl.start(false,false);f.step();f.step();assert.deepEqual(f.requests,[['world-target',30,false]]);
 f.target(30);f.step();assert.equal(f.requests.length,1);
 f.pet.curHp=534;f.pet.maxHp=4727;f.step();assert.deepEqual(f.requests,[['world-target',30,false],['cast',1401]]);
});
test('0.1.38 full summon health is refreshed after leaving selected target, with no clicks while selected',()=>{
 const f=pantherFixture();f.pet.curHp=4727;f.target(30);f.ctrl.start(false,false);f.step();assert.equal(f.requests.length,0);
 f.target(20);f.step(3900);assert.equal(f.requests.length,0);f.step(100);assert.deepEqual(f.requests,[['world-target',30,false]]);
 f.target(30);f.step();f.step(300);assert.equal(f.requests.length,1);f.step(5000);assert.equal(f.requests.length,1);
});
test('0.1.38 player heal immediately preempts unknown summon probe, no casts without HP',()=>{
 const f=pantherFixture();f.pet.curHp=0;f.pet.maxHp=0;f.ctrl.start(false,false);f.step();
 f.member.curHp=3500;f.step();assert.deepEqual(f.requests,[['world-target',30,false],['cast',1401]]);
 assert.equal(f.ctrl.summonProbe,null);
});
test('0.1.38 unknown summon probe is bounded, no spam, cancels after disabling or despawn',()=>{
 const f=pantherFixture();f.pet.curHp=0;f.pet.maxHp=0;f.ctrl.start(false,false);f.step();f.step(1100);assert.equal(f.requests.length,1);
 f.step(2800);assert.equal(f.requests.length,1);f.step(100);assert.equal(f.requests.length,2);
 f.ctrl.setConfig({...conf,healSummons:false});f.step(10000);assert.equal(f.requests.length,2);assert.equal(f.ctrl.summonProbe,null);
});
test('0.1.38 candidate flag may be missing until selected; foreign and hostile NPCs never probed',()=>{
 const f=pantherFixture();f.pet.isSummon=undefined;f.pet.kind='npc';f.pet.curHp=0;f.pet.maxHp=0;
 f.n.actors.objects.set(31,{...f.pet,objectId:31,title:'Stranger'});f.n.actors.objects.set(32,{...f.pet,objectId:32,isAttackable:true});
 f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['world-target',30,false]]);
 f.target(30);f.pet.curHp=534;f.pet.maxHp=4727;f.step();assert.equal(f.requests.length,1);
 f.pet.isSummon=true;f.step();assert.deepEqual(f.requests,[['world-target',30,false],['cast',1401]]);
});
test('0.1.38 journal exposes missing HP and rejected candidates before selecting them',()=>{
 const f=pantherFixture();f.pet.curHp=undefined;f.pet.maxHp=undefined;
 f.n.actors.objects.set(31,{...f.pet,objectId:31,isAttackable:true});
 f.ctrl.setConfig({...conf,diagnosticLog:true});f.ctrl.start(true,false);f.step();
 const state=f.ctrl.journal.export().events.find(e=>e.type==='state');assert.equal(state.summons.length,0);
 assert.equal(state.summonCandidates.find(p=>p.id===30).hpKnown,false);
 assert(state.summonCandidates.find(p=>p.id===31).reasons.includes('attackability-unknown-or-hostile'));assert.equal(f.requests.length,0);
});
console.log(`\n${passed} checks passed`);
