import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { purchaseLedger } from './purchases.mjs';
import { rewardedSessions } from './rewards.mjs';
import { cosmeticWardrobe } from './cosmetics.mjs';
import { compileSeasons, seasonClaims } from './seasons.mjs';
import { openCommerceStore } from './store.mjs';

const [directory,app,slot,stage] = process.argv.slice(2);
const account = 'offline-fixture-player';
const schedule = compileSeasons(JSON.parse(readFileSync(new URL('../../examples/commerce/season-calendar.json',import.meta.url))));
const firstSeason = schedule.releases[0];
const seasonId = firstSeason.id;
const archivedAt = schedule.releases[1].opensAt;
const database = join(directory,'fixture.sqlite');
const store = openCommerceStore(database);
const recovery = join(directory,'mock-provider-request');
const proof = {app,account,store:'app-store',sku:'mock.overlay',environment:'sandbox',transaction:'MOCK',
  revision:1,status:'pending'};
const plan = {app,mode:'sandbox',products:[{id:'mock-overlay',kind:'cosmetic',title:'Fixture overlay',
  description:'Fictional display-only overlay used in local qualification.',
  entitlements:['mock-overlay',firstSeason.premiumEntitlement],storeIds:{[proof.store]:proof.sku}}]};
const provider = new Map([
  ['pending',proof],['purchased',{...proof,revision:2,status:'purchased'}],
  ['refunded',{...proof,revision:3,status:'refunded'}],
  ['stale',{...proof,revision:2,status:'purchased'}],['resurrection',{...proof,revision:9,status:'purchased'}]
]);
const verify = token=>{
  if (!provider.has(token)) throw Error('Unknown fixture assertion.');
  return provider.get(token);
};
const ledger = purchaseLedger(plan,{store,account,verify});
const disabled = purchaseLedger({...plan,mode:'disabled'},{store,account,verify:()=>assert.fail('Mock called while disabled')});
const wardrobe = cosmeticWardrobe({
  defaults:{[slot]:'default-overlay'},owns:id=>ledger.ownership().includes(id),
  items:[
    {id:'default-overlay',slot,entitlement:null,preview:'fixture/default-overlay.png'},
    {id:'mock-overlay',slot,entitlement:'mock-overlay',preview:'fixture/mock-overlay.png'}
  ]
});
const adSlot = 'fixture-opt-in';
const prefs = {playerInitiated:true,consent:true,available:true};
const adProof = request=>({app,account,request,slot:adSlot,environment:'sandbox',status:'completed'});
let now = archivedAt;
const ads = rewardedSessions({app,account,store,mode:'sandbox',now:()=>now,
  slots:[{id:adSlot,reward:'fixture-display-credit',timeoutMs:10000,dailyCap:1}],
  verify:request=>adProof(request)});
const claims = seasonClaims(schedule,{
  app,account,store,now:()=>now,progress:()=>300,owns:id=>ledger.ownership().includes(id)
});
const checks = [];

try {
  assert.equal((await disabled.apply('purchased')).result,'disabled');
  assert.deepEqual(disabled.ownership(),[]);
  if (stage === 'started') {
    assert.equal((await ledger.apply('pending')).result,'applied');
    assert.deepEqual(ledger.ownership(),[]);
    assert.equal(wardrobe.preview('mock-overlay').available,false);
    assert.equal(ads.begin(adSlot,{...prefs,consent:false}).result,'permission-required');
    const ad = ads.begin(adSlot,prefs);
    assert.equal(ad.result,'started');
    writeFileSync(recovery,ad.request,{flag:'wx'});
    assert.equal((await claims.claim(seasonId,'bonus')).result,'entitlement-required');
    checks.push('pending purchase and locked preview','explicit ad consent','archived premium gated before purchase');
  } else if (stage === 'recovered') {
    const request = readFileSync(recovery,'utf8');
    assert.deepEqual(ledger.ownership(),[]);
    assert.equal(ads.recover(request),null);
    assert.equal((await ads.complete(request,request)).result,'awarded');
    assert.equal((await ledger.apply('purchased')).result,'applied');
    assert.equal((await ledger.apply('purchased')).result,'duplicate');
    const equipped = wardrobe.equip('mock-overlay');
    assert.equal(equipped.selection[slot],'mock-overlay');
    store.update(['fixture','wardrobe',app,account],{},draft=>Object.assign(draft,equipped.selection));
    assert.equal((await claims.claim(seasonId,'bonus')).result,'awarded');
    store.update(['fixture','termination'],{marker:'initial'},draft=>{draft.marker='committed';});
    checks.push('verified ad completion after restart','purchase and duplicate','paid preview equipment','late archived premium claim');
  } else if (stage === 'interrupted') {
    const interrupted = new DatabaseSync(database);
    interrupted.exec('BEGIN IMMEDIATE');
    const result = interrupted.prepare('UPDATE commerce_mock_state SET snapshot = ? WHERE scope = ?')
      .run(JSON.stringify({marker:'uncommitted'}),JSON.stringify(['fixture','termination']));
    assert.equal(result.changes,1);
    process.exit(73);
  } else if (stage === 'reconciled') {
    const request = readFileSync(recovery,'utf8');
    assert.equal(store.read(['fixture','termination'],{}).marker,'committed');
    const selection = store.read(['fixture','wardrobe',app,account],{});
    assert.equal(wardrobe.current(selection)[slot],'mock-overlay');
    assert.equal(ads.recover(request).reward,'fixture-display-credit');
    assert.equal((await ads.complete(request,request)).result,'duplicate');
    assert.equal(ads.begin(adSlot,prefs).result,'daily-cap');
    assert.equal((await claims.claim(seasonId,'bonus')).result,'duplicate');
    assert.equal((await ledger.apply('refunded')).result,'applied');
    assert.equal((await ledger.apply('stale')).result,'stale');
    assert.equal((await ledger.apply('resurrection')).result,'invalid-transition');
    assert.equal(wardrobe.current(selection)[slot],'default-overlay');
    now--;
    assert.equal((await claims.claim(seasonId,'intro')).result,'clock-unavailable');
    checks.push('committed marker preserved','offline entitlement view','ad recovery without duplicate and durable cap',
      'durable seasonal receipt','refund and stale restoration rejection','cosmetic fallback','trusted clock rollback rejected');
  } else throw Error('Unknown commerce integration stage.');
  const gameSaveSha256 = createHash('sha256').update(readFileSync(join(directory,'game-save.json'))).digest('hex');
  console.log(JSON.stringify({stage,checks,gameSaveSha256}));
} finally {
  store.close();
}
