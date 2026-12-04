import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as content from '../packages/content/catalog.mjs';
const { inspectCatalog, appendDrafts, wiki } = content;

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

test('versioned templates create linked drafts and metadata edits require requalification',()=>{
  const input = {...catalog([entry('root',{stage:'qualified',evidence:['runtime.json'],data:{reward:4}})]),contentVersion:2};
  const batch = {schemaVersion:1,baseVersion:2,
    templates:{quest:{kind:'quest',category:'side-story',requires:['root'],data:{reward:1}}},
    drafts:[{id:'quest:whisper',title:'The Whisper',template:'quest',asset:'art/whisper.png',data:{place:'harbor'}}],
    edits:[{id:'root',title:'A Different Root',data:{reward:5}}]};
  const result = content.authorBatch(input,batch);
  assert.equal(result.contentVersion,3);
  assert.deepEqual(result.entries[0],entry('root',{title:'A Different Root',stage:'drafted',data:{reward:5}}));
  assert.deepEqual(result.entries[1],{
    id:'quest:whisper',title:'The Whisper',kind:'quest',stage:'drafted',category:'side-story',
    requires:['root'],asset:'art/whisper.png',data:{reward:1,place:'harbor'}
  });
  assert.equal(input.entries[0].stage,'qualified');
  assert.throws(()=>content.authorBatch(result,batch),/version/i);
  assert.throws(()=>content.authorBatch(input,{...batch,drafts:[{id:'elsewhere',title:'Elsewhere',stage:'qualified'}]}),/metadata/i);
  assert.throws(()=>content.authorBatch(input,{...batch,edits:[{id:'root',asset:'art/../outside.png'}]}),/catalog|metadata/i);
});

test('public wiki respects spoiler visibility and developer export includes evidence and structured data',()=>{
  const input = catalog([
    entry('open',{data:{loot:['secret']},evidence:['developer-test.json']}),
    entry('secret',{visibility:'spoilers'}),
    entry('tooling',{visibility:'developer'})
  ]);
  const publicResult = wiki(input,'implemented');
  assert.deepEqual(publicResult.records.map(item=>item.id),['open']);
  assert.deepEqual(publicResult.records[0],{id:'open',kind:'quest',title:'open',stage:'implemented'});
  assert.doesNotMatch(publicResult.markdown,/secret|tooling|developer-test/);
  const spoilers = wiki(input,'implemented','spoilers');
  assert.deepEqual(spoilers.records.map(item=>item.id),['open','secret']);
  const internal = wiki(input,'implemented','developer');
  assert.deepEqual(internal.records.map(item=>item.id),['open','secret','tooling']);
  assert.deepEqual(internal.records[0].data,{loot:['secret']});
});
