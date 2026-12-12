import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaults, calculate, encode, decode} from '../site/cooking.mjs';

const data = JSON.parse(readFileSync(new URL('../data/local/ingredients.json', import.meta.url)));
const season = (state, item) => {state.slots[1] = {item, raw: null, decayed: false};};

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
