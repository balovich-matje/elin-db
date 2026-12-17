import {hitChance} from './weapons.mjs';
// TraitKettle.CanCopy tests figures before global exclusions and seeds after them.
export function copyCheck({kind,completed=false,survival=false,noSell=false,stolen=false,rune=false,
  littleOne=false,attuned=false,noCopy=false,socket=false,crafted=false}) {
  const blocked=noSell || stolen || rune || littleOne || attuned;
  const eligible=kind==='figure' || (!blocked && (kind==='seed' ||
    (kind==='other' && crafted && !noCopy && !socket)));
  return {open:completed || survival,eligible};
}

const t = Math.trunc;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
function curve(value, start, step, rate = 75) {
  for (let i=0; i<10; i++) {
    const threshold = start+i*step;
    if (value <= threshold) break;
    value = threshold+t((value-threshold)*rate/100);
  }
  return value;
}

export function dualWield(skill, accuracy, attackNumber) {
  const s = Math.max(-10, skill), index = attackNumber-1;
  const step = s>=50 ? 10 : s>=25 ? 12 : 15;
  const extra = index*clamp(t(2000/(20+s)),0,100);
  const denominator = 100+attackNumber*step+extra;
  return {score:accuracy>0 ? t(accuracy*100/denominator) : accuracy, denominator, step, extra};
}

export function evade({perception=20,skill=0,dv=0,hit=100,ranged=false,blind=false,dazed=false,highGround=false}) {
  let score = curve(t(perception/3)+skill,50,10)+dv+25;
  if (blind) score=t(score/2);
  if (dazed) score=t(score/2);
  if (highGround) score=t(score*120/100);
  return {score, chance:1-hitChance(hit,t(score*(ranged?150:125)/100))};
}

export function literacy({difficulty: base, attribute=10, skill=0, blessed='normal', confused=false, blind=false}) {
  const difficulty=Math.max(1,t(base*(blessed==='blessed'?75:blessed==='cursed'?300:100)/100));
  const duration=t(Math.max(base,100)*Math.max(100-t(Math.sqrt(skill))*7,10)/400);
  const checks=Math.ceil(duration/2);
  const score=clamp(t(attribute*(100+skill*10)/100),1,21474836);
  const chance=blind?0:(confused?.25:1)*(score>difficulty*3?1:1-Math.min(1,difficulty/(score*30)));
  return {difficulty,duration,checks,score,chance,completion:blind?0:chance**checks};
}

export function castingChance({skill=0,rank=1,difficulty=4,cost=12,armor=0,heavy=false,shield=false,dual=false,riding=false,parasite=false,confused=false,dazed=false,feat=0,count=1}) {
  const penalty=Math.max(5,(heavy?20:10)-t(armor/5))+(riding?5:0)+(parasite?10:0)+(dual?5:0)+(shield?10:0)+(confused?10000:0)+(dazed?(feat>=3?1500:2500):0)+(count>1?5*count:0);
  const cap=100-Math.max(0,(heavy?10-4*feat:0)+(shield?20-8*feat:0));
  return {chance:clamp(90+rank-t(difficulty*cost*penalty/Math.max(1,10+10*skill)),0,cap),penalty,cap};
}

export function mitigation(type,{damage,stat,hp=100,splash=false}) {
  if(type==='FPV') {const base=t(hp/10);return damage>=base&&stat>0?base+t((damage-base)*100/(200+stat*10)):damage;}
  if(type==='penetration') return t(damage*Math.min(100,stat)/100);
  if(type==='dmgDealt') return t(damage*(100+stat)/100);
  return t(damage*Math.max(0,100-t(Math.min(stat,100)/(splash?2:1)))/100);
}

export function recovery(type,skill) {
  const hp=type==='regeneration';
  const max=t(skill/(hp?3:2))+1;
  return {max,mean:(max+1)/2,trigger:hp?1/25:1/8};
}

export function charismaProfile({cha, npcBest, partyAnimal=0, summonBonus=0}) {
  return {allies:clamp(t(cha/10),1,5)+partyAnimal,
    summons:Math.max(t(Math.sqrt(cha)),1)+summonBonus,
    passes:cha>=npcBest};
}

export function combatProtection({damage,pv=0,armor=0,dex=0,penetration=0}) {
  const effective=pv+armor+t(dex/10);
  const bypass=t(damage*Math.min(100,penetration)/100);
  const eligible=damage-bypass;
  const scaled=effective>0?t(eligible*100/(100+effective)):eligible;
  const quarter=Math.max(0,t(effective/4));
  const dice=t(quarter/10)+1, sides=t(quarter/dice)+1;
  return {effective,bypass,scaled,dice,sides,min:bypass+Math.max(0,scaled-dice*sides),max:bypass+Math.max(0,scaled-dice)};
}

export function avoidanceChecks({hit,score,greater=0,perfect=0,ranged=false}) {
  let survive=1;
  if (greater!==0 && hit<greater*10) {
    const ratio=Math.fround(Math.fround(score*100)/Math.fround(Math.max(1,hit)));
    for (const [threshold,cutoff] of [[300,100],[200,150],[150,200]]) {
      if (ratio>threshold) survive*=clamp((cutoff+1)/Math.max(1,greater+250),0,1);
    }
  }
  const p=Math.min(100,Math.abs(perfect))/100;
  const normal=hitChance(hit,t(score*(ranged?150:125)/100));
  return {greater:1-survive,perfect:p,chance:survive*((perfect<0?p:0)+(1-p)*normal)};
}

export function criticalCheck({perception=20,mindsEye=0,flat=0}) {
  const a=clamp(perception+50,0,5000)/5000;
  const b=clamp(Math.ceil(Math.fround(flat+Math.fround(Math.sqrt(mindsEye)))),0,200)/200;
  return {perception:a,mindsEye:b,chance:a+(1-a)*b};
}

export function lessonFees({level,potential,guild=false,rank=0,fast=false}) {
  const price=base=>Math.max(1,Math.floor(base*(fast?80:100)/100))*(guild && rank<2?2:1);
  const base=Math.floor((Math.floor(level/10)+5)*(100+potential)/500);
  return {learn:price(5),train:potential>=1000?null:price(base)};
}

export function providerPrice({trait,level=1,superior=false,member=false,rank=0,charisma,skill}) {
  let base;
  switch(trait) {
    case 'Chef': case 'Innkeeper': base=70; break;
    case 'Healer': base=100; break;
    case 'Appraiser': base=superior?750:50; break;
    case 'Informer': base=65*level+75; break;
    case 'Bartender': return servicePrice({base:3*(level+5)**2,charisma,skill});
    default: return null;
  }
  if(member) base=t(base*100/(125+2*rank));
  return servicePrice({base,charisma,skill});
}

export function servicePrice({base,charisma,skill}) {
  const denominator=Math.fround(100+Math.fround(Math.max(0,t(charisma/2)+skill)*1.5));
  return Math.max(1,t(Math.fround(Math.fround(base*100)/denominator)));
}

export function investmentPrice({level,charisma,skill,member=false,rank=0,town=false}) {
  const guild=base=>member&&!town?t(base*100/(110+t(rank/2))):base;
  const discount=base=>Math.min(100000000,t(guild(base)*100/(100+2*Math.max(0,t(charisma/2)+skill))));
  return town?Math.max(discount(level*50),discount(t(level*level/4)+500)):
    Math.max(discount(level*700),discount(level*level*80+200));
}

export function swimming({skill,danger=0,speed=100,aquatic=0,large=false,breathing=false}) {
  const root=t(Math.sqrt(skill));
  const speedFactor=50+clamp(root*5-t(danger/50),aquatic>0?50:large?40:0,50)+clamp(root,0,25)+20*aquatic;
  const suffocation=aquatic>0||breathing?0:skill===0?30:t(2000/(100+10*skill));
  return {speedFactor,speed:Math.max(10,t(Math.max(speed,10)*speedFactor/100)),suffocation};
}

const companionHit=(score,penalty,stat)=>t(score*100/(100+t(penalty/Math.max(5,10+stat))));

export function riding({skill,speed,strength,riderHit=200,mountHit=200,quality='normal',peaky=0,saddle=false,broom=false}) {
  const effective=broom?25+t(skill*125/100):skill;
  const burden=100+t(speed*(quality==='bad'?5:1)*Math.max(peaky,1)/(saddle?3:1))-strength-2*effective-(quality==='good'?50:0);
  return {skill:effective,speed:t(speed*100/clamp(burden,100,1000)),
    riderHit:companionHit(riderHit,500,effective),mountHit:companionHit(mountHit,1000,strength)};
}

export function symbiosis({skill,speed,strength,level,dexterity,hostHit=200,allyHit=200,allyRawSpeed=100,hostRawSpeed=100,saddle=false}) {
  const burden=120+t(level*2/(saddle?3:1))-strength-2*skill;
  return {speed:t(speed*100/clamp(burden,100,1000)),allySpeed:t((allyRawSpeed+hostRawSpeed)/2),
    hostHit:companionHit(hostHit,1000,skill),allyHit:companionHit(allyHit,2000,dexterity),skipChance:45/(10*(10+skill))};
}

export function travelStep({skill,fast=0,weather='clear',water=false,protectedWeather=false}) {
  const base=30+(protectedWeather?0:({rain:5,heavyRain:10,snow:10,heavySnow:15}[weather]??0))+(water?20:0);
  const s=Math.max(-20,skill)*10;
  const divisor=100+Math.sign(s)*t(Math.sqrt(Math.abs(s)))+5*Math.max(-5,fast);
  const units=t(base*100/divisor);
  return {minutes:units*6,conditionTicks:units*4};
}

export function detection({stealth,perception,spotting=0,distance=1,combat=false}) {
  const observer=(perception+2*spotting)*(combat?2:1);
  const stealthBound=Math.max(1,stealth+5);
  const observerOutcomes=Math.max(1,observer);
  let wins=0;
  for(let roll=0;roll<stealthBound;roll++) {
    const adjusted=t(roll*(100+10*distance*distance)/100);
    wins+=clamp(adjusted,0,observerOutcomes);
  }
  return {observer,stealthBound,avoids:wins/(stealthBound*observerOutcomes)};
}

export function appraisal({skill,level}) {
  const a=skill*skill+5,b=Math.max(1,level*level);
  const n=Math.min(b,Math.ceil((a-1)/20));
  const wins=n*(a-1)-10*n*(n-1);
  return {chance:skill===0?0:wins/(a*b),partialAt:skill>=20?'Legendary':'Superior'};
}

export function spellStock({skill,charge,attenuation=0,learned=skill>0,learningPower=100}) {
  const bonus=t((curve(skill,50,20)+(learned?20:0))*(100-attenuation)/100);
  const a=t(t(learningPower*charge*(100+bonus)/100)/100);
  const half=t(a/2);
  return {bonus,min:charge===1?1:Math.max(1,half),max:charge===1?1:Math.max(1,half+Math.max(half-1,0))};
}

export function lockpickCheck({skill,level,pick=false,practice=false}) {
  const power=pick?skill+10:t(skill/2)+2;
  if(practice) level=t(power/4)*3-1;
  const passed=power>level;
  const primary=clamp((power-level)/(power+6),0,1);
  return {power,level,passed,chance:passed?primary+(1-primary)/200:0,charges:passed&&pick&&!practice?1:0};
}

export function disarmCheck({skill,dex,danger,feat=0,failures=0}) {
  const a=15*skill+20+dex,b=12*danger+100;
  const n=Math.min(a-1,b);
  const chance=(n*(n+1)/2+Math.max(0,a-1-b)*b)/(a*b);
  const fail=1-chance;
  if(failures>=3) return {chance:0,jam:0,activation:0,alreadyJammed:true};
  return {chance,jam:failures===2?fail:0,activation:failures<2&&feat<3?fail/2:0,alreadyJammed:false};
}

export function pickpocketCheck({skill,str,dex,per,weight,gear='ordinary',hidden=false,unique=false,protectedTarget=false}) {
  const maxWeight=200*skill+100*str+1000, fits=weight<=maxWeight;
  const multiplier=({ordinary:1,gear:2,legendary:4,artifact:8})[gear];
  const bound=Math.max(1,t(per*250/100)*multiplier*(unique?2:1)*(protectedTarget?2:1));
  const safe=clamp(skill+dex+(hidden?30:0)+1,0,bound);
  return {maxWeight,fits,noticed:fits?(bound-safe)/bound:null};
}

export function musicCheck({skill,instrument,toolLevel,listener,songLevel,enhance=0,diva=0}) {
  const rating=t((skill+instrument)*(100+toolLevel)/100);
  const bad=rating<listener?1/(2+t((listener-rating)/50)):0;
  // Count strict wins between two integer rolls, including if the music roll always ties at zero.
  const a=Math.max(1,rating+5), b=5*listener+1, n=Math.min(a-1,b);
  const wins=n*(n+1)/2+Math.max(0,a-1-b)*b;
  const good=(1-bad)*wins/(a*b);
  const songBonus=clamp(50+curve(skill,50,10,50)*2,1,300);
  let songPower=curve(songLevel*8+50,400,100);
  songPower=t(songPower*Math.max(100+t(enhance/3),1)/100);
  songPower=t(songPower*songBonus/100);
  songPower=Math.min(214748364,t(songPower*(100+diva*20)/100));
  return {rating,bad,good,songBonus,songPower};
}

export function anatomyCheck({skill,corpseRating,learned=true,animal=false,home=false}) {
  const baseline=clamp(corpseRating/1500,0,1), animalRoll=animal?1/(home?3:5):0;
  const without=animal?1-(1-baseline)*(1-animalRoll):baseline;
  const bound=t(150000/(100+t(Math.sqrt(skill))*5));
  const fallback=learned?clamp(corpseRating/bound,0,1):0;
  const half=t(t((4+10*(50+t(Math.sqrt(skill*10))))/100)/2);
  return {without,corpse:without+(1-without)*fallback,slaughterRange:[half,2*half-1],marbled:(10+Math.min(t(Math.sqrt(skill)),20))/100};
}

export function fishingCheck({skill,fishLevel,tier,kapul=false,firstCatch=false,habitat=0,spot=0}) {
  const average = f => {
    let total=0;
    for (let k=0;k<=skill;k++) total+=f(k);
    return total/(skill+1);
  };
  const bite=average(k=>1/clamp(10-t(k/5),2,10));
  const max=Math.max(1,t(skill/(fishLevel*2+10)));
  const big=clamp((kapul?35:5+20*habitat+25*spot)+1,0,100)/100;
  return {bite,empty:firstCatch?0:1/(3+skill),big,normalStack:[1,1+t((max-1)/(tier+1))],bigStack:1+t(max/(tier+1)),generationRange:[1,Math.max(1,skill*2)]};
}

export function seedUpgrade({skill,seedItemLevel,enhancement,water=0,fertilized=false,favor=false,auto=false,home=true}) {
  const cap=Math.max(5,skill), gap=cap-enhancement;
  if (!home || gap<=0) return {chance:0,gain:null,cap};
  const divisor=2*clamp(skill-seedItemLevel,0,50)+10+2*water+(fertilized?20:0)+(favor?25:0);
  const bound=t(220/divisor);
  return {chance:1/Math.max(1,auto?2+2*bound:bound),gain:[1,clamp(gap-6,1,auto?3:10)],cap};
}

export function milkTraining({skill,enhancement}) {
  const requested=5+5*enhancement, cap=20+skill;
  return {requested,cap,level:clamp(requested,1,cap)};
}

export function brushingCheck({skill,charisma,targetCharisma,animal=true,human=false,combat=false,self=false,faction=false,minion=false,love=false}) {
  if ((faction || minion) && love) return {chance:1/3,gain:4,miss:0};
  const modifier=self?50:100+(!animal?50:0)+(human?50:0)+(combat?100:0);
  const a=Math.max(1,t(charisma/2)+skill), b=Math.max(1,t(targetCharisma*modifier/100)), n=Math.min(a-1,b);
  const delta=t(charisma/2)+skill-2*targetCharisma;
  return {chance:(n*(n+1)/2+Math.max(0,a-1-b)*b)/(a*b),gain:5+clamp(t(delta/20),0,20),miss:-5+(faction?0:clamp(t(delta/10),-30,0))};
}

export function shieldCheck({base,skill,tyrant}) {
  const root=Math.sqrt(tyrant);
  return {physical:base>=5?90:100, bash:base>=10?Math.ceil(clamp(Math.sqrt(skill)-2,8,15)+Math.min(root,25))/100:0,
    ratio:Math.min(50+skill+tyrant,200)+t(Math.min(root,100)),penetration:Math.min(100,t(root)+(tyrant?20:0))};
}

export function strategyDamage(damage,skill) {
  return t(damage*100/clamp(105+t(skill/10),10,110));
}

export function spellSplash({skill,damage,ally=false,playerSkill=0,precision=false,playerPrecision=false}) {
  const control=(skill+(ally?playerSkill:0))*(precision?2:1);
  let skip=control>0?clamp(control*10/(damage+1),0,1):0;
  const bound=control>0?t(damage*100/(101+10*control)):0;
  if(control>0) skip+=(1-skip)/Math.max(1,bound);
  if(precision||(ally&&playerPrecision)) skip+=(1-skip)*0.8;
  return {skip,max:skip>=1?0:control>0?Math.max(0,bound-1):damage};
}

function playerSpellPower(level, enhance, antiMagic) {
  return Math.min(214748364,t(curve(level*8+50,400,100)*Math.max(1,100+enhance-antiMagic)/100));
}

// Hex-roll probability is separate from application; excludes acquired resistance and existing statuses.
export function combatCondition({alias,level=20,enhance=0,antiMagic=0,power=playerSpellPower(level,enhance,antiMagic),will=40,learning=40,casterLearning=40,veilPower=0,powerful=false,pv=100,dv=60}) {
  const active=power>0;
  if (alias==='SpHero') {
    const bonus=active?t(power/30)+5:0;
    return {power,turns:active?t(power/4)+10:0,str:bonus,dex:bonus};
  }
  if (alias==='SpHolyVeil') return {power,turns:active?t(power/6)+5:0,curseBlock:active?.8:0};
  if (alias!=='SpBane' && alias!=='SpWeakness') return null;
  const defense=t((will*(powerful?20:5)+veilPower*5)/20);
  let fallback=10+t(curve(casterLearning,100,50)/10);
  if (powerful) fallback=t(fallback/2);
  if (veilPower>0) fallback=t(fallback/5);
  fallback=Math.min(fallback,powerful?40:90);
  const firstResist=active?clamp(defense/power,0,1):Number(defense>0);
  const hexPass=1-firstResist*(99-fallback)/100;
  const bane=alias==='SpBane';
  const applied=t(power*100/(100+(bane?learning:will)));
  const turns=applied>0?Math.min(999,t(applied/50)+10):0;
  const weakened=x=>turns?(x<=0?x*2:t(x/2)):x;
  return {power:applied,turns,hexPass,...(bane?{luck:turns?-50-t(applied/3):0,hitFactor:turns?.75:1}:{pv:weakened(pv),dv:weakened(dv)})};
}

export function speedCondition(alias,power) {
  if (alias==='ActLulwyTrick') return {modifier:100+2*t(Math.fround(Math.sqrt(power))),turns:7};
  if (alias!=='SpSpeedUp' && alias!=='SpSpeedDown') return null;
  const slow=alias==='SpSpeedDown';
  const magnitude=t(Math.fround(Math.fround(Math.fround(Math.sqrt(power))*1.5)+20));
  const duration=t(power/8)+5;
  return {modifier:slow?-magnitude:magnitude,turns:t((slow?Math.min(duration,999):duration)/2)};
}

export function speedAction({alias,level,enhance=0,antiMagic=0}) {
  const power=alias==='ActLulwyTrick'?curve(level*8+50,400,100):playerSpellPower(level,enhance,antiMagic);
  const effect=speedCondition(alias,power);
  return effect?{power,...effect}:null;
}

export function areaDamageAction({family,level,attribute,enhance=0,antiMagic=0}) {
  const breath=family==='breath';
  if (!breath&&family!=='missile') return null;
  const power=playerSpellPower(level,enhance,breath?0:antiMagic);
  const dice=Math.max(1,1+t(power/(breath?80:1600))+t(attribute/(breath?20:300)));
  const sides=Math.max(1,6+t(power/(breath?100:12))), bonus=breath?t(attribute/4):0;
  return {power,dice,sides,bonus,min:dice+bonus,max:dice*sides+bonus};
}

export function arrowSpell({level,attribute,enhance=0,antiMagic=0}) {
  const power=playerSpellPower(level,enhance,antiMagic);
  const dice=Math.max(1,1+t(power/160)+t(attribute/30)), sides=Math.max(1,8+t(power/12)), bonus=t(power/25);
  return {power,dice,sides,bonus,min:dice+bonus,max:dice*sides+bonus};
}

const healDice = {SpHealLight:[2,6,45,40,30],SpHealHeavy:[4,8,40,35,25],SpHealCritical:[6,12,35,30,20],SpHeal:[8,18,25,25,15],SpHealTouch:[8,18,25,25,15],SpHealEris:[10,50,10,10,5],SpHealOdina:[10,100,2,1,1]};
export function healingSpell({alias,level,attribute,enhance=0,antiMagic=0,healing=0}) {
  const row=healDice[alias]; if (!row) return null;
  const [dice,start,pDiv,eDiv,bDiv]=row;
  const power=playerSpellPower(level,enhance,antiMagic);
  const sides=Math.max(1,start+t(power/pDiv)+t(attribute/eDiv)), bonus=t(power/bDiv);
  const apply=n=>t(n*Math.max(0,100+healing)/100);
  return {power,dice,sides,bonus,min:apply(dice+bonus),max:apply(dice*sides+bonus)};
}

export function resources({str=20,end=20,wil=20,mag=20,ler=20,level=25,life=100,mana=100,vigor=100,weightlifting=0,skills=0,antiMagic=0,cha=20,carryFeat=false,summonBonus=0}) {
  const lv=Math.min(level,25);
  const hp=clamp(t((t((2*end+str+t(wil/2))*lv/25)+end+10)*life/100),1,1e9);
  const mp=clamp(t((t((2*mag+wil+t(ler/2))*lv/25)+mag+10)*(mana-antiMagic)/100),1,1e8);
  const stamina=t((Math.max(10,curve(end+skills,30,10,60))+15)*vigor/100);
  const carry=clamp((str*500+end*250+weightlifting*2000)*(carryFeat?5:1)+45000,1000,1073741824)/1000;
  const summons=Math.max(t(Math.sqrt(cha)),1)+summonBonus;
  return {hp,mp,stamina,carry,summons};
}
