import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listGuides, guideSections} from '../site/guides.mjs';

test('index links three topics, with an explicit unknown route', () => {
  assert.deepEqual(listGuides().map(guide => guide.id), ['tips', 'hammer', 'cooking']);
  assert.deepEqual(guideSections('no-such-guide'), []);
  assert.ok(guideSections('cooking').flatMap(section => section.links).some(link => link.href === '#dish=recipe%3A734'));
});

test('hammer guide keeps advanced destructive techniques out of default sections', () => {
  const starter = guideSections('hammer');
  assert.match(JSON.stringify(starter), /scrap.*nail.*bone/i);
  assert.match(JSON.stringify(starter), /zero/i);
  assert.doesNotMatch(JSON.stringify(starter), /Lumiest|duplication/i);
  assert.match(JSON.stringify(guideSections('hammer', true)), /Lumiest/);
});
