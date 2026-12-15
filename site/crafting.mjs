/** Search only the imported recipes, using localized names and prerequisites. */
export function findRecipes(data, query) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return Object.entries(data.crafting).map(([id, recipe]) => ({id, ...recipe})).filter(recipe => {
    const ids = [recipe.output, recipe.station, ...recipe.slots.flatMap(slot => slot.options?.map(option => option.item) ?? [slot.item])];
    const haystack = [recipe.id, recipe.station ?? 'quick craft', recipe.skill,
      ...ids.filter(Boolean).flatMap(id => [id, data.records[id]?.name, data.records[id]?.nameJa]),
      ...recipe.slots.map(slot => slot.category)].join(' ').toLowerCase();
    return terms.every(term => haystack.includes(term));
  }).sort((a,b) => {
    const q=query.trim().toLowerCase();
    const rank = r => [r.output.split(':').at(-1),data.records[r.output]?.name,data.records[r.output]?.nameJa]
      .some(label=>label?.toLowerCase()===q)?0:1;
    return rank(a)-rank(b);
  });
}

/** Fresh, normal craft only. Null means no roll, not a failed draw. */
export function enhancementOdds(recipe, qualityBonus) {
  if (recipe.enhancementRule !== 'ordinary' || !Number.isSafeInteger(qualityBonus) ||
      qualityBonus === 0 || qualityBonus % 10 !== 0) return null;
  if (qualityBonus < 0) return {counts:{0:17,1:1},denominator:18};
  const base = Math.min(qualityBonus / 10 + 2, 8);
  // One of six gate results enters the branch. Inside: base + rnd(rnd(5)+1).
  // Sixty is divisible by every possible inner draw width, so counts are exact.
  const innerUnits = 60;
  const denominator = 6 * 5 * innerUnits;
  const counts = {0: 5 * 5 * innerUnits};
  for (let bound = 1; bound <= 5; bound++) {
    for (let i = 0; i < bound; i++) counts[base + i] = (counts[base + i] ?? 0) + innerUnits / bound;
  }
  return {denominator, counts};
}

const trunc = Math.trunc;
export function craftQuality({skill, difficulty, familiarity = 0, staticLevel = false}) {
  if (staticLevel) return 0;
  const deficit = difficulty - skill;
  if (deficit > 0) return deficit < 5 ? 0 : -(deficit - 4) * 10;
  let surplus = -deficit;
  for (let i = 0; i < 10; i++) {
    const threshold = 10 + 20 * i;
    if (surplus <= threshold) break;
    surplus = threshold + trunc((surplus - threshold) * 80 / 100);
  }
  return 10 + trunc(surplus / 10) * 10 + (familiarity > 0 ? trunc(Math.sqrt(familiarity - 1)) * 10 : 0);
}

export function splitLog(toolHardness) {
  const progress = roll => Math.max(2, trunc(roll * 100 / (100 + 3 * toolHardness)));
  return {progress:[progress(15),progress(34)],planks:[1,2]};
}

export function harvestCheck({base, hardness, objectHp = 100, hard = false, specialTile = false, skill,
  toolHardness = 0, efficiency = 100, enhancement = 0, blessing = 0, hasTool = true, gathering = false}) {
  const required = trunc(hardness * objectHp / 100) * (hard ? 3 : 1) * (specialTile ? 100 : 1) + base;
  const tool = hasTool ? trunc(toolHardness * efficiency / 100) + enhancement + blessing : 0;
  const rawPower = tool + trunc(skill * 3 / 2);
  const power = rawPower < 0 ? 1 : rawPower;
  return {required, power, passes: gathering || power >= required,
    workEfficiency: Math.max(50, trunc((power + 5) * 100 / trunc((required + 5) * 140 / 100))),
    minSkill: gathering ? null : required <= 1 && tool < 0 ? 0 : Math.max(0, Math.ceil((required - tool) * 2 / 3))};
}
