import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {weaponPreview, weaponMode, hitChance} from '../site/weapons.mjs';
const data = JSON.parse(readFileSync(new URL('../data/local/ingredients.json', import.meta.url)));

test('all eleven weapon masteries and Throwing have appropriate calculator modes', () => {
  const skills = Object.values(data.database).filter(x=>x.kind==='skill' && x.category==='Weapon');
  assert.equal(skills.length, 11);
  assert.ok(skills.every(x=>weaponMode(x.evidence.key)));
  assert.equal(weaponMode('100'), 'martial');
  assert.equal(weaponMode('108'), 'throw');
  assert.equal(weaponMode('109'), 'ranged');
  assert.equal(weaponMode('306'), null);
});

test('Axe bench case isolates weapon skill and preserves integer breakpoints', () => {
  const inputs = {governing:30,dexterity:20,combat:0,targetEvasion:50};
  const {current, baseline} = weaponPreview('melee', {...inputs, skill:50});
  assert.deepEqual([baseline.damageMultiplier, baseline.hitScore], [1.2,65]);
  assert.deepEqual([current.damageMultiplier, current.hitScore], [1.7,111]);
  assert.equal(current.chance, 0.7045157657657658);
  assert.equal(weaponPreview('melee', {...inputs,skill:51}).current.damageMultiplier, 1.7);
});

test('hit probability agrees with exhaustive enumeration, ties and automatic rolls', () => {
  for(let h=0;h<20;h++) for(let e=0;e<20;e++) {
    let wins=0;
    for(let i=0;i<h;i++) for(let j=0;j<e;j++) wins += Number(i>=j);
    const p = .05 + .95**2 * (h<1 ? 0 : e<1 ? 1 : wins/(h*e));
    assert.ok(Math.abs(hitChance(h,e)-p)<1e-12);
  }
});

test('ranged distance, two-handed style, unarmed dice and throwing have distinct behavior', () => {
  assert.equal(weaponPreview('ranged',{skill:0,governing:30,dexterity:20,targetEvasion:50, distance:4,bestDistance:4}).current.hitScore,74);
  assert.equal(weaponPreview('melee',{skill:0,governing:30,dexterity:20,targetEvasion:50,twoHand:15}).current.hitScore,95);
  assert.deepEqual(weaponPreview('martial',{skill:40,governing:30,dexterity:20}).current.dice,{count:6,sides:8,bonus:4});
  assert.deepEqual(weaponPreview('throw',{skill:40,governing:30,dexterity:20,weight:1000,hardness:40}).current.dice,{count:2,sides:16,bonus:3});
  assert.throws(()=>weaponPreview('melee',{skill:1.5}),/whole number/i);
});
