import test from 'node:test';
import assert from 'node:assert/strict';
import { conditionPreview } from '../site/condition.mjs';

test('supports only pinned, verified duration rules', () => {
  assert.deepEqual(conditionPreview({ alias: 'ConHero', duration: 'p/4+10', durationMax: '0' }, 100), { duration: 35, cap: null });
  assert.deepEqual(conditionPreview({ alias: 'ConHolyVeil', duration: 'p/6+5', durationMax: '0' }, 60), { duration: 15, cap: null });
  assert.deepEqual(conditionPreview({ alias: 'ConBuffStats', duration: 'p/8+5', durationMax: '999' }, 100, 'SpSpeedUp'), { duration: 8, cap: null });
});

test('applies Slow cap before Speed/Slow halving', () => {
  assert.deepEqual(conditionPreview({ alias: 'ConBuffStats', duration: 'p/8+5', durationMax: '999' }, 10000, 'SpSpeedDown'), { duration: 499, cap: 999 });
});

test('returns null for unsupported, mismatched, or invalid inputs', () => {
  assert.equal(conditionPreview({ alias: 'ConPoison', duration: 'p/4', durationMax: '0' }, 100), null);
  assert.equal(conditionPreview({ alias: 'ConHero', duration: 'p/4+11', durationMax: '0' }, 100), null);
  assert.equal(conditionPreview({ alias: 'ConHero', duration: 'p/4+10', durationMax: '0' }, -1), null);
  assert.equal(conditionPreview({ alias: 'ConHero', duration: 'p/4+10', durationMax: '0' }, NaN), null);
});

test('does not evaluate arbitrary CSV expressions', () => {
  assert.equal(conditionPreview({ alias: 'ConHero', duration: 'globalThis.process.exit()', durationMax: '0' }, 1), null);
});
