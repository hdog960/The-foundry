import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {git} from '../packages/core/snapshot.mjs';
import {run} from '../packages/content/cli.mjs';
import {roomEdits} from '../packages/content/runegrave-authoring.mjs';

const batchPath = new URL('../examples/content/runegrave-room-authoring.json',import.meta.url);
const example = JSON.parse(readFileSync(batchPath,'utf8'));

test('Runegrave room writer rejects data of the wrong engine type and mismatched pins',()=>{
  const enemyIds = new Set(['enemy:wisp']);
  assert.throws(()=>roomEdits({...example,baseRevision:'9'.repeat(40)},enemyIds),/reviewed revision/);
  assert.throws(()=>roomEdits({...example,edits:[{id:'room:fs-01',data:{waves:[['warden']]}}]},enemyIds),/known enemy/);
  assert.throws(()=>roomEdits({...example,edits:[{id:'room:fs-01',title:'Ignore the pin',data:{waves:[['wisp']]}}]},enemyIds),/only.*waves/);
});

test('authored Runegrave rooms clear real waves and reach collision-free exits in an isolated source build',
  {skip:!process.env.FOUNDRY_TEST_RUNEGRAVE && 'Set FOUNDRY_TEST_RUNEGRAVE to reviewed Runegrave checkout.',timeout:90_000},async()=>{
    const root = process.env.FOUNDRY_TEST_RUNEGRAVE;
    const status = ()=>git(root,['status','--short']).toString();
    const before = status();
    const result = await run(['qualify-runegrave',root,batchPath]);
    assert.equal(result.pass,true);
    assert.equal(result.build.pass,true);
    assert.equal(result.gameTests.pass,true);
    assert.equal(result.gameTests.tests,319);
    assert.equal(result.integration.source,'src/run/firstSoul.ts');
    assert.deepEqual(result.integration.replacements.map(change=>change.id),['room:fs-04','room:fs-12']);
    assert.ok(result.integration.replacements.every(change=>change.original !== change.replacement));
    assert.equal(result.authoring.totals.drafted,2);
    assert.equal(result.runtime.replayedSeeds,128);
    assert.deepEqual(result.runtime.rooms.map(room=>({id:room.id,waves:room.wavesPassed})),[
      {id:'room:fs-04',waves:2},{id:'room:fs-12',waves:3}
    ]);
    assert.ok(result.runtime.rooms.every(room=>room.cameraCases === 6 && room.routeAppearances > 0));
    assert.equal(result.completeness.totals.reachable,2);
    assert.equal(result.completeness.totals.qualified,0);
    assert.deepEqual(result.wiki.records.map(item=>item.id),['room:fs-04','room:fs-12']);
    assert.equal(status(),before);
  });
