import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const db=JSON.parse(readFileSync(new URL('../data/local/ingredients.json',import.meta.url))).database;

test('magic stock shows the item form, not just the matching effect',()=>{
  const magic=id=>(db['chara:'+id].stock??[]).filter(x=>x.form).map(x=>[x.form,Number(db[x.item].evidence.key),x.amount]);
  for(const id of ['healer','priest']) assert.deepEqual(magic(id),[
    ['Potion',8400,'4–9'],['Potion',8401,'2–5'],['Potion',8402,'1–3']]);
  assert.deepEqual(magic('merchant_magic'),[8220,8221,8200,8201].map(id=>['Scroll',id,'4–9']));
  assert.deepEqual(magic('merchant_eco'),[['Scroll',9160,'5']]);
  assert.deepEqual(magic('rodwyn'),[['Spellbook',8790,'1'],... [8791,8792,8794].map(id=>['Potion',id,'3–5'])]);
  assert.deepEqual(magic('merchant_bread'),[]);
  assert.deepEqual(db['spell:SpHealLight'].sellers,['chara:healer','chara:priest']);
  assert.deepEqual(db['ability:SpTransmuteMimic'].sellers,['chara:rodwyn']);
  assert.equal(db['status:102'].sellers,undefined);
});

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
