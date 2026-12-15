import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findTargets, visibleMethods, rateText, farmSearchLink} from '../site/farm.mjs';

const data = JSON.parse(readFileSync(new URL('../data/local/ingredients.json', import.meta.url)));

test('harvest routes join inventory to plants and seed variants without assuming a location',()=>{
  for(const [item,id,max] of [['apple',49,3],['wheat',35,2],['cabbage',38,3],['tomato',39,4]]) {
    const m=visibleMethods(data,'thing:'+item,{repeatableOnly:true}).find(m=>m.plant==='obj:'+id);
    assert.equal(m?.yieldMax,max);
    assert.equal(m.seed,'seed:'+id);
    assert.equal(data.database[m.seed].seedOf,m.plant);
    assert.equal(m.rate,null);
    assert.ok(visibleMethods(data,m.seed).some(r=>r.seedChance===100));
  }
  assert.ok(!visibleMethods(data,'thing:seaweed').some(m=>m.yieldMax));
});

test('manual seed odds count strict wins including withered field and excess soil',async()=>{
  const {seedOdds}=await import('../site/farm.mjs');
  assert.equal(typeof seedOdds,'function');
  for(const field of [false,true]) for(const withered of [false,true]) for(const excess of [0,1,25]) {
    const n=((field?400:1000)+10*excess)/(withered?5:1);
    let wins=0;
    for(let i=0;i<n;i++) for(let j=0;j<100;j++) if(i<j) wins++;
    assert.equal(seedOdds(100,{excess,field,withered}),wins/(100*n));
  }
  assert.deepEqual(findTargets(data,'seed:1').map(t=>t.id),['seed:1']);
});

test('harvest forecast counts total loss at day five and each soil threshold',async()=>{
  const {cropYield}=await import('../site/farm.mjs');
  assert.equal(typeof cropYield,'function');
  for(const max of [1,2,3,4]) for(const day of [4,5]) for(const excess of [0,1,19,20,200]) {
    const pool=[];
    for(let i=1;i<=max;i++) for(let j=0;j<(day>=5 && excess>0?2+Math.floor(excess/20):1);j++) pool.push(Math.max(0,i-j));
    assert.deepEqual(cropYield(max,{day,excess}),{mean:pool.reduce((a,b)=>a+b)/pool.length,loss:pool.filter(x=>!x).length/pool.length});
  }
});

test('removal routes cover Weed Stew inputs and override misleading seaweed and flower tiles',()=>{
  const removal=item=>visibleMethods(data,'thing:'+item,{repeatableOnly:true}).filter(m=>m.kind==='removal');
  assert.deepEqual(removal('pasture').map(m=>m.plant).sort(),['obj:105','obj:108']);
  assert.ok(removal('grass').some(m=>m.plant==='obj:5'));
  assert.equal(removal('seaweed2')[0]?.plant,'obj:137');
  assert.equal(removal('seaweed').length,0);
  assert.equal(removal('flower_white').length,2);
  assert.match(removal('herb_red')[0].details[0],/stages 2 and 3/);
  assert.equal(data.database['thing:seaweed2'].farmTarget,'thing:seaweed2');
});

test('dish search can hand off an ore query without exposing spoilers', () => {
  const link = farmSearchLink(data, ' godbane ');
  assert.deepEqual(Object.fromEntries(new URLSearchParams(link.slice(1))), {view:'farm', q:'godbane'});
  assert.equal(farmSearchLink(data, 'exit lock'), null);
  assert.equal(farmSearchLink(data, ''), null);
});

test('generic vein selection excludes out-of-range tiers and computes conditional odds',async()=>{
  const {veinSelection}=await import('../site/farm.mjs');
  const copper=findTargets(data,'copper ore')[0];
  assert.equal(copper.id,'material:14');
  assert.equal(veinSelection(data,copper.id,0).status,'eligible');
  assert.equal(veinSelection(data,copper.id,0).chance,0.875);
  assert.ok(Math.abs(veinSelection(data,'material:55',0).chance-0.125/4)<1e-12);
  assert.equal(veinSelection(data,copper.id,25).chance,0);
  assert.equal(veinSelection(data,'material:55',60).chance,0);
  assert.equal(veinSelection(data,'material:107',1000).chance,0);
  assert.ok(veinSelection(data,'material:18',30).chance>0);
  assert.equal(veinSelection(data,'material:18',29).chance,0);
  for (const danger of [0,6,24,25,29,30,59,60,90]) {
    const tiers=Array(5).fill(0), width=Math.trunc(danger/10)+2, min=danger>=60?2:danger>=25?1:0;
    for(let a=0;a<width;a++) for(let b=0;b<=a;b++) for(let c=0;c<=b;c++) tiers[Math.min(4,Math.max(min,c))]+=1/(width*(a+1)*(b+1));
    const tier=data.farm.veinPools.ore.filter(r=>r.tier===1);
    const obsidian=tier.find(r=>r.id==='material:55');
    assert.ok(Math.abs(veinSelection(data,obsidian.id,danger).chance-tiers[1]*obsidian.weight/tier.reduce((a,r)=>a+r.weight,0))<1e-12);
  }
  assert.ok(visibleMethods(data,'thing:bow_wood',{repeatableOnly:true}).some(m=>m.kind==='directCraft'));
});

test('processor acquisitions preserve alternate grains, output quantity, and generic ore form', () => {
  const [dough]=visibleMethods(data,'thing:dough_bread',{repeatableOnly:true});
  assert.equal(dough?.kind,'processor');
  assert.equal(dough.station,'thing:millstone');
  assert.equal(dough.outputQuantity,1);
  assert.deepEqual(dough.inputs.map(slot=>slot.options),[['thing:wheat','thing:rice_plant'],['thing:yeast']]);
  const [ingot]=visibleMethods(data,'thing:ingot',{repeatableOnly:true});
  assert.equal(ingot.station,'thing:smelter');
  assert.deepEqual(ingot.inputs[0].options,['thing:ore']);
  assert.equal(ingot.rate,null);
  assert.ok(findTargets(data,'smelter bread').length===0);
  assert.ok(findTargets(data,'millstone bread').some(x=>x.id==='thing:dough_bread'));
});

test('processor methods link only documented fixed-map station placements', () => {
  const [ingot]=visibleMethods(data,'thing:ingot');
  assert.deepEqual(ingot.stationSites,['zone:derphy','zone:lumiest','zone:mysilia','zone:noyel']);
  const [dough]=visibleMethods(data,'thing:dough_bread');
  assert.deepEqual(dough.stationSites,['zone:derphy','zone:foxtown','zone:lumiest','zone:mysilia','zone:noyel']);
  const noyel=data.database['zone:noyel'].stations;
  assert.equal(noyel.find(x=>x.item==='thing:anvil').count,2);
  assert.ok(noyel.every(x=>data.records[x.item]));
  assert.match(data.database['zone:noyel'].stationMap.sha256,/^[a-f0-9]{64}$/);
});

test('ore aliases resolve without conflating obsidian variants or item and vein IDs', () => {
  const [ore] = findTargets(data, 'godbane');
  assert.equal(ore.id, 'material:55');
  assert.equal(ore.form, 'thing:ore');
  assert.equal(ore.hardness, 60);
  assert.deepEqual(findTargets(data, 'true obsidian').map(r => r.id), ['material:107']);
  assert.deepEqual(findTargets(data, '<unknown>'), []);
  const [source] = visibleMethods(data, ore.id);
  assert.equal(source.place, 'zone:vernis_mine');
  assert.equal(source.vein, 'obj:18');
  assert.equal(source.eligibilityB1, 'eligible');
  assert.equal(source.harvestability, 'unverified');
  assert.equal(rateText(source.rate), 'Unknown');
  assert.equal(rateText(0), '0%');
});

test('spoiler text does not participate in default results or renderable methods', () => {
  assert.deepEqual(findTargets(data, 'exit lock'), []);
  assert.deepEqual(findTargets(data, 'exit lock', {showSpoilers:true}).map(r => r.id), ['material:55']);
  assert.equal(visibleMethods(data, 'material:55').length, 1);
  assert.equal(visibleMethods(data, 'material:55', {showSpoilers:true}).length, 2);
});

test('creature report and gear recipe preserve evidence and method type', () => {
  assert.equal(visibleMethods(data, findTargets(data, 'spider queen')[0].id)[0].evidence.kind, 'community');
  const sword = visibleMethods(data, findTargets(data, 'long sword')[0].id)[0];
  assert.equal(sword.kind, 'craft');
  assert.equal(sword.station, 'thing:factory_wood');
  assert.deepEqual(sword.inputs, [{item:'thing:log', quantity:2, optional:false}, {item:'thing:string', quantity:1, optional:false}, {item:'thing:stick', quantity:2, optional:false}, {item:'thing:rune', quantity:1, optional:true}]);
  assert.equal(sword.repeatability, 'repeatable');
  assert.equal(visibleMethods(data, 'material:107').length, 0);
});
