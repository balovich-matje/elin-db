import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {categories,findEntries} from '../site/database.mjs';
const d=JSON.parse(readFileSync(new URL('../data/local/ingredients.json',import.meta.url)));
const db=d.database;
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
