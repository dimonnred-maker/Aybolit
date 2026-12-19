'use strict';
const assert=require('node:assert/strict');
const C=require('../core.js');
const {Adapter,Controller,itemCooldown,distance,blessedShotState,shotStatus}=require('../client.js');
const conf=C.config();
let passed=0;
function test(name,fn){try{fn();console.log('PASS',name);passed++;}catch(e){console.error('FAIL',name,e);process.exitCode=1;}}
function person(id,hp,maxHp=5000,extra={}){return {id,name:'Player '+id,hp,maxHp,mp:4000,maxMp:4000,distance:id===1?0:100,self:id===1,dead:false,...extra};}
function snapshot(group=[person(1,5000),person(2,5000)],extra={}){
  const skills=Object.fromEntries(Object.entries(C.SKILLS).map(([k,v])=>[k,{level:1,ready:true,cooldown:0,mp:v.mp,heal:v.heal,time:v.time,cdStart:null}]));
  return {self:group[0],group,skills,ore:300,potions:10,holyWater:30,cast:0,castStart:null,target:2,game:{},network:{},potionCooldown:0,potionObjectId:44,potionReceived:null,...extra};
}
function decide(s,active=new Set(),c=conf){const a=C.updateActive(s.group,active,c);return C.choose(s,a,c);}
function fake(initial){let t=0,s=initial;const requests=[];const a={capture:()=>s,select:(_s,id)=>requests.push(['target',id]),cast:(_s,id)=>requests.push(['cast',id]),drink:()=>requests.push(['potion']),enableShots:(s)=>requests.push(['autoShot',s.shots.itemId,true])};const ctrl=new Controller(a,conf,()=>t);return {ctrl,requests,s,step(ms=50){t+=ms;ctrl.tick();},replace(group){s.group=group;s.self=group[0];},now:()=>t};}

test('No healing above 80% prior to activation',()=>assert.equal(decide(snapshot([person(1,5000),person(2,4001)])),null));
test('Start at or below 80%, keep healing through 89%, stop at 95%',()=>{
 let a=C.updateActive([person(1,5000),person(2,4000)],new Set(),conf);assert(a.has(2));
 let s=snapshot([person(1,5000),person(2,4450)]);assert.equal(decide(s,a).key,'major');
 a=C.updateActive([person(1,5000),person(2,4750)],a,conf);assert(!a.has(2));assert.equal(decide(snapshot([person(1,5000),person(2,4750)]),a),null);
});
test('Single urgent patient gets quick heal',()=>{let s=snapshot([person(1,4000),person(2,1700)]);assert.equal(decide(s).key,'battle');});
test('Heals self if most injured',()=>{let s=snapshot([person(1,3000),person(2,5000)]);assert.equal(decide(s).targetId,1);});
test('Major group on two wounded patients',()=>{let s=snapshot([person(1,4000),person(2,4000)]);assert.equal(decide(s).key,'group');});
test('Mass healing includes bishop and ignores out-of-range members',()=>{let s=snapshot([person(1,4000),person(2,4000,5000,{distance:741}),person(3,4000,5000,{distance:730})]);let a=decide(s);assert.equal(a.key,'group');assert.deepEqual(a.affected,[1,3]);});
test('Restore advantageous for large HP tank',()=>{let s=snapshot([person(1,5000),person(2,8100,12000)]);assert.equal(decide(s).key,'restore');});
test('Restore not preferred if cooling down',()=>{let s=snapshot([person(1,5000),person(2,8100,12000)]);s.skills.restore.ready=false;assert.equal(decide(s).key,'major');});
test('Restore not chosen if projected damage dangerous',()=>{let s=snapshot([person(1,5000),person(2,8100,12000,{lossRate:1000})]);assert.equal(decide(s).key,'major');});
test('Weighted Balance Life only when safe',()=>{let s=snapshot([person(1,5000),person(2,1000)]);assert.equal(decide(s).key,'balance');s=snapshot([person(1,2000),person(2,500)]);assert.equal(decide(s).key,'battle');});
test('Benediction in group emergency at low MP, not at exactly 25%',()=>{let s=snapshot([person(1,2000,5000,{mp:500,maxMp:4000}),person(2,1000)]);assert.equal(decide(s).key,'bene');s.self.mp=1000;assert.notEqual(decide(s).key,'bene');});
test('No ore uses Greater Battle Heal instead',()=>{let s=snapshot([person(1,5000),person(2,3500)],{ore:0});assert.equal(decide(s).key,'battle');});
test('Never heal corpses or unknown coordinates',()=>{let s=snapshot([person(1,5000),person(2,0),person(3,1000,5000,{distance:null})]);assert.equal(decide(s),null);});
test('Single-target range limit 600',()=>{let s=snapshot([person(1,5000),person(2,3000,5000,{distance:601})]);assert.equal(decide(s),null);s.group[1].distance=600;assert.equal(decide(s).targetId,2);});
test('Potion at 60% inclusive, not during reuse or if empty',()=>{let s=snapshot([person(1,5000,5000,{mp:2400,maxMp:4000})]);assert(C.potionNeeded(s,conf));s.potionCooldown=10;assert(!C.potionNeeded(s,conf));s.potionCooldown=0;s.self.mp=2401;assert(!C.potionNeeded(s,conf));s.self.mp=2400;s.potions=0;assert(!C.potionNeeded(s,conf));});
test('Item reuse based on receivedAt, old record expires',()=>{let m=new Map([[9681,{remainingSeconds:20,receivedAt:1000}]]);assert.equal(itemCooldown(m,9681,11000),10000);assert.equal(itemCooldown(m,9681,21000),0);assert.equal(distance({x:0,y:0,z:0},{x:600,y:0,z:0}),600);});
test('No cast before target confirmation; single request per phase',()=>{let f=fake(snapshot([person(1,5000),person(2,3500)],{target:0}));assert(f.ctrl.start(false,false));f.step();f.step();assert.deepEqual(f.requests,[['target',2]]);f.s.target=2;f.step();f.step();assert.deepEqual(f.requests,[['target',2],['cast',1401]]);});
test('End of gauge immediately enables another injured target without fixed delay',()=>{let f=fake(snapshot([person(1,5000),person(2,3500),person(3,5000)]));f.ctrl.start(false,false);f.step();f.s.cast=3000;f.s.castStart=100;f.step();f.s.group[2].hp=1600;f.step();assert.equal(f.requests.length,1);f.s.cast=0;f.step();assert.deepEqual(f.requests,[['cast',1401],['target',3]]);});
test('Lagging health update does not trigger redundant cast',()=>{let f=fake(snapshot([person(1,5000),person(2,3900)]));f.ctrl.start(false,false);f.step();f.s.cast=3000;f.s.castStart=100;f.step();f.s.cast=0;f.step();assert.equal(f.requests.length,1);f.s.group[1].hp=4888;f.step();assert.equal(f.requests.length,1);assert(!f.ctrl.active.has(2));});
test('Continues after HP update above 80 but below 95',()=>{let f=fake(snapshot([person(1,5000),person(2,3400)]));f.ctrl.start(false,false);f.step();f.s.cast=3000;f.s.castStart=100;f.step();f.s.cast=0;f.step();f.s.group[1].hp=4188;f.step();assert.deepEqual(f.requests,[['cast',1401],['cast',1401]]);});
test('Potion request once, no spam before confirmation',()=>{let f=fake(snapshot([person(1,5000,5000,{mp:2000})]));f.ctrl.start(false,false);f.step();f.step();f.step();assert.deepEqual(f.requests,[['potion']]);f.s.potions=9;f.s.potionCooldown=20000;f.s.potionReceived=200;f.step();assert.equal(f.requests.length,1);});
test('No potion during an ongoing cast; stop on death',()=>{let f=fake(snapshot([person(1,5000,5000,{mp:2000})],{cast:1000}));f.ctrl.start(false,false);f.step();assert.equal(f.requests.length,0);f.s.self.hp=0;f.step();assert(!f.ctrl.running);});
test('Dry run never sends game actions',()=>{let f=fake(snapshot([person(1,5000,5000,{mp:2000}),person(2,3000)]));f.ctrl.start(true,false);f.step();assert.equal(f.requests.length,0);assert.match(f.ctrl.status,/Симуляция/);});
test('Stop prevents subsequent requests',()=>{let f=fake(snapshot([person(1,5000),person(2,3000)]));f.ctrl.start(false,false);f.ctrl.stop();f.step();assert.equal(f.requests.length,0);});
test('Client change stops automation safely',()=>{let f=fake(snapshot());f.ctrl.start(false,false);f.s.game={};f.step();assert(!f.ctrl.running);});
test('Client adapter reads live maps, real IDs, cooldown and item data',()=>{
 const me={objectId:10,name:'Other Bishop',curHp:3570,maxHp:3570,curMp:1800,maxMp:3762,x:0,y:0,z:0,castSpd:532};
 const g={manNetwork:{actors:{userInfo:me,inWorld:true,objects:new Map([[20,{objectId:20,isRemoved:false,position:{x:300,y:0,z:0}}]])},community:{partyMembers:new Map([[20,{objectId:20,name:'Tank',curHp:3000,maxHp:6000,curMp:500,maxMp:1000}]]),partyPositions:new Map([[20,{x:9000,y:0,z:0}]])},items:{inventory:new Map([[99,{itemId:9681,objectId:99,count:7}],[100,{itemId:3031,count:50}]]),sharedItemReuse:new Map([[9681,{remainingSeconds:20,receivedAt:1000}]]),skills:new Map([[1401,{id:1401,level:11,isPassive:false}]])},combat:{useSkill(){}},getTargetId:()=>20,requestPartyMemberAction(){},useItem(){},ui:{getStrings:()=>({skillInfos:{'1401:11':{mpConsume:80,description:'Power 946.'}}})}},manGUI:{knownSkills:new Map([[1401,11]]),skillCoolTimes:new Map([['1401:11',{endsAt:3000,startedAt:1000}]]),gauges:new Map([[0,{remaining:3000,startedAt:1000}]]),deps:{clock:{getCurrentTime:()=>2000}}}};
 const s=new Adapter(()=>g,()=>11000).capture();assert.equal(s.self.name,'Other Bishop');assert.equal(s.group[1].distance,300);assert.equal(s.skills.major.cooldown,1000);assert.equal(s.cast,2000);assert.equal(s.potionCooldown,10000);assert.equal(s.potionObjectId,99);assert.equal(s.ore,50);assert(!s.skills.battle.ready);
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
 const f=fake(snapshot([person(1,5000),person(2,3500)],{shots:inactiveShot()}));f.ctrl.start(false,false);f.step();
 assert.deepEqual(f.requests,[['autoShot',3951,true],['cast',1401]]);
});
test('Empty shots never block healing; dry run never requests auto-shot',()=>{
 const f=fake(snapshot([person(1,5000),person(2,3500)],{shots:inactiveShot({count:0,state:'empty'})}));f.ctrl.start(false,false);f.step();assert.deepEqual(f.requests,[['cast',1401]]);
 const d=fake(snapshot(undefined,{shots:inactiveShot()}));d.ctrl.start(true,false);d.step();assert.deepEqual(d.requests,[]);
});
test('Current cast defers enabling auto-shot, then new weapon grade selects new ID',()=>{
 const f=fake(snapshot(undefined,{shots:inactiveShot(),cast:500}));f.ctrl.start(false,false);f.step();assert.equal(f.requests.length,0);f.s.cast=0;f.step();assert.deepEqual(f.requests,[['autoShot',3951,true]]);
 f.s.shots=inactiveShot({grade:'S',itemId:3952});f.step();assert.deepEqual(f.requests,[['autoShot',3951,true],['autoShot',3952,true]]);
 f.ctrl.stop();f.step();assert.equal(f.requests.length,2);
});
test('Major at exactly 80%, battle at exactly 65%, major just above 65%',()=>{
  assert.equal(decide(snapshot([person(1,5000),person(2,4000)])).key,'major');
  assert.equal(decide(snapshot([person(1,5000),person(2,3250)])).key,'battle');
  assert.equal(decide(snapshot([person(1,5000),person(2,3251)])).key,'major');
});
test('Group at exactly 80% for two, not one, urgent single gets priority',()=>{
  assert.equal(decide(snapshot([person(1,4000),person(2,4000)])).key,'group');
  assert.equal(decide(snapshot([person(1,4001),person(2,4000)])).key,'major');
  assert.equal(decide(snapshot([person(1,4000),person(2,3250)])).key,'battle');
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
 f.step();assert.deepEqual(f.requests,[]);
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
console.log(`\n${passed} checks passed`);
