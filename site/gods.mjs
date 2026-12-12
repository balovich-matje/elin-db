import {speedCondition, combatCondition} from "./mechanics.mjs";

const int = Math.trunc;
export const MAX_PREVIEW_PIETY = 10000;

// Stable 23.362.1: AttackProcess.ProcAbility → EClass.curve → Dice.Create.
export function earthquakeProc(rating, mace, twoHandBonus = 0) {
  const bonus = int(mace * (100 + twoHandBonus) / 100);
  let power = int((100 + rating * 10) * (100 + bonus) / 100);
  for (let i = 0; i < 10; i++) {
    const threshold = 400 + i * 100;
    if (power <= threshold) break;
    power = threshold + int((power - threshold) * 75 / 100);
  }
  return {chance:10 + int(rating / 5), power, dice:Math.max(1, 1 + int(power / 30)),
    sides:Math.max(1, 2 + int(int(power / 10) / 3))};
}

// ActEffect.DamageEle: before global damage modifiers and target mitigation.
export function earthquakeDamage(proc, roll, distance, {gravity = false, levitating = false, large = false} = {}) {
  const base = gravity ? proc.dice * proc.sides * 2 : levitating ? int(roll / 2) : roll;
  const scaled = int(base * 100 / (90 + int(distance) * 5));
  return large ? int(scaled / 2) : scaled;
}

function check(value, max, label) {
  if (!Number.isInteger(value) || value < 0 || value > max) throw new RangeError(`Invalid ${label}`);
}

export function faithAt(worship, {piety, days=0, devout=0, twilight=0} = {}) {
  check(piety, MAX_PREVIEW_PIETY, 'piety');
  check(days, 1000000, 'days');
  check(devout, 5, 'Devout rank');
  check(twilight, 5, 'Sacred Twilight rank');
  if (worship.voidFaith && !twilight) return {bonuses:[],petEligible:false,artifactReady:false};
  const favor = 10 + int(int(Math.fround(Math.fround(Math.sqrt(days)) * 2 + piety)) / 2);
  const effective = int(favor * (120 + devout * 15 + twilight * 20) / 100);
  const bonuses = worship.bonuses.map(stat => {
    let value = int(stat.value * effective / 50);
    if (stat.id === 79) {
      for (let i=0; i<10; i++) {
        const start = stat.value * 2 + i * 10;
        if (value <= start) break;
        value = start + int((value - start) / 2);
      }
    }
    if (stat.id >= 950 && stat.id < 970) value = Math.min(value, 20);
    return {...stat, value: Math.max(value, 1)};
  });
  return {bonuses, petEligible: worship.petAt != null && piety >= worship.petAt,
    artifactReady: worship.artifactAt != null && piety >= worship.artifactAt};
}

const passiveEffects = {
  featGod_earth1: ["10% less incoming physical and elemental HP damage. It multiplies damage by 0.90 after the normal physical or elemental reductions; finishing blows skip this modifier."],
  featGod_harvest1: ["Rotten food can yield seeds. Seeds can improve, crops sell for more when shipped, and plants can become friendly. Rates and trigger conditions are not modeled here."],
  featGod_wind1: ["Worship grants Lulwy’s Possession, a technique that boosts Speed."],
  featGod_element1: ["Worship grants Absorb Mana: restores a rolled amount plus 20% of the recipient’s maximum MP."],
  featGod_healing1: ["Worship grants Prayer of Jure: heals eligible allies, adds 25% of each recipient’s maximum HP to the heal, and grants brief invulnerability. This is separate from Lay on Hands."],
  featGod_trickery1: ["Elemental status effects can still be attempted when your attack deals no HP damage. The target can still resist. Kizuami’s Trick draws random hexes for hostile targets or buffs for friendly targets."],
  featGod_moonshadow1: ["Qualifying melee hits recover MP for the attacker and can drain MP from a surviving target. The roll scales with damage and the worshipper’s favor. Headpat can also grant Euphoria to visible non-player party members."],
  featGod_strife1: ["Qualifying kills build Strife, up to rank 5. Each rank gives +10% raw weapon attack damage before target mitigation; at rank 2 or higher the condition can spread to party members. Without a qualifying kill, its rank decays over time."],
  featGod_luck1: ["Mana and stamina costs can vary, and shipped fish sell for more. The size of either effect is not modeled here."],
};

export function groupedBonuses(worship, result) {
  return {
    attribute: result.bonuses.filter(stat => stat.group === 'attribute'),
    skill: result.bonuses.filter(stat => stat.group === 'skill'),
    otherStats: result.bonuses.filter(stat => !['attribute', 'skill'].includes(stat.group)),
    other: (worship.perk ? passiveEffects[worship.perk.alias] ?? worship.perk.notes : []).map(text => ({name:worship.perk.name, text})),
  };
}

const actions = {
  ActInsult: 'Attempts to daze the target. An AI setting of 100 only clears the first consideration roll.',
  SpSpeedUp: 'Raises the Speed of a target that receives the buff.',
  ActRush: 'Closes distance and attacks. Cannot be used on adjacent targets; damage bonus grows with distance.',
  StTaunt: 'Enters a stance that draws enemy attacks and protects allies.',
  SpHOT: 'Heals an ally over time. Each turn rolls healing dice while the target is below full HP.',
  ActGazeDim: 'Attempts to daze the target, disrupting movement and casting. Will and Sound Resistance can oppose it.',
  ActGazeInsane: 'Attempts to inflict Insanity. The target’s Learning helps resist it.',
  SpSpeedDown: 'Attempts to lower the target’s Speed, reducing how often it can act.',
  arrow_Mind: 'Fires a magical arrow that deals Mind damage; the target’s resistance affects damage.',
  arrow_Nether: 'Fires an arrow that deals Nether damage.',
  arrow_Magic: 'Fires an arrow that deals Magic damage.',
  arrow_Darkness: 'Fires an arrow that deals Darkness damage.',
  SpHealCritical: 'Restores HP to an ally.',
  SpHero: 'Raises Strength and Dexterity. Hero also clears and blocks fear and confusion while active.',
  missile_Nether: 'Fires a barrage of Nether missiles at and around the selected tile.',
  missile_Holy: 'Fires a barrage of Holy missiles at and around the selected tile.',
  funnel_Nether: 'Summons a temporary Nether-element minion if the caster has a summon slot available.',
  funnel_Holy: 'Summons a temporary Holy-element minion if the caster has a summon slot available.',
  SpHolyVeil: 'Applies Holy Veil to eligible allies. The veil has an 80% chance to block a curse when its check is reached.',
  SpRevive: 'Brings an eligible dead ally back. The Defender has a 400-turn cooldown after a successful cast.',

  SpSummonTentacle: 'Summons a tentacle to fight for the caster.',
  SpBane: 'Lowers Luck and multiplies the target’s weapon hit score by 0.75. This is not a flat penalty to hit chance.',
};

export function aiUseExplanation(value) {
  return `${value}% chance to pass the AI’s first check when it considers this action. It still checks targets, range and other conditions, then ranks usable actions. This is not the chance of using it on a given turn.`;
}

export function apostleAction(pet, action) {
  const hasTrait = alias => pet.traits?.some(trait => trait.alias === alias && trait.value > 0);
  const listedAlias = action.alias;
  if (action.healingInstinctUpgrade && hasTrait('featHealer')) {
    const {aiUse, party} = action;
    action = {...action.healingInstinctUpgrade, aiUse, party};
  }
  // Native combat actions do not set a spell rank. At an untrained baseline the NPC power floor wins.
  const att = pet.attributes.find(stat => stat.alias === action.statAlias)?.min ?? 0;
  const power = Math.max(50, pet.level * 6 + 30, action.stat ? att * 4 + 30 : 0);
  const cost = action.baseCost > 2 ? int(action.baseCost / 2) : action.baseCost;
  const hot = action.alias === 'SpHOT' ? {
    duration: int(power / 80) + 6, healing: `${1 + int(power/125)}d${4 + int(power/75)}+${1 + int(power/100)}`,
  } : {};
  const rapid = pet.traits?.find(trait => trait.alias === 'featRapidMagic')?.value ?? 0;
  const projectiles = action.effect === 'Arrow' && !action.party ? 1 + rapid : null;
  const effectText = listedAlias !== action.alias && action.alias === 'SpHealCritical'
    ? `${actions.SpHealCritical} The Defender’s Healing Instinct upgrades Cure Major Wound to this spell.`
    : (actions[action.alias] ?? action.detail) || "Effect details are not documented in this preview.";
  return {...action, listedAlias, type: action.spell ? 'Spell' : 'Technique', effectText,
    cost: `${cost} ${action.spell ? 'MP' : 'stamina'}${action.party ? ' for one target' : ''}`,
    castChance: action.spell ? 95 : null, power, projectiles, baseNpcCost: cost, speed:speedCondition(action.alias,power),
    ward:['SpHero','SpHolyVeil'].includes(action.alias)?combatCondition({alias:action.alias,power}):null, ...hot};
}

export function breakpoints(worship, cap, inputs) {
  check(cap, MAX_PREVIEW_PIETY, 'piety cap');
  const points = [0];
  const key = p => faithAt(worship, {...inputs, piety:p}).bonuses.map(b => b.value).join(',');
  let previous = key(0);
  for (let p = 1; p <= cap; p++) {
    const next = key(p);
    if (next !== previous || p === worship.petAt || p === worship.artifactAt || p === cap) points.push(p);
    previous = next;
  }
  return points;
}
