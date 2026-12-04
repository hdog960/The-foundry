import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectCatalog, appendDrafts, wiki } from '../packages/content/catalog.mjs';

const entry = (id, rest={}) => ({id,kind:'quest',title:id,stage:'implemented',...rest});
const catalog = entries => ({schemaVersion:1,project:'example',entries});

test('content graph detects missing IDs, duplicate IDs, invalid evidence and prerequisite cycles',()=>{
  const input = {...catalog([
    entry('root',{requires:['other'],references:['missing']}),
    entry('other',{requires:['root'],stage:'tested'}),
    entry('other'),
    entry('extra')
  ]),roots:['root']};
  const result = inspectCatalog(input);
  assert.equal(result.pass,false);
  assert.deepEqual(result.issues.map(e=>e.code).sort(),['duplicate-id','missing-reference','missing-stage-evidence','prerequisite-cycle']);
  assert.deepEqual(result.unreachableCandidates,['extra']);
  assert.equal(result.totals.implemented,2);
});
test('draft batches preserve existing entries and never earn wiki or qualification status',()=>{
  const input = catalog([entry('root',{title:'Story | <b>',stage:'qualified',evidence:['replay.json']})]);
  const merged = appendDrafts(input,[entry('draft',{stage:'drafted',requires:['root']})]);
  assert.equal(input.entries.length,1);
  assert.equal(inspectCatalog(merged).totals.drafted,1);
  const exportResult = wiki(merged);
  assert.equal(exportResult.entries,1);
  assert.doesNotMatch(exportResult.markdown,/draft|<b>/);
  assert.match(exportResult.markdown,/Story &#124; &#60;b&#62;/);
  assert.throws(()=>appendDrafts(input,[entry('root',{stage:'drafted'})]),/conflicts/);
  assert.throws(()=>appendDrafts(input,[entry('draft')]),/drafted/);
});
