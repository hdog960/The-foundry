import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../packages/simulation/runegrave.mjs';
import { simulateHearth } from '../packages/simulation/hearth.mjs';

const runegrave = process.env.FOUNDRY_TEST_RUNEGRAVE;
const hearth = process.env.FOUNDRY_TEST_HEARTH;
test('Runegrave pilot reconciles actual room and relic definitions and replays seeds deterministically',
  {skip:!runegrave && 'Set FOUNDRY_TEST_RUNEGRAVE to the reviewed game checkout.'},async()=>{
    const result = await run(['runegrave',runegrave,'first-soul','32']);
    assert.equal(result.pass,true);
    assert.equal(result.distinctRoomsSeen,25);
    assert.equal(result.authoredRelics,8);
    assert.equal(result.replaySha256,'423a7033a6c920603471d18d859a4fbfa2540cd552ddc92b55c40eef40befd8b');
  });
test('Hearth pilot preserves synthetic progression and identifies the aging cap defect',
  {skip:!hearth && 'Set FOUNDRY_TEST_HEARTH to the reviewed game checkout.'},async()=>{
    const regular = await simulateHearth(hearth,'560');
    assert.equal(regular.pass,true);
    assert.equal(regular.saveCycles,20);
    assert.equal(regular.duplicateClaimsRejected,120);
    const stress = await simulateHearth(hearth,'9000');
    assert.equal(stress.pass,false);
    assert.equal(stress.problem.day,8405);
    assert.equal(stress.problem.reason,'milestone-count-without-age-progress');
  });
