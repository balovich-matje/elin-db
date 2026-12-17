import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {categories,findEntries} from '../site/database.mjs';
const d=JSON.parse(readFileSync(new URL('../data/local/ingredients.json',import.meta.url)));

test('trainer lists separate guild skills from normal specialties',()=>{
  const db=d.database, groups=db['chara:trainer'].lessons;
  assert.equal(Object.keys(groups).length,11);
  const skills=Object.values(groups).flat();
  assert.equal(new Set(skills).size,62);
  assert.equal(skills.length,62);
  for(const [key,ids] of Object.entries(groups)) for(const id of ids) assert.equal(db[id].teacher,key);
  assert.ok(groups.labor.includes('skill:farming'));
  assert.ok(groups['guild:fighter'].includes('skill:twowield'));
  assert.ok(groups['guild:thief'].includes('skill:weaponGun'));
  assert.equal(groups['guild:mage'].length,3);
  assert.deepEqual([...groups['guild:merchant']].sort(),['skill:negotiation','skill:travel']);
  for(const k of ['building','climbing','milking']) assert.equal(db['skill:'+k].teacher,undefined);
});
test('platinum prices use temporary potential and discount before doubling',async()=>{
  const {lessonFees}=await import('../site/mechanics.mjs');
  assert.deepEqual(lessonFees({level:9,potential:0}),{learn:5,train:1});
  assert.deepEqual(lessonFees({level:10,potential:150,guild:true,rank:1,fast:true}),{learn:8,train:4});
  assert.deepEqual(lessonFees({level:10,potential:150,guild:true,rank:2}),{learn:5,train:3});
  assert.deepEqual(lessonFees({level:0,potential:0,fast:true}),{learn:4,train:1});
  assert.deepEqual(lessonFees({level:0,potential:399,fast:true}),{learn:4,train:3});
  assert.deepEqual(lessonFees({level:0,potential:400,fast:true}),{learn:4,train:4});
  assert.deepEqual(lessonFees({level:0,potential:399,guild:true,rank:1,fast:true}),{learn:8,train:6});
  assert.deepEqual(lessonFees({level:0,potential:400,guild:true,rank:1,fast:true}),{learn:8,train:8});
  assert.deepEqual(lessonFees({level:0,potential:399,guild:true,rank:2,fast:true}),{learn:4,train:3});
  assert.deepEqual(lessonFees({level:0,potential:400,guild:true,rank:2,fast:true}),{learn:4,train:4});
  assert.equal(lessonFees({level:20,potential:999}).train,15);
  assert.equal(lessonFees({level:20,potential:1000}).train,null);
});
const db=d.database;
test('provider prices apply Fighter discount before Negotiation, except revival',async()=>{
  const {providerPrice}=await import('../site/mechanics.mjs');
  assert.equal(typeof providerPrice,'function');
  const quote=(trait,opts={})=>providerPrice({trait,charisma:0,skill:0,level:5,...opts});
  assert.deepEqual(['Chef','Innkeeper','Healer','Appraiser','Informer','Bartender'].map(t=>quote(t)),[70,70,100,50,400,300]);
  assert.equal(quote('Appraiser',{superior:true}),750);
  assert.equal(quote('Bartender',{member:true,rank:5,skill:20}),230);
  assert.equal(quote('Chef',{member:true,rank:5,skill:20}),39);
  assert.equal(quote('Healer',{member:false,rank:10,charisma:41}),76);
  assert.equal(quote('Banker'),null);
});

test('Kettle checks access separately and applies figure and seed exceptions in order',async()=>{
  const {copyCheck}=await import('../site/mechanics.mjs');
  assert.equal(typeof copyCheck,'function');
  const check=(kind,extra={})=>copyCheck({kind,...extra});
  assert.deepEqual(check('figure',{stolen:true}),{open:false,eligible:true});
  assert.deepEqual(check('seed',{survival:true,socket:true,noCopy:true}),{open:true,eligible:true});
  for(const key of ['noSell','stolen','rune','littleOne','attuned']) assert.equal(check('seed',{[key]:true}).eligible,false);
  assert.equal(check('slice',{crafted:true}).eligible,false);
  for(const key of ['socket','noCopy']) assert.equal(check('other',{crafted:true,[key]:true}).eligible,false);
  assert.equal(check('other').eligible,false);
  assert.deepEqual(check('other',{crafted:true,completed:true}),{open:true,eligible:true});
});

test('services follow the exact provider trait, not a title or a shared class',()=>{
  const service=id=>db['chara:'+id].service;
  assert.equal(service('kettle')?.label,'Item copying');
  assert.equal(service('priest').label,'Healing');
  assert.equal(service('healer').label,'Healing');
  assert.equal(service('trainer').label,'Skill training');
  assert.match(service('merchant_exotic').access,/rank 4/);
  assert.equal(service('merchant_mifu').access,undefined);
  assert.equal(service('merchant_travel').trait,'MerchantTravel2');
  assert.equal(service('merchant_travel2').trait,'MerchantTravel');
  assert.equal(service('rodwyn').label,'Bread shop');
  assert.ok(findEntries(d,'bread shop mysilia').some(e=>e.id==='chara:rodwyn'));
  assert.equal(service('fiama'),undefined);
  assert.equal(service('mage')?.label,'Item identification');
  assert.ok(findEntries(d,'identification mysilia').some(e=>e.id==='chara:mage'));
  assert.match(service('merchant_inn_fox2').label,/Meals/);
  assert.match(service('secretary_fox').access,/guild/i);
  assert.match(service('trainer').access,/member/i);
  assert.equal(service('banker').label,'Deposit storage');
  assert.match(service('bartender').label,/Revival/);
  assert.match(service('informer').label,/fame/);
  assert.match(service('informer').access,/20%.*1 oren per point/);
  assert.doesNotMatch(service('kettle').access,/vernis_gold/);
  assert.equal(Object.values(db).filter(e=>e.service).length,49);
});

test('fixed maps link actual character placements in both directions and support town searches',()=>{
  assert.equal(db['zone:mysilia'].mapCharacters?.['chara:merchant_magic'],1);
  assert.equal(db['zone:mysilia'].mapCharacters['chara:guard'],12);
  assert.ok(findEntries(d,'magic shopkeeper mysilia').some(e=>e.id==='chara:merchant_magic'));
  assert.equal(findEntries(d,'mysilia').some(e=>e.id==='chara:merchant_magic'),false);
  assert.equal(db['chara:fiama'].mapSites,undefined);
  const towns=Object.entries(db).filter(([,e])=>e.mapCharacters);
  assert.equal(towns.length,23);
  for(const [zone,town] of towns) for(const [ref,count] of Object.entries(town.mapCharacters)) {
    assert.ok(count>0 && db[ref].mapSites.includes(zone));
    assert.match(town.characterMap.sha256,/^[a-f0-9]{64}$/);
    if(town.stationMap) assert.equal(town.stationMap.sha256,town.characterMap.sha256);
  }
});

test('same-name stations remain distinct without claiming separate recipe pools',()=>{
  assert.deepEqual(db['thing:cauldron2'].stationPeers,['thing:cauldron']);
  assert.equal(db['thing:cauldron2'].noBaseTile,true);
  assert.deepEqual(db['thing:oven'].stationPeers.sort(),['thing:467','thing:469']);
});
test('seed variants link both ways and distinguish excluded random rolls',()=>{
  assert.equal(db['seed:49']?.name,'apple tree seed');
  assert.equal(db['seed:38'].name,'cabbage seed');
  assert.equal(db['seed:38'].randomSeed,true);
  for(const id of [90,141]) assert.equal(db[`seed:${id}`].randomSeed,false);
  for(const [id,e] of Object.entries(db)) if(e.seedOf) assert.equal(db[e.seedOf].seedVariant,id);
});
test('Arcane Core exposes its effects and race sources',()=>{
  assert.match(db['element:1217'].effectText??'',/daze.*bleeding/i);
  assert.ok(db['element:1217'].innateRaces.includes('race:machine'));
  assert.ok(db['race:machine'].innateFeats.includes('element:1217'));
});
test('race and class galleries reverse only real identity links',()=>{
  assert.ok(db['race:demon'].examples?.includes('chara:yochlol'));
  assert.ok(db['job:thief'].examples.includes('chara:fiama'));
  for(const [id,e] of Object.entries(db)) for(const ref of e.examples??[]) assert.ok(db[ref].identityLinks.includes(id));
});
test('additional source families keep their own IDs, labels, and valid links',()=>{
  assert.equal(db['job:warrior']?.kind,'job');
  assert.equal(db['race:fairy'].baseStats.STR,3);
  assert.equal(db['status:42'].condition.duration,'p/4+10');
  assert.equal(db['element:1202'].name,'Fast Learner');
  assert.ok(db['zone:olvina']);
  assert.equal(db['zone:startVillage'],undefined);
  assert.equal(db['chara:test_chicken'],undefined);
  assert.ok(db['chara:nola']);
  assert.ok(!db['chara:bat'].identityLinks.includes('job:none'));
  assert.ok(db['chara:loytel'].identityLinks.includes('job:gunner'));
  for(const entry of Object.values(db)) for(const id of entry.identityLinks??[]) assert.ok(db[id],id);
});
test('process index distinguishes fixed yields from conditional operations',()=>{
  const plank=db['process:12'];
  assert.equal(plank?.process.station,'thing:sawmill');
  assert.equal(plank.process.quantity,2);
  assert.deepEqual(plank.process.inputs,[['thing:log']]);
  assert.equal(db['process:28'].process.quantity,null);
  assert.equal(db['process:25'].process.output,null);
  assert.ok(db['thing:log'].usedBy.includes('process:12'));
  assert.equal(Object.values(db).filter(e=>e.kind==='process').length,70);
  assert.ok(d.farm.methods['thing:plank'].some(m=>m.outputQuantity===2 && m.station==='thing:sawmill'));
  for(const entry of Object.values(db).filter(e=>e.process)) {
    const p=entry.process;
    if(p.station)assert.ok(db[p.station]);
    if(p.output)assert.ok(db[p.output]);
  }
});
test('live status wiring resolves actual pinned aliases and caps',async()=>{
  const {conditionPreview}=await import('../site/condition.mjs');
  const statuses=Object.values(db).filter(e=>e.condition && conditionPreview(e.condition,100));
  assert.equal(statuses.length,4);
  assert.equal(conditionPreview(db['status:34'].condition,10000,'SpSpeedDown').duration,499);
  assert.equal(conditionPreview(db['status:42'].condition,100).duration,35);
});
test('all catalog crafts have navigable Farm routes and retain per-option quantities',()=>{
  const hammer=d.farm.methods['thing:hammer']?.find(m=>m.kind==='directCraft');
  assert.equal(hammer?.station,'thing:factory_tinker');
  assert.deepEqual(hammer.inputs[0].options,[{item:'thing:rock',quantity:2},{item:'thing:ingot',quantity:1}]);
  for(const [key,r] of Object.entries(d.crafting)) {
    if(!db[r.output])continue;
    assert.equal(db[r.output].farmTarget,r.output,key);
    assert.ok(d.farm.methods[r.output].some(m=>m.kind==='directCraft'),key);
  }
});
test('item pages use pinned families, recipes and reverse uses',()=>{
  assert.equal(db['thing:bed']?.kind,'furniture');
  assert.equal(db['thing:734'].kind,'food');
  assert.equal(db['thing:millstone'].kind,'station');
  assert.equal(db['thing:millstone'].craftSites.includes('zone:noyel'),true);
  assert.equal(db['thing:hammer'].craftRecipe,'recipe:hammer');
  assert.ok(db['thing:ingot'].usedBy.includes('thing:hammer'));
  assert.equal(db['thing:734'].dishRecipe,'recipe:734');
  assert.ok(findEntries(d,'bed','furniture').length);
  assert.equal(db['thing:windbow'],undefined);
  for(const entry of Object.values(db)) {
    assert.ok(categories[entry.kind]);
    for(const id of [...(entry.usedBy??[]),...(entry.craftSites??[])]) assert.ok(db[id],id);
  }
});
