import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findEntries, rankedEntries, sortEntries, subgroup, getEntry, databaseLink} from '../site/database.mjs';
import {findTargets} from '../site/farm.mjs';

const data = JSON.parse(readFileSync(new URL('../data/local/ingredients.json', import.meta.url)));

test('gene tooltip intake preserves observed text and separates implant costs from effects', async () => {
  const {parseGene, resolveGene}=await import('../site/genes.mjs');
  const gene=parseGene('a superior gene of mouse\nIt uses 33 feat points.\nIt occupies 2 gene slots.\n《Memory of Endurance》 [*] (7)\n《Memory of Arcane Core》 (1)');
  assert.equal(gene.cost,33); assert.equal(gene.slots,2);
  assert.deepEqual(gene.effects.map(e=>e.token),['(7)','(1)']);
  const r=resolveGene(gene,[{id:72,name:'Endurance',group:'attribute'},{id:1217,name:'Arcane Core',group:'feat'}]);
  assert.equal(r.effects[0].value,7);
  assert.equal(r.effects[1].value,null);
  assert.equal(r.effects[1].uncertain,true);
  const ice = resolveGene(parseGene('《Memory of Ice Arrow》'), data.geneEffects);
  assert.equal(ice.effects[0].match.route, 'spell:arrow_Cold');
  assert.equal(ice.effects[0].uncertain, false);
  const {gradeGene,findGenes}=await import('../site/genes.mjs');
  const example=resolveGene(parseGene('a gene of mouse\nIt uses 2 feat points.\nIt occupies 1 gene slot.\n《Memory of Endurance》 [*] (7)'),data.geneEffects);
  assert.equal(gradeGene(example).tier,'D');
  assert.equal(gradeGene(r).tier,null);
  assert.deepEqual(findGenes([{id:1,title:'Cold gene',effects:ice.effects,implanted:true},{id:2,title:'Mouse',effects:example.effects,implanted:false}],'ice arrow','implanted').map(x=>x.id),[1]);
  assert.match(data.geneEffects.find(x=>x.id===1217).notes.join(' '), /Immune to daze/);
});

test('gene grading covers verified support spells without guessing numeric Speed lines', async () => {
  const {parseGene,resolveGene,gradeGene}=await import('../site/genes.mjs');
  const effect=(name,tail='')=>gradeGene(resolveGene(parseGene(`《Memory of ${name}》${tail}`),data.geneEffects)).effects[0];
  for(const [name,id,tier] of [['Hero',8504,'B'],['Holy Veil',8500,'B'],['Speed',8510,'A'],['Slow',8710,'B']]) {
    const e=effect(name);
    assert.deepEqual([e.match?.id,e.uncertain,e.tier],[id,false,tier]);
    assert.ok(e.explanation);
  }
  assert.equal(effect('Speed',' [*] (2)').match.id,79);
  assert.equal(effect('Speed',' (2)').uncertain,true);
});

test('screenshot OCR transcription recovers both memory lines without guessing values', async () => {
  const {parseGene,normalizeGeneOCR,resolveGene,gradeGene}=await import('../site/genes.mjs');
  const raw='$a superior gene of mouse |\nTotal 1 Wt 0.525\nHardness 25\nI bears the genetic traits of the organism.\n© tis made of gold.\nIt is categorized as DNA.\nIt uses 33 feat points.\nIt occupies 2 gene slots.\nMemory of Endurance) [*] (7)\n{Memory of Arcane Core} (1) |\n@ [Rare] Lu. Price, Copy Fee |';
  const gene=resolveGene(parseGene(normalizeGeneOCR(raw)),data.geneEffects);
  assert.equal(gene.title,'a superior gene of mouse');
  assert.equal(gene.cost,33);assert.equal(gene.slots,2);
  assert.deepEqual(gene.effects.map(e=>[e.name,e.token,e.value]),[['Endurance','(7)',7],['Arcane Core','(1)',null]]);
  assert.deepEqual(gene.unclassified,[]);
  assert.equal(gradeGene(gene).tier,null);
  assert.ok(parseGene(normalizeGeneOCR('Memory of Unverified) (x)')).effects[0]);
});

test('bat screenshot OCR accepts a misread It and preserves all three effects', async () => {
  const {parseGene,normalizeGeneOCR}=await import('../site/genes.mjs');
  const gene=parseGene(normalizeGeneOCR('$:  asuperior gene of bat\nTt uses 22 feat points.\nIt occupies 1 gene slots.\nMemory of Head) (1)\nMemory of Perception) [*] (3) |\nMemory of Magic [*] 2)\n| @ [Rare] Lv.4 Price, Copy Fee |'));
  assert.deepEqual([gene.title,gene.cost,gene.slots],['a superior gene of bat',22,1]);
  assert.deepEqual(gene.effects.map(e=>[e.name,e.token]),[['Head','(1)'],['Perception','(3)'],['Magic','(2)']]);
  assert.equal(parseGene(normalizeGeneOCR('Tt uses ZZ feat points.')).cost,null);
});

test('full screenshot detection finds an off-center parchment panel, not small inventory slots', async () => {
  const {findTooltipRegions}=await import('../site/gene-ocr.mjs');
  const width=400,height=220,data=new Uint8ClampedArray(width*height*4);
  function box(x,y,w,h){for(let j=y;j<y+h;j++) for(let i=x;i<x+w;i++) data.set([232,211,172,255],4*(j*width+i));}
  box(250,110,56,66);box(310,110,14,14);box(325,110,14,14);
  const regions=findTooltipRegions({width,height,data});
  assert.equal(regions.length,1);
  assert.ok(regions[0].x<=250&&regions[0].y<=110&&regions[0].x+regions[0].w>=306&&regions[0].y+regions[0].h>=176);
});

test('bat gene resolves a body slot and the Magic attribute without a standalone trait page', async () => {
  const {parseGene,resolveGene,gradeGene}=await import('../site/genes.mjs');
  const read=text=>resolveGene(parseGene(text),data.geneEffects);
  const gene=read('a superior gene of bat\nIt uses 22 feat points.\nIt occupies 1 gene slots.\n《Memory of Head》 (1)\n《Memory of Perception》 [*] (3)\n《Memory of Magic》 [*] (2)');
  assert.deepEqual(gene.effects.map(e=>[e.match?.id,e.value,e.uncertain]),[[30,1,false],[73,3,false],[76,2,false]]);
  assert.equal(gradeGene(gene).tier,'B');
  assert.match(gradeGene(gene).effects[0].explanation,/headgear/i);
  assert.match(gradeGene(gene).effects[2].explanation,/maximum MP/);
  const equipment=gradeGene(read('《Memory of Hand》 (1)\n《Memory of Arm》 (1)\n《Memory of Finger》 (1)'));
  assert.deepEqual(equipment.effects.map(e=>e.tier),['A','B','B']);
  assert.equal(read('《Memory of Head》 (2)').effects[0].uncertain,true);
});

test('general-purpose gene grading favors defense debuffs over short-range damage', async () => {
  const {parseGene,resolveGene,gradeGene}=await import('../site/genes.mjs');
  const evaluate=name=>gradeGene(resolveGene(parseGene(`a gene of mouse\nIt uses 2 feat points.\nIt occupies 1 gene slot.\n《Memory of ${name}》`),data.geneEffects));
  assert.equal(evaluate('Weakness').tier,'A');
  assert.equal(evaluate('Cold Hand').tier,'C');
  assert.equal(evaluate('Ice Arrow').tier,'B');
});

test('indexes typed spell and ability references with separate elemental variants', () => {
  assert.equal(findEntries(data,'','spell').length+findEntries(data,'','ability').length,427);
  assert.equal(rankedEntries(data,'Ice Arrow','spell')[0].id,'spell:arrow_Cold');
  assert.equal(getEntry(data,'spell:arrow_Cold').action.element,'Cold');
  assert.equal(getEntry(data,'ability:breathe_Cold').action.engineType,'ActBreathe');
  assert.equal(getEntry(data,'spell:breathe_Cold'),null);
});

test('preserves sourced in-game descriptions independently of mechanical notes', () => {
  for (const id of ['attribute:CHA','skill:evasion','thing:sword','zone:yowyn']) {
    assert.ok(getEntry(data,id).description?.trim(),`${id} keeps its local description`);
  }
  assert.ok(getEntry(data,'attribute:CHA').mechanics.length);
  assert.equal(getEntry(data,'material:55').description,null);
});

test('tutorial NPCs have sourced roles, dialogue IDs, and do not become farm targets', () => {
  for(const [id,title] of [['fiama','Fiama'],['loytel','Loytel'],['ashland','Ashland'],['kettle','Kettle'],['farris','Farris'],['poppy','Poppy']]) {
    const entry=getEntry(data,`chara:${id}`);
    assert.equal(entry?.kind,'npc');
    assert.equal(entry.name,title);
    assert.equal(entry.dialogue,id);
    assert.ok(entry.npcReference.role);
    assert.equal(entry.farmTarget,null);
    assert.ok(findEntries(data,title,'npc').some(e=>e.id===entry.id));
  }
  assert.equal(getEntry(data,'chara:loytel').npcReference.location,'zone:startSite');
  assert.equal(getEntry(data,'zone:startSite').name,'Meadow');
  assert.equal(getEntry(data,'chara:kettle').npcReference.location,null);
});

test('all 65 pinned skills are searchable and link back to a governing attribute', () => {
  const skills = findEntries(data, '', 'skill');
  assert.equal(skills.length, 65);
  assert.equal(new Set(skills.map(s => s.evidence.key)).size, 65);
  assert.equal(new Set(skills.map(s => s.category)).size, 7);
  assert.equal(rankedEntries(data, 'controlmana', 'skill')[0]?.name, 'Control Magic');
  for (const skill of skills) {
    assert.ok(skill.summary);
    assert.ok(getEntry(data, skill.governingAttribute)?.linkedSkillIds.includes(skill.id));
  }
});

test('verified skill profiles distinguish practice, unlocks and related tools', () => {
  const cooking = getEntry(data, 'skill:cooking');
  assert.ok(cooking?.mechanics.some(x => x.includes('failure')));
  assert.match(cooking.practice, /cook/i);
  assert.ok(cooking.links.some(x => x.href === '#dish=recipe%3A734'));
  assert.deepEqual(getEntry(data, 'skill:tactics').milestones[0], {level:5, label:'Rush'});
  assert.deepEqual(getEntry(data, 'skill:twohand').milestones.map(x => x.level), [15,30]);
  assert.ok(getEntry(data, 'skill:faith').related.includes('attribute:piety'));
});

test('quick search ranks exact titles, exact aliases, prefixes, then substrings', () => {
  const sample = {database:{
    a:{name:'Bronze Sword',kind:'gear',aliases:[]}, b:{name:'Sword',kind:'gear',aliases:[]},
    c:{name:'Blade',kind:'gear',aliases:['sword']}, d:{name:'Swordfish',kind:'creature',aliases:[]},
  }};
  assert.deepEqual(rankedEntries(sample, '  SWORD ').map(x => x.name), ['Sword','Blade','Swordfish','Bronze Sword']);
  assert.deepEqual(rankedEntries(sample, 'sword', 'creature').map(x => x.name), ['Swordfish']);
  assert.deepEqual(rankedEntries(sample, '', 'gear'), []);
});

test('index sorts by subcategory in both directions and keeps ties alphabetical', () => {
  const entries = findEntries(data, '', 'attribute');
  const sorted = sortEntries(entries,'group',-1);
  assert.equal(subgroup(sorted[0]), 'Primary attribute');
  assert.equal(sorted[0].name, 'Charisma');
  assert.equal(subgroup(sortEntries(entries,'group')[0]), 'Internal NPC stat');
  assert.equal(sortEntries(entries,'name',-1)[0].name, 'Will');
});

test('indexes all Stable attribute rows, distinguishing primary and internal stats', () => {
  const entries = findEntries(data, '', 'attribute');
  assert.equal(entries.length, 26);
  assert.equal(entries.filter(x => x.category === 'Primary attribute').length, 8);
  const strength = findEntries(data, 'STR', 'attribute').find(x => x.id === 'attribute:STR');
  assert.equal(strength.evidence.key, '70');
  assert.ok(strength.linkedSkills.includes('Mining'));
  assert.ok(strength.related.includes('religion:earth'));
  assert.ok(strength.related.includes('attribute:END'));
  assert.equal(getEntry(data, 'attribute:INT').category, 'Internal NPC stat');
  assert.ok(entries.every(x => x.mechanics.length && x.runtime));
});

test('searches and filters the Stable slice by names, aliases, and item classes', () => {
  assert.equal(findEntries(data, '', 'gear').length, 241);
  for(const [id,family,slot] of [['bow','Ranged weapon',null],['arrow','Ammunition',null],['ring_speed','Accessory','finger'],['shield','Armor','hand']]) {
    const e=getEntry(data,`thing:${id}`);
    assert.deepEqual([e.family,e.slot],[family,slot]);
  }
  assert.equal(getEntry(data,'thing:windbow'),null);
  assert.equal(getEntry(data,'thing:shield').gearSource.offense,null);
  assert.match(getEntry(data,'thing:bow').gearSource.material,/\S/);
  assert.equal(findEntries(data, '', 'creature').length, 320);
  assert.ok(getEntry(data,'chara:goblin').race);
  assert.equal(getEntry(data,'chara:dragon'),null);
  assert.equal(findEntries(data,'','location').filter(x=>x.locationType==='Random Nefia type').length,6);
  assert.equal(getEntry(data,'zone:dungeon_factory').name,'Machinarium');
  assert.equal(getEntry(data,'zone:foxtown').name,'Mifu Village');
  assert.equal(findEntries(data, '', 'npc').length, 6);
  assert.equal(findEntries(data, '長剣', 'gear')[0].id, 'thing:sword');
  assert.equal(findEntries(data, 'frontier inspector')[0].id, 'chara:loytel');
  assert.ok(findEntries(data, 'putty', 'creature').some(e=>e.id==='chara:putty'));
  assert.deepEqual(findEntries(data, 'Fiama', 'creature'), []);
  assert.deepEqual(findEntries(data, 'Assassination'), []); // omitted spoiler field
});

test('locations and gods use pinned records without turning row levels into gates', () => {
  const mine = getEntry(data, 'zone:vernis_mine');
  assert.equal(mine.locationType, 'Named dungeon');
  assert.equal(mine.biome, 'Mine');
  assert.equal(mine.farmTarget, 'material:55');
  assert.ok(findEntries(data, 'nefia', 'location').some(e=>e.id==='zone:dungeon'));
  assert.equal(getEntry(data, 'zone:dungeon').locationType, 'Random Nefia type');
  assert.equal(findEntries(data, '旅商人の停泊地', 'location')[0].id, 'zone:tinkerCamp');
  const earth = findEntries(data, 'opatos', 'god')[0];
  assert.equal(earth.id, 'religion:earth');
  assert.deepEqual(earth.offerings, ['meat', 'ore']);
  assert.equal(earth.evidence.table, 'religions.csv');
  assert.equal(earth.rewards, undefined); // reward spoilers not in this slice
  assert.deepEqual(findEntries(data, 'golden knight', 'god'), []);
});

test('map plants, loose resources, and materials keep distinct identities and links', () => {
  const wheat = findEntries(data, 'wheat', 'plant').find(e=>e.id.startsWith('obj:'));
  assert.equal(wheat.id, 'obj:35');
  assert.deepEqual(wheat.related, ['thing:wheat']);
  assert.equal(wheat.harvestField, 'gathering,1');
  assert.equal(getEntry(data, 'thing:wheat').kind, 'plant');
  assert.equal(getEntry(data, 'thing:wheat').category, 'Harvested items');
  assert.equal(getEntry(data, 'obj:88').related[0], 'thing:rice_plant');
  assert.deepEqual(getEntry(data, 'obj:58').related, ['thing:log', 'material:1']);
  const [obsidian] = findEntries(data, 'godbane', 'material');
  assert.equal(obsidian.id, 'material:55');
  assert.deepEqual(obsidian.related, ['thing:ore']);
  assert.equal(findEntries(data,'','material').length,115);
  assert.equal(findEntries(data,'','plant').filter(e=>e.id.startsWith('obj:')).length,65);
  for(const id of ['apple','mushroom','flower','log','grass']) assert.equal(getEntry(data,`thing:${id}`).kind,'plant');
  for(const id of ['ore','ingot','bone','fiber','dattamono']) assert.equal(getEntry(data,`thing:${id}`).kind,'resource');
  assert.equal(data.farm.targets['thing:wheat'].kind,'resource');
  assert.deepEqual(getEntry(data,'obj:49').related,['thing:apple','material:96']);
  assert.ok(getEntry(data,'thing:apple').related.includes('obj:49'));
  assert.deepEqual(getEntry(data,'obj:5').related,[]);
  assert.deepEqual(getEntry(data,'material:19').related,['thing:ore_gem']);
  assert.ok(getEntry(data,'thing:ore_gem').related.includes('material:19'));
  assert.equal(obsidian.hardness, 60);
  assert.equal(obsidian.farmTarget, obsidian.id);
  assert.equal(getEntry(data, 'material:107').farmTarget, 'material:107');
  for (const entry of Object.values(data.database)) {
    for (const id of entry.related ?? []) assert.ok(getEntry(data, id), `broken related entry: ${id}`);
  }
});

test('details keep source evidence, unknowns, and target links separate', () => {
  const sword = getEntry(data, 'thing:sword');
  assert.equal(sword.slot, 'hand');
  assert.equal(sword.skill, 'Long Sword');
  assert.ok(sword.related.includes('skill:weaponSword'));
  assert.equal(sword.evidence.key, 'sword');
  assert.equal(sword.farmTarget, 'thing:sword');
  assert.equal(findTargets(data, sword.farmTarget)[0].id, sword.id);
  assert.equal(getEntry(data, 'chara:spider_queen').baseLevel, 40);
  assert.equal(getEntry(data, 'chara:putty').farmTarget, 'chara:putty');
  assert.deepEqual(data.farm.methods['chara:putty']??[],[]);
  assert.equal(getEntry(data, 'chara:fiama').dialogue, 'fiama');
  assert.equal(getEntry(data, 'toString'), null);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(databaseLink(sword.id, 'gear', 'long sword').slice(1))),
    {view:'database', category:'gear', q:'long sword', entry:'thing:sword'});
});
