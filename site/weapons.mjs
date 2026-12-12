const int = Math.trunc;
export const MAX_INPUT = 10000;

export function weaponMode(id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 100 || n > 111) return null;
  if (n === 100) return 'martial';
  if (n === 108) return 'throw';
  return [104,105,109].includes(n) ? 'ranged' : 'melee';
}

// EClass.curve(x, 50, 25), in AttackProcess.Prepare.
function accuracyCurve(x) {
  for (let i=0; i<10; i++) {
    const threshold = 50 + 25*i;
    if (x <= threshold) break;
    x = threshold + int((x-threshold)*75/100);
  }
  return x;
}

// Count ties as hits: attack and defense roll from 0 to bound - 1.
export function hitChance(h,e) {
  const n = Math.min(h,e);
  const wins = n*(n+1)/2 + Math.max(0,h-e)*e;
  const contest = h < 1 ? 0 : e < 1 ? 1 : wins/(h*e);
  return .05 + (.95*.95)*contest;
}

export function weaponPreview(mode, fields = {}) {
  if (!['melee','ranged','martial','throw'].includes(mode)) throw new RangeError('Unsupported attack type');
  const {skill=50, governing=30, dexterity=20, combat=0, flatHit=0, targetEvasion=50,
    distance=1, bestDistance=1, twoHand=null, weight=1000, hardness=40, purposeBuilt=false, flatDamage=0} = fields;
  for (const [label,value] of Object.entries({skill,governing,dexterity,combat,flatHit,targetEvasion,distance,bestDistance,weight,hardness,flatDamage,...(twoHand === null ? {} : {twoHand})})) {
    if (!Number.isInteger(value) || value < (['flatHit','flatDamage','targetEvasion'].includes(label) ? -MAX_INPUT : 0) || value > MAX_INPUT) {
      throw new RangeError(`${label} must be a whole number in the input range.`);
    }
  }
  const ranged = mode === 'ranged';
  const distanceMod = ranged ? Math.max(115 - 10*Math.abs(distance-bestDistance),80) : 100;
  const defenseBound = int(targetEvasion*(ranged ? 150 : 125)/100);
  function calculate(s) {
    let damageMultiplier, hitBase, dice = null;
    if (mode === 'martial') {
      damageMultiplier = (30 + int(governing/2) + int(s/2) + int(combat/2))/50;
      hitBase = 50 + accuracyCurve(int(dexterity/3) + int(governing/3) + s);
      dice = {count:2+Math.min(int(s/10),4), sides:5+int(Math.sqrt(int(s/3))), bonus:flatDamage+int(Math.sqrt(int(governing/5)+int(s/4)))};
    } else if (mode === 'throw') {
      const power = int(Math.min(400 + Math.fround(Math.sqrt(governing))*50, Math.max(10, Math.fround(Math.fround(Math.fround(Math.sqrt(weight))*3) + 25 + (purposeBuilt ? 75 : 0)))));
      const h = Math.min(200, Math.max(purposeBuilt ? 40 : 20, hardness));
      damageMultiplier = 1 + combat/500;
      hitBase = 75 + accuracyCurve(int(dexterity/4)+int(governing/2)+s);
      dice = {count:2, sides:Math.max(1,int(int(int((governing+s)*power/100)*h/100)/2)), bonus:flatDamage+3};
    } else {
      damageMultiplier = (30 + governing + int(s/2) + combat)/50;
      hitBase = 50 + accuracyCurve(int(dexterity/4) + int(governing/3) + s);
    }
    let hitScore = int((hitBase + flatHit)*distanceMod/100);
    if ((mode === 'melee' || mode === 'martial') && twoHand !== null) {
      damageMultiplier = damageMultiplier*1.5 + .1*Math.sqrt(twoHand);
      hitScore += 25 + int(Math.sqrt(twoHand*2));
    }
    damageMultiplier *= distanceMod/100;
    return {damageMultiplier, hitScore, chance:hitChance(hitScore,defenseBound), dice};
  }
  return {current:calculate(skill), baseline:calculate(0), distanceMod, defenseBound};
}
