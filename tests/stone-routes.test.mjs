import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {visibleMethods} from '../site/farm.mjs';
const data=JSON.parse(readFileSync(new URL('../data/local/ingredients.json',import.meta.url)));

test('stone routes reach the real picker, with evidence and no made-up odds',()=>{
  const [marble]=visibleMethods(data,'material:50',{repeatableOnly:true});
  assert.match(marble?.title??'',/wilderness/i);
  assert.match(marble.details.join(' '),/huge rock/i);
  for(const id of [50,51,52,54,49]) {
    const routes=visibleMethods(data,`material:${id}`);
    assert.ok(routes.some(m=>m.kind==='gather' && m.details.length && m.rate===null && m.evidence.kind==='community'));
  }
});
