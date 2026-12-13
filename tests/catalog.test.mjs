import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {categories,findEntries} from '../site/database.mjs';
const d=JSON.parse(readFileSync(new URL('../data/local/ingredients.json',import.meta.url)));
const db=d.database;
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
