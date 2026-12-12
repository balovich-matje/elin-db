import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dualWield, evade, literacy, resources, castingChance, mitigation, recovery, charismaProfile, combatProtection, avoidanceChecks, criticalCheck, servicePrice, investmentPrice, swimming, riding, symbiosis, travelStep, detection, appraisal, spellStock} from '../site/mechanics.mjs';

test('Dual Wield applies separate ordinal and skill-dependent penalties',()=>{
  assert.deepEqual([24,25,49,50].map(s=>dualWield(s,200,1).score),[173,178,178,181]);
  assert.equal(dualWield(25,200,2).score,119);
  assert.deepEqual(dualWield(50,200,2),{score:135,denominator:148,step:10,extra:28});
});
test('evasion uses defender perception and rounds status penalties in order',()=>{
  assert.equal(evade({perception:30,skill:40,dv:5,hit:100}).score,80);
  assert.equal(evade({perception:30,skill:40,dv:5,hit:100,blind:true,dazed:true,highGround:true}).score,24);
  assert.ok(evade({perception:30,skill:40,dv:5,hit:100,ranged:true}).chance > evade({perception:30,skill:40,dv:5,hit:100}).chance);
});
test('literacy distinguishes per check, completed attempt and zero duration',()=>{
  const normal=literacy({difficulty:30,attribute:10,skill:0});
  assert.deepEqual([normal.duration,normal.checks,normal.score],[25,13,10]);
  assert.ok(Math.abs(normal.completion-.9**13)<1e-12);
  assert.equal(literacy({difficulty:30,attribute:91}).completion,1);
  assert.equal(literacy({difficulty:30,attribute:91,confused:true}).completion,.25**13);
  assert.equal(literacy({difficulty:30,attribute:90}).chance,1-30/2700);
  assert.equal(literacy({difficulty:30,skill:169,blessed:'cursed'}).difficulty,90);
});
test('player casting shows armor caps and spell checks separately',()=>{
  assert.deepEqual(castingChance({skill:13,rank:1,difficulty:4,cost:12}),{chance:88,penalty:10,cap:100});
  assert.equal(castingChance({skill:200,rank:100,heavy:true,shield:true}).cap,70);
});
test('damage mitigation keeps the untouched portion and integer order',()=>{
  assert.equal(mitigation('PDR',{damage:101,stat:11,splash:true}),95);
  assert.equal(mitigation('FPV',{damage:100,stat:10,hp:500}),66);
  assert.equal(mitigation('penetration',{damage:101,stat:25}),25);
});
test('passive recovery reports the amount per trigger rather than per turn',()=>{
  assert.deepEqual(recovery('regeneration',30),{max:11,mean:6,trigger:1/25});
  assert.deepEqual(recovery('meditation',30),{max:16,mean:8.5,trigger:1/8});
});

test('Charisma party capacity clamps independently from summons and recruitment allows equality',()=>{
  assert.deepEqual(charismaProfile({cha:9,npcBest:10}),{allies:1,summons:3,passes:false});
  assert.deepEqual(charismaProfile({cha:40,npcBest:40,partyAnimal:2,summonBonus:1}),{allies:6,summons:7,passes:true});
  assert.equal(charismaProfile({cha:100,npcBest:101}).allies,5);
});

test('protection applies penetration before scaling and subtracts a separate dice roll',()=>{
  assert.deepEqual(combatProtection({damage:200,pv:30,armor:18,dex:20,penetration:25}),
    {effective:50,bypass:50,scaled:100,dice:2,sides:7,min:136,max:148});
  assert.equal(combatProtection({damage:200,penetration:100}).min,200);
});
test('greater and perfect evasion apply in order, before ordinary hit rolls',()=>{
  const r=avoidanceChecks({hit:100,score:301,greater:20,perfect:10});
  const greater=1-(101/270)*(151/270)*(201/270);
  assert.ok(Math.abs(r.greater-greater)<1e-12);
  assert.equal(r.perfect,.1);
  assert.equal(avoidanceChecks({hit:100,score:300,greater:10}).greater,0);
  assert.equal(avoidanceChecks({hit:100,score:151,greater:11}).greater,1-201/261);
});
test('critical chance counts strictly smaller integer rolls and rolls Perception first',()=>{
  const r=criticalCheck({perception:20,mindsEye:30,flat:5});
  assert.equal(r.perception,.014);
  assert.equal(r.mindsEye,.055);
  assert.equal(r.chance,.014+.986*.055);
});
test('service discounts and town/shop investment use different branches',()=>{
  assert.equal(servicePrice({base:750,charisma:40,skill:20}),468);
  assert.equal(investmentPrice({level:10,charisma:40,skill:20,town:true}),291);
  assert.equal(investmentPrice({level:10,charisma:40,skill:20}),4555);
  assert.equal(investmentPrice({level:10,charisma:40,skill:20,member:true,rank:10}),3961);
});

test('Swimming separates the water-speed modifier from suffocation strength',()=>{
  assert.deepEqual(swimming({skill:0,danger:100,speed:100}),{speedFactor:50,speed:50,suffocation:30});
  assert.deepEqual(swimming({skill:25,danger:100,speed:100}),{speedFactor:78,speed:78,suffocation:5});
  assert.deepEqual(swimming({skill:25,danger:100,speed:100,aquatic:1}),{speedFactor:125,speed:125,suffocation:0});
});
test('Riding uses the mount’s strength and divides rider and mount hit scores separately',()=>{
  const inputs={skill:30,speed:120,strength:20,riderHit:200,mountHit:200};
  assert.deepEqual(riding(inputs),{skill:30,speed:85,riderHit:178,mountHit:150});
  assert.equal(riding({...inputs,quality:'good'}).speed,120);
  assert.equal(riding({...inputs,quality:'bad'}).speed,19);
  assert.equal(riding({...inputs,broom:true}).skill,62);
});
test('Symbiosis accounts for level difference and independently counts an ally’s skipped turns',()=>{
  const inputs={skill:20,speed:100,strength:20,level:40,dexterity:30,hostHit:200,allyHit:200};
  assert.deepEqual(symbiosis(inputs),{speed:71,allySpeed:100,hostHit:150,allyHit:133,skipChance:.15});
  assert.equal(symbiosis({...inputs,saddle:true}).speed,100);
  assert.equal(symbiosis({...inputs,skill:0}).skipChance,.45);
});

test('Travel applies terrain and weather before stamina-independent world-map time scaling',()=>{
  assert.equal(travelStep({skill:0,weather:'heavySnow',water:true}).minutes,390);
  assert.equal(travelStep({skill:40,weather:'heavySnow',water:true,protectedWeather:true,fast:5}).minutes,204);
  assert.equal(travelStep({skill:-20,fast:-5}).minutes,294);
});
test('detection counts stealth rolls strictly above the observer roll',()=>{
  assert.deepEqual(detection({stealth:0,perception:5}),{observer:5,stealthBound:5,avoids:.4});
  assert.equal(detection({stealth:0,perception:5,spotting:5,distance:0}).avoids,2/15);
  assert.equal(detection({stealth:0,perception:0}).avoids,.8);
});
test('Appraising reports exact roll odds and the rarity threshold separately',()=>{
  assert.equal(appraisal({skill:0,level:1}).chance,0);
  assert.equal(appraisal({skill:4,level:2}).chance,20/84);
  assert.equal(appraisal({skill:19,level:10}).partialAt,'Superior');
  assert.equal(appraisal({skill:20,level:10}).partialAt,'Legendary');
});
test('Memorization preserves attenuation, the upper-exclusive roll, and one-charge override',()=>{
  assert.deepEqual(spellStock({skill:50,charge:12}),{bonus:70,min:10,max:19});
  assert.deepEqual(spellStock({skill:50,charge:12,attenuation:40}),{bonus:42,min:8,max:15});
  assert.deepEqual(spellStock({skill:50,charge:1}),{bonus:70,min:1,max:1});
});

test('Lockpicking gates the fallback roll and distinguishes a practice chest', async () => {
  const {lockpickCheck}=await import('../site/mechanics.mjs');
  assert.equal(lockpickCheck({skill:10,level:20,pick:true}).chance,0);
  assert.equal(lockpickCheck({skill:11,level:20,pick:true}).chance,1/27+26/27/200);
  assert.equal(lockpickCheck({skill:10,level:7}).chance,0);
  assert.deepEqual(lockpickCheck({skill:10,level:100,pick:true,practice:true}),{power:20,level:14,passed:true,chance:6/26+20/26/200,charges:0});
});
test('trap roll counts strict wins and separates manual activation on failure', async () => {
  const {disarmCheck}=await import('../site/mechanics.mjs');
  const r=disarmCheck({skill:0,dex:0,danger:0});
  assert.equal(r.chance,190/2000);
  assert.equal(r.activation,(1-r.chance)/2);
  assert.equal(disarmCheck({skill:0,dex:0,danger:0,feat:3}).activation,0);
  const j=disarmCheck({skill:0,dex:0,danger:0,failures:2});
  assert.equal(j.jam,1-j.chance);
  assert.equal(j.activation,0);
});

test('Pickpocket models stack weight and one eligible witness roll', async () => {
  const {pickpocketCheck}=await import('../site/mechanics.mjs');
  const base={skill:10,str:20,dex:20,per:20,weight:5000};
  assert.deepEqual(pickpocketCheck(base),{maxWeight:5000,fits:true,noticed:19/50});
  assert.equal(pickpocketCheck({...base,weight:5001}).fits,false);
  assert.equal(pickpocketCheck({...base,hidden:true}).noticed,0);
  assert.equal(pickpocketCheck({...base,gear:'artifact',unique:true,protectedTarget:true}).noticed,1569/1600);
});
test('Music distinguishes conditional audience reactions from combat song power', async () => {
  const {musicCheck}=await import('../site/mechanics.mjs');
  const base={skill:10,instrument:0,toolLevel:1,listener:10,songLevel:10};
  assert.equal(musicCheck(base).rating,10);
  assert.equal(musicCheck(base).bad,0);
  assert.equal(musicCheck(base).good,105/(15*51));
  assert.equal(musicCheck({...base,listener:11}).bad,0.5);
  assert.equal(musicCheck({...base,enhance:30,diva:1}).songPower,120);
});
test('Anatomy adds a fallback drop roll and raises standard slaughter yield', async () => {
  const {anatomyCheck}=await import('../site/mechanics.mjs');
  const base={skill:100,corpseRating:20};
  const b=20/1500, a=20/1000;
  assert.equal(anatomyCheck(base).corpse,b+(1-b)*a);
  assert.equal(anatomyCheck({...base,learned:false}).corpse,b);
  assert.ok(Math.abs(anatomyCheck({...base,animal:true,home:true}).corpse-(1-(1-b)*(2/3)*(1-a)))<1e-12);
  assert.deepEqual(anatomyCheck(base).slaughterRange,[4,7]);
  assert.equal(anatomyCheck({...base,skill:900}).marbled,0.3);
});

test('Fishing separates reeling, loot failure and ordinary fish stack sizes', async () => {
  const {fishingCheck}=await import('../site/mechanics.mjs');
  const r=fishingCheck({skill:100,fishLevel:5,tier:1});
  assert.equal(r.empty,1/103);
  assert.equal(r.big,0.06);
  assert.deepEqual(r.normalStack,[1,3]);
  assert.equal(r.bigStack,3);
  assert.equal(fishingCheck({skill:0,fishLevel:5,tier:0}).bite,0.1);
  assert.equal(fishingCheck({skill:0,fishLevel:5,tier:0,kapul:true,firstCatch:true}).big,0.36);
  assert.equal(fishingCheck({skill:0,fishLevel:5,tier:0,firstCatch:true}).empty,0);
});
test('Farming keeps seed eligibility, upgrade odds and level gains separate', async () => {
  const {seedUpgrade}=await import('../site/mechanics.mjs');
  const base={skill:20,seedItemLevel:1,enhancement:0,water:0};
  assert.deepEqual(seedUpgrade(base),{chance:1/4,gain:[1,10],cap:20});
  assert.equal(seedUpgrade({...base,auto:true}).chance,0.1);
  assert.deepEqual(seedUpgrade({...base,auto:true}).gain,[1,3]);
  assert.equal(seedUpgrade({...base,enhancement:20}).chance,0);
  assert.deepEqual(seedUpgrade({...base,enhancement:19}).gain,[1,1]);
  assert.equal(seedUpgrade({...base,home:false}).chance,0);
  assert.equal(seedUpgrade({...base,water:120}).chance,1);
});

test('Taming caps the milk donor model, not the baby level', async () => {
  const {milkTraining}=await import('../site/mechanics.mjs');
  assert.deepEqual(milkTraining({skill:0,enhancement:5}),{requested:30,cap:20,level:20});
  assert.equal(milkTraining({skill:10,enhancement:5}).level,30);
  assert.equal(milkTraining({skill:10,enhancement:0}).level,5);
});
test('brushing uses strict opposed rolls and a separate Love-stage branch', async () => {
  const {brushingCheck}=await import('../site/mechanics.mjs');
  const b={skill:0,charisma:4,targetCharisma:2};
  assert.deepEqual(brushingCheck(b),{chance:0.25,gain:5,miss:-5});
  assert.deepEqual(brushingCheck({...b,faction:true,love:true}),{chance:1/3,gain:4,miss:0});
  assert.equal(brushingCheck({...b,targetCharisma:0}).chance,0.5);
  assert.equal(brushingCheck({...b,minion:true,love:true}).chance,1/3);
});

test('combat support previews preserve shield, auto-combat and spell gates', async () => {
  const {shieldCheck,strategyDamage,spellSplash}=await import('../site/mechanics.mjs');
  assert.deepEqual(shieldCheck({base:4,skill:50,tyrant:0}),{physical:100,bash:0,ratio:100,penetration:0});
  assert.equal(shieldCheck({base:5,skill:5,tyrant:0}).physical,90);
  assert.equal(shieldCheck({base:10,skill:50,tyrant:4}).bash,0.10);
  assert.equal(strategyDamage(110,50),100);
  assert.equal(strategyDamage(110,500),100);
  assert.deepEqual(spellSplash({skill:10,damage:99}),{skip:1,max:0});
  assert.deepEqual(spellSplash({skill:0,damage:100}),{skip:0,max:100});
  assert.equal(spellSplash({skill:0,damage:100,ally:true,playerSkill:5}).max,65);
});

test('Missile and Breath use separate power and dice branches',async()=>{
  const {areaDamageAction}=await import('../site/mechanics.mjs');
  assert.deepEqual(areaDamageAction({family:'missile',level:20,attribute:30}),{power:210,dice:1,sides:23,bonus:0,min:1,max:23});
  assert.deepEqual(areaDamageAction({family:'breath',level:20,attribute:30,enhance:25,antiMagic:50}),{power:262,dice:5,sides:8,bonus:7,min:12,max:47});
  assert.equal(areaDamageAction({family:'missile',level:20,attribute:30,enhance:25,antiMagic:5}).power,252);
  assert.equal(areaDamageAction({family:'arrow',level:20,attribute:30}),null);
});

test('ordinary arrow spell uses effective spell level, Magic and spell modifiers independently', async () => {
  const {arrowSpell}=await import('../site/mechanics.mjs');
  assert.deepEqual(arrowSpell({level:20,attribute:30}),{power:210,dice:3,sides:25,bonus:8,min:11,max:83});
  assert.equal(arrowSpell({level:50,attribute:30}).power,437);
  assert.equal(arrowSpell({level:20,attribute:30,enhance:25,antiMagic:5}).power,252);
});

test('healing spells roll their own dice before the caster’s Enhance Healing multiplier', async () => {
  const {healingSpell}=await import('../site/mechanics.mjs');
  assert.deepEqual(healingSpell({alias:'SpHealLight',level:20,attribute:40,healing:50}),{power:210,dice:2,sides:11,bonus:7,min:13,max:43});
  assert.equal(healingSpell({alias:'SpHealHeavy',level:20,attribute:40}).max,64);
  assert.equal(healingSpell({alias:'SpHealJure',level:20,attribute:40}),null);
});

test('Speed and Slow share magnitude and duration while Possession uses its own rule',async()=>{
  const {speedAction,speedCondition}=await import('../site/mechanics.mjs');
  assert.deepEqual(speedAction({alias:'SpSpeedUp',level:20}),{power:210,modifier:41,turns:15});
  assert.deepEqual(speedAction({alias:'SpSpeedDown',level:20,enhance:25,antiMagic:5}),{power:252,modifier:-43,turns:18});
  assert.deepEqual(speedAction({alias:'ActLulwyTrick',level:20,enhance:25,antiMagic:5}),{power:210,modifier:128,turns:7});
  assert.deepEqual(speedCondition('SpSpeedDown',10000),{modifier:-170,turns:499});
  assert.deepEqual(speedCondition('SpSpeedUp',10000),{modifier:170,turns:627});
  assert.equal(speedAction({alias:'SpHero',level:20}),null);
});

test('combat wards use their own duration and stat rules',async()=>{
  const {combatCondition}=await import('../site/mechanics.mjs');
  assert.deepEqual(combatCondition({alias:'SpHero',power:210}),{power:210,turns:62,str:12,dex:12});
  assert.deepEqual(combatCondition({alias:'SpHolyVeil',power:210}),{power:210,turns:40,curseBlock:.8});
});

test('Bane and Weakness separate the hex roll from duration and downstream modifiers',async()=>{
  const {combatCondition}=await import('../site/mechanics.mjs');
  const bane=combatCondition({alias:'SpBane',power:210,will:40,learning:50,casterLearning:40});
  assert.deepEqual({...bane,hexPass:undefined},{power:140,turns:12,luck:-96,hitFactor:.75,hexPass:undefined});
  assert.ok(Math.abs(bane.hexPass-(1-10/210*.85))<1e-12);
  const weakness=combatCondition({alias:'SpWeakness',power:210,will:100,veilPower:210,powerful:true,pv:101,dv:-3});
  assert.equal(weakness.power,105);
  assert.deepEqual([weakness.pv,weakness.dv,weakness.turns],[50,-6,12]);
  assert.ok(Math.abs(weakness.hexPass-(1-152/210*.98))<1e-12);
  assert.equal(combatCondition({alias:'SpWeakness',power:1,will:100}).turns,0);
  assert.equal(combatCondition({alias:'SpHero',power:0}).turns,0);
});

test('player resource formulas apply level caps and separate base attributes from multipliers',()=>{
  const r=resources({str:20,end:20,wil:20,mag:20,ler:20,level:25,life:100,mana:100,vigor:100,weightlifting:5,skills:0,antiMagic:0,cha:20});
  assert.deepEqual(r,{hp:100,mp:100,stamina:35,carry:70,summons:4});
});
