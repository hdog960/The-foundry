import test from 'node:test';
import assert from 'node:assert/strict';

const pilots = [
  ['runegrave', 'FOUNDRY_TEST_RUNEGRAVE'],
  ['dominion', 'FOUNDRY_TEST_DOMINION'],
  ['primal', 'FOUNDRY_TEST_PRIMAL']
];

for (const [pilot, variable] of pilots) {
  const repo = process.env[variable];
  test(`${pilot} replays its reviewed gameplay qualification deterministically`, {skip:!repo}, async()=>{
    const {run} = await import('../packages/simulation/cli.mjs');
    const args = pilot === 'runegrave' ? [pilot,repo,'first-soul','4'] : [pilot,repo];
    const report = await run(args);
    assert.equal(report.pass,true);
    assert.deepEqual(await run(args),report);
    if (pilot === 'runegrave') {
      assert.equal(report.combat.profiles.length,6);
      assert.equal(report.combat.encounters,216);
      assert.ok(report.combat.profiles.some(profile=>profile.kills > 0 && profile.damageDealt > 0));
      assert.ok(report.combat.profiles.some(profile=>profile.damageTaken > 0));
      assert.ok(report.combat.profiles.some(profile=>profile.bossPhaseTwo > 0));
      assert.equal(report.combat.idleBoss.result,'fallen');
      assert.equal(report.combat.idleBoss.damageTaken,6);
    } else if (pilot === 'dominion') {
      assert.ok(report.checks.length >= 25);
      assert.ok(report.checks.every(check=>check.pass));
      assert.equal(report.authority.finalRevision,3);
    } else {
      assert.equal(report.sieges,72);
      assert.equal(report.cohorts.length,6);
      assert.ok(report.cohorts.every(cohort=>cohort.best > 0 && cohort.activeMinutes > 0));
    }
  });
}
