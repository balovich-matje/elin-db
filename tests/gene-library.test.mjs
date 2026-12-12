import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as genes from '../site/genes.mjs';

const raw='a gene of mouse\nIt uses 2 feat points.\nIt occupies 1 gene slot.\n《Memory of Endurance》 [*] (7)';
const entries=[{id:72,name:'Endurance',group:'attribute'}];
const record={...genes.resolveGene(genes.parseGene(raw),entries),id:'first',raw,implanted:true,recipient:'Mia'};
const encode=records=>genes.exportGeneLibrary(records);
const restore=(text,current=[])=>genes.importGeneLibrary(text,current,entries);

test('backups round-trip raw text, status, and notes without cached grades or game data',()=>{
  const backup=encode([record]);
  assert.doesNotMatch(backup,/"match"|"effects"/);
  assert.deepEqual(restore(backup),[record]);
});
test('legacy records and backups without a recipient restore with an empty note',()=>{
  const {recipient,...legacy}=record;
  assert.deepEqual(restore(encode([legacy])),[{...legacy,recipient:''}]);
  const backup=JSON.parse(encode([legacy]));
  delete backup.genes[0].recipient;
  assert.deepEqual(restore(JSON.stringify(backup)),[{...legacy,recipient:''}]);
});
test('restore merges by identity without overriding local edits or discarding distinct copies',()=>{
  const merged=restore(encode([record,{...record,id:'another'}]),[{...record,recipient:'Poppy'}]);
  assert.deepEqual(merged.map(x=>[x.id,x.recipient]),[['first','Poppy'],['another','Mia']]);
});
test('malformed or unsupported backups fail without returning a partial library',()=>{
  const backup=JSON.parse(encode([record]));
  for(const payload of [{...backup,version:2},{...backup,genes:[...backup.genes,{...backup.genes[0],id:'broken',raw:'oops'}]}, {...backup,genes:[...backup.genes,...backup.genes]}]) {
    assert.throws(()=>restore(JSON.stringify(payload)),/backup/i);
  }
  assert.throws(()=>restore('{oops'),/backup/i);
});
test('queries include recipient notes and grade filter uses the current resolved rubric',()=>{
  assert.deepEqual(genes.findGenes([record],'mia','implanted','D'),[record]);
  assert.deepEqual(genes.findGenes([record],'mia','implanted','A'),[]);
  assert.deepEqual(genes.findGenes([record],'mia','available','D'),[]);
});
