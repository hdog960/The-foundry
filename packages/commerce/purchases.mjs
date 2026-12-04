import { commerceState } from './state.mjs';

const idPattern = /^[a-z0-9][a-z0-9._-]{0,95}$/;
const awardKinds = new Set(['cosmetic','permanent','premium','expansion','season-pass']);
const storefronts = new Set(['app-store','google-play']);
const transitions = {
  pending:new Set(['pending','purchased','cancelled','failed','refunded','revoked']),
  purchased:new Set(['purchased','refunded','revoked']),
  cancelled:new Set(['cancelled']),
  failed:new Set(['failed']),
  refunded:new Set(['refunded','revoked']),
  revoked:new Set(['revoked'])
};

export function identifier(value) {
  return typeof value === 'string' && idPattern.test(value);
}

function validListingText(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

export function catalogPlan(plan) {
  if (!plan || !identifier(plan.app) || !Array.isArray(plan.products) || plan.products.length > 1000)
    throw Error('Expected an app identifier and at most 1000 product definitions.');
  const mode = plan.mode ?? 'disabled';
  if (mode !== 'disabled' && mode !== 'sandbox') throw Error('Unsupported commerce mode.');
  const ids = new Set(), skus = new Set();
  const products = plan.products.map(product=>{
    const {id,kind,title,description,entitlements,storeIds,seasonIds} = product;
    if (!identifier(id) || ids.has(id) || !awardKinds.has(kind) || !validListingText(title,100) ||
      !validListingText(description,1000) || !Array.isArray(entitlements) || entitlements.length === 0 ||
      entitlements.length > 32 || entitlements.some(key=>!identifier(key)) || new Set(entitlements).size !== entitlements.length ||
      (product.assetRefs !== undefined && (!Array.isArray(product.assetRefs) || product.assetRefs.length > 32 ||
        product.assetRefs.some(path=>typeof path !== 'string' || !/^[a-zA-Z0-9_ ./-]{1,160}$/.test(path) ||
          path.split('/').some(segment=>!segment || segment === '.' || segment === '..')))) ||
      (product.proposedPrice !== undefined && (!Number.isSafeInteger(product.proposedPrice?.minorUnits) ||
        product.proposedPrice.minorUnits < 0 || !/^[A-Z]{3}$/.test(product.proposedPrice.currency))))
      throw Error('Invalid or duplicate product definition.');
    if (seasonIds !== undefined && (!Array.isArray(seasonIds) || !seasonIds.length || seasonIds.length > 120 ||
        seasonIds.some(seasonId=>!identifier(seasonId)) || new Set(seasonIds).size !== seasonIds.length))
      throw Error('Invalid or duplicate planned season IDs.');
    if (!storeIds || Object.keys(storeIds).length === 0) throw Error('Product needs at least one explicit storefront ID.');
    ids.add(id);
    const bindings = {};
    for (const [store, sku] of Object.entries(storeIds)) {
      const key = store+'\0'+sku;
      if (!storefronts.has(store) || !identifier(sku) || skus.has(key)) throw Error('Invalid or duplicate storefront product ID.');
      skus.add(key);
      bindings[store] = sku;
    }
    return {id,kind,title,description,entitlements:[...entitlements],storeIds:bindings,
      ...(seasonIds ? {seasonIds:[...seasonIds]} : {}),
      assetRefs: product.assetRefs ? [...product.assetRefs] : undefined,
      proposedPrice:product.proposedPrice ? {minorUnits:product.proposedPrice.minorUnits,currency:product.proposedPrice.currency} : undefined};
  });
  return {schemaVersion:1,app:plan.app,mode,products,checklist:['Confirm product IDs, entitlement mappings and applicable season IDs',
    'Approve pricing in each local storefront','Verify restoration and revoked purchases in sandbox',
    'Confirm privacy inventory and creator approval before submitting listings']};
}

function normalizedPurchase(claim) {
  if (!claim || !identifier(claim.app) || !identifier(claim.account) || !storefronts.has(claim.store) ||
      !identifier(claim.sku) || typeof claim.transaction !== 'string' || !/^[A-Za-z0-9._-]{1,128}$/.test(claim.transaction) ||
      !Number.isSafeInteger(claim.revision) || claim.revision < 1 || !Object.hasOwn(transitions,claim.status) ||
      claim.environment !== 'sandbox') throw Error('Verifier did not return a normalized sandbox purchase.');
  const {app,account,store,sku,transaction,revision,status,environment} = claim;
  return {app,account,store,sku,transaction,revision,status,environment};
}

// Verification is supplied by the host. Purchase inputs never drive state directly.
export function purchaseLedger(plan, {account, verify, store} = {}) {
  const catalog = catalogPlan(plan);
  if (!identifier(account)) throw Error('Purchase ledger requires an account identifier.');
  if (catalog.mode === 'sandbox' && typeof verify !== 'function') throw Error('Sandbox mode requires a verifier.');
  const bindings = new Map();
  const state = commerceState(store,['purchases',catalog.app,account],{transactions:{}});
  for (const product of catalog.products)
    for (const [store,sku] of Object.entries(product.storeIds)) bindings.set(store+'\0'+sku,product);

  function entitlements({transactions}) {
    const grants = new Set();
    for (const purchase of Object.values(transactions)) {
      const product = bindings.get(purchase.store+'\0'+purchase.sku);
      if (purchase.status === 'purchased' && product)
        for (const key of product.entitlements) grants.add(key);
    }
    return [...grants].sort();
  }
  function ownership() { return catalog.mode === 'sandbox' ? entitlements(state.read()) : []; }

  async function apply(assertion) {
    if (catalog.mode === 'disabled') return {result:'disabled',entitlements:[]};
    let purchase;
    try {
      purchase = normalizedPurchase(await verify(assertion));
    } catch {
      return {result:'verification-failed',entitlements:ownership()};
    }
    const result = result=>({result,entitlements:ownership()});
    if (purchase.app !== catalog.app || purchase.account !== account) return result('ownership-mismatch');
    const product = bindings.get(purchase.store+'\0'+purchase.sku);
    if (!product) return result('unknown-product');
    const key = purchase.store+'\0'+purchase.transaction;
    return state.update(draft=>{
      const outcome = result=>({result,entitlements:entitlements(draft)});
      const previous = draft.transactions[key];
      if (previous) {
        if (previous.sku !== purchase.sku) return outcome('transaction-conflict');
        if (purchase.revision < previous.revision) return outcome('stale');
        if (purchase.revision === previous.revision)
          return outcome(previous.status === purchase.status ? 'duplicate' : 'transaction-conflict');
        if (!transitions[previous.status].has(purchase.status)) return outcome('invalid-transition');
      }
      draft.transactions[key] = purchase;
      return outcome('applied');
    });
  }
  return {apply,ownership};
}

export function localizedPrice(listing) {
  if (!identifier(listing?.sku) || !validListingText(listing.formattedPrice,60) ||
      typeof listing.currency !== 'string' || !/^[A-Z]{3}$/.test(listing.currency))
    throw Error('Expected store-provided SKU, localized price and currency.');
  return {sku:listing.sku,formattedPrice:listing.formattedPrice,currency:listing.currency};
}
