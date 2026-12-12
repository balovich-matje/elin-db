import {test} from 'node:test';
import assert from 'node:assert/strict';

test('no-reward worship previews suppress conventional thresholds and gate Void bonuses', async () => {
  const {faithAt,breakpoints}=await import('../site/gods.mjs');
  const w={voidFaith:true,bonuses:[{id:70,value:8}],petAt:null,artifactAt:null};
  assert.deepEqual(faithAt(w,{piety:30}),{bonuses:[],petEligible:false,artifactReady:false});
  assert.deepEqual(breakpoints(w,30,{}),[0,30]);
  assert.ok(faithAt(w,{piety:30,twilight:1}).bonuses[0].value>0);
});
import {readFileSync} from 'node:fs';
import {faithAt, breakpoints, groupedBonuses, apostleAction} from '../site/gods.mjs';
const db = JSON.parse(readFileSync(new URL('../data/local/ingredients.json', import.meta.url))).database;
const earth = db['religion:earth'].worship;

test('Earth Hammer splits the six worship-gated effects from wielder effects', () => {
  assert.deepEqual(earth.artifact.traits.filter(x => x.faction).map(x => x.alias).sort(),
    ['EDR', 'PDR', 'STR', 'negateBlind', 'negateFear', 'resMind']);
  assert.deepEqual(earth.artifact.traits.filter(x => !x.faction).map(x => x.alias).sort(),
    ['SpEarthquake', 'mining', 'r_life']);
  assert.deepEqual(earth.artifact.materialTraits.map(x => x.alias), ['END']);
});

test('Earthquake models the proc dice and target modifiers separately from the weapon hit', async () => {
  const {earthquakeProc, earthquakeDamage} = await import('../site/gods.mjs');
  const proc = earthquakeProc(30, 100);
  assert.deepEqual(proc, {chance:16, power:637, dice:22, sides:23});
  assert.equal(earthquakeProc(30, 100, 25).power, 679);
  assert.equal(earthquakeDamage(proc, 101, 6), 84);
  assert.equal(earthquakeDamage(proc, 101, 6, {levitating:true}), 41);
  assert.equal(earthquakeDamage(proc, 101, 6, {gravity:true, levitating:true}), 843);
  assert.equal(earthquakeDamage(proc, 101, 6, {gravity:true, large:true}), 421);
});

test('apostle Intelligence is identified as the internal NPC behavior stat', () => {
  const stat = earth.pet.attributes.find(x => x.alias === 'INT');
  assert.equal(stat.id, 80);
  assert.match(stat.help, /opening doors/);
});

test('matches Stable integer arithmetic and sequential manual-prayer gates', () => {
  const at = p => faithAt(earth, {piety:p});
  assert.deepEqual(at(0).bonuses.map(x=>x.value), [2,3,3,3,2,2]);
  assert.deepEqual(at(30).bonuses.map(x=>x.value), [6,9,9,9,7,7]);
  assert.equal(at(14).petEligible, false);
  assert.equal(at(15).petEligible, true);
  assert.equal(at(29).artifactReady, false);
  assert.equal(at(30).artifactReady, true); // Threshold reached, not proof of collection.
  assert.equal(faithAt(earth, {piety:0, days:100, devout:1, twilight:1}).bonuses[0].value, 6);
  assert.throws(()=>at(-1), /piety/i);
});
test('distinguishes identical piety with different worship histories and explains the Earth perk', () => {
  const example = faithAt(earth, {piety:30,days:900});
  assert.deepEqual(example.bonuses.map(x=>x.value), [14,21,19,21,15,15]);
  const groups = groupedBonuses(earth, example);
  assert.deepEqual(groups.attribute.map(x=>x.alias), ['STR','END']);
  assert.equal(groups.skill.length, 4);
  assert.match(groups.other[0].text, /10%.*physical.*elemental/);
});
test('Nature’s Embrace uses the recruit baseline, not its AI use rating or player tooltip', () => {
  const action = apostleAction(earth.pet, earth.pet.abilities.find(x=>x.alias==='SpHOT'));
  assert.equal(action.aiUse, 50);
  assert.equal(action.cost, '6 MP');
  assert.equal(action.castChance, 95);
  assert.equal(action.power, 90);
  assert.equal(action.duration, 7);
  assert.equal(action.healing, '1d5+1');
});

test('lists every numeric change and reward boundary through the selected cap', () => {
  const points = breakpoints(earth, 30, {});
  assert.equal(points[0], 0);
  assert.equal(points.at(-1), 30);
  assert.ok(points.includes(15));
  const vals = p=>faithAt(earth,{piety:p}).bonuses.map(x=>x.value).join();
  for(let p=1;p<30;p++) if(vals(p)!==vals(p-1)) assert.ok(points.includes(p));
  assert.deepEqual(breakpoints(earth, 1, {}), [0,1]);
});
test('Itzpalt and Jure expose pinned reward details and map-backed altars', () => {
  const element = db['religion:element'].worship, healing = db['religion:healing'].worship;
  assert.equal(element.pet.id, 'exile');
  assert.deepEqual(element.pet.abilities.map(a => a.name), ['Magic Arrow', 'Nether Arrow', 'Darkness Arrow']);
  assert.equal(element.artifact.id, 'staff_element');
  assert.equal(element.artifact.penetration, 0);
  assert.equal(healing.pet.id, 'defender');
  assert.equal(healing.artifact.id, 'pole_holy');
  assert.equal(healing.artifact.penetration, 40);
  assert.deepEqual(element.altar.locations, ['Truce Ground']);
  assert.deepEqual(healing.altar.locations, ['Truce Ground', 'Noyel']);
  assert.deepEqual([element.altar.weight, healing.altar.weight], [440, 560]);
  assert.deepEqual(element.artifact.traits.filter(x => x.faction).map(x => x.alias).sort(),
    ['encSpell', 'resCold', 'resFire', 'resLightning']);
  assert.equal(healing.artifact.traits.find(x => x.alias === 'negateFear').faction, true);
});

test('apostle action labels distinguish repeated arrows, upgraded healing and party aim', () => {
  const exile = db['religion:element'].worship.pet, defender = db['religion:healing'].worship.pet;
  const arrow = apostleAction(exile, exile.abilities[0]);
  const [heal, veil, revive] = defender.abilities.map(a => apostleAction(defender, a));
  assert.deepEqual([arrow.aiUse, arrow.projectiles, arrow.cost], [80, 2, '1 MP']);
  assert.deepEqual([heal.name, heal.cost, heal.aiUse], ['Cure Critical Wound', '7 MP', 60]);
  assert.deepEqual([veil.party, veil.cost, veil.aiUse], [true, '10 MP for one target', 60]);
  assert.deepEqual([revive.aiUse, revive.cooldown], [100, 400]);
});

test('all ten gods with standard rewards expose full reward profiles', () => {
  const gods=Object.values(db).filter(e=>e.kind==='god');
  assert.equal(gods.filter(e=>e.worship?.pet && e.worship.artifacts.length).length,10);
  for(const [key,pet,item,places] of [
    ['trickery','white_vixen','kogitsunemaru',['Mifu Village']],
    ['moonshadow','fox_maid','sword_muramasa2',['Nefu Village']],
    ['strife','militant','warmonger',['Where Winds Rest','Aquli Teola']],
  ]) {
    const w=db[`religion:${key}`].worship;
    assert.equal(w.pet.id,pet);
    assert.equal(w.artifacts[0].id,item);
    assert.deepEqual(w.altar.locations,places);
  }
  const trick=db['religion:trickery'].worship;
  assert.equal(trick.artifact.traits.find(t=>t.alias==='permaCurse').faction,false);
  assert.equal(trick.artifact.traits.find(t=>t.alias==='noDamage').faction,true);
  assert.deepEqual(trick.pet.abilities.map(a=>[a.name,a.spell]),
    [['Nether Missile',true],['Holy Missile',true],['Nether Funnel',true],['Holy Funnel',true]]);
  assert.deepEqual(db['religion:moonshadow'].worship.artifact.traits.filter(t=>t.faction).map(t=>t.alias).sort(),['absorbMP','eleNether','levitation']);
});

test('special deity pages distinguish Void worship from non-joinable gods', () => {
  const [eyth,yakasha,elin]=['eyth','oblivion','harmony'].map(k=>db[`religion:${k}`]);
  assert.deepEqual([eyth,yakasha,elin].map(e=>e.worshipAccess),['sacredTwilight','notJoinable','notJoinable']);
  for (const god of [yakasha,elin]) {
    assert.equal(god.faithPreview,undefined);
    assert.equal(god.rewardReference,null);
    assert.ok(god.nominalBonuses.length>0);
  }
  assert.equal(eyth.faithPreview.petAt,null);
  assert.equal(eyth.faithPreview.artifactAt,null);
});

test('Black Angel’s Speed and Slow report a fresh condition at recruit-baseline power',()=>{
  const angel=db['religion:wind'].worship.pet;
  for(const [alias,modifier] of [['SpSpeedUp',34],['SpSpeedDown',-34]]) {
    const result=apostleAction(angel,angel.abilities.find(a=>a.alias===alias));
    assert.equal(result.power,90);
    assert.deepEqual(result.speed,{modifier,turns:8});
  }
});

test('Wind and Machine retain both artifacts with per-item reforge rules', () => {
  const wind = db['religion:wind'].worship, machine = db['religion:machine'].worship;
  assert.deepEqual(wind?.artifacts?.map(a => a.id), ['shirt_wind','windbow']);
  assert.deepEqual(machine?.artifacts?.map(a => a.id), ['cloak_mani','gun_mani']);
  const [wrap, bow] = wind.artifacts, [ring, gun] = machine.artifacts;
  assert.deepEqual(wrap.offense, []);
  assert.deepEqual(bow.offense, [2,23,4,11]);
  assert.deepEqual(ring.offense, []);
  assert.deepEqual(gun.offense, [8,9,7,2]);
  assert.deepEqual(wrap.traits.filter(x => x.faction).map(x => x.alias).sort(),
    ['SPD','evasionPerfect','levitation','negateParalysis','travelSpeed']);
  assert.deepEqual(ring.traits.filter(x => x.faction).map(x => x.alias).sort(),
    ['bane_god','boostMachine','negateNeckHunt','resSound','weaponGun']);
  assert.ok([...bow.traits, ...gun.traits].every(x => !x.faction));
  assert.deepEqual(wind.pet.abilities.map(a => [a.alias,a.aiUse]), [['ActInsult',100],['SpSpeedUp',50],['SpSpeedDown',50]]);
  assert.deepEqual(machine.pet.abilities, []);
  assert.ok(machine.pet.traits.some(t => t.alias === 'featReboot'));
  assert.deepEqual([wind.altar.weight, machine.altar.weight], [240,480]);
  for (const w of [wind,machine]) {
    assert.equal(faithAt(w,{piety:29}).artifactReady,false);
    assert.equal(faithAt(w,{piety:30}).artifactReady,true);
  }
});

test('three reward pairs resolve with base pet and artifact stats', () => {
  const pairs = [['earth','golden_knight','blunt_earth',100],['harvest','fairysan','scythe_kumi',140],['luck','cat_black','luckydagger',170]];
  for (const [id,pet,artifact,speed] of pairs) {
    const w=db[`religion:${id}`].worship;
    assert.equal(w.pet.id,pet);
    assert.equal(w.artifact.id,artifact);
    assert.equal(w.pet.attributes.find(x=>x.alias==='SPD').min,speed);
    assert.ok(w.pet.traits.length && w.pet.abilities.length && w.artifact.traits.length);
  }
  assert.equal(earth.artifact.offense.join(','), '2,34,-8,25');
  for (const [id, material, weight] of [['earth','adamantite',800],['harvest','topaz',320],['luck','mica',80]]) {
    const altar = db[`religion:${id}`].worship.altar;
    assert.equal(altar.material, material);
    assert.equal(altar.weight, weight);
    assert.ok(altar.locations.includes('Truce Ground'));
  }
});
