/* Optional integration test: opens a synthetic intercepted page; never connects to L2W. */
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
(async()=>{
 const extension=path.resolve(__dirname,'..');const profile=fs.mkdtempSync(path.join(os.tmpdir(),'bishop-test-'));
 const ctx=await chromium.launchPersistentContext(profile,{...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chromium'}),headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--no-sandbox','--disable-extensions-except='+extension,'--load-extension='+extension],viewport:{width:1280,height:800}});
 try{
 const page=ctx.pages()[0]||await ctx.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // All requests intercepted; no game account or network is used.
 await page.route('**/*',async r=>{
   if(r.request().url()!=='https://l2w.io/')return r.abort();
   await r.fulfill({contentType:'text/html',body:`<!DOCTYPE html><html><head><title>Bishop mock</title></head><body style="background:#19251c;color:#fff;font:20px system-ui"><p>Локальный тест интерфейса — имитация клиента</p><script>
    const me={objectId:10,name:'Бишоп Test',curHp:3570,maxHp:3570,curMp:3762,maxMp:3762,x:0,y:0,z:0,castSpd:532};
    const tank={objectId:20,name:'Танк Test',classId:99,curHp:3600,maxHp:6000,curMp:500,maxMp:1000};
    let target=20;window.mockCalls=[];
    const gui={knownSkills:new Map([[1401,11],[1218,33],[1402,5],[1258,4],[1335,1],[1271,1]]),skillCoolTimes:new Map(),gauges:new Map(),deps:{clock:{getCurrentTime:()=>performance.now()}}};
    const n={actors:{userInfo:me,userId:10,inWorld:true,teleportGeneration:1,objects:new Map([[10,{actor:{movementComponent:{actorState:{desired:{actor:null},locomotion:false}}}}],[20,{objectId:20,isRemoved:false,position:{x:300,y:0,z:0},actor:{}}]])},community:{partyLeaderId:10,partyMembers:new Map([[20,tank]]),partyPositions:new Map([[20,{x:9000,y:0,z:0}]])},items:{inventory:new Map([[99,{itemId:9681,objectId:99,count:7}],[100,{itemId:3031,count:50}],[101,{itemId:8874,count:30}]]),sharedItemReuse:new Map(),skills:new Map([...gui.knownSkills].map(([id,level])=>[id,{id,level,isPassive:false}]))},combat:{readAttackHit(hit){return hit;},useSkill(id){mockCalls.push(['cast',id]);gui.gauges.set(0,{remaining:120,startedAt:performance.now()});setTimeout(()=>{gui.gauges.delete(0);setTimeout(()=>tank.curHp=Math.min(6000,tank.curHp+2000),40);},120);}},deps:{render:{player:{position:{x:0,y:0,z:0}}}},session:{game:{moveBackwardToLocation:(...a)=>mockCalls.push(['move',...a]),requestL2wChannelSay:(...a)=>mockCalls.push(['chat',...a])}},getTargetId:()=>target,requestPartyMemberAction(id){mockCalls.push(['target',id]);target=id;},useItem(id){mockCalls.push(['item',id]);},ui:{getStrings:()=>({skillInfos:{}})}};
    const tankRow={member:tank};n.ui.partyWnd={arrMembers:[tankRow],rows:new Map([[tankRow,{classTexture:'L2UI_CH3.PartyWnd.party_styleicon3_3'}]])};
    window.mockClient={n,gui,me,tank};window.renderManager={manGame:{manNetwork:n,manGUI:gui}};
   </script></body></html>`});
 });
 await page.goto('https://l2w.io/');
 const panel=page.locator('#bishop-helper-v01');await panel.waitFor({timeout:15000});
 assert((await panel.locator('#window').boundingBox()).width<=188);
 await panel.getByRole('button',{name:'Включить'}).waitFor();
 await page.waitForTimeout(300);
 assert.equal(await panel.locator('#party').count(),0);
 assert.equal(await panel.locator('#numMembers').count(),0);
 assert.equal(await panel.locator('#log').count(),0);
 assert.equal(await panel.locator('#mpbar').count(),0);
 assert.equal(await panel.locator('#reference').evaluate(el=>el.open),false);
 assert.equal(await panel.locator('#healingSettings').evaluate(el=>el.open),false);
 await panel.getByText('Необходимые требования',{exact:true}).click();
 assert.equal(await panel.locator('#skills li').count(),Object.keys(require('../core.js').SKILLS).length);
 assert.match(await panel.locator('#reference').textContent(),/Превосходное зелье маны/);
 assert.match(await panel.locator('#reference').textContent(),/Blessed Spiritshot/);
 assert.match(await panel.locator('#reference').textContent(),/Мин. уровень: 40/);
 assert.doesNotMatch(await panel.locator('#reference').textContent(),/1 Ore|4 Ore|Откат|Готов/);
 await panel.getByText('Необходимые требования',{exact:true}).click();
 await panel.locator('#openSettings').click();
 assert(!(await panel.locator('#reference').isVisible()));
 await panel.getByText('Общие настройки',{exact:true}).click();
 await panel.locator('#dry').check();await panel.getByRole('button',{name:'Включить'}).click();await page.waitForTimeout(300);
 assert.match(await panel.locator('#status').textContent(),/Симуляция/);assert.deepEqual(await page.evaluate(()=>window.mockCalls),[]);
 await panel.getByRole('button',{name:'Выключить'}).click();await panel.locator('#dry').uncheck();
 await panel.getByRole('button',{name:'Включить'}).click();await page.waitForTimeout(1500);
 const calls=await page.evaluate(()=>window.mockCalls);
 assert.equal(calls.filter(x=>x[0]==='cast').length,2);assert.equal(await page.evaluate(()=>window.mockClient.tank.curHp),6000);
 await panel.getByRole('button',{name:'Выключить'}).click();
 // Settings, collapse, and restart without auto-running.
 await panel.getByText('Лечение',{exact:true}).click();
 await panel.getByRole('spinbutton',{name:'Окончание лечения (%) минимум',exact:true}).fill('94');
 await panel.getByRole('spinbutton',{name:'Окончание лечения (%) минимум',exact:true}).press('Tab');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('bishop-helper-v01-settings')).finish),94);
 await panel.getByText('Общие настройки',{exact:true}).click();
 // Native details toggle events are asynchronous; wait for the accordion invariant.
 await panel.locator('#generalSettings[open]').waitFor({state:'attached',timeout:3000});
 await panel.locator('#healingSettings:not([open])').waitFor({state:'attached',timeout:3000});
 assert.equal(await panel.locator('#healingSettings').evaluate(el=>el.open),false);
 await panel.getByRole('checkbox',{name:'Следовать за танком или лидером'}).check();
 await panel.getByRole('checkbox',{name:'Сообщать об атаке на бишопа'}).check();
 await page.evaluate(()=>{window.mockCalls.length=0;window.mockClient.n.actors.objects.get(20).position.x=450;});
 await panel.getByRole('button',{name:'Включить'}).click();await page.waitForTimeout(300);
 assert.deepEqual(await page.evaluate(()=>window.mockCalls.filter(x=>x[0]==='target')),[['target',20],['target',20]]);
 await page.evaluate(()=>window.mockClient.n.combat.readAttackHit({targetObjectId:10,damage:100,isMiss:false}));
 await page.waitForTimeout(200);
 assert.deepEqual(await page.evaluate(()=>window.mockCalls.at(-1)),['chat',4,'===МЕНЯ БЬЮТ===',0]);
 await panel.getByRole('button',{name:'Выключить'}).click();
 assert.deepEqual(await page.evaluate(()=>window.mockCalls.filter(x=>x[0]==='move').at(-1)),['move',{x:30,y:0,z:0},{x:0,y:0,z:0}]);
 await panel.locator('#backMain').click();
 assert(await panel.locator('#reference').isVisible());
 assert(!(await panel.locator('#settingsView').isVisible()));
 await panel.locator('#fold').click();assert(!(await panel.locator('#window').isVisible()));assert(await panel.locator('#mini').isVisible());await panel.locator('#mini').click();assert(await panel.locator('#window').isVisible());
 if(process.env.BISHOP_SCREENSHOT)await page.screenshot({path:process.env.BISHOP_SCREENSHOT});
 await page.reload();await panel.waitFor();assert.equal(await panel.locator('#toggle').textContent(),'Включить');assert.equal(await panel.locator('#reference').evaluate(el=>el.open),false);assert.equal(await panel.locator('#healingSettings').evaluate(el=>el.open),false);assert(!(await panel.locator('#settingsView').isVisible()));
 assert.deepEqual(errors,[]);console.log('PASS Chromium extension loaded; UI, dry run, healing loop, settings persistence, collapse and safe reload verified on synthetic page.');
 }catch(error){if(process.env.BISHOP_SCREENSHOT){try{await ctx.pages()[0].screenshot({path:process.env.BISHOP_SCREENSHOT});}catch(e){console.error('Failure screenshot:',e.message);}}throw error;
 }finally{await ctx.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
