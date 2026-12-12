const key = s => s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const whole = s => Number.isSafeInteger(Number(s)) ? Number(s) : null;

// Normalize the delimiters OCR commonly confuses; never fill in a missing numeric value.
export function normalizeGeneOCR(raw) {
  return raw.split(/\r?\n/).map(line=>{
    const text=line.trim().replace(/\s*\|\s*$/,'');
    const title=text.match(/(?:^|[^\p{L}])((?:(?:an?|the) )?[^|]*?\bgene of\s+.+)$/iu);
    if(title && !/Memory of/i.test(text)) return title[1].replace(/^[^\p{L}]+/u,'').replace(/^(a)(superior|inferior)\b/i,'$1 $2');
    if (/^(?:[ITl1]t\s+)?(?:uses|occupies)\s+\d+\s+(?:feat points?|gene slots?)\.?$/i.test(text)) return text.replace(/^[ITl1]t(?=\s)/i,'It');
    const memory=text.match(/^[^\p{L}]*Memory of\s+([^》»〉}\])|(*]+?)\s*[》»〉}\])]?\s*((?:\[.*|\(.*)?)$/iu);
    if(memory){
      const tail=memory[2].replace(/^(\[\*{1,5}\+?\]\s+)([+−-]?\d+\))$/u,'$1($2');
      return `《Memory of ${memory[1].trim()}》${tail?' '+tail:''}`;
    }
    if (/genetic traits of the organism/i.test(text)) return 'It bears the genetic traits of the organism.';
    if (/^[^\p{L}]*(?:I?t\s+is|Itis|tis) made of /iu.test(text)) return text.replace(/^.*?made of /i,'It is made of ');
    if (/^[^\p{L}]*\[(?:Rare|Legendary|Artifact|Mythical)\]/iu.test(text)) return text.slice(text.indexOf('['));
    return text;
  }).join('\n');
}

// Parse reviewed text, not image pixels. Preserve each observed line for correction.
export function parseGene(text) {
  const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const costs=lines.flatMap(line=>line.match(/^(?:It )?uses\s+(\d+)\s+feat points?\.?$/i)?.slice(1)??[]);
  const slots=lines.flatMap(line=>line.match(/^(?:It )?occupies\s+(\d+)\s+gene slots?\.?$/i)?.slice(1)??[]);
  const effects=[], unclassified=[];
  const title=lines.find(line=>/\bgene of\b/i.test(line))??null;
  for(const line of lines) {
    const m=line.match(/^[《«〈]\s*Memory of\s+(.+?)\s*[》»〉]\s*(.*?)$/i);
    if(m){
      const token=m[2].match(/\([+−-]?\d+\)\s*$/u)?.[0].trim()??null;
      effects.push({name:m[1].trim(),token,tail:m[2],raw:line});
    } else if (line!==title && !/^(?:It (?:uses|occupies|is |bears )|Total\b|Hardness\b|\[(?:Rare|Legendary|Artifact|Mythical)\])/i.test(line)) unclassified.push(line);
  }
  return {title,cost:costs.length===1?whole(costs[0]):null,slots:slots.length===1?whole(slots[0]):null,effects,unclassified};
}

const gearSlots = {
  30:['B','headgear'],31:['B','neck gear such as an amulet'],32:['B','torso armor'],
  33:['B','back gear such as a cloak'],34:['B','arm gear, not a weapon'],
  35:['A','a melee weapon or a shield'],36:['B','a ring'],37:['B','waist gear'],39:['B','foot gear'],
};
const attributes={
  72:'Endurance contributes to maximum HP, stamina and carrying capacity.',
  73:'Improves evasion and critical-hit chance.',
  76:'Raises maximum MP and improves damage for spells that scale with Magic.',
};
const reviewedEffects = {
  8500:'Holy Veil protects against eligible status effects while active.',
  8504:'Hero raises Strength and Dexterity and blocks fear and confusion while active.',
  8510:'Temporarily raises the target’s Speed.',
  8710:'Temporarily lowers the target’s Speed if the hex lands.',
  1217:'Prevents daze and bleeding.',
  1241:'Intercepts eligible hits aimed at nearby allies. At rank 1, the bearer must be within one tile and takes 110% of the redirected damage before its own mitigation (without Knightly protection).',
  1421:'At rank 1, incoming damage that would take HP below zero draws from MP instead while MP remains.',
  8430:'Grants Resurrection, which brings back an eligible fallen ally when cast.',
  8702:'Halves the target’s Protection Value (PV) and Defense Value (DV) while Weakness is active.',
  8706:'Lowers the target’s hit score while Bane is active, making its attacks less accurate.',
  1416:'When the follower casts Bane, it also applies Excommunication to the target, suppressing active faith bonuses.',
};
const rubric = {
  8500:['B','Status protection is useful when enemies inflict conditions it can prevent.'],
  8504:['B','Useful for physical attackers and against enemies that inflict fear or confusion.'],
  8510:['A','A broadly useful buff for allies that benefit from taking actions more often.'],
  8710:['B','Can reduce an enemy’s action rate; affected by the hex application check.'],
  1241:['A','Protects nearby allies by redirecting eligible hits to the bearer, who needs to survive them.'],
  1421:['A','Mana can absorb damage after HP runs out. Valuable on followers with a strong mana pool.'],
  8430:['A','Lets a follower revive an eligible fallen ally.'],
  8706:['B','Reduces the target’s hit score. It does not reduce PV or DV.'],
  1416:['B','Adds excommunication when the bearer casts Bane. It does nothing on its own without Bane.'],
  1217:['A','Two useful immunities; less valuable on a recipient that already has them.'],
  8702:['A','Reduces enemy PV and DV, helping the whole party land hits and deal damage.'],
  50401:['C','An adjacent single-target Cold attack with limited general-purpose utility.'],
  50501:['B','A ranged Cold attack is more flexible than a touch attack, but adds no defense debuff.'],
};
export function gradeGene(gene) {
  const scale=['D','C','B','A','S'];
  const effects=gene.effects.map(e=>{
    const slot=e.match?.group==='slot'?gearSlots[e.match.id]:null;
    const advice=slot?[slot[0],e.match.id===35?'A hand can change the follower’s weapon or shield setup.':'An extra gear slot is useful when you have something worth equipping.']:
      rubric[e.match?.id]??(e.match?.group==='attribute'&&e.value!=null?['D','A flat attribute gain rather than a new capability.']:null);
    const explanation=slot?`Adds one equipment slot for ${slot[1]}.`:
      e.match?.group==='slot'?'Adds one body slot; equipment compatibility is not documented yet.':
      attributes[e.match?.id]??reviewedEffects[e.match?.id]??null;
    return {...e,explanation,tier:advice?.[0]??null,reason:advice?.[1]??(e.uncertain?'The effect or its value could not be resolved confidently.':'This effect is recognized but does not have a general-purpose grade yet.')};
  });
  if(!effects.length||effects.some(e=>e.uncertain||!e.tier)||gene.unclassified.length||gene.cost==null||gene.slots==null) return {effects,tier:null,reason:'Review unresolved lines, costs, or effects without a rubric before assigning an overall grade.'};
  const best=Math.max(...effects.map(e=>scale.indexOf(e.tier)));
  const strong=effects.filter(e=>scale.indexOf(e.tier)>=2).length;
  const penalty=best>0&&(gene.slots>=3||gene.cost>=60)?1:0;
  return {effects,tier:scale[Math.min(4,Math.max(0,best+(strong>1?1:0)-penalty))],reason:penalty?'The strongest effect sets the baseline, but high implant cost lowers the overall grade.':strong>1?'Multiple useful effects raise the overall grade.':'The strongest effect sets the overall grade.'};
}

export const geneBackupLimit=2_000_000;
export const recipientLimit=160;
const backupFormat='elin-gene-library';

export function exportGeneLibrary(records) {
  const genes=records.map(({id,raw,implanted,recipient=''})=>({id,raw,implanted,recipient}));
  const text=JSON.stringify({format:backupFormat,version:1,genes});
  if(text.length>geneBackupLimit) throw new RangeError('This library is too large for a single backup.');
  return text;
}

export function importGeneLibrary(text, current, entries) {
  if(text.length>geneBackupLimit) throw new RangeError('The backup exceeds the size limit.');
  let parsed;
  try {parsed=JSON.parse(text);} catch {throw new Error('The backup is not valid JSON.');}
  if(parsed?.format!==backupFormat || parsed.version!==1 || !Array.isArray(parsed.genes))
    throw new Error('Unsupported gene library backup.');
  const seen=new Set(), existing=new Set(current.map(g=>g.id));
  const added=[];
  for(const [index,entry] of parsed.genes.entries()) {
    const invalid=()=>new Error(`Invalid gene at row ${index+1} in the backup.`);
    const recipient=entry?.recipient === undefined ? '' : entry.recipient;
    if(!entry || typeof entry.id!=='string' || !/^[a-z0-9_-]{1,80}$/i.test(entry.id) || seen.has(entry.id) ||
      typeof entry.raw!=='string' || typeof entry.implanted!=='boolean' ||
      typeof recipient!=='string' || recipient.length>recipientLimit) throw invalid();
    seen.add(entry.id);
    const gene=parseGene(entry.raw);
    if(!gene.title || gene.cost==null || gene.slots==null || !gene.effects.length) throw invalid();
    if(!existing.has(entry.id)) added.push({...resolveGene(gene,entries),id:entry.id,raw:entry.raw,
      implanted:entry.implanted,recipient});
  }
  return [...current,...added];
}

export function findGenes(records, query, filter='all', tier='all') {
  const terms=key(query).split(' ').filter(Boolean);
  return records.filter(g=>{
    const text=key([g.title,g.recipient,...g.effects.flatMap(e=>[e.name,e.match?.name,...(e.match?.aliases??[])])].filter(Boolean).join(' '));
    return (filter==='all'||Boolean(g.implanted)===(filter==='implanted'))&&terms.every(t=>text.includes(t))
      &&(tier==='all'||(gradeGene(g).tier??'pending')===tier);
  });
}

export function resolveGene(gene, entries) {
  const effects=gene.effects.map(effect=>{
    const sameName=entries.filter(row=>[row.name,...(row.aliases??[])].some(label=>key(label)===key(effect.name)));
    const ratedNumber=/^\[\*{1,5}\+?\]\s+\([+−-]?\d+\)$/u.test(effect.tail);
    // Normal gene stat generation uses attributes and skills; do not treat same-name damage elements as stats.
    const narrow=ratedNumber?sameName.filter(row=>['attribute','skill'].includes(row.group)):
      effect.tail==='(1)'?sameName.filter(row=>row.group==='slot'):
      !effect.tail?sameName.filter(row=>['spell','ability'].includes(row.group)):[];
    const candidates=narrow.length?narrow:sameName;
    if(candidates.length!==1) return {...effect,match:null,value:null,uncertain:true};
    const match=candidates[0];
    const numeric=['attribute','skill','resist','enchant'].includes(match.group);
    const slot=match.group==='slot';
    const slotCount=slot&&(!effect.token||effect.token==='(1)')?1:null;
    const value=numeric&&effect.token?whole(effect.token.slice(1,-1).replace('−','-')):slotCount;
    const remainder=effect.tail.replace(/\s*\([+−-]?\d+\)\s*$/u,'').trim();
    const understood=numeric?/^(?:\[\*{1,5}\+?\])?$/.test(remainder):!remainder;
    return {...effect,match,value,uncertain:!understood||(numeric||slot?value===null:Boolean(effect.token))};
  });
  return {...gene,effects};
}
