import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { catalogPlan, localizedPrice, purchaseLedger } from '../packages/commerce/purchases.mjs';
import { rewardedSessions } from '../packages/commerce/rewards.mjs';
import { cosmeticWardrobe } from '../packages/commerce/cosmetics.mjs';
import { compileSeasons, seasonClaims, simulateSeasons } from '../packages/commerce/seasons.mjs';
import { projectRevenue } from '../packages/commerce/revenue.mjs';
import { run } from '../packages/commerce/cli.mjs';

const fixture = name=>new URL('../examples/commerce/'+name+'.json',import.meta.url);
const load = async name=>JSON.parse(await readFile(fixture(name),'utf8'));

test('catalog uses stable IDs, defaults off and treats localized store strings as display values', async()=>{
  const fixturePlan = await load('catalog');
  delete fixturePlan.mode;
  const catalog = catalogPlan(fixturePlan);
  assert.equal(catalog.mode,'disabled');
  assert.equal(catalog.products[0].proposedPrice.minorUnits,499);
  assert.deepEqual(localizedPrice({sku:'demo',formattedPrice:'4,99 €',currency:'EUR'}),
    {sku:'demo',formattedPrice:'4,99 €',currency:'EUR'});
  const ledger = purchaseLedger(fixturePlan,{account:'demo-account',verify:()=>assert.fail('Disabled: verifier must not run.')});
  assert.deepEqual(await ledger.apply('demo'),{result:'disabled',entitlements:[]});
  assert.throws(()=>catalogPlan({...fixturePlan,mode:'production'}),/Unsupported/);
  assert.throws(()=>catalogPlan({...fixturePlan,products:[...fixturePlan.products,{...fixturePlan.products[0],id:'extra'}]}),/duplicate storefront/);
});

test('sandbox fixture checks purchases, offline view, cancelled and failed events and authority replay', async()=>{
  const report = await run(['sandbox',fileURLToPath(fixture('purchase-sandbox'))]);
  assert.equal(report.pass,true);
  assert.equal(report.observations.length,11);
});

test('catalog carries planned seasonal availability by stable release IDs', async()=>{
  const plan = await load('catalog');
  const product = plan.products[0];
  product.seasonIds = ['fixture-2027-03','fixture-2027-04'];
  assert.deepEqual(catalogPlan(plan).products[0].seasonIds,product.seasonIds);
  product.seasonIds.push('fixture-2027-03');
  assert.throws(()=>catalogPlan(plan),/season/i);
});

test('purchase verification separates accounts and environments and preserves overlapping ownership on refund',async()=>{
  const {plan,account,assertions} = await load('purchase-sandbox');
  const ledger = purchaseLedger(plan,{account,verify:async assertion=>assertion});
  const purchase = assertions.bought;
  const [a,b] = await Promise.all([ledger.apply(purchase),ledger.apply(purchase)]);
  assert.deepEqual([a.result,b.result].sort(),['applied','duplicate']);
  assert.equal((await ledger.apply({...purchase,account:'other'})).result,'ownership-mismatch');
  assert.equal((await ledger.apply({...purchase,environment:'production'})).result,'verification-failed');
  assert.equal((await ledger.apply({...purchase,status:'refunded'})).result,'transaction-conflict');
  assert.equal((await ledger.apply({...purchase,transaction:'T04'})).result,'applied');
  await ledger.apply(assertions.refunded);
  assert.deepEqual(ledger.ownership(),['wardrobe']);
  assert.equal((await ledger.apply({...purchase,revision:9})).result,'invalid-transition');
  await ledger.apply({...purchase,transaction:'T04',revision:3,status:'revoked'});
  assert.deepEqual(ledger.ownership(),[]);
});

test('cosmetic previews do not grant ownership and revoked equipment falls back safely',()=>{
  let owned = false;
  const wardrobe = cosmeticWardrobe({
    defaults:{hat:'plain'},
    items:[
      {id:'plain',slot:'hat',entitlement:null,preview:'art/plain.png'},
      {id:'sailor',slot:'hat',entitlement:'bundle',preview:'art/sailor.png'}
    ],
    owns:key=>key === 'bundle' && owned
  });
  assert.deepEqual(wardrobe.preview('sailor'),{id:'sailor',slot:'hat',asset:'art/sailor.png',available:false});
  assert.deepEqual(wardrobe.equip('sailor'),{result:'unavailable',selection:{hat:'plain'}});
  owned = true;
  const {selection} = wardrobe.equip('sailor');
  assert.deepEqual(selection,{hat:'sailor'});
  owned = false;
  assert.deepEqual(wardrobe.current(selection),{hat:'plain'});
});

test('rewarded sessions refuse opens as evidence and handle consent, skip, duplicate, daily cap and recovery',async()=>{
  let timestamp = Date.UTC(2027,4,5,1);
  const prefs = {app:'example',account:'player',slots:[{id:'optin',reward:'thank-you',timeoutMs:2000,dailyCap:1}],
    verify:async value=>value,now:()=>timestamp};
  const disabled = rewardedSessions(prefs);
  assert.equal(disabled.begin('optin').result,'disabled');
  const sessions = rewardedSessions({...prefs,mode:'sandbox'});
  const consent = {playerInitiated:true,consent:true,available:true};
  assert.equal(sessions.preview('optin').reward,'thank-you');
  assert.equal(sessions.begin('optin',{...consent,consent:false}).result,'permission-required');
  assert.equal(sessions.begin('optin',{...consent,available:false}).result,'unavailable');
  const claim = {app:prefs.app,account:prefs.account,slot:'optin',environment:'sandbox'};
  const first = sessions.begin('optin',consent).request;
  assert.equal((await sessions.complete(first,{...claim,request:first,status:'opened'})).result,'verification-failed');
  assert.equal((await sessions.complete(first,{...claim,request:first,status:'skipped'})).result,'skipped');
  assert.equal(sessions.recover(first),null);
  const second = sessions.begin('optin',consent).request, third = sessions.begin('optin',consent).request;
  const grants = await Promise.all([second,third,second].map(request=>sessions.complete(request,{...claim,request,status:'completed'})));
  assert.deepEqual(grants.map(grant=>grant.result).sort(),['awarded','daily-cap','duplicate']);
  const receipt = sessions.recover(second);
  assert.equal(receipt.reward,'thank-you');
  receipt.reward = 'fake';
  assert.equal(sessions.recover(second).reward,'thank-you');
  assert.equal(sessions.begin('optin',consent).result,'daily-cap');
  timestamp += 86400000;
  const expired = sessions.begin('optin',consent).request;
  timestamp += 2000;
  assert.equal((await sessions.complete(expired,{...claim,request:expired,status:'completed'})).result,'timed-out');
  timestamp--;
  assert.equal(sessions.begin('optin',consent).result,'invalid-clock');
});

test('calendar checks 24 monthly boundaries in the configured zone, including leap day',async()=>{
  const input = await load('season-calendar');
  const report = simulateSeasons(input);
  assert.equal(report.pass,true);
  assert.equal(report.checks.length,24);
  assert.equal(report.checks.find(c=>c.localDate === '2028-02-29').opensAt,'2028-02-29T06:00:00.000Z');
  assert.equal(report.checks.find(c=>c.localDate === '2028-04-01').opensAt,'2028-04-01T05:00:00.000Z');
  input.releases[11].day = 30;
  assert.throws(()=>compileSeasons(input),/2028-02/);
  input.releases.splice(13,1);
  assert.throws(()=>compileSeasons(input),/contiguous/);
});

test('season claims require trusted time and progress, support approved late entitlement and issue one receipt',async()=>{
  const input = await load('season-calendar');
  const schedule = compileSeasons(input);
  const season = schedule.releases[0].id;
  let timestamp = schedule.releases[2].opensAt, entitlement = false, xp = 0;
  const claims = seasonClaims(schedule,{now:()=>timestamp,progress:async()=>xp,owns:async()=>entitlement});
  assert.equal((await claims.claim(season,'bonus')).result,'progress-required');
  xp = 200;
  assert.equal((await claims.claim(season,'bonus')).result,'entitlement-required');
  entitlement = true;
  assert.deepEqual((await Promise.all([claims.claim(season,'bonus'),claims.claim(season,'bonus')]))
    .map(r=>r.result).sort(),['awarded','duplicate']);
  timestamp -= 1;
  assert.equal((await claims.claim(season,'intro')).result,'clock-unavailable');
  assert.equal(claims.view().readOnly,true);
  timestamp = schedule.releases[2].opensAt;
  const limited = seasonClaims(compileSeasons({...input,archiveClaims:false}),
    {now:()=>timestamp,progress:()=>xp,owns:()=>entitlement});
  assert.equal((await limited.claim(season,'bonus')).result,'season-unavailable');
});

test('projection computes gross, fees and expenses with integer arithmetic', async()=>{
  const result = projectRevenue(await load('revenue-scenario'));
  assert.deepEqual(result,{kind:'hypothetical projection',currency:'USD',purchaseGrossMinorUnits:24950,
    advertisingGrossMinorUnits:444,grossMinorUnits:25394,estimatedFeesMinorUnits:3787,
    expensesMinorUnits:12000,netMinorUnits:9607});
});
