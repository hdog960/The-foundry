import { identifier } from './purchases.mjs';

const uuidPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const appleIdPattern = /^\d{1,64}$/;
const platformAppPattern = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/;
const opaqueIdPattern = /^[A-Za-z0-9._-]{1,128}$/;
const playStates = new Map([['PENDING','pending'],['PURCHASED','purchased'],['CANCELLED','cancelled']]);

const isStringMatch = (value,pattern)=>typeof value === 'string' && pattern.test(value);

// The host authentically resolves provider data, allocates stable opaque IDs and sequences
// canonical provider state. This bridge performs schema, scope and grant-eligibility checks.
function bridge({mode = 'disabled',app,account,applicationId,accountBinding,resolveVerified},store,normalize) {
  if (!['disabled','sandbox'].includes(mode)) throw Error('Unsupported provider bridge mode.');
  if (mode === 'disabled') return async()=>{throw Error('Provider bridge is disabled.');};
  if (!identifier(app) || !identifier(account) || !isStringMatch(applicationId,platformAppPattern) ||
      applicationId.length > 255 || typeof resolveVerified !== 'function') throw Error('Invalid provider bridge configuration.');
  return async assertion=>{
    const record = await resolveVerified(assertion);
    if (!record || !isStringMatch(record.transaction,opaqueIdPattern) ||
        !Number.isSafeInteger(record.revision) || record.revision < 1)
      throw Error('Invalid provider authority record.');
    const {sku,status} = normalize(record,applicationId,accountBinding);
    if (!identifier(sku)) throw Error('Invalid provider product ID.');
    return {app,account,store,sku,transaction:record.transaction,revision:record.revision,status,environment:'sandbox'};
  };
}

export function storeKitBridge(config = {}) {
  if (config?.mode === 'sandbox' && !isStringMatch(config.accountBinding,uuidPattern))
    throw Error('StoreKit sandbox requires an account UUID.');
  return bridge(config,'app-store',({payload},bundle,token)=>{
    if (payload?.environment !== 'Sandbox') throw Error('Expected an App Store sandbox transaction.');
    if (payload.bundleId !== bundle || !isStringMatch(payload.appAccountToken,uuidPattern) ||
        payload.appAccountToken.toLowerCase() !== token.toLowerCase())
      throw Error('StoreKit transaction identity mismatch.');
    if (payload.type !== 'Non-Consumable' || payload.inAppOwnershipType !== 'PURCHASED' ||
        payload.quantity !== 1 || !isStringMatch(payload.transactionId,appleIdPattern) ||
        !isStringMatch(payload.originalTransactionId,appleIdPattern))
      throw Error('Unsupported StoreKit transaction.');
    const {productId:sku,revocationDate,revocationType} = payload;
    if (revocationDate === undefined && revocationType === undefined) return {sku,status:'purchased'};
    if (!Number.isSafeInteger(revocationDate) || revocationDate < 1)
      throw Error('Missing or invalid StoreKit revocation date.');
    if (revocationType === 'REFUND_FULL') return {sku,status:'refunded'};
    if (revocationType === undefined || revocationType === 'ASSIGNMENT_REVOKE') return {sku,status:'revoked'};
    throw Error('StoreKit revocation requires external reconciliation.');
  });
}

export function playBillingBridge(config = {}) {
  if (config?.mode === 'sandbox' && (typeof config.accountBinding !== 'string' || !config.accountBinding.trim() ||
      config.accountBinding.length > 64)) throw Error('Play sandbox requires an obfuscated account binding.');
  return bridge(config,'google-play',({packageName,payload,disposition},application,account)=>{
    if (payload?.testPurchaseContext?.fopType !== 'TEST') throw Error('Expected a Google Play test purchase.');
    if (packageName !== application || payload.obfuscatedExternalAccountId !== account)
      throw Error('Play purchase identity mismatch.');
    const items = payload.productLineItem;
    const offer = items?.[0]?.productOfferDetails;
    if (!Array.isArray(items) || items.length !== 1 || offer?.quantity !== 1 ||
        offer.rentOfferDetails !== undefined || offer.preorderOfferDetails !== undefined)
      throw Error('Unsupported Play purchase line item.');
    const sku = items[0].productId;
    const status = playStates.get(payload.purchaseStateContext?.purchaseState);
    if (!status) throw Error('Unsupported Play purchase state.');
    if (disposition !== undefined) {
      if (status === 'pending' || !['refunded','revoked'].includes(disposition))
        throw Error('Invalid Play voided purchase reconciliation.');
      return {sku,status:disposition};
    }
    if (status === 'purchased' && (offer.consumptionState !== 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED' ||
        offer.refundableQuantity !== 1)) throw Error('Play purchase requires external reconciliation.');
    return {sku,status};
  });
}
