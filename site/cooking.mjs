// Normal player dish previews on the pinned Stable build.
const DISH = 'recipe:734';
const VERSION = 1;

export function cookingSlots(data, dish, gourmet) {
  const config=data.cooking[dish];
  if (!config) throw new Error('Unsupported dish');
  const slots=config.slotOptions.map((options,i)=>({...data.recipes[dish].slots[i],options}));
  if (gourmet>=2 && config.extraSeasoning?.length) slots.push({optional:true,match:{id:'seasoning'},options:config.extraSeasoning});
  return slots;
}

export function defaults(data,dish=DISH) {
  return {skill: data.recipes[dish].sourceLevel, gourmet: 0,
    slots: cookingSlots(data,dish,0).map(s => ({item: s.optional ? null : s.options[0], raw: null, decayed: false}))};
}

function integer(value, max) {
  return Number.isInteger(value) && value >= 0 && value <= max;
}

function validate(data, state, dish) {
  if (!state || !integer(state.skill, 100000) || !integer(state.gourmet, 3) || !Array.isArray(state.slots)) throw new Error('Invalid cooking inputs');
  const rules=cookingSlots(data,dish,state.gourmet);
  const slots=state.slots.slice();
  if (slots.length===rules.length-1 && rules.length>data.cooking[dish].slotOptions.length) slots.push({item:null,raw:null,decayed:false});
  if (slots.length!==rules.length) throw new Error('Invalid cooking inputs');
  slots.forEach((s,i)=>{
    const rule=rules[i];
    if (!s || (s.item === null ? !rule.optional || s.raw !== null || s.decayed !== false :
      !rule.options.includes(s.item) || (s.raw !== null && !integer(s.raw, 100000)) ||
      typeof s.decayed !== 'boolean')) throw new Error(`Invalid ingredient in slot ${i + 1}`);
  });
  return slots;
}

export function calculate(data, state, dish=DISH) {
  const slots=validate(data,state,dish);
  const deficit = Math.max(0, data.recipes[dish].sourceLevel - state.skill);
  // Count the F > S pairs where F ∈ [0, 10*deficit) and S ∈ [0,100).
  const width = data.cooking[dish].noFail ? 0 : deficit * 10;
  const n = Math.min(width, 100);
  const failure = width ? (n * (n - 1) / 2 + Math.max(0, width - 100) * 100) / (width * 100) : 0;
  const scale = 100 - (slots.length - 1) * 5 - (state.gourmet >= 3 ? 10 : 0);
  const mainTraitContributions = {};
  let nutrition = 5 + (data.cooking[dish].bonusNutrition??0);
  let missing=false;
  for (const slot of slots) {
    if (slot.item === null) continue;
    if(slot.item==='manual') {
      if(slot.raw===null) missing=true;
      else nutrition+=Math.trunc(slot.raw*scale/100);
      continue;
    }
    const ingredient = data.records[slot.item];
    nutrition += Math.trunc((slot.raw ?? ingredient.rawNutrition) * scale / 100);
    for (const [trait, value] of Object.entries(ingredient.rawMainTraits)) {
      mainTraitContributions[trait] = (mainTraitContributions[trait] ?? 0) + value;
    }
  }
  return {nutrition:missing?null:nutrition, failure, mainTraitContributions, spoiled: slots.some(s => s.decayed)};
}

export function encode(data, state, dish=DISH) {
  validate(data,state,dish);
  return JSON.stringify({v: VERSION, build: data.snapshot.build, dish, state});
}

export function decode(data, value, dish=DISH) {
  if (typeof value !== 'string' || value.length > 2000) throw new Error('Invalid cooking link');
  const parsed = JSON.parse(value);
  if (parsed?.build !== data.snapshot.build) throw new Error('Link targets a different build');
  if (parsed.v !== VERSION || parsed.dish !== dish) throw new Error('Cooking link targets a different dish or version');
  validate(data,parsed.state,dish);
  return parsed.state;
}
