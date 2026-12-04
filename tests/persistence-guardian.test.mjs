import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, readdir, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJSON } from '../packages/core/adapter.mjs';
import { compileProfile } from '../packages/persistence/profile.mjs';
import { inspectBytes, migrateBytes, publishNewFile, saveLimit } from '../packages/persistence/guardian.mjs';
import { applyGameplayReward } from '../packages/persistence/rewards.mjs';
import { run } from '../packages/persistence/cli.mjs';

const profileLocation=new URL('../packages/persistence/examples/profile.json',import.meta.url);
const sampleLocation=new URL('../packages/persistence/examples/version-1.json',import.meta.url);
const config=readJSON(profileLocation);
const profile=compileProfile(config);
const bytes=await readFile(sampleLocation);
const save=JSON.parse(bytes);
const raw=value=>Buffer.from(JSON.stringify(value));

test('version recognition, shape, duplicate IDs and invalid bytes report no player values',()=>{
  const reports=[
    [raw({...save,items:['private-id','private-id']}),'duplicate-identifier'],
    [raw({...save,namespace:'untrusted'}),'namespace-mismatch'],
    [raw({...save,version:4}),'unsupported-version'],
    [raw({...save,coins:-1}),'schema'],
    [raw({...save,coins:undefined}),'schema'],
    [Buffer.from('{"private-field":'),'invalid-json'],
    [Buffer.from('{"namespace":"example-save","version":1,"coins":1,"items":[],"other":1e400}'),'non-finite-number'],
    [Buffer.from([0xc0,0xaf]),'invalid-json'],
    [Buffer.from(JSON.stringify({ ...save, depth:Array.from({length:128}).reduce(item=>({item}),{})})),
      'save-complexity-limit']
  ];
  for (const [data,code] of reports) {
    const {report}=inspectBytes(profile,data);
    assert.equal(report.pass,false);
    assert.equal(report.code,code);
    assert.doesNotMatch(JSON.stringify(report),/private-id|private-field|untrusted/);
  }
});

test('multi-step upgrade protects balances and unknown game fields, and replay preserves identical bytes',()=>{
  const migrated=migrateBytes(profile,bytes);
  assert.equal(migrated.report.pass,true);
  assert.deepEqual(migrated.report.steps,[{from:1,to:2,progressionChecks:2},{from:2,to:3,progressionChecks:2}]);
  const result=JSON.parse(migrated.output);
  assert.deepEqual(result,{namespace:save.namespace,version:3,balance:save.coins,items:save.items,
    machineryLevel:0,gameSpecificData:save.gameSpecificData});
  const repeated=migrateBytes(profile,migrated.output);
  assert.equal(repeated.report.steps.length,0);
  assert.deepEqual(repeated.output,migrated.output);
  assert.equal(repeated.report.sha256,migrated.report.outputSha256);

  const conflict=migrateBytes(profile,raw({...save,balance:0}));
  assert.equal(conflict.report.code,'rename-precondition');
  assert.equal(conflict.output,undefined);
  const bad=structuredClone(config);
  bad.versions[1].next.preserve[0].to=['coins'];
  assert.equal(migrateBytes(compileProfile(bad),bytes).report.code,'progression-changed');
});

test('corrupt primary, absent generation and failed imports preserve all source bytes',async()=>{
  const root=await mkdtemp(join(tmpdir(),'foundry-save-fixture-'));
  try {
    const primary=join(root,'primary.json'), backup=join(root,'backup.json'), output=join(root,'recovery.json');
    const absent=join(root,'absent.json');
    const call=files=>run(['recover',fileURLToPath(profileLocation),output,...files]);
    await writeFile(primary,'{PARTIAL corrupt bytes');
    await writeFile(backup,bytes);
    const result=await call([primary,absent,backup]);
    assert.deepEqual(result.reports.map(r=>r.code),['invalid-json','missing-file',null]);
    assert.equal(result.selected,2);
    assert.equal(JSON.parse(await readFile(output)).balance,save.coins);
    assert.equal(await readFile(primary,'utf8'),'{PARTIAL corrupt bytes');
    assert.deepEqual(await readFile(backup),bytes);
    await assert.rejects(call([primary,backup]),{code:'EEXIST'});
    await rm(output);
    assert.equal((await call([primary,absent])).code,'no-valid-copy');
    await assert.rejects(access(output),{code:'ENOENT'});
  } finally {await rm(root,{recursive:true,force:true});}
});

test('publication is exclusive across concurrent writers and interrupted publication never creates a destination',async()=>{
  const root=await mkdtemp(join(tmpdir(),'foundry-save-publish-'));
  try {
    const interrupted=join(root,'interrupted');
    await assert.rejects(publishNewFile(interrupted,bytes,{beforePublish:()=>{throw Object.assign(Error('fixture full storage'),{code:'ENOSPC'});}}),{code:'ENOSPC'});
    await assert.rejects(access(interrupted),{code:'ENOENT'});
    const output=join(root,'race');
    const candidates=[bytes,Buffer.from('other writer')];
    const results=await Promise.allSettled(candidates.map(candidate=>publishNewFile(output,candidate)));
    assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
    assert.equal(results.find(result=>result.status==='rejected').reason.code,'EEXIST');
    assert.deepEqual(await readFile(output),candidates[results.findIndex(result=>result.status==='fulfilled')]);
    assert.deepEqual(await readdir(root),['race']);
    assert.equal(inspectBytes(profile,Buffer.alloc(saveLimit+1)).report.code,'save-too-large');
  } finally {await rm(root,{recursive:true,force:true});}
});

test('gameplay reward receipt is replay-safe after a lost acknowledgement and respects capacity',()=>{
  const state={items:[{id:'ore',amount:2}],receipts:[]};
  const claim={claimId:'quest-starter',itemId:'ore',amount:4};
  assert.equal(applyGameplayReward(state,claim,5).status,'inventory-full');
  assert.deepEqual(state.items,[{id:'ore',amount:2}]);
  const delivered=applyGameplayReward(state,claim,6);
  assert.equal(delivered.status,'awarded');
  const replay=applyGameplayReward(JSON.parse(JSON.stringify(delivered.state)),claim,6);
  assert.equal(replay.status,'already-claimed');
  assert.deepEqual(replay.state.items,[{id:'ore',amount:6}]);
  assert.throws(()=>applyGameplayReward(delivered.state,{...claim,amount:5},6),/Conflicting/);
});

test('Bit Bazaar historical web build migrates and restores browser saves',
  {skip:!(process.env.FOUNDRY_TEST_CHROMIUM && process.env.FOUNDRY_TEST_BIT_BAZAAR) &&
    'Set FOUNDRY_TEST_CHROMIUM and FOUNDRY_TEST_BIT_BAZAAR.'},async()=>{
    const report=await run(['verify-bit-bazaar-browser',process.env.FOUNDRY_TEST_BIT_BAZAAR,
      '--browser',process.env.FOUNDRY_TEST_CHROMIUM]);
    assert.equal(report.pass,true);
    assert.equal(report.runtimeErrors,0);
    assert.deepEqual(report.actions.filter(entry=>entry.detail?.pass).map(entry=>entry.action),[
      'Legacy migration preserves progression', 'Migrated shop reopens without changing progression',
      'Corrupt startup holds autosaves and exports exact raw bytes', 'Malformed and quota-rejected files preserve recovery copies',
      'Valid backup file restores and reopens live progression',
    ]);
  });
