import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const db=JSON.parse(readFileSync(new URL('../data/local/ingredients.json',import.meta.url))).database;

test('shops distinguish gold bars, orens and criminal access even for similar merchants',()=>{
  const trade=id=>db['chara:'+id].trade;
  for(const id of ['loytel','fiama','nino','scholar','merchant_travel']) {
    assert.equal(trade(id)?.currency,'thing:money2');
    assert.equal(trade(id).buysItems,false);
    assert.ok(db['thing:money2'].shops.includes('chara:'+id));
  }
  for(const id of ['farris','merchant_travel2','merchant_black']) {
    assert.equal(trade(id).currency,'thing:money');
    assert.equal(trade(id).buysItems,true);
  }
  for(const id of ['merchant_travel','merchant_travel2','merchant_black']) assert.equal(trade(id).allowsCriminal,true);
  assert.equal(trade('fiama').allowsCriminal,false);
  assert.match(db['chara:merchant_black'].service.access,/rank 4.*Derphy.*Port Kapul/);
  assert.equal(trade('merchant_plat'),undefined);
});

test('Fiama and Nino have different starter shops; Farris adds a tax chest in Survival',()=>{
  const rows=id=>db['chara:'+id].stock??[];
  assert.deepEqual(db['thing:board_home'].sellers,['chara:fiama','chara:nino']);
  assert.deepEqual(db['thing:machine_gene2'].sellers,['chara:nino']);
  assert.equal(rows('fiama').find(x=>x.item==='thing:rp_food').condition.includes('Level 5'),true);
  assert.match(rows('nino').find(x=>x.item==='thing:rp_food').condition,/Level 10/);
  assert.equal(rows('nino').find(x=>x.item==='thing:beehive').form,'Recipe');
  assert.equal(rows('fiama').find(x=>x.item==='element:2119').form,'Plan');
  assert.match(rows('farris').find(x=>x.item==='thing:chest_tax').condition,/Survival/);
  assert.deepEqual(rows('farris').filter(x=>x.form==='Scroll').map(x=>x.item).sort(),['spell:SpEvac','spell:SpReturn']);
});

test('Loytel Mart upgrade picks preserve roll order and supported +2 forms',()=>{
  const rows=db['thing:loytel_mart'].stock.filter(r=>r.upgrade);
  assert.deepEqual(rows.filter(r=>r.upgrade===1).map(r=>[r.item,r.oneIn]),[
    ['thing:monsterball',10],['thing:rp_random',30],['thing:map_treasure',100],['thing:water',40],['thing:1165',1000]]);
  const magic=rows.filter(r=>r.upgrade===2);
  assert.equal(magic.length,7);
  assert.equal(magic.find(r=>r.item==='spell:SpSummonMonster').form,'Spellbook or scroll');
  assert.equal(magic.find(r=>r.item==='spell:SpSummonFish').form,'Spellbook');
  for(const id of ['SpSummonDragon','SpSummonImotoroid','SpSummonPutty','SpRebirth'])
    assert.ok(!magic.some(r=>r.item==='spell:'+id));
  assert.ok(db['thing:1165'].sellers.includes('chara:merchant_eco'));
});

test('Loytel sells boards, while his vending machine and junk shops roll locked chests',()=>{
  const mart=db['thing:loytel_mart'],loytel=db['chara:loytel'];
  assert.deepEqual(db['thing:board_build'].sellers,['chara:loytel']);
  assert.match(loytel.stock.find(x=>x.item==='thing:rp_block').condition,/restock/);
  assert.deepEqual(db['thing:ticket_massage'].sellers,['thing:loytel_mart']);
  assert.match(mart.stockAccess,/installed.*faction/i);
  for(const [id,chance] of [['chest3','16.2%'],['chest_boss','2%'],['chest_treasure','1.8%']]) {
    const key='thing:'+id;
    assert.deepEqual(db[key].sellers,['chara:merchant_junk','thing:loytel_mart']);
    for(const seller of db[key].sellers) assert.ok(db[seller].stock.find(x=>x.item===key).condition.includes(chance));
  }
});

test('festival dates link only shops with a local selection, not guaranteed NPCs',()=>{
  for(const [town,month] of Object.entries({olvina:3,kapul:6,yowyn:9,noyel:12})) {
    const event=db['zone:'+town].festival;
    assert.equal(event?.month,month);
    assert.equal(event.level,0);
    assert.deepEqual(event.shops,town==='kapul'?['chara:merchant_lamp']:['chara:merchant_festival','chara:merchant_lamp']);
    for(const id of event.shops) assert.ok(db[id].stock.some(r=>r.town==='zone:'+town));
  }
  assert.equal(db['zone:mysilia'].festival,undefined);
});

test('festival shops separate town draws from fixed extras and shared choices',()=>{
  const rows=db['chara:merchant_festival'].stock??[];
  const row=id=>rows.find(x=>x.item==='thing:'+id);
  assert.equal(rows.length,23);
  assert.equal(new Set(rows.map(x=>x.item)).size,23);
  assert.equal(row('holyFeather').town,'zone:noyel');
  assert.equal(row('1085').amount,'1');
  assert.equal(row('1081').town,undefined);
  assert.equal(row('1125').town,'zone:olvina');
  assert.equal(row('hat_witch').town,'zone:yowyn');
  assert.equal(row('xmas_blackcat').weight,2);
  assert.equal(row('xmas_ball').weight,3);
  assert.equal(rows.filter(x=>x.town==='zone:noyel' && x.weight).reduce((n,x)=>n+x.weight,0),13);
  assert.deepEqual(db['thing:xmas_ball'].sellers,['chara:merchant_festival']);
});

test('festival lamps keep same-name lanterns separate from shared lamps',()=>{
  const rows=db['chara:merchant_lamp'].stock??[];
  assert.equal(rows.length,15);
  assert.deepEqual(rows.filter(x=>x.town==='zone:olvina').map(x=>x.item),['thing:1070','thing:1071']);
  assert.equal(rows.filter(x=>x.town==='zone:kapul').length,6);
  assert.equal(rows.filter(x=>!x.town).length,4);
});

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
