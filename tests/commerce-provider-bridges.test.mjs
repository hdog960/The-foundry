import assert from 'node:assert/strict';
import test from 'node:test';
import { purchaseLedger } from '../packages/commerce/purchases.mjs';

const app = 'fixture-game', account = 'fixture-user', sku = 'fixture.overlay';
const token = 'a61bfeca-ea68-4c23-835d-fa1f4aa4fd7a';
const configuration = {mode:'sandbox',app,account};
const product = {id:'overlay',kind:'cosmetic',title:'Overlay',description:'Fixture overlay',entitlements:['overlay'],
  storeIds:{'app-store':sku,'google-play':sku}};
const plan = {mode:'sandbox',app,products:[product]};
const storefront = () => import('../packages/commerce/provider-bridges.mjs');
const applePayload = {environment:'Sandbox',bundleId:'com.fixture.apple',productId:sku,type:'Non-Consumable',
  inAppOwnershipType:'PURCHASED',appAccountToken:token,quantity:1,transactionId:'700000001',originalTransactionId:'700000001'};

test('provider bridge is disabled by default and has no production mode',async()=>{
  const {storeKitBridge,playBillingBridge} = await storefront();
  const verify = storeKitBridge({app,account,applicationId:applePayload.bundleId,accountBinding:token,
    resolveVerified:()=>assert.fail('Disabled bridge called the authority.')});
  await assert.rejects(()=>verify('untrusted'),/disabled/);
  await assert.rejects(()=>playBillingBridge()('untrusted'),/disabled/);
  assert.throws(()=>storeKitBridge({...configuration,mode:'production'}),/mode/);
});

test('StoreKit maps verified purchases and signed terminal outcomes to one opaque ledger transaction',async()=>{
  const {storeKitBridge} = await storefront();
  const record = {payload:applePayload,transaction:'opaque-apple-fixture',revision:1};
  const verify = storeKitBridge({...configuration,applicationId:applePayload.bundleId,accountBinding:token.toUpperCase(),
    resolveVerified:assertion=>{
      assert.equal(assertion,'opaque backend request');
      return record;
    }});
  const ledger = purchaseLedger(plan,{account,verify});
  const request = 'opaque backend request';
  assert.deepEqual(await verify(request),{app,account,store:'app-store',sku,transaction:'opaque-apple-fixture',
    revision:1,status:'purchased',environment:'sandbox'});
  assert.deepEqual(await ledger.apply(request),{result:'applied',entitlements:['overlay']});
  record.payload = {...applePayload,transactionId:'700000002'};
  assert.equal((await ledger.apply(request)).result,'duplicate');
  record.revision = 2;
  record.payload = {...applePayload,revocationDate:1_800_000_000_000,revocationType:'REFUND_FULL'};
  assert.equal((await verify(request)).status,'refunded');
  assert.deepEqual(await ledger.apply(request),{result:'applied',entitlements:[]});
  record.revision = 3;
  record.payload = {...applePayload,revocationDate:1_800_000_000_000};
  assert.equal((await verify(request)).status,'revoked');
  record.payload = applePayload;
  assert.equal((await ledger.apply(request)).result,'invalid-transition');
});

test('StoreKit rejects mismatched identities, wrong environment, unsupported products and application-local events',async()=>{
  const {storeKitBridge} = await storefront();
  let record;
  const verify = storeKitBridge({...configuration,applicationId:applePayload.bundleId,accountBinding:token,
    resolveVerified:()=>record});
  for (const changes of [{environment:'Production'},{environment:'Xcode'},{bundleId:'com.other.test'},
    {appAccountToken:undefined},{appAccountToken:'1bf867ed-77b2-4647-88a1-95e1e041f26c'},
    {type:'Consumable'},{quantity:2},{originalTransactionId:undefined},{inAppOwnershipType:'FAMILY_SHARED'},
    {revocationType:'REFUND_FULL'},{revocationDate:10,revocationType:'REFUND_PRORATED'}]) {
    record = {payload:{...applePayload,...changes},transaction:'apple-fixture',revision:1};
    await assert.rejects(()=>verify('event'));
  }
  record = {payload:applePayload,transaction:'apple-fixture',revision:0};
  await assert.rejects(()=>verify('event'),/authority/);
  record = undefined;
  const clientClaim = {payload:applePayload,transaction:'apple-fixture',revision:1};
  const ledger = purchaseLedger(plan,{account,verify});
  assert.deepEqual(await ledger.apply(clientClaim),{result:'verification-failed',entitlements:[]});
});

const playPayload = {testPurchaseContext:{fopType:'TEST'},obfuscatedExternalAccountId:'fixture-account-binding',
  productLineItem:[{productId:sku,productOfferDetails:{quantity:1,refundableQuantity:1,
    consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}],purchaseStateContext:{purchaseState:'PENDING'}};

test('Play maps authorized test pending, cancellation, purchase, restoration and voided reconciliation',async()=>{
  const {playBillingBridge} = await storefront();
  const packageName = 'com.fixture.android';
  let record = {packageName,payload:playPayload,transaction:'opaque-play-fixture',revision:1};
  const verify = playBillingBridge({...configuration,applicationId:packageName,accountBinding:playPayload.obfuscatedExternalAccountId,
    resolveVerified:()=>record});
  const ledger = purchaseLedger(plan,{account,verify});
  assert.deepEqual(await ledger.apply('request'),{result:'applied',entitlements:[]});
  assert.equal((await verify('request')).status,'pending');
  const purchased = {...playPayload,purchaseStateContext:{purchaseState:'PURCHASED'}};
  record = {...record,revision:2,payload:purchased};
  assert.deepEqual(await ledger.apply('request'),{result:'applied',entitlements:['overlay']});
  assert.equal((await ledger.apply('restored')).result,'duplicate');
  const cancelled = {...playPayload,purchaseStateContext:{purchaseState:'CANCELLED'}};
  record = {...record,revision:3,payload:cancelled,disposition:'revoked'};
  assert.equal((await verify('request')).status,'revoked');
  assert.deepEqual(await ledger.apply('request'),{result:'applied',entitlements:[]});
  record = {...record,disposition:'refunded'};
  assert.equal((await verify('request')).status,'refunded');
  record = {...record,transaction:'other-play-fixture',disposition:undefined};
  assert.equal((await verify('request')).status,'cancelled');
  assert.deepEqual(await ledger.apply('request'),{result:'applied',entitlements:[]});
});

test('Play rejects ambiguous line items, missing test or account binding and untrusted terminal claims',async()=>{
  const {playBillingBridge} = await storefront();
  const packageName = 'com.fixture.android';
  let record;
  const verify = playBillingBridge({...configuration,applicationId:packageName,accountBinding:playPayload.obfuscatedExternalAccountId,
    resolveVerified:()=>record});
  const purchased = {...playPayload,purchaseStateContext:{purchaseState:'PURCHASED'}};
  const [line] = purchased.productLineItem;
  for (const changes of [{testPurchaseContext:undefined},{testPurchaseContext:false},{obfuscatedExternalAccountId:'other'},
    {productLineItem:[line,line]}, {purchaseStateContext:{purchaseState:'UNKNOWN'}},
    ...[{quantity:2},{refundableQuantity:0},{rentOfferDetails:{}},{preorderOfferDetails:{}},
      {consumptionState:'CONSUMPTION_STATE_CONSUMED'}].map(offer=>({
        productLineItem:[{...line,productOfferDetails:{...line.productOfferDetails,...offer}}]
      }))]) {
    record = {packageName,payload:{...purchased,...changes},transaction:'play-fixture',revision:1};
    await assert.rejects(()=>verify('event'));
  }
  record = {packageName:'com.other.test',payload:purchased,transaction:'play-fixture',revision:1};
  await assert.rejects(()=>verify('event'),/identity/);
  record = {packageName,payload:playPayload,transaction:'play-fixture',revision:1,disposition:'refunded'};
  await assert.rejects(()=>verify('event'),/reconciliation/);
});
