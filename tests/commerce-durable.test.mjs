import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { purchaseLedger } from '../packages/commerce/purchases.mjs';
import { rewardedSessions } from '../packages/commerce/rewards.mjs';
import { compileSeasons, seasonClaims } from '../packages/commerce/seasons.mjs';

const fixture = name=>JSON.parse(readFileSync(new URL('../examples/commerce/'+name+'.json',import.meta.url),'utf8'));
const allowed = {playerInitiated:true,consent:true,available:true};

for (const variable of ['FOUNDRY_TEST_BIT_BAZAAR','FOUNDRY_TEST_DOMINION','FOUNDRY_TEST_PRIMAL']) {
  const checkout = process.env[variable];
  test(`${variable} local mock integration survives interruption without granting gameplay benefits`, {skip:!checkout}, async()=>{
    const {run} = await import('../packages/commerce/cli.mjs');
    const report = await run(['integrate',checkout]);
    assert.equal(report.pass,true);
    assert.equal(report.commerceMode,'disabled');
    assert.equal(report.gameSaveSha256Before,report.gameSaveSha256After);
    assert.equal(report.fixtureStages.length,4);
    assert.ok(report.inputBlobs.every(input=>input.hash.length === 40));
  });
}

test('purchases and reward receipts survive database reopen with scoped atomic state', async()=>{
  const {openCommerceStore} = await import('../packages/commerce/store.mjs');
  const folder = mkdtempSync(join(tmpdir(),'foundry-commerce-test-'));
  const database = join(folder,'mock.sqlite');
  const {plan,account,assertions} = fixture('purchase-sandbox');
  const schedule = compileSeasons(fixture('season-calendar'));
  const season = schedule.releases[0].id;
  let opened = [];
  const open = ()=>{const store = openCommerceStore(database); opened.push(store); return store;};
  const close = ()=>{opened.forEach(store=>store.close()); opened = [];};
  let now = schedule.releases[1].opensAt;
  const verifier = async value=>value;
  const purchases = (store,user=account)=>purchaseLedger(plan,{store,account:user,verify:verifier});
  const ads = (store,user=account)=>rewardedSessions({store,account:user,app:plan.app,mode:'sandbox',now:()=>now,
    verify:verifier,slots:[{id:'opt-in',reward:'mock-ad',dailyCap:1,timeoutMs:5000}]});
  const claims = (store,user=account)=>seasonClaims(schedule,{
    store,account:user,app:plan.app,now:()=>now,progress:()=>500,owns:()=>true
  });
  try {
    const a = open(), b = open();
    const outcomes = await Promise.all([a,b].map(store=>purchases(store).apply(assertions.bought)));
    assert.deepEqual(outcomes.map(value=>value.result).sort(),['applied','duplicate']);
    const {request} = ads(a).begin('opt-in',allowed);
    const proof = {request,app:plan.app,account,environment:'sandbox',slot:'opt-in',status:'completed'};
    close();
    const restarted = open();
    assert.deepEqual(purchases(restarted).ownership(),['wardrobe']);
    assert.deepEqual(purchases(restarted,'other-player').ownership(),[]);
    assert.equal((await ads(restarted).complete(request,proof)).result,'awarded');
    assert.equal((await claims(restarted).claim(season,'bonus')).result,'awarded');
    assert.equal((await purchases(restarted).apply(assertions.refunded)).result,'applied');
    assert.throws(()=>restarted.update(['fixture'],{},()=>{throw Error('abort');}),/abort/);
    assert.deepEqual(restarted.read(['fixture'],{rolledBack:true}),{rolledBack:true});
    close();
    const replay = open();
    assert.deepEqual(purchases(replay).ownership(),[]);
    assert.equal((await purchases(replay).apply({...assertions.bought,revision:99})).result,'invalid-transition');
    assert.equal(ads(replay).recover(request).reward,'mock-ad');
    assert.equal(ads(replay,'other-player').recover(request),null);
    assert.equal(ads(replay).begin('opt-in',allowed).result,'daily-cap');
    assert.equal((await ads(replay).complete(request,proof)).result,'duplicate');
    assert.equal((await claims(replay).claim(season,'bonus')).result,'duplicate');
    now--;
    assert.equal((await claims(replay).claim(season,'intro')).result,'clock-unavailable');
    assert.equal(ads(replay).begin('opt-in',allowed).result,'invalid-clock');
  } finally {
    close();
    rmSync(folder,{recursive:true,force:true});
  }
});
