import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const db=JSON.parse(readFileSync(new URL('../data/local/ingredients.json',import.meta.url))).database;

test('food shops, random chests and named shop extras link back to the exact sellers',()=>{
  const stock=id=>db['chara:'+id].stock??[];
  assert.deepEqual(db['thing:ration'].sellers,['chara:merchant_inn','chara:merchant_inn_fox','chara:merchant_inn_fox2']);
  assert.equal(db['thing:chest_gamble'].sellers.length,5);
  assert.ok(stock('merchant_inn').some(x=>x.item==='thing:ration' && x.amount==='2–5'));
  assert.ok(stock('girl_blue').some(x=>x.item==='thing:779'));
  assert.ok(!stock('merchant_general').some(x=>x.item==='thing:779'));
  assert.match(stock('merchant_magic').find(x=>x.item==='thing:letter_trial').condition,/Lumiest.*25%/);
  assert.match(stock('merchant_plat').find(x=>x.item==='thing:lucky_coin').condition,/restock/i);
  for(const [id,v] of Object.entries(db)) for(const {item} of v.stock??[]) assert.ok(db[item].sellers.includes(id));
});
