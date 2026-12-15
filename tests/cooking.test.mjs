import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaults, calculate, encode, decode, cookingSlots} from '../site/cooking.mjs';

const data = JSON.parse(readFileSync(new URL('../data/local/ingredients.json', import.meta.url)));
const season = (state, item) => {state.slots[1] = {item, raw: null, decayed: false};};

test('all atlas dishes accept user-supplied ingredient values without inventing unknown nutrition',()=>{
  const dishes=Object.keys(data.recipes).filter(k=>k.startsWith('recipe:'));
  assert.equal(dishes.length,75);
  for(const dish of dishes) {
    assert.ok(data.cooking[dish],dish);
    const state=defaults(data,dish);
    for(const slot of state.slots) if(slot.item) {slot.item='manual';slot.raw=10;}
    assert.ok(Number.isInteger(calculate(data,state,dish).nutrition));
    assert.deepEqual(decode(data,encode(data,state,dish),dish),state);
  }
  const fish=defaults(data,'recipe:109');
  fish.slots[0].item='manual';
  assert.equal(calculate(data,fish,'recipe:109').nutrition,null);
  fish.slots[0].raw=15;
  assert.equal(calculate(data,fish,'recipe:109').nutrition,20);
  const takeout=defaults(data,'recipe:735'); takeout.skill=0;
  assert.equal(calculate(data,takeout,'recipe:735').failure,0);
  const stew=defaults(data,'recipe:zassouni'); stew.slots[0].raw=10;
  assert.equal(calculate(data,stew,'recipe:zassouni').nutrition,20);
});

test('verified origins and nonfood pebbles cover all regular slots',()=>{
  assert.ok(cookingSlots(data,'recipe:105',0)[1].options.includes('thing:_milk'));
  const fish=cookingSlots(data,'recipe:109',0)[0];
  assert.ok(fish.options.includes('thing:62'));
  assert.ok(!fish.options.includes('thing:apple'));
  const missing=[];
  for(const dish of Object.keys(data.cooking)) {
    for(const slot of cookingSlots(data,dish,0)) {
      if(!slot.options.some(x=>x!=='manual')) missing.push([dish,slot.raw]);
      for(const ref of slot.options) if(ref!=='manual') {
        assert.ok(Number.isInteger(data.records[ref].rawNutrition));
        if(slot.amounts) assert.ok(slot.amounts[ref]>0);
      }
    }
  }
  assert.deepEqual(missing,[]);
  assert.equal(data.records['thing:stone'].rawNutrition,0);
});

test('tier scales attribute and potential separately; inversion happens before summing',()=>{
  const dish='recipe:109', s=defaults(data,dish);
  s.slots[0].item='thing:62';
  const base=calculate(data,s,dish);
  assert.deepEqual(base.traitLevels,{END:-2,DEX:2,sustain_DEX:4});
  for(const [tier,dex,pot] of [[1,2,6],[2,5,13],[3,7,19]]) {
    s.slots[0].tier=tier;
    const r=calculate(data,s,dish);
    assert.equal(r.traitLevels.DEX,dex);
    assert.equal(r.traitLevels.sustain_DEX,pot);
    assert.equal(r.traitLevels.END,-dex);
    assert.equal(r.nutrition,base.nutrition);
    assert.deepEqual(decode(data,encode(data,s,dish),dish),s);
  }
  s.slots[0].tier=4;
  assert.throws(()=>calculate(data,s,dish),/ingredient/);
  const lunch='recipe:lunch_dystopia';
  assert.equal(calculate(data,defaults(data,lunch),lunch).traitLevels.STR,-4);
});

test('quality ceiling uses familiarity, not the finished quality rating',()=>{
  const state=defaults(data);
  assert.equal(calculate(data,state).qualityCap,10);
  state.familiarity=5;
  assert.equal(calculate(data,state).qualityCap,30);
  state.skill-=1;
  assert.equal(calculate(data,state).qualityCap,0);
  state.familiarity=-1;
  assert.throws(()=>calculate(data,state),/cooking inputs/);
});

test('weed stew offers real alternatives and an optional herb',()=>{
  const dish='recipe:zassouni', [base,herb]=cookingSlots(data,dish,0);
  assert.deepEqual(base.options,['thing:grass','thing:pasture','manual']);
  assert.deepEqual(base.amounts,{'thing:grass':5,'thing:pasture':5});
  assert.ok(herb.options.includes('thing:herb_red'));
  const state=defaults(data,dish);
  assert.equal(calculate(data,state,dish).nutrition,11);
  state.slots[0].item='thing:pasture';state.slots[1].item='thing:herb_red';
  assert.equal(calculate(data,state,dish).nutrition,12);
  assert.deepEqual(decode(data,encode(data,state,dish),dish),state);
});

test('bread has its own slots, including Gourmet’s extra seasoning slot', () => {
  const dish='recipe:666', state=defaults(data,dish);
  assert.equal(state.skill,1);
  assert.equal(calculate(data,state,dish).nutrition,14);
  assert.equal(data.recipes[dish].slots.length,2);
  state.gourmet=2;
  assert.equal(calculate(data,state,dish).nutrition,14);
  state.slots.push({item:'thing:sugar',raw:20,decayed:false});
  assert.equal(calculate(data,state,dish).nutrition,32);
  assert.deepEqual(decode(data,encode(data,state,dish),dish),state);
  assert.throws(()=>decode(data,encode(data,state,dish)),/dish/);
});

test('all five slots count, including empty ones; Gourmet rank 3 and each substitution change nutrition', () => {
  const state = defaults(data);
  assert.equal(calculate(data, state).nutrition, 13); // 5 + trunc(10 * 80/100)
  season(state, 'thing:yeast');
  assert.equal(calculate(data, state).nutrition, 15);
  season(state, 'thing:sugar');
  assert.equal(calculate(data, state).nutrition, 14);
  state.gourmet = 3;
  assert.equal(calculate(data, state).nutrition, 13);
});

test('skill boundary and spoiled inputs are separate from the successful dish', () => {
  const state = defaults(data);
  assert.equal(calculate(data, state).failure, 0);
  state.skill -= 1;
  assert.equal(calculate(data, state).failure, 0.045); // 45 winning ordered pairs out of 1000
  state.slots[0].decayed = true;
  assert.equal(calculate(data, state).spoiled, true);
});

test('round trip pins build, preserves ingredient edits and rejects invalid slots', () => {
  const state = defaults(data);
  season(state, 'thing:sugar');
  state.slots[1].raw = 23;
  assert.deepEqual(decode(data, encode(data, state)), state);
  const invalid = structuredClone(state);
  invalid.slots[1].item = 'thing:oven';
  assert.throws(() => calculate(data, invalid), /slot/);
  assert.throws(() => decode({...data, snapshot: {...data.snapshot, build:'other'}}, encode(data, state)), /build/);
});
