import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findRecipes, enhancementOdds} from '../site/crafting.mjs';

const data = JSON.parse(readFileSync(new URL('../data/local/ingredients.json', import.meta.url)));

test('a pinned hammer recipe retains alternative quantities and links the fixed tinkerer station', () => {
  const hammer=findRecipes(data,'hammer').find(r=>r.id==='recipe:hammer');
  assert.equal(hammer?.station,'thing:factory_tinker');
  assert.equal(hammer.learning,'always_known');
  assert.deepEqual(hammer.stationSites,['zone:tinkerCamp']);
  assert.deepEqual(hammer.slots[0].options,[{item:'thing:rock',quantity:2},{item:'thing:ingot',quantity:1}]);
  assert.ok(findRecipes(data,'hammer tinker ingot').some(r=>r.id===hammer.id));
  assert.deepEqual(findRecipes(data,'bed')[0].stationSites,['zone:mysilia']);
});

test('craft quality separates recipe difficulty, familiarity, and the static bypass', async () => {
  const {craftQuality} = await import('../site/crafting.mjs');
  assert.deepEqual([15,16,19,20,30,40].map(skill => craftQuality({skill,difficulty:20})), [-10,0,0,10,20,20]);
  assert.equal(craftQuality({skill:20,difficulty:20,familiarity:10}),40);
  assert.equal(craftQuality({skill:16,difficulty:20,familiarity:10}),0);
  assert.equal(craftQuality({skill:20,difficulty:20,staticLevel:true}),0);
});

test('harvest checks distinguish the Obsidian vein from raw hardness and let exact ties pass', async () => {
  const {harvestCheck} = await import('../site/crafting.mjs');
  const inputs = {base:10,hardness:60,objectHp:150,toolHardness:60,efficiency:100};
  assert.deepEqual(harvestCheck({...inputs,skill:26}), {required:100,power:99,passes:false,workEfficiency:70,minSkill:27});
  assert.equal(harvestCheck({...inputs,skill:27}).passes,true);
  assert.equal(harvestCheck({...inputs,skill:0,gathering:true}).passes,true);
  assert.equal(harvestCheck({...inputs,skill:26,blessing:1}).power,100);
  assert.equal(harvestCheck({base:1,hardness:10,skill:0,toolHardness:10,efficiency:25}).power,2);
});

test('chopping an existing log uses axe material hardness, not Lumberjacking level', async () => {
  const {splitLog}=await import('../site/crafting.mjs');
  assert.deepEqual(splitLog(20), {progress:[9,21], planks:[1,2]});
  assert.deepEqual(splitLog(56), {progress:[5,12], planks:[1,2]});
  assert.deepEqual(splitLog(220), {progress:[2,4], planks:[1,2]});
  assert.deepEqual(splitLog(1000).progress,[2,2]);
});

test('finds bed by name, localization, station, or ingredient without inventing matches', () => {
  const [bed] = findRecipes(data, 'bed');
  assert.equal(bed.station, 'thing:factory_wood');
  assert.equal(bed.skill, 'carpentry');
  assert.equal(bed.recipeLevel, 1);
  assert.equal(bed.learning, 'inspiration_candidate');
  assert.deepEqual(bed.slots.map(({quantity, item, color}) => [quantity, item, color]),
    [[4, 'thing:log', false], [4, 'thing:dye', true]]);
  for (const q of [data.records['thing:bed'].nameJa, "carpenter's table", 'dye']) {
    assert.ok(findRecipes(data, q).some(r => r.id === bed.id));
  }
  assert.deepEqual(findRecipes(data, '<unknown>'), []);
  const torch = findRecipes(data,'torch').find(r=>r.output==='thing:torch');
  assert.equal(torch?.station,'thing:workbench');
  assert.deepEqual(torch.slots.map(s=>[s.item,s.quantity]),[['thing:log',2],['thing:resin',1]]);
  assert.ok(Object.keys(data.crafting).length>=190);
  const [bonfire] = findRecipes(data, 'bonfire');
  assert.equal(bonfire.learning, 'always_known');
  assert.equal(bonfire.station, null);
  assert.equal(bonfire.skill, "handicraft");
  assert.equal(findRecipes(data, "carpenter's table").find(r => r.output === "thing:factory_wood").skill, "handicraft");
});

test('artifact quality overrides eligible categories at creation',()=>{
  const recipes=Object.values(data.crafting);
  assert.equal(recipes.filter(r=>r.enhancementRule==='ordinary').length,251);
  for(const key of ['altar_chaos','xmas_tree']) assert.equal(data.crafting['recipe:'+key].enhancementRule,'artifact');
  for(const key of ['bed','11']) assert.equal(data.crafting['recipe:'+key].enhancementRule,'ordinary');
  assert.equal(data.crafting['recipe:hammer'].enhancementRule,'category');
});

test('craft enhancement odds follow deficit, familiarity and cap boundaries',()=>{
  const roll=(key,bonus)=>enhancementOdds(data.crafting['recipe:'+key],bonus);
  assert.equal(roll('11',0),null);
  assert.equal(roll('xmas_tree',10),null);
  assert.deepEqual(roll('11',-10),{counts:{0:17,1:1},denominator:18});
  assert.deepEqual(roll('11',20).counts,{0:1500,4:137,5:77,6:47,7:27,8:12});
  assert.deepEqual(roll('11',1000),roll('bed',60));
  assert.equal(roll('11',60).counts[12],12);
  for(const recipe of Object.values(data.crafting)) {
    for(const bonus of [-100,-10,0,10,20,30,40,50,60,1000]) {
      const odds=enhancementOdds(recipe,bonus);
      if(recipe.enhancementRule!=='ordinary'||!bonus) assert.equal(odds,null);
      else assert.equal(Object.values(odds.counts).reduce((a,b)=>a+b),odds.denominator);
    }
  }
});

test('scoped bed branch includes no enhancement and adds up exactly; pizza is ineligible', () => {
  const [bed] = findRecipes(data, 'bed');
  const branch = enhancementOdds(bed, 10);
  assert.equal(branch.denominator, 1800);
  assert.deepEqual(branch.counts, {0: 1500, 3: 137, 4: 77, 5: 47, 6: 27, 7: 12});
  assert.equal(Object.values(branch.counts).reduce((a,b) => a+b, 0), branch.denominator);
  assert.equal(enhancementOdds(bed, 9), null);
  assert.equal(enhancementOdds(findRecipes(data, 'pizza')[0], 10), null);
});
