/**
 * Narrow duration preview for mechanics confirmed against Stable EA 23.362 Patch 1.
 * CSV strings are matched literally; this deliberately does not parse/evaluate formulas.
 * `cap` is the positive stats.csv durationMax applied to the base duration; zero means
 * uncapped. Speed/Slow then halve the capped value (runtime integer division).
 * Preview is fresh successful application only; resistance, blockers, replacement,
 * target-specific adjustments and turn cadence are outside this module.
 */
import {speedCondition} from './mechanics.mjs';
const RULES = new Map([

  ['ConHero', { formula: 'p/4+10', sourceCap: '0', cap: null, divisor: 4, add: 10 }],
  ['ConHolyVeil', { formula: 'p/6+5', sourceCap: '0', cap: null, divisor: 6, add: 5 }],
  ['ConBane', { formula: 'p/50+10', sourceCap: '999', cap: 999, divisor: 50, add: 10 }],
  ['ConWeakness', { formula: 'p/50+10', sourceCap: '999', cap: 999, divisor: 50, add: 10 }],
]);

export function conditionPreview(row, power, variant) {
  if (!row || typeof row !== 'object' || !Number.isSafeInteger(power) || power < 0) return null;
  if (row.alias === 'ConBuffStats' && row.duration === 'p/8+5' && row.durationMax === '999' &&
      ['SpSpeedUp','SpSpeedDown'].includes(variant) && power<=10000) {
    return {duration:speedCondition(variant,power).turns, cap:variant==='SpSpeedDown'?999:null};
  }
  if (!power && ['ConBane','ConWeakness'].includes(row.alias)) return null;
  const rule = RULES.get(row.alias);
  if (!rule || row.duration !== rule.formula || row.durationMax !== rule.sourceCap) return null;
  let duration = Math.trunc(power / rule.divisor) + rule.add;
  if (rule.cap !== null) duration = Math.min(duration, rule.cap);
  return { duration, cap: rule.cap };
}
